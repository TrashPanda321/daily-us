// Data layer. Two implementations with the same interface:
//  - SupabaseBackend: the real thing, shared between your two phones.
//  - DemoBackend: everything in this browser, with a pretend partner, for trying the app out.

const PHOTO_CACHE = "daily-us-photos";

export function createBackend() {
  const cfg = window.DAILY_US_CONFIG || {};
  const forceDemo = new URLSearchParams(location.search).has("demo");
  if (!forceDemo && cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase) {
    return new SupabaseBackend(cfg.supabaseUrl, cfg.supabaseAnonKey);
  }
  return new DemoBackend();
}

// Photo files never change (a retake gets a new path), so cache them forever by path.
const memBlobs = new Map(); // fallback when the Cache API isn't available

async function cachedBlob(path, fetchBlob) {
  if (memBlobs.has(path)) return memBlobs.get(path);
  const key = new Request(`/__photo__/${path}`);
  let cache = null;
  try {
    cache = await caches.open(PHOTO_CACHE);
    const hit = await cache.match(key);
    if (hit) { const b = await hit.blob(); memBlobs.set(path, b); return b; }
  } catch { /* Cache API unavailable (e.g. private mode) */ }
  const blob = await fetchBlob();
  memBlobs.set(path, blob);
  if (cache) {
    try { await cache.put(key, new Response(blob, { headers: { "Content-Type": "image/jpeg" } })); } catch {}
  }
  return blob;
}

async function forgetBlob(path) {
  memBlobs.delete(path);
  try { (await caches.open(PHOTO_CACHE)).delete(new Request(`/__photo__/${path}`)); } catch {}
}

class SupabaseBackend {
  constructor(url, key) {
    this.mode = "supabase";
    this.sb = window.supabase.createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    this.channel = null;
  }

  async getUserId() {
    const { data } = await this.sb.auth.getSession();
    return data.session?.user?.id ?? null;
  }

  async getEmail() {
    const { data } = await this.sb.auth.getSession();
    return data.session?.user?.email ?? "";
  }

  onAuthChange(cb) {
    this.sb.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") cb(event);
    });
  }

  async signUp(email, password, name) {
    const { data, error } = await this.sb.auth.signUp({
      email, password, options: { data: { display_name: name } },
    });
    if (error) throw error;
    return { needsConfirmation: !data.session };
  }

  async signIn(email, password) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }

  async signOut() {
    this.unsubscribe();
    await this.sb.auth.signOut();
  }

  async listMembers() {
    const { data, error } = await this.sb.from("members")
      .select("user_id, display_name, notify_partner, remind_hour, tz").order("joined_at");
    if (error) throw error;
    return data;
  }

  async updateName(name) {
    const userId = await this.getUserId();
    const { error } = await this.sb.from("members").update({ display_name: name }).eq("user_id", userId);
    if (error) throw error;
  }

  async updatePrefs(prefs) {
    const userId = await this.getUserId();
    const { error } = await this.sb.from("members").update(prefs).eq("user_id", userId);
    if (error) throw error;
  }

  async savePushSubscription(subscription) {
    const { endpoint, keys } = subscription.toJSON();
    const { error } = await this.sb.from("push_subscriptions").upsert(
      { endpoint, p256dh: keys.p256dh, auth: keys.auth, user_id: await this.getUserId() },
      { onConflict: "endpoint" });
    if (error) throw error;
  }

  async removePushSubscription(endpoint) {
    await this.sb.from("push_subscriptions").delete().eq("endpoint", endpoint);
  }

  async getVapidKey() {
    const { data, error } = await this.sb.functions.invoke("daily-us-push", { body: { type: "vapid" } });
    if (error) throw error;
    return data.publicKey;
  }

  async sendTestPush() {
    const { data, error } = await this.sb.functions.invoke("daily-us-push", { body: { type: "test" } });
    if (error) throw error;
    return data;
  }

  async listPhotos() {
    const { data, error } = await this.sb.from("photos")
      .select("*")
      .order("day", { ascending: false });
    if (error) throw error;
    return data;
  }

  /** Voice notes need the audio_path column (supabase/voice.sql). */
  async voiceSupported() {
    const { error } = await this.sb.from("photos").select("audio_path").limit(1);
    return !error;
  }

  async uploadAudio(userId, day, audio) {
    if (!audio) return null;
    const path = `${userId}/${day}-voice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${audio.ext}`;
    const up = await this.sb.storage.from("photos").upload(path, audio.blob, { contentType: audio.type, upsert: false });
    if (up.error) throw up.error;
    await cachedBlob(path, async () => audio.blob);
    return path;
  }

  async removeFiles(paths) {
    paths = paths.filter(Boolean);
    if (!paths.length) return;
    await this.sb.storage.from("photos").remove(paths);
    paths.forEach(forgetBlob);
  }

  async uploadPhoto({ day, caption, blob, previous, audio }) {
    const userId = await this.getUserId();
    const path = `${userId}/${day}-${Date.now()}.jpg`;
    const up = await this.sb.storage.from("photos").upload(path, blob, { contentType: "image/jpeg", upsert: false });
    if (up.error) throw up.error;
    await cachedBlob(path, async () => blob);
    let audio_path = null;
    try { audio_path = await this.uploadAudio(userId, day, audio); }
    catch (e) { await this.removeFiles([path]); throw e; }

    const row = { user_id: userId, day, caption, path, created_at: new Date().toISOString() };
    if (audio_path || previous?.audio_path) row.audio_path = audio_path;
    const { data, error } = await this.sb.from("photos")
      .upsert(row, { onConflict: "user_id,day" })
      .select().single();
    if (error) {
      await this.removeFiles([path, audio_path]);
      throw error;
    }
    if (previous && previous.path !== path) await this.removeFiles([previous.path, previous.audio_path]);
    return data;
  }

  /** Returns null if the extras table hasn't been set up yet. */
  async listExtras() {
    const { data, error } = await this.sb.from("extras")
      .select("*").order("created_at");
    if (error) {
      if (error.code === "PGRST205" || error.code === "42P01") return null;
      throw error;
    }
    return data;
  }

  async uploadExtra({ day, blob, caption = "", audio }) {
    const userId = await this.getUserId();
    const path = `${userId}/${day}-extra-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    const up = await this.sb.storage.from("photos").upload(path, blob, { contentType: "image/jpeg", upsert: false });
    if (up.error) throw up.error;
    await cachedBlob(path, async () => blob);
    let audio_path = null;
    try { audio_path = await this.uploadAudio(userId, day, audio); }
    catch (e) { await this.removeFiles([path]); throw e; }
    const row = { user_id: userId, day, caption, path };
    if (audio_path) row.audio_path = audio_path;
    const { data, error } = await this.sb.from("extras").insert(row).select().single();
    if (error) {
      await this.removeFiles([path, audio_path]);
      throw error;
    }
    return data;
  }

  async deleteExtra(extra) {
    const { error } = await this.sb.from("extras").delete().eq("id", extra.id);
    if (error) throw error;
    await this.removeFiles([extra.path, extra.audio_path]);
  }

  async deletePhoto(photo) {
    const { error } = await this.sb.from("photos").delete().eq("id", photo.id);
    if (error) throw error;
    await this.removeFiles([photo.path, photo.audio_path]);
  }

  async loadImage(path) {
    return cachedBlob(path, async () => {
      const { data, error } = await this.sb.storage.from("photos").download(path);
      if (error) throw error;
      return data;
    });
  }

  subscribe(onChange) {
    this.unsubscribe();
    this.channel = this.sb.channel("photos-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "photos" }, () => onChange())
      .on("postgres_changes", { event: "*", schema: "public", table: "extras" }, () => onChange())
      .subscribe();
  }

  unsubscribe() {
    if (this.channel) { this.sb.removeChannel(this.channel); this.channel = null; }
  }
}

// ---------------------------------------------------------------------------
// Demo mode

const DEMO_KEY = "daily-us-demo";
const ME = "demo-me", PARTNER = "demo-partner";

class DemoBackend {
  constructor() {
    this.mode = "demo";
    this.db = JSON.parse(localStorage.getItem(DEMO_KEY) || "null");
    this.authCb = null;
  }

  save() { localStorage.setItem(DEMO_KEY, JSON.stringify(this.db)); }

  async ensureSeeded() {
    if (this.db) return;
    this.db = {
      signedIn: false,
      email: "",
      members: [
        { user_id: ME, display_name: "You", notify_partner: true, remind_hour: null, tz: "UTC" },
        { user_id: PARTNER, display_name: "Sam", notify_partner: true, remind_hour: null, tz: "UTC" },
      ],
      photos: [],
      extras: [],
    };
    // A few past days, plus your partner's photo for today.
    const scenes = [
      ["☕️", "#f6c38b", "#c96b3c", "Morning coffee"],
      ["🌇", "#ff9a8b", "#6a4c93", "Walk home"],
      ["🍜", "#ffd6a5", "#e76f51", "Ramen night"],
      ["🌿", "#b7e4c7", "#2d6a4f", "Lunch in the park"],
      ["🐶", "#cdb4db", "#5e548e", "Met a very good boy"],
      ["📚", "#a2d2ff", "#1d3557", ""],
      ["🌧️", "#bde0fe", "#457b9d", "Rainy day"],
    ];
    const today = new Date();
    for (let i = 0; i <= 12; i++) {
      const d = new Date(today); d.setDate(d.getDate() - i);
      const day = dayKey(d);
      const who = i === 0 ? [PARTNER] : i === 4 ? [ME] : i === 9 ? [] : [ME, PARTNER];
      for (const uid of who) {
        const s = scenes[(i * 2 + (uid === ME ? 0 : 1)) % scenes.length];
        const path = `${uid}/${day}-seed.jpg`;
        const blob = await sceneImage(s[0], s[1], s[2]);
        await cachedBlob(path, async () => blob);
        const t = new Date(d); t.setHours(uid === ME ? 9 : 18, 12 + i, 0, 0);
        this.db.photos.push({ id: crypto.randomUUID(), user_id: uid, day, caption: s[3], path, created_at: t.toISOString() });
        // A few extra photos on some days
        if ((i === 1 && uid === PARTNER) || (i === 2 && uid === ME) || (i === 6)) {
          for (let k = 0; k < (i === 1 ? 3 : 1); k++) {
            const e = scenes[(i + k + 3) % scenes.length];
            const epath = `${uid}/${day}-extra-seed-${k}.jpg`;
            await cachedBlob(epath, async () => sceneImage(e[0], e[2], e[1]));
            const et = new Date(t); et.setMinutes(et.getMinutes() + 20 * (k + 1));
            this.db.extras.push({ id: crypto.randomUUID(), user_id: uid, day, caption: "", path: epath, created_at: et.toISOString() });
          }
        }
      }
    }
    this.save();
  }

  async getUserId() { await this.ensureSeeded(); return this.db.signedIn ? ME : null; }
  async getEmail() { return this.db?.email || "demo@example.com"; }
  onAuthChange(cb) { this.authCb = cb; }

  async signUp(email, password, name) {
    await this.ensureSeeded();
    Object.assign(this.db, { signedIn: true, email });
    this.db.members[0].display_name = name || "You";
    this.save(); this.authCb?.("SIGNED_IN");
    return { needsConfirmation: false };
  }
  async signIn(email) {
    await this.ensureSeeded();
    Object.assign(this.db, { signedIn: true, email });
    this.save(); this.authCb?.("SIGNED_IN");
  }
  async signOut() { this.db.signedIn = false; this.save(); this.authCb?.("SIGNED_OUT"); }

  async listMembers() { return structuredClone(this.db.members); }
  async updateName(name) { this.db.members[0].display_name = name; this.save(); }
  async updatePrefs(prefs) { Object.assign(this.db.members[0], prefs); this.save(); }
  async savePushSubscription() {}
  async removePushSubscription() {}
  async sendTestPush() {
    const reg = await navigator.serviceWorker?.ready;
    await reg?.showNotification("Notifications are on 🔔", { body: "Demo mode: this one came from your own phone.", icon: "icon-192.png" });
    return { sent: reg ? 1 : 0, devices: 1 };
  }
  async listPhotos() {
    return structuredClone(this.db.photos).sort((a, b) => b.day.localeCompare(a.day));
  }

  async voiceSupported() { return true; }

  async demoAudio(day, audio) {
    if (!audio) return null;
    const path = `${ME}/${day}-voice-${Date.now()}.${audio.ext}`;
    await cachedBlob(path, async () => audio.blob);
    return path;
  }

  async uploadPhoto({ day, caption, blob, previous, audio }) {
    const path = `${ME}/${day}-${Date.now()}.jpg`;
    await cachedBlob(path, async () => blob);
    const audio_path = await this.demoAudio(day, audio);
    this.db.photos = this.db.photos.filter((p) => !(p.user_id === ME && p.day === day));
    const photo = { id: crypto.randomUUID(), user_id: ME, day, caption, path, audio_path, created_at: new Date().toISOString() };
    this.db.photos.push(photo);
    this.save();
    if (previous) forgetBlob(previous.path);
    return photo;
  }

  async listExtras() {
    this.db.extras ||= [];
    return structuredClone(this.db.extras).sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  async uploadExtra({ day, blob, caption = "", audio }) {
    const path = `${ME}/${day}-extra-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    await cachedBlob(path, async () => blob);
    const audio_path = await this.demoAudio(day, audio);
    const extra = { id: crypto.randomUUID(), user_id: ME, day, caption, path, audio_path, created_at: new Date().toISOString() };
    (this.db.extras ||= []).push(extra);
    this.save();
    return extra;
  }

  async deleteExtra(extra) {
    this.db.extras = (this.db.extras || []).filter((e) => e.id !== extra.id);
    this.save(); forgetBlob(extra.path);
  }

  async deletePhoto(photo) {
    this.db.photos = this.db.photos.filter((p) => p.id !== photo.id);
    this.save(); forgetBlob(photo.path);
  }

  async loadImage(path) {
    return cachedBlob(path, async () => sceneImage("🖼️", "#eee", "#999"));
  }

  subscribe() {}
  unsubscribe() {}

  async resetDemo() { localStorage.removeItem(DEMO_KEY); try { await caches.delete(PHOTO_CACHE); } catch {} }
}

export function dayKey(date = new Date()) {
  const y = date.getFullYear(), m = String(date.getMonth() + 1).padStart(2, "0"), d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function sceneImage(emoji, c1, c2) {
  const canvas = document.createElement("canvas");
  canvas.width = 600; canvas.height = 800;
  const g = canvas.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 600, 800);
  grad.addColorStop(0, c1); grad.addColorStop(1, c2);
  g.fillStyle = grad; g.fillRect(0, 0, 600, 800);
  g.font = "220px serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(emoji, 300, 400);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
}
