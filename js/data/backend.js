// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Data layer. Two implementations with the same interface:
//  - SupabaseBackend: the real thing, shared between your two phones.
//  - DemoBackend: everything in this browser, with a pretend partner, for trying the app out.

const PHOTO_CACHE = "daily-us-photos";

// ---------- dropped connections ----------
// Safari says "Load failed", Chrome "Failed to fetch", Firefox "NetworkError…".
export const isNetworkError = (e) =>
  /load failed|failed to fetch|networkerror|network connection was lost|internet connection appears to be offline/i.test(e?.message || String(e || ""));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Tables whose new rows can be given their id by the app, so a retried send can't be saved twice.
const RETRY_TABLES = new Set(["messages", "notes", "reactions", "countdowns", "trips"]);
/** Run a Supabase request that's safe to repeat (an update or delete), trying again if the connection dropped. */
async function retryNetwork(run, tries = 3) {
  for (let attempt = 0; ; attempt++) {
    const res = await run();
    if (!res.error || !isNetworkError(res.error) || attempt >= tries - 1) return res;
    await wait(700 * (attempt + 1));
  }
}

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

/** Forget every photo, video and voice note kept on this phone (used when signing out). */
export async function clearLocalMedia() {
  memBlobs.clear();
  try { await caches.delete(PHOTO_CACHE); } catch {}
}

// What a stored file is, from its name: voice notes and clips must not come back labelled as pictures,
// or iPhone won't play them (files kept before version 109 were all saved as image/jpeg).
const MEDIA_TYPES = { m4a: "audio/mp4", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", ogg: "audio/ogg", mp3: "audio/mpeg", aac: "audio/aac", wav: "audio/wav" };
function typeFor(path) {
  const ext = (path.split(".").pop() || "").toLowerCase();
  if (/-voice-/.test(path)) return { mp4: "audio/mp4", webm: "audio/webm" }[ext] || MEDIA_TYPES[ext] || "audio/mp4";
  return MEDIA_TYPES[ext] || "image/jpeg";
}
const typed = (path, blob) => (blob && blob.type !== typeFor(path) && (!blob.type || blob.type === "image/jpeg") ? new Blob([blob], { type: typeFor(path) }) : blob);
const keepResponse = (path, blob) => new Response(blob, { headers: { "Content-Type": blob.type || typeFor(path) } });

async function cachedBlob(path, fetchBlob) {
  if (memBlobs.has(path)) return memBlobs.get(path);
  const key = new Request(`/__photo__/${path}`);
  let cache = null;
  try {
    cache = await caches.open(PHOTO_CACHE);
    const hit = await cache.match(key);
    if (hit) { const b = typed(path, await hit.blob()); memBlobs.set(path, b); return b; }
  } catch { /* Cache API unavailable (e.g. private mode) */ }
  const blob = typed(path, await fetchBlob());
  memBlobs.set(path, blob);
  if (cache) {
    try { await cache.put(key, keepResponse(path, blob)); } catch {}
  }
  return blob;
}

/** The phone's copy of a file, if it has one (without keeping anything new). */
async function peekBlob(path) {
  if (memBlobs.has(path)) return memBlobs.get(path);
  try {
    const hit = await (await caches.open(PHOTO_CACHE)).match(new Request(`/__photo__/${path}`));
    if (hit) return typed(path, await hit.blob());
  } catch {}
  return null;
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

  /** Each of your reaction styles (supabase/done/reacts-look.sql): { user_id: "pink" | "satin" | "plain" | null }. Null until that's set up. */
  async listReactLooks() {
    const { data, error } = await this.sb.from("members").select("user_id, reacts_look");
    if (error) {
      if (["PGRST204", "42703"].includes(error.code)) return null;
      throw error;
    }
    return Object.fromEntries(data.map((m) => [m.user_id, m.reacts_look]));
  }

  async setReactLook(style) {
    const userId = await this.getUserId();
    const { error } = await this.sb.from("members").update({ reacts_look: style }).eq("user_id", userId);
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

  /** Voice notes need the audio_path column (supabase/done/voice.sql). */
  async voiceSupported() {
    const { error } = await this.sb.from("photos").select("audio_path").limit(1);
    return !error;
  }

  /** Re-editable decorations need original_path + edit columns (supabase/done/edit.sql). */
  async editSupported() {
    const { error } = await this.sb.from("photos").select("original_path, edit").limit(1);
    return !error;
  }

  /**
   * Uploads a file, trying again if the connection drops (phones often lose it just after coming back
   * to the app). Each file has a new name, so if a retry finds it already there, the first try got through.
   */
  async putFile(path, blob, contentType, { keep = true } = {}) {
    for (let attempt = 0; ; attempt++) {
      let error;
      try { ({ error } = await this.sb.storage.from("photos").upload(path, blob, { contentType, upsert: false })); }
      catch (e) { error = e; }
      if (!error) break;
      if (attempt > 0 && /already exists|duplicate/i.test(error.message || "")) break;
      if (!isNetworkError(error) || attempt >= 2) throw error;
      await wait(1000 * (attempt + 1));
    }
    if (keep) await cachedBlob(path, async () => blob);
    return path;
  }

  async uploadJpeg(userId, day, blob, tag) {
    return this.putFile(`${userId}/${day}-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`, blob, "image/jpeg");
  }

  /**
   * Changes a photo you already shared. changes:
   *   blob      new picture (omit to keep)        caption  new caption (omit to keep)
   *   edit      decorations to remember (null = none)
   *   audio     undefined keep · null remove · { blob, type, ext } replace
   *   keepOriginal  true if the original should be remembered for re-editing
   */
  async updateItem(kind, item, changes) {
    const table = kind === "main" ? "photos" : "extras";
    const userId = await this.getUserId();
    const added = [];
    const patch = {};
    try {
      if (changes.caption !== undefined) patch.caption = changes.caption;
      if (changes.mood !== undefined) patch.mood = changes.mood;
      if (changes.place !== undefined) patch.place = changes.place;
      if (changes.edit !== undefined && !changes.blob) patch.edit = changes.edit; // e.g. a clip's music
      if (changes.blob) {
        patch.path = await this.uploadJpeg(userId, item.day, changes.blob, kind === "main" ? "photo" : "extra");
        added.push(patch.path);
        if (changes.keepOriginal) {
          patch.original_path = Array.isArray(changes.edit?.layers) ? (item.original_path || item.path) : null; // a tune alone needs no original
          patch.edit = changes.edit || null;
        }
      }
      if (changes.audio !== undefined) {
        patch.audio_path = changes.audio ? await this.uploadAudio(userId, item.day, changes.audio) : null;
        if (patch.audio_path) added.push(patch.audio_path);
      }
      if (!Object.keys(patch).length) return item;
      const { data, error } = await this.sb.from(table).update(patch).eq("id", item.id).select().single();
      if (error) throw error;
      // tidy up files that are no longer used
      const keep = new Set([data.path, data.original_path, data.audio_path]);
      await this.removeFiles([item.path, item.original_path, item.audio_path].filter((p) => p && !keep.has(p))).catch(() => {});
      return data;
    } catch (e) {
      await this.removeFiles(added).catch(() => {});
      throw e;
    }
  }

  async uploadAudio(userId, day, audio) {
    if (!audio) return null;
    return this.putFile(`${userId}/${day}-voice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${audio.ext}`, audio.blob, audio.type);
  }

  async removeFiles(paths) {
    paths = paths.filter(Boolean);
    if (!paths.length) return;
    await this.sb.storage.from("photos").remove(paths);
    paths.forEach(forgetBlob);
  }

  async uploadPhoto({ day, caption, blob, previous, audio, original, edit, mood, place, keepPrevious }) {
    const userId = await this.getUserId();
    const path = await this.putFile(`${userId}/${day}-${Date.now()}.jpg`, blob, "image/jpeg");
    let audio_path = null;
    try { audio_path = await this.uploadAudio(userId, day, audio); }
    catch (e) { await this.removeFiles([path]); throw e; }

    const row = { user_id: userId, day, caption, path, created_at: new Date().toISOString() };
    if (audio_path || previous?.audio_path) row.audio_path = audio_path;
    if (mood !== undefined) row.mood = mood;
    if (place !== undefined) row.place = place;
    if (original && edit) {
      try { row.original_path = await this.uploadJpeg(userId, day, original, "original"); row.edit = edit; }
      catch (e) { await this.removeFiles([path, audio_path]); throw e; }
    } else if (edit) { row.edit = edit; if (previous?.original_path) row.original_path = null; } // e.g. just a tune
    else if (previous?.original_path || previous?.edit) { row.original_path = null; row.edit = null; }
    const { data, error } = await this.sb.from("photos")
      .upsert(row, { onConflict: "user_id,day" })
      .select().single();
    if (error) {
      await this.removeFiles([path, audio_path, row.original_path]);
      throw error;
    }
    if (previous && previous.path !== path) {
      // A changed main photo moves down into the extras instead of being thrown away.
      if (keepPrevious && await this.movePreviousToExtras(previous)) return data;
      await this.removeFiles([previous.path, previous.audio_path, previous.original_path]);
    }
    return data;
  }

  /** Saves the old main photo of a day as an extra photo. True if it worked. */
  async movePreviousToExtras(previous) {
    const row = { user_id: previous.user_id, day: previous.day, caption: previous.caption || "", path: previous.path, created_at: previous.created_at };
    if (previous.audio_path) row.audio_path = previous.audio_path;
    if (previous.original_path && previous.edit) { row.original_path = previous.original_path; row.edit = previous.edit; }
    else if (previous.edit) row.edit = previous.edit; // e.g. just a tune, or blurred
    if (previous.place) row.place = previous.place;
    let { error } = await this.sb.from("extras").insert(row);
    if (error && ["PGRST204", "42703"].includes(error.code)) {
      // an older database without some of the newer columns: keep the photo itself at least
      const basic = { user_id: row.user_id, day: row.day, caption: row.caption, path: row.path, created_at: row.created_at };
      ({ error } = await this.sb.from("extras").insert(basic));
      if (!error) await this.removeFiles([previous.audio_path, previous.original_path]);
    }
    return !error;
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

  async uploadExtra({ day, blob, caption = "", audio, original, edit, place }) {
    const userId = await this.getUserId();
    const path = await this.uploadJpeg(userId, day, blob, "extra");
    let audio_path = null;
    try { audio_path = await this.uploadAudio(userId, day, audio); }
    catch (e) { await this.removeFiles([path]); throw e; }
    const row = { user_id: userId, day, caption, path };
    if (audio_path) row.audio_path = audio_path;
    if (place) row.place = place;
    if (original && edit) {
      try { row.original_path = await this.uploadJpeg(userId, day, original, "original"); row.edit = edit; }
      catch (e) { await this.removeFiles([path, audio_path]); throw e; }
    } else if (edit) row.edit = edit; // e.g. blurred
    const { data, error } = await this.sb.from("extras").insert(row).select().single();
    if (error) {
      await this.removeFiles([path, audio_path, row.original_path]);
      throw error;
    }
    return data;
  }

  async deleteExtra(extra) {
    const { error } = await this.sb.from("extras").delete().eq("id", extra.id);
    if (error) throw error;
    await this.removeFiles([extra.path, extra.audio_path, extra.original_path, extra.video_path]);
  }

  async deletePhoto(photo) {
    const { error } = await this.sb.from("photos").delete().eq("id", photo.id);
    if (error) throw error;
    await this.removeFiles([photo.path, photo.audio_path, photo.original_path]);
  }

  async loadImage(path) {
    return cachedBlob(path, async () => {
      const { data, error } = await this.sb.storage.from("photos").download(path);
      if (error) throw error;
      return data;
    });
  }

  /** Download again, ignoring (and replacing) the phone's copy, in case that copy is broken. */
  async reloadImage(path) {
    const { data, error } = await this.sb.storage.from("photos").download(path);
    if (error) throw error;
    const blob = typed(path, data);
    memBlobs.set(path, blob);
    try { await (await caches.open(PHOTO_CACHE)).put(new Request(`/__photo__/${path}`), keepResponse(path, blob)); } catch {}
    return blob;
  }

  /** For "Download all our photos": doesn't fill the phone's cache with every file. */
  async fetchFile(path) {
    const mine = await peekBlob(path);
    if (mine) return mine;
    const { data, error } = await this.sb.storage.from("photos").download(path);
    if (error) throw error;
    return data;
  }

  // ----- mods: reactions, notes, countdowns, trips, videos (supabase/done/mods.sql) -----

  async modsSupported() {
    const { error } = await this.sb.from("reactions").select("id").limit(1);
    return !error;
  }

  /** Each person's weather, shared with the other (supabase/done/weather.sql); null until that's set up. */
  async listWeather() {
    const { data, error } = await this.sb.from("members").select("user_id, weather");
    return error ? null : data;
  }

  /** Which cover art each of you gets (supabase/done/covers.sql); null until that's set up. */
  async listCovers() {
    const { data, error } = await this.sb.from("members").select("user_id, cover");
    return error ? null : data;
  }

  /** Sends the other person a notification asking for their weather. */
  async pingWeather() {
    const { data, error } = await this.sb.rpc("ping_weather");
    if (error) throw error;
    return data;
  }

  async saveWeather(weather) {
    const userId = await this.getUserId();
    const { error } = await this.sb.from("members").update({ weather }).eq("user_id", userId);
    if (error) throw error;
  }

  /** Favorites, reordering and "make main" need supabase/done/organize.sql. */
  async organizeSupported() {
    const [a, b] = await Promise.all([
      this.sb.from("notes").select("starred, position").limit(1),
      this.sb.from("extras").select("position").limit(1)]);
    return !a.error && !b.error;
  }

  async makeMain(extra) {
    const { error } = await this.sb.rpc("make_main", { extra_id: extra.id });
    if (error) throw error;
  }

  /** "What we did" notes need supabase/done/day-notes.sql. */
  async dayNotesSupported() {
    const { error } = await this.sb.from("day_notes").select("id").limit(1);
    return !error;
  }

  /** A time on countdowns needs supabase/done/countdown-time.sql. */
  async countdownTimeSupported() {
    const { error } = await this.sb.from("countdowns").select("at_time").limit(1);
    return !error;
  }

  /** Countdown surprises need supabase/done/countdown-secrets.sql. */
  async countdownSecretSupported() {
    const { error } = await this.sb.from("countdown_secrets").select("countdown_id").limit(1);
    return !error;
  }
  /** Surprises you can see: your own, and your partner's once their countdown's day has come. */
  async listSecrets() {
    const { data, error } = await this.sb.from("countdown_secrets").select("*");
    if (error) throw error;
    return data;
  }
  /** Who has hidden a surprise where (never what it says). */
  async surpriseOwners() {
    const { data, error } = await this.sb.rpc("countdown_surprises");
    if (error) throw error;
    return data || [];
  }
  /** Hide (or change) your surprise in a countdown; with neither body nor path, take it back. */
  async saveSecret(countdownId, body, path) {
    const userId = await this.getUserId();
    if (!body && !path) {
      const { error } = await this.sb.from("countdown_secrets").delete().eq("countdown_id", countdownId).eq("user_id", userId);
      if (error) throw error;
      return null;
    }
    const { data, error } = await this.sb.from("countdown_secrets").upsert({ countdown_id: countdownId, user_id: userId, body, path }, { onConflict: "countdown_id,user_id" }).select().single();
    if (error) throw error;
    return data;
  }
  async uploadSecretPhoto(blob) {
    return this.uploadJpeg(await this.getUserId(), new Date().toISOString().slice(0, 10), blob, "secret");
  }

  /** Shadow messages need supabase/done/shadow.sql. */
  async shadowSupported() {
    const { error } = await this.sb.from("notes").select("shadow").limit(1);
    return !error;
  }

  /** Write a day's shared note and its drawing (undefined: leave the drawing as it is). An empty note with no drawing clears it. */
  async saveDayNote(day, body, drawing) {
    body = body.trim();
    const keep = drawing === undefined ? (await this.sb.from("day_notes").select("drawing").eq("day", day).maybeSingle()).data?.drawing : drawing;
    if (!body && !keep) {
      const { error } = await this.sb.from("day_notes").delete().eq("day", day);
      if (error) throw error;
      return null;
    }
    const patch = drawing === undefined ? { body } : { body, drawing };
    const missing = (e) => (["PGRST204", "42703"].includes(e?.code) ? new Error("Drawings on this need a quick database update (supabase/done/day-note-drawing.sql)") : e);
    const upd = await this.sb.from("day_notes").update(patch).eq("day", day).select();
    if (upd.error) throw missing(upd.error);
    if (upd.data.length) return upd.data[0];
    const ins = await this.sb.from("day_notes").insert({ day, ...patch }).select().single();
    if (!ins.error) return ins.data;
    if (ins.error.code !== "23505") throw missing(ins.error);
    // The other person saved one at the same moment: write over it.
    const again = await this.sb.from("day_notes").update(patch).eq("day", day).select().single();
    if (again.error) throw missing(again.error);
    return again.data;
  }

  /** Vanishing chat needs supabase/done/chat.sql. */
  async chatSupported() {
    const { error } = await this.sb.from("messages").select("id").limit(1);
    return !error;
  }

  /** Blurring or unblurring each other's photos needs supabase/done/blur.sql. */
  async sharedBlurSupported() {
    const { data, error } = await this.sb.rpc("blur_shared_enabled");
    return !error && data === true;
  }

  /** Each other's puzzle locks: "both" (on and off, supabase/done/puzzle-lock.sql), "off" (only off, supabase/done/puzzle.sql) or false. */
  async puzzleSharedSupported() {
    const both = await this.sb.rpc("puzzle_lock_enabled");
    if (!both.error && both.data === true) return "both";
    const { data, error } = await this.sb.rpc("puzzle_shared_enabled");
    return !error && data === true ? "off" : false;
  }

  /** Put the puzzle lock on any photo, yours or your partner's, or take it off (only that setting changes). */
  async setPuzzleFor(kind, item, on, both = true) {
    const { data, error } = on || both
      ? await this.sb.rpc("set_puzzle", { item_kind: kind, item_id: item.id, puzzle: on })
      : await this.sb.rpc("puzzle_off", { item_kind: kind, item_id: item.id });
    if (error) throw error;
    return { ...item, edit: data ?? null };
  }

  /** Your settings kept on your account (supabase/done/prefs.sql): { key: value }. Null until that's set up. */
  async getPrefs() {
    const { data, error } = await this.sb.from("prefs").select("data").maybeSingle();
    if (error) {
      if (["PGRST205", "42P01"].includes(error.code)) return null;
      throw error;
    }
    return data?.data || {};
  }
  /** patch: only the settings that changed; null removes one. */
  async mergePrefs(patch) {
    const { error } = await this.sb.rpc("merge_prefs", { patch });
    if (error) throw error;
  }

  /** The days her period started (supabase/done/cycle.sql). Null until that's set up. */
  async listCycle() {
    const { data, error } = await this.sb.from("cycle_starts").select("user_id,day").order("day");
    if (error) {
      if (["PGRST205", "42P01"].includes(error.code)) return null;
      throw error;
    }
    return data;
  }
  async addCycleStart(day) {
    const { error } = await this.sb.from("cycle_starts").upsert({ user_id: await this.getUserId(), day }, { onConflict: "user_id,day", ignoreDuplicates: true });
    if (error) throw error;
  }
  async removeCycleStart(day) {
    const { error } = await this.sb.from("cycle_starts").delete().eq("user_id", await this.getUserId()).eq("day", day);
    if (error) throw error;
  }

  /** Open-when letters (supabase/done/letters.sql), with what they say where you may read it. Null until that's set up. */
  async listLetters() {
    const { data, error } = await this.sb.from("letters").select("id,from_user,to_user,label,opened_at,created_at").order("created_at");
    if (error) {
      if (["PGRST205", "42P01"].includes(error.code)) return null;
      throw error;
    }
    const { data: bodies, error: e2 } = await this.sb.rpc("letter_bodies");
    if (e2) throw e2;
    const said = new Map((bodies || []).map((b) => [b.id, b.body]));
    return data.map((l) => ({ ...l, body: said.get(l.id) ?? null }));
  }
  async writeLetter(row) {
    const { error } = await this.sb.from("letters").insert(row);
    if (error && error.code !== "23505") throw error; // 23505: the first try got there
  }
  async editLetter(id, patch) {
    const { error } = await this.sb.from("letters").update(patch).eq("id", id);
    if (error) throw error;
  }
  async deleteLetter(id) {
    const { error } = await this.sb.from("letters").delete().eq("id", id);
    if (error) throw error;
  }
  /** Games played in rounds (supabase/done/rounds.sql). Null until that's set up. */
  async listRounds() {
    const since = new Date(Date.now() - 120 * 864e5).toISOString(); // the last few months is plenty
    const [rounds, events, answers, answered] = await Promise.all([
      this.sb.from("game_rounds").select("id,kind,started_by,state,finished_at,created_at").gte("created_at", since).order("created_at"),
      this.sb.from("round_events").select("id,round_id,user_id,kind,data,created_at").gte("created_at", since).order("created_at"),
      this.sb.from("round_answers").select("id,round_id,user_id,answer,created_at").gte("created_at", since),
      this.sb.rpc("rounds_answered")]);
    const error = rounds.error || events.error || answers.error || answered.error;
    if (error) {
      if (["PGRST205", "42P01", "PGRST202", "42883"].includes(error.code)) return null;
      throw error;
    }
    return { rounds: rounds.data, events: events.data, answers: answers.data, answered: answered.data || [] };
  }
  async startRound(row) {
    const { error } = await this.sb.from("game_rounds").insert(row);
    if (error && error.code !== "23505") throw error;
  }
  async finishRound(id) {
    const { error } = await this.sb.from("game_rounds").update({ finished_at: new Date().toISOString() }).eq("id", id).is("finished_at", null);
    if (error) throw error;
  }
  async roundEvent(row) {
    const { error } = await this.sb.from("round_events").insert(row);
    if (error && error.code !== "23505") throw error;
  }
  async answerRound(row) {
    const { error } = await this.sb.from("round_answers").insert(row);
    if (error && error.code !== "23505") throw error;
  }
  async uploadGamePhoto(blob) {
    return this.uploadJpeg(await this.getUserId(), new Date().toISOString().slice(0, 10), blob, "hunt");
  }
  /** Daily games (supabase/done/games.sql): the answers you may see, and which of today's your partner has done. Null until set up. */
  async listGames(day) {
    const cols = "id,user_id,game,day,answer,guess,created_at";
    let [rows, waiting] = await Promise.all([
      this.sb.from("game_answers").select(`${cols},n`).order("day"),
      this.sb.rpc("games_waiting", { d: day })]);
    let five = true;
    if (rows.error?.code === "42703") { // no n column yet: one question a day for each daily game until the five-a-day update is run
      five = false;
      rows = await this.sb.from("game_answers").select(cols).order("day");
    }
    const error = rows.error || waiting.error;
    if (error) {
      if (["PGRST205", "42P01", "PGRST202", "42883"].includes(error.code)) return null;
      throw error;
    }
    return { answers: rows.data, waiting: waiting.data || [], five };
  }
  async answerGame(row) {
    const { error } = await this.sb.from("game_answers").insert(row);
    if (error && error.code !== "23505") throw error; // 23505: the first try got there
  }
  /** The pups (supabase/done/pups.sql): tagged photo ids and funny moments. Null until that's set up. */
  /** The problem log (supabase/errors.sql). Null until that's set up. */
  async logErrors(rows) {
    const { error } = await this.sb.from("app_errors").insert(rows);
    if (error) {
      if (["PGRST205", "42P01"].includes(error.code)) return null;
      if (error.code === "23505") return true; // already there
      throw error;
    }
    return true;
  }
  async listErrors() {
    const { data, error } = await this.sb.from("app_errors").select("id,user_id,at,version,kind,message,place,device").order("at", { ascending: false }).limit(100);
    if (error) {
      if (["PGRST205", "42P01"].includes(error.code)) return null;
      throw error;
    }
    return data;
  }
  async listPups() {
    const [tags, moments] = await Promise.all([
      this.sb.from("pup_tags").select("item_id,tagged_by,created_at"),
      this.sb.from("pup_moments").select("id,user_id,day,body,path,created_at").order("created_at")]);
    const error = tags.error || moments.error;
    if (error) {
      if (["PGRST205", "42P01"].includes(error.code)) return null;
      throw error;
    }
    return { tags: tags.data, moments: moments.data };
  }
  async tagPup(itemId) {
    const { error } = await this.sb.from("pup_tags").insert({ item_id: itemId });
    if (error && error.code !== "23505") throw error; // 23505: already tagged
  }
  async untagPup(itemId) {
    const { error } = await this.sb.from("pup_tags").delete().eq("item_id", itemId);
    if (error) throw error;
  }
  async uploadPupPhoto(day, blob) {
    return this.uploadJpeg(await this.getUserId(), day, blob, "pup");
  }
  async addPupMoment(row) {
    const { error } = await this.sb.from("pup_moments").insert(row);
    if (error && error.code !== "23505") throw error; // 23505: the first try got there
  }
  async deletePupMoment(id) {
    const { error } = await this.sb.from("pup_moments").delete().eq("id", id);
    if (error) throw error;
  }
  /** The shared bucket list (supabase/done/bucket.sql). Null until that's set up. */
  async listBucket() {
    const { data, error } = await this.sb.from("bucket_items").select("id,created_by,title,emoji,done_on,done_by,created_at").order("created_at");
    if (error) {
      if (["PGRST205", "42P01"].includes(error.code)) return null;
      throw error;
    }
    return data;
  }
  async addBucket(row) {
    const { error } = await this.sb.from("bucket_items").insert(row);
    if (error && error.code !== "23505") throw error; // 23505: the first try got there
  }
  async updateBucket(id, patch) {
    const { error } = await this.sb.from("bucket_items").update(patch).eq("id", id);
    if (error) throw error;
  }
  async deleteBucket(id) {
    const { error } = await this.sb.from("bucket_items").delete().eq("id", id);
    if (error) throw error;
  }
  /** Opens a letter written for you; returns what it says. */
  async openLetter(id) {
    const { data, error } = await this.sb.rpc("open_letter", { letter: id });
    if (error) throw error;
    return data;
  }

  /** What you've opened and solved, kept on your account (supabase/done/marks.sql). Null until that's set up. */
  async listMarks() {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.sb.from("marks").select("kind,item_id,at").range(from, from + 999);
      if (error) {
        if (["PGRST205", "42P01"].includes(error.code)) return null;
        throw error;
      }
      rows.push(...data);
      if (data.length < 1000) return rows;
    }
  }
  /** rows: [{ kind, item_id, at? }]. Ones already there are left as they are. */
  async addMarks(rows) {
    const userId = await this.getUserId();
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await this.sb.from("marks").upsert(rows.slice(i, i + 500).map((r) => ({ user_id: userId, ...r })), { onConflict: "user_id,kind,item_id", ignoreDuplicates: true });
      if (error) throw error;
    }
  }
  async removeMark(kind, itemId) {
    const { error } = await this.sb.from("marks").delete().eq("user_id", await this.getUserId()).eq("kind", kind).eq("item_id", itemId);
    if (error) throw error;
  }

  /** Blur or unblur any photo, yours or your partner's (only the blur setting changes). */
  async setBlurFor(kind, item, blur) {
    const { data, error } = await this.sb.rpc("set_blur", { item_kind: kind, item_id: item.id, blur });
    if (error) throw error;
    return { ...item, edit: data ?? null };
  }

  /** Reactions on love notes need supabase/done/note-reactions.sql. */
  async noteReactionsSupported() {
    const { data, error } = await this.sb.rpc("note_reactions_enabled");
    return !error && data === true;
  }

  /** Drawings in love notes need the notes.drawing column (supabase/done/drawings.sql). */
  async drawingsSupported() {
    const { error } = await this.sb.from("notes").select("drawing").limit(1);
    return !error;
  }

  /** Rows of a mods table, or [] if it hasn't been set up yet. */
  async list(table) {
    const { data, error } = await this.sb.from(table).select("*").order("created_at");
    if (error) {
      if (["PGRST205", "42P01", "PGRST204", "42703"].includes(error.code)) return [];
      throw error;
    }
    return data;
  }

  async insert(table, row) {
    // Phones often drop the connection while the app is in the background, so the first send after
    // coming back can fail with "Load failed". Try again by itself. The row gets its id here, so if
    // the first try did reach the server, the retry is spotted as a repeat instead of saving it twice.
    const withId = RETRY_TABLES.has(table) && !row.id && globalThis.crypto?.randomUUID ? { ...row, id: crypto.randomUUID() } : row;
    for (let attempt = 0; ; attempt++) {
      const { data, error } = await this.sb.from(table).insert(withId).select().single();
      if (!error) return data;
      if (attempt > 0 && error.code === "23505" && withId.id) { // the earlier try got through after all
        const again = await this.sb.from(table).select("*").eq("id", withId.id).single();
        if (!again.error) return again.data;
      }
      if (!withId.id || !isNetworkError(error) || attempt >= 2) throw error;
      await wait(700 * (attempt + 1));
    }
  }

  async update(table, id, patch) {
    const { data, error } = await retryNetwork(() => this.sb.from(table).update(patch).eq("id", id).select().single());
    if (error) throw error;
    return data;
  }

  async remove(table, row) {
    const { error } = await retryNetwork(() => this.sb.from(table).delete().eq("id", row.id));
    if (error) throw error;
    await this.removeFiles([row.audio_path, row.video_path]).catch(() => {});
  }

  async addReaction({ item, emoji = null, comment = null, audio = null, blur = false }) {
    const userId = await this.getUserId();
    const audio_path = await this.uploadAudio(userId, item.day, audio);
    try {
      return await this.insert("reactions", { user_id: userId, item_id: item.id, item_kind: item.kind, emoji, comment, audio_path, ...(blur ? { blur } : {}) }); // blur needs supabase/done/comment-blur.sql
    } catch (e) { await this.removeFiles([audio_path]); throw e; }
  }

  async uploadVideoExtra({ day, poster, video, place = null, edit = null }) {
    const userId = await this.getUserId();
    const path = await this.uploadJpeg(userId, day, poster, "clip");
    let video_path = null;
    try {
      video_path = await this.putFile(`${userId}/${day}-video-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${video.ext}`, video.blob, video.type, { keep: false });
      const row = { user_id: userId, day, caption: "", path, video_path };
      if (place) row.place = place;
      if (edit) row.edit = edit;
      return await this.insert("extras", row);
    } catch (e) { await this.removeFiles([path, video_path]); throw e; }
  }

  /** Removes the place from all of my photos and clips. */
  async clearMyPlaces() {
    const userId = await this.getUserId();
    for (const table of ["photos", "extras"]) {
      const { error } = await this.sb.from(table).update({ place: null }).eq("user_id", userId).not("place", "is", null);
      if (error) throw error;
    }
  }

  subscribe(onChange, extraTables = []) {
    this.unsubscribe();
    let ch = this.sb.channel("photos-feed");
    for (const table of ["photos", "extras", "reactions", "notes", "countdowns", "trips", ...extraTables]) {
      ch = ch.on("postgres_changes", { event: "*", schema: "public", table }, () => onChange());
    }
    this.channel = ch.subscribe();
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
        if (i === 0) t.setTime(Date.now() + 1000); // today's from your partner is always new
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
    // A photo from a month ago (for "On this day"), moods, places, a trip,
    // a love note and a reaction from Sam, and a countdown.
    const monthAgo = new Date(today); monthAgo.setMonth(monthAgo.getMonth() - 1);
    for (const uid of [ME, PARTNER]) {
      const path = `${uid}/${dayKey(monthAgo)}-seed.jpg`;
      await cachedBlob(path, async () => sceneImage(uid === ME ? "🎡" : "🍦", "#ffc8dd", "#8338ec"));
      this.db.photos.push({ id: crypto.randomUUID(), user_id: uid, day: dayKey(monthAgo), caption: "Fair day", path, created_at: monthAgo.toISOString() });
    }
    const moods = ["😊", "🥰", "😴", "🤩", "😌", "🥲"];
    const spots = [{ name: "Lisbon, Portugal" }, { name: "Sintra, Portugal" }, { name: "Porto, Portugal" }];
    this.db.photos.forEach((p, i) => {
      p.mood = i % 3 === 2 ? null : moods[i % moods.length];
      const ago = Math.round((today - new Date(p.day + "T12:00")) / 864e5);
      if (ago >= 2 && ago <= 5) p.place = spots[ago % spots.length];
    });
    const dAgo = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return dayKey(d); };
    const dIn = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return dayKey(d); };
    this.db.trips = [{ id: crypto.randomUUID(), created_by: ME, name: "Portugal", emoji: "🇵🇹", start_day: dAgo(5), end_day: dAgo(2), created_at: new Date().toISOString() }];
    this.db.countdowns = [{ id: crypto.randomUUID(), created_by: PARTNER, title: "See each other", emoji: "💕", day: dIn(12), created_at: new Date().toISOString() }];
    this.db.notes = [{ id: crypto.randomUUID(), from_user: PARTNER, to_user: ME, day: dayKey(today), body: "Can't wait to see you this weekend. Love you! 💌", opened_at: null, created_at: new Date().toISOString() }];
    const myYesterday = this.db.photos.find((p) => p.user_id === ME && p.day === dAgo(1));
    this.db.reactions = myYesterday ? [
      { id: crypto.randomUUID(), user_id: PARTNER, item_id: myYesterday.id, item_kind: "main", emoji: "😍", comment: null, audio_path: null, created_at: new Date().toISOString() },
      { id: crypto.randomUUID(), user_id: PARTNER, item_id: myYesterday.id, item_kind: "main", emoji: null, comment: "Love this one!", audio_path: null, created_at: new Date().toISOString() },
    ] : [];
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
  async listReactLooks() { return Object.fromEntries(this.db.members.map((m) => [m.user_id, m.reacts_look ?? null])); }
  async setReactLook(style) { this.db.members[0].reacts_look = style; this.save(); }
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
  async editSupported() { return true; }
  async modsSupported() { return true; }
  async drawingsSupported() { return true; }
  async noteReactionsSupported() { return true; }
  async sharedBlurSupported() { return true; }
  async puzzleSharedSupported() { return "both"; }
  async countdownSecretSupported() { return true; }
  async listSecrets() { return structuredClone(this.db.countdown_secrets || []); }
  async surpriseOwners() { return (this.db.countdown_secrets || []).map(({ countdown_id, user_id }) => ({ countdown_id, user_id })); }
  async saveSecret(countdownId, body, path) {
    const list = (this.db.countdown_secrets ||= []);
    const i = list.findIndex((s) => s.countdown_id === countdownId && s.user_id === ME);
    if (!body && !path) { if (i >= 0) list.splice(i, 1); this.save(); return null; }
    const row = { countdown_id: countdownId, user_id: ME, body, path, created_at: new Date().toISOString() };
    if (i >= 0) list[i] = row; else list.push(row);
    this.save();
    return structuredClone(row);
  }
  async uploadSecretPhoto(blob) {
    const path = `${ME}/secret-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    await cachedBlob(path, async () => blob);
    return path;
  }
  async listMarks() { return structuredClone(this.db.marks ||= []); }
  async listRounds() {
    const db = this.db;
    const rounds = db.game_rounds ||= [], events = db.round_events ||= [], answers = db.round_answers ||= [];
    const mine = (r) => answers.some((a) => a.round_id === r && a.user_id === ME);
    return { rounds: structuredClone(rounds), events: structuredClone(events),
      answers: structuredClone(answers.filter((a) => a.user_id === ME || mine(a.round_id))),
      answered: answers.map((a) => ({ round_id: a.round_id, user_id: a.user_id })) };
  }
  async startRound(row) { (this.db.game_rounds ||= []).push({ state: {}, ...row, started_by: ME, finished_at: null, created_at: new Date().toISOString() }); this.save(); }
  async finishRound(id) { const r = (this.db.game_rounds || []).find((x) => x.id === id); if (r && !r.finished_at) { r.finished_at = new Date().toISOString(); this.save(); } }
  async roundEvent(row) { (this.db.round_events ||= []).push({ data: {}, ...row, user_id: ME, created_at: new Date().toISOString() }); this.save(); }
  async answerRound(row) {
    const all = this.db.round_answers ||= [];
    if (!all.some((a) => a.round_id === row.round_id && a.user_id === ME)) all.push({ ...row, user_id: ME, created_at: new Date().toISOString() });
    this.save();
  }
  async uploadGamePhoto(blob) {
    const path = `${ME}/hunt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    await cachedBlob(path, async () => blob);
    return path;
  }
  async listGames(day) {
    const all = this.db.game_answers ||= [];
    const mine = (x) => all.some((y) => y.user_id === ME && y.game === x.game && y.day === x.day && (y.n || 0) === (x.n || 0));
    return { answers: structuredClone(all.filter((x) => x.user_id === ME || mine(x))),
      waiting: [...new Set(all.filter((x) => x.user_id !== ME && x.day === day && !mine(x)).map((x) => x.game))], five: true };
  }
  async answerGame(row) {
    const all = this.db.game_answers ||= [];
    if (!all.some((x) => x.user_id === ME && x.game === row.game && x.day === row.day && (x.n || 0) === (row.n || 0))) all.push({ guess: null, ...row, user_id: ME, created_at: new Date().toISOString() });
    this.save();
  }
  async logErrors(rows) {
    const all = this.db.app_errors ||= [];
    for (const r of rows) if (!all.some((x) => x.id === r.id)) all.push({ ...r, user_id: ME });
    this.save(); return true;
  }
  async listErrors() { return structuredClone(this.db.app_errors || []).sort((a, b) => b.at.localeCompare(a.at)); }
  async listPups() { return { tags: structuredClone(this.db.pup_tags ||= []), moments: structuredClone(this.db.pup_moments ||= []) }; }
  async tagPup(itemId) {
    if (!(this.db.pup_tags ||= []).some((t) => t.item_id === itemId)) this.db.pup_tags.push({ item_id: itemId, tagged_by: ME, created_at: new Date().toISOString() });
    this.save();
  }
  async untagPup(itemId) { this.db.pup_tags = (this.db.pup_tags || []).filter((t) => t.item_id !== itemId); this.save(); }
  async uploadPupPhoto(day, blob) {
    const path = `${ME}/${day}-pup-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    await cachedBlob(path, async () => blob);
    return path;
  }
  async addPupMoment(row) { (this.db.pup_moments ||= []).push({ ...row, user_id: ME, created_at: new Date().toISOString() }); this.save(); }
  async deletePupMoment(id) { this.db.pup_moments = (this.db.pup_moments || []).filter((x) => !(x.id === id && x.user_id === ME)); this.save(); }
  async listBucket() { return structuredClone(this.db.bucket ||= []); }
  async addBucket(row) { (this.db.bucket ||= []).push({ emoji: "✨", ...row, created_by: ME, done_on: null, done_by: null, created_at: new Date().toISOString() }); this.save(); }
  async updateBucket(id, patch) {
    const b = (this.db.bucket || []).find((x) => x.id === id);
    if (!b) return;
    if ("done_on" in patch) patch = { ...patch, done_by: patch.done_on ? (b.done_on ? b.done_by : ME) : null };
    Object.assign(b, patch); this.save();
  }
  async deleteBucket(id) { this.db.bucket = (this.db.bucket || []).filter((x) => x.id !== id); this.save(); }
  async listLetters() {
    return structuredClone(this.db.letters ||= []).map((l) => (l.from_user === ME || l.opened_at ? l : { ...l, body: null }));
  }
  async writeLetter(row) { (this.db.letters ||= []).push({ ...row, from_user: ME, opened_at: null, created_at: new Date().toISOString() }); this.save(); }
  async editLetter(id, patch) {
    const l = (this.db.letters || []).find((x) => x.id === id && x.from_user === ME && !x.opened_at);
    if (l) { Object.assign(l, patch); this.save(); }
  }
  async deleteLetter(id) { this.db.letters = (this.db.letters || []).filter((x) => !(x.id === id && x.from_user === ME)); this.save(); }
  async openLetter(id) {
    const l = (this.db.letters || []).find((x) => x.id === id && x.to_user === ME);
    if (!l) return null;
    l.opened_at ||= new Date().toISOString(); this.save();
    return l.body;
  }
  async listCycle() { return structuredClone(this.db.cycle_starts ||= []).sort((a, b) => a.day.localeCompare(b.day)); }
  async addCycleStart(day) {
    const list = (this.db.cycle_starts ||= []);
    if (list.some((r) => r.user_id !== ME)) throw new Error("Only one of you can log the cycle.");
    if (!list.some((r) => r.day === day)) list.push({ user_id: ME, day });
    this.save();
  }
  async removeCycleStart(day) { this.db.cycle_starts = (this.db.cycle_starts || []).filter((r) => !(r.user_id === ME && r.day === day)); this.save(); }
  // Kept apart from the rest, so sending settings never writes over the demo's photos and notes.
  async getPrefs() { try { return JSON.parse(localStorage.getItem(DEMO_KEY + "-prefs")) || {}; } catch { return {}; } }
  async mergePrefs(patch) { localStorage.setItem(DEMO_KEY + "-prefs", JSON.stringify({ ...(await this.getPrefs()), ...patch })); }
  async addMarks(rows) {
    const have = new Set((this.db.marks ||= []).map((m) => `${m.kind}/${m.item_id}`));
    for (const r of rows) if (!have.has(`${r.kind}/${r.item_id}`)) this.db.marks.push({ at: new Date().toISOString(), ...r });
    this.save();
  }
  async removeMark(kind, itemId) { this.db.marks = (this.db.marks || []).filter((m) => !(m.kind === kind && m.item_id === itemId)); this.save(); }
  async setPuzzleFor(kind, item, on) {
    const list = kind === "main" ? this.db.photos : (this.db.extras ||= []);
    const row = list.find((r) => r.id === item.id);
    if (!row) throw new Error("That photo is gone.");
    const e = { ...(row.edit || {}) }; if (on) e.puzzle = true; else delete e.puzzle;
    row.edit = Object.keys(e).length ? e : null;
    this.save();
    return structuredClone(row);
  }
  async setBlurFor(kind, item, blur) {
    const list = kind === "main" ? this.db.photos : (this.db.extras ||= []);
    const row = list.find((r) => r.id === item.id);
    if (!row) throw new Error("That photo is gone.");
    const e = { ...(row.edit || {}) }; delete e.snow;
    if (blur) e.blur = true; else delete e.blur;
    row.edit = Object.keys(e).length ? e : null;
    this.save();
    return structuredClone(row);
  }
  async chatSupported() { return true; }
  async dayNotesSupported() { return true; }
  async shadowSupported() { return true; }
  async countdownTimeSupported() { return true; }
  async saveDayNote(day, body, drawing) {
    body = body.trim();
    const list = (this.db.day_notes ||= []);
    const at = list.findIndex((n) => n.day === day);
    const keep = drawing === undefined ? list[at]?.drawing || null : drawing;
    if (!body && !keep) { if (at >= 0) list.splice(at, 1); this.save(); return null; }
    const now = new Date().toISOString();
    const row = at >= 0 ? Object.assign(list[at], { body, drawing: keep, updated_by: ME, updated_at: now })
      : { id: crypto.randomUUID(), day, body, drawing: keep, updated_by: ME, created_at: now, updated_at: now };
    if (at < 0) list.push(row);
    this.save();
    return structuredClone(row);
  }
  async organizeSupported() { return true; }
  async listCovers() { return [{ user_id: ME, cover: "key" }, { user_id: PARTNER, cover: "steam" }]; }
  async listWeather() {
    const at = new Date().toISOString();
    return [
      { user_id: ME, weather: { town: "Maple Grove, FL", temp: 74, sky: "Showers & T-storms", day: true, hi: 76, lo: 67, rain: 80, tz: "America/New_York", at } },
      { user_id: PARTNER, weather: { town: "Tampa, FL", temp: 81, sky: "Mostly Sunny", day: true, hi: 84, lo: 70, rain: 10, tz: "America/New_York", at } },
    ];
  }
  async saveWeather() {}
  async pingWeather() { return "sent"; }
  async makeMain(extra) {
    const e = (this.db.extras || []).find((x) => x.id === extra.id);
    const p = e && this.db.photos.find((x) => x.user_id === e.user_id && x.day === e.day);
    if (!e || !p || e.video_path) throw new Error("A video can't be the main photo.");
    for (const k of ["path", "caption", "audio_path", "original_path", "edit", "place"]) {
      const blank = k === "caption" ? "" : null;
      [p[k], e[k]] = [e[k] ?? blank, p[k] ?? blank];
    }
    for (const r of this.db.reactions || []) {
      if (r.item_id === p.id) { r.item_id = e.id; r.item_kind = "extra"; }
      else if (r.item_id === e.id) { r.item_id = p.id; r.item_kind = "main"; }
    }
    this.save();
  }

  async list(table) { return structuredClone(this.db[table] || []); }
  async insert(table, row) {
    const full = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row };
    if (table === "countdowns" || table === "trips") full.created_by ||= ME;
    if (table === "notes") full.from_user ||= ME;
    if (table === "reactions") full.user_id ||= ME;
    (this.db[table] ||= []).push(full);
    this.save();
    return structuredClone(full);
  }
  async update(table, id, patch) {
    const row = (this.db[table] || []).find((r) => r.id === id);
    if (!row) throw new Error("Not found");
    Object.assign(row, patch); this.save();
    return structuredClone(row);
  }
  async remove(table, row) {
    this.db[table] = (this.db[table] || []).filter((r) => r.id !== row.id);
    if (table === "extras") forgetBlob(row.path);
    this.save();
  }
  async addReaction({ item, emoji = null, comment = null, audio = null, blur = false }) {
    const audio_path = await this.demoAudio(item.day, audio);
    return this.insert("reactions", { user_id: ME, item_id: item.id, item_kind: item.kind, emoji, comment, audio_path, ...(blur ? { blur } : {}) });
  }
  async uploadVideoExtra({ day, poster, video, place = null, edit = null }) {
    const path = `${ME}/${day}-clip-${Date.now()}.jpg`;
    const video_path = `${ME}/${day}-video-${Date.now()}.${video.ext}`;
    await cachedBlob(path, async () => poster);
    await cachedBlob(video_path, async () => video.blob);
    const extra = { id: crypto.randomUUID(), user_id: ME, day, caption: "", path, video_path, place, edit, created_at: new Date().toISOString() };
    (this.db.extras ||= []).push(extra); this.save();
    return structuredClone(extra);
  }

  async clearMyPlaces() {
    for (const r of [...this.db.photos, ...(this.db.extras || [])]) if (r.user_id === ME) r.place = null;
    this.save();
  }

  async updateItem(kind, item, changes) {
    const list = kind === "main" ? this.db.photos : (this.db.extras ||= []);
    const row = list.find((r) => r.id === item.id);
    if (!row) throw new Error("That photo is gone.");
    if (changes.caption !== undefined) row.caption = changes.caption;
    if (changes.mood !== undefined) row.mood = changes.mood;
    if (changes.place !== undefined) row.place = changes.place;
    if (changes.edit !== undefined && !changes.blob) row.edit = changes.edit;
    if (changes.blob) {
      const path = `${ME}/${item.day}-edit-${Date.now()}.jpg`;
      await cachedBlob(path, async () => changes.blob);
      if (changes.keepOriginal) { row.original_path = Array.isArray(changes.edit?.layers) ? (row.original_path || row.path) : null; row.edit = changes.edit || null; }
      row.path = path;
    }
    if (changes.audio !== undefined) row.audio_path = await this.demoAudio(item.day, changes.audio);
    this.save();
    return structuredClone(row);
  }

  async demoAudio(day, audio) {
    if (!audio) return null;
    const path = `${ME}/${day}-voice-${Date.now()}.${audio.ext}`;
    await cachedBlob(path, async () => audio.blob);
    return path;
  }

  async uploadPhoto({ day, caption, blob, previous, audio, original, edit, mood = null, place = null, keepPrevious }) {
    const path = `${ME}/${day}-${Date.now()}.jpg`;
    let original_path = null;
    if (original && edit) { original_path = `${ME}/${day}-original-${Date.now()}.jpg`; await cachedBlob(original_path, async () => original); }
    await cachedBlob(path, async () => blob);
    const audio_path = await this.demoAudio(day, audio);
    this.db.photos = this.db.photos.filter((p) => !(p.user_id === ME && p.day === day));
    const photo = { id: crypto.randomUUID(), user_id: ME, day, caption, path, audio_path, original_path, edit: edit || null, mood, place, created_at: new Date().toISOString() };
    this.db.photos.push(photo);
    if (previous && keepPrevious) {
      // the old main photo moves down into the extras
      (this.db.extras ||= []).push({ id: crypto.randomUUID(), user_id: ME, day, caption: previous.caption || "", path: previous.path,
        audio_path: previous.audio_path || null, original_path: previous.original_path || null, edit: previous.edit || null,
        place: previous.place || null, created_at: previous.created_at || new Date().toISOString() });
    } else if (previous) forgetBlob(previous.path);
    this.save();
    return photo;
  }

  async listExtras() {
    this.db.extras ||= [];
    return structuredClone(this.db.extras).sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  async uploadExtra({ day, blob, caption = "", audio, original, edit, place = null }) {
    const path = `${ME}/${day}-extra-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    let original_path = null;
    if (original && edit) { original_path = `${ME}/${day}-original-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`; await cachedBlob(original_path, async () => original); }
    await cachedBlob(path, async () => blob);
    const audio_path = await this.demoAudio(day, audio);
    const extra = { id: crypto.randomUUID(), user_id: ME, day, caption, path, audio_path, original_path, edit: original_path ? edit : (edit || null), place, created_at: new Date().toISOString() };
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
  async fetchFile(path) { return this.loadImage(path); }
  async reloadImage(path) { return this.loadImage(path); }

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
