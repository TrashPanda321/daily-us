// Daily Us push notifications.
//   { type: "notify", to, title, body, tag, debounce_key?, debounce_seconds? }
//                                     – from database triggers (wording is decided in SQL)
//   { type: "posted", user_id, day }  – older trigger format, still understood
//   { type: "reminders" }             – from the hourly pg_cron job
//   { type: "test" }                  – from the app (signed-in user), sends to that user's devices
//   { type: "vapid" }                 – from the app: returns the public key for subscribing
// The VAPID key pair is generated here on first use and kept in private.settings,
// so the private key never leaves the database.
// Trigger and cron calls carry the shared secret from private.settings.
import postgres from "npm:postgres@3.4.5";

// ---------- Web Push (RFC 8291 encryption + VAPID), WebCrypto only ----------

type PushSubscriptionKeys = { endpoint: string; p256dh: string; auth: string };
type Vapid = { publicKey: string; privateKey: string; subject: string };

const enc = new TextEncoder();

function b64urlToBytes(s: string): Uint8Array {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

function bytesToB64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

/** Encrypts a payload for one subscription (single aes128gcm record). */
async function encryptPayload(p256dh: string, auth: string, plaintext: Uint8Array): Promise<Uint8Array> {
  const uaPublic = b64urlToBytes(p256dh);
  const authSecret = b64urlToBytes(auth);

  const asKeys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", asKeys.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, asKeys.privateKey, 256),
  );

  const ikm = await hkdf(authSecret, ecdhSecret, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);

  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const record = concat(plaintext, new Uint8Array([2])); // 0x02 = last record, no padding
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, record));

  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096); // record size
  header[20] = asPublic.length; // key id length (65)
  return concat(header, asPublic, ciphertext);
}

/** Builds the VAPID Authorization header for a push service. */
async function vapidAuthorization(endpoint: string, vapid: Vapid): Promise<string> {
  const pub = b64urlToBytes(vapid.publicKey);
  const jwk: JsonWebKey = {
    kty: "EC", crv: "P-256",
    x: bytesToB64url(pub.slice(1, 33)),
    y: bytesToB64url(pub.slice(33, 65)),
    d: vapid.privateKey,
  };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const header = bytesToB64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = bytesToB64url(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: vapid.subject,
  })));
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${header}.${claims}`)),
  );
  return `vapid t=${header}.${claims}.${bytesToB64url(signature)}, k=${vapid.publicKey}`;
}

async function sendWebPush(sub: PushSubscriptionKeys, payload: string, vapid: Vapid, ttlSeconds = 86400) {
  const body = await encryptPayload(sub.p256dh, sub.auth, enc.encode(payload));
  return fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: await vapidAuthorization(sub.endpoint, vapid),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(ttlSeconds),
      Urgency: "high",
    },
    body,
  });
}

// ---------- Handler ----------

const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3 });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

let settingsCache: Record<string, string> | null = null;
async function settings() {
  if (!settingsCache) {
    const rows = await sql`select key, value from private.settings`;
    settingsCache = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }
  return settingsCache;
}

async function vapidKeys() {
  const s = await settings();
  if (s.vapid_public && s.vapid_private) return s;
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const publicKey = bytesToB64url(concat(new Uint8Array([4]), b64urlToBytes(jwk.x!), b64urlToBytes(jwk.y!)));
  await sql`insert into private.settings (key, value)
            values ('vapid_public', ${publicKey}), ('vapid_private', ${jwk.d!})
            on conflict (key) do nothing`;
  settingsCache = null;
  return settings();
}

type Payload = { title: string; body: string; tag?: string; url?: string };

async function push(subs: PushSubscriptionKeys[], payload: Payload): Promise<number> {
  const s = await vapidKeys();
  const vapid = { publicKey: s.vapid_public, privateKey: s.vapid_private, subject: s.site_url };
  let sent = 0;
  await Promise.all(subs.map(async (sub) => {
    try {
      const res = await sendWebPush(sub, JSON.stringify({ url: "./", ...payload }), vapid);
      if (res.status === 404 || res.status === 410) {
        await sql`delete from public.push_subscriptions where endpoint = ${sub.endpoint}`;
      } else if (res.ok) {
        sent++;
      } else {
        console.error("push rejected", res.status, await res.text());
      }
      await res.body?.cancel().catch(() => {});
    } catch (e) {
      console.error("push error", e);
    }
  }));
  return sent;
}

async function onPosted(userId: string, day: string) {
  const rows = await sql`
    select s.endpoint, s.p256dh, s.auth, poster.display_name as poster,
           exists (select 1 from public.photos p
                   where p.user_id = partner.user_id and p.day = ${day}::date) as partner_posted
    from public.members poster
    join public.members partner on partner.user_id <> poster.user_id and partner.notify_partner
    join public.push_subscriptions s on s.user_id = partner.user_id
    where poster.user_id = ${userId}`;
  if (!rows.length) return 0;
  const { poster, partner_posted } = rows[0];
  return push(rows as unknown as PushSubscriptionKeys[], {
    title: `${poster} posted today's photo 💌`,
    body: partner_posted ? "Come take a look." : "Post yours to see it 🔒",
    tag: `posted-${day}`,
  });
}

/** Sends a message composed in SQL. With a debounce key, waits and only the
 *  latest request for that key sends (so a batch of uploads = one notification). */
async function notify(b: Record<string, any>) {
  if (b.debounce_key && b.debounce_seconds) {
    const nonce = crypto.randomUUID();
    await sql`insert into private.debounce (key, nonce, at) values (${b.debounce_key}, ${nonce}, now())
              on conflict (key) do update set nonce = excluded.nonce, at = now()`;
    await new Promise((r) => setTimeout(r, Math.min(Number(b.debounce_seconds), 60) * 1000));
    const [row] = await sql`select nonce from private.debounce where key = ${b.debounce_key}`;
    if (row?.nonce !== nonce) return 0;
  }
  const subs = await sql`select endpoint, p256dh, auth from public.push_subscriptions where user_id = ${b.to}`;
  return push(subs as unknown as PushSubscriptionKeys[], { title: b.title, body: b.body ?? "", tag: b.tag });
}

async function reminders() {
  const rows = await sql`
    select s.endpoint, s.p256dh, s.auth,
           (select o.display_name from public.members o where o.user_id <> m.user_id limit 1) as partner,
           exists (select 1 from public.photos p
                   where p.user_id <> m.user_id and p.day = (now() at time zone m.tz)::date) as partner_posted
    from public.members m
    join public.push_subscriptions s on s.user_id = m.user_id
    where m.remind_hour is not null
      and extract(hour from now() at time zone m.tz) = m.remind_hour
      and not exists (select 1 from public.photos p
                      where p.user_id = m.user_id and p.day = (now() at time zone m.tz)::date)`;
  let sent = 0;
  for (const r of rows) {
    sent += await push([r as unknown as PushSubscriptionKeys], {
      title: "Daily Us",
      body: r.partner_posted ? `${r.partner || "Your partner"} already posted. Your turn 📸` : "Time for today's photo 📸",
      tag: "reminder",
    });
  }
  return sent;
}

async function signedInUser(req: Request): Promise<string | null> {
  const authorization = req.headers.get("authorization");
  const apikey = req.headers.get("apikey") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  if (!authorization) return null;
  const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, { headers: { authorization, apikey } });
  if (!res.ok) return null;
  return (await res.json()).id ?? null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));

    if (body.type === "vapid") {
      return json({ publicKey: (await vapidKeys()).vapid_public });
    }

    if (body.type === "test") {
      const userId = await signedInUser(req);
      if (!userId) return json({ error: "Not signed in" }, 401);
      const subs = await sql`select endpoint, p256dh, auth from public.push_subscriptions where user_id = ${userId}`;
      const sent = await push(subs as unknown as PushSubscriptionKeys[], {
        title: "Notifications are on 🔔",
        body: "This is what Daily Us notifications look like.",
        tag: "test",
      });
      return json({ sent, devices: subs.length });
    }

    const s = await settings();
    if (!s.push_secret || req.headers.get("x-daily-us-secret") !== s.push_secret) {
      return json({ error: "Forbidden" }, 403);
    }
    if (body.type === "notify") {
      const job = notify(body).catch((e) => console.error("notify failed", e));
      const runtime = (globalThis as any).EdgeRuntime;
      if (body.debounce_key && runtime?.waitUntil) {
        runtime.waitUntil(job); // keep working after replying
        return json({ queued: true }, 202);
      }
      return json({ sent: await job });
    }
    if (body.type === "posted") return json({ sent: await onPosted(body.user_id, body.day) });
    if (body.type === "reminders") return json({ sent: await reminders() });
    return json({ error: "Unknown request" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});
