// Daily Us push notifications.
//   { type: "posted", user_id, day }  – from the photos insert trigger
//   { type: "reminders" }             – from the hourly pg_cron job
//   { type: "test" }                  – from the app (signed-in user), sends to that user's devices
// Trigger and cron calls carry the shared secret from private.settings.
import postgres from "npm:postgres@3.4.5";
import { sendWebPush, type PushSubscriptionKeys } from "./webpush.ts";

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

type Payload = { title: string; body: string; tag?: string; url?: string };

async function push(subs: PushSubscriptionKeys[], payload: Payload): Promise<number> {
  const s = await settings();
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
    if (body.type === "posted") return json({ sent: await onPosted(body.user_id, body.day) });
    if (body.type === "reminders") return json({ sent: await reminders() });
    return json({ error: "Unknown request" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});
