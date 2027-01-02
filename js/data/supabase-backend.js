// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The real backend: Supabase, shared between your two phones.
import { PHOTO_CACHE, cachedBlob, forgetBlob, isNetworkError, keepResponse, logQuietly, memBlobs, peekBlob, typeFor, typed, wait } from "./shared.js";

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

export class SupabaseBackend {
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

  // ----- sign-in security: password and two-step sign-in (an authenticator app) -----
  async changePassword(password) {
    const { error } = await this.sb.auth.updateUser({ password });
    if (error) throw error;
  }
  /** True when this account has two-step sign-in on and this session hasn't given its code yet. */
  async needsCode() {
    const { data, error } = await this.sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw error;
    return data.nextLevel === "aal2" && data.currentLevel !== "aal2";
  }
  async twoStepOn() {
    const { data, error } = await this.sb.auth.mfa.listFactors();
    if (error) throw error;
    return (data.totp || []).some((f) => f.status === "verified");
  }
  /** Starts turning it on: a QR code and key for the authenticator app (half-finished earlier tries are cleared). */
  async startTwoStep() {
    const { data: list, error: e1 } = await this.sb.auth.mfa.listFactors();
    if (e1) throw e1;
    for (const f of (list.all || []).filter((x) => x.status !== "verified")) await this.sb.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await this.sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Daily Us" });
    if (error) throw error;
    return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
  }
  /** Checks a code: finishes turning it on (with factorId), or the second step of signing in. */
  async verifyCode(code, factorId = null) {
    if (!factorId) {
      const { data, error } = await this.sb.auth.mfa.listFactors();
      if (error) throw error;
      factorId = (data.totp || []).find((f) => f.status === "verified")?.id;
    }
    const { error } = await this.sb.auth.mfa.challengeAndVerify({ factorId, code });
    if (error) throw error;
  }
  async stopTwoStep() {
    const { data, error } = await this.sb.auth.mfa.listFactors();
    if (error) throw error;
    for (const f of data.all || []) {
      const { error: e } = await this.sb.auth.mfa.unenroll({ factorId: f.id });
      if (e) throw e;
    }
  }

  /** With no service the library's sign-out keeps the sign-in on the phone (it returns an error and the next start signs
   *  straight back in), and with weak service it can hang. Then it signs out on this phone only (v359, offline audit 5). */
  async signOut() {
    this.unsubscribe();
    let error;
    try {
      ({ error } = await Promise.race([this.sb.auth.signOut(),
        new Promise((_, no) => { setTimeout(() => no(new Error("no answer in 8 s")), this.signOutAfter ?? 8000); })]));
    } catch (e) { error = e; }
    if (!error) return;
    logQuietly("sign out: no service, signed out on this phone only (the server forgets it when its sign-in runs out)")(error);
    try { await this.sb.auth.signOut({ scope: "local" }); } catch {} // checked just below
    if (this.keptSignIn()) {
      for (const k of this.keptSignIn()) localStorage.removeItem(k);
      location.reload(); // the library still holds it in memory: start clean, at Sign in
    }
  }
  /** The sign-in keys the library keeps on the phone, or null if there are none. */
  keptSignIn() {
    const keys = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^sb-.*-auth-token/.test(k)) keys.push(k); } } catch {} // no storage: nothing kept
    return keys.length ? keys : null;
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

  /** Each of your reaction styles (supabase/done/reacts-look.sql): { user_id: "pink" | "satin" | "plain" | null }. */
  async listReactLooks() {
    const { data, error } = await this.sb.from("members").select("user_id, reacts_look");
    if (error) throw error;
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

  /** The app's address, kept beside the browser ones: her Android app's Firebase one ("fcm"), or the iPhone app's
   *  Apple one ("apns", v360) with the phone's own key, which fetches the words (supabase/ios-app.sql). */
  async saveAppToken(token, kind = "fcm", key = undefined) {
    if (!/^(fcm|apns)$/.test(kind) || (kind === "apns" && !/^[0-9a-f]{64}$/.test(key || ""))) throw new Error(`push: not an app address (${kind})`);
    const { error } = await this.sb.from("push_subscriptions").upsert(
      { endpoint: `${kind}:${token}`, p256dh: kind, auth: kind === "apns" ? key : "fcm", user_id: await this.getUserId() }, { onConflict: "endpoint" });
    if (error) throw error;
  }

  /** Notifications waiting for the Android app (the words never go through Google: see her-app.sql). */
  /** A new version of the Android app, if one's been put in the private "app" storage: its signed note, or null. */
  /** One file from the private "app" folder, always fresh: storage lets phones keep a copy for an hour, which
   *  would hide a new version just uploaded. */
  async appFile(name) {
    const { data, error } = await this.sb.storage.from("app").createSignedUrl(name, 120);
    if (error || !data?.signedUrl) return null;
    const res = await fetch(data.signedUrl, { cache: "no-store" });
    return res.ok ? res.blob() : null;
  }

  async appUpdate() {
    const get = async (name) => { const b = await this.appFile(name); return b ? (await b.text()).trim() : null; };
    const [version, sig] = await Promise.all([get("version.json"), get("version.sig")]);
    return version && sig ? { version, sig } : null;
  }

  async appUpdateFile() {
    const data = await this.appFile("daily-us.apk");
    if (!data) throw new Error("the new app couldn't be downloaded");
    return data;
  }

  async listAppNotices() {
    const { data, error } = await this.sb.from("app_notices").select("id, title, body, tag, created_at").order("id").limit(10);
    if (error) throw error;
    return data;
  }

  async clearAppNotices(ids) {
    if (!ids.length) return;
    const { error } = await this.sb.from("app_notices").delete().in("id", ids);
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
    this.hasQuestion = data.some((r) => "question" in r); // checkin-covers-question.sql has been run: save the day's question too
    return data;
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
      // already there: every name is new (made with the time and a random part, here or on the phone for offline mode), so
      // it's this very file sent before (an earlier try, or a slow first send still landing after offline mode resent it)
      if (/already exists|duplicate/i.test(error.message || "")) break;
      if (!isNetworkError(error) || attempt >= 2) throw error;
      await wait(1000 * (attempt + 1));
    }
    if (keep) await cachedBlob(path, async () => blob);
    return path;
  }

  // path: made on the phone ahead of time when a save may be held offline and sent later (js/data/offline.js), so the
  // same name is used when it's sent and a second send is spotted as a repeat
  async uploadJpeg(userId, day, blob, tag, path = null) {
    return this.putFile(path || `${userId}/${day}-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`, blob, "image/jpeg");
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
      const pin = changes.pin || {};
      if (changes.blob) {
        patch.path = await this.uploadJpeg(userId, item.day, changes.blob, kind === "main" ? "photo" : "extra", pin.path);
        added.push(patch.path);
        if (changes.keepOriginal) {
          patch.original_path = Array.isArray(changes.edit?.layers) ? (item.original_path || item.path) : null; // a tune alone needs no original
          patch.edit = changes.edit || null;
        }
      }
      if (changes.audio !== undefined) {
        patch.audio_path = changes.audio ? await this.uploadAudio(userId, item.day, changes.audio, pin.audio) : null;
        if (patch.audio_path) added.push(patch.audio_path);
      }
      if (!Object.keys(patch).length) return item;
      const { data, error } = await this.sb.from(table).update(patch).eq("id", item.id).select().single();
      if (error) throw error;
      // tidy up files that are no longer used
      const keep = new Set([data.path, data.original_path, data.audio_path]);
      await this.removeFiles([item.path, item.original_path, item.audio_path].filter((p) => p && !keep.has(p))).catch(logQuietly("tidy up replaced files"));
      return data;
    } catch (e) {
      await this.removeFiles(added).catch(logQuietly("tidy up files after a failed change"));
      throw e;
    }
  }

  async uploadAudio(userId, day, audio, path = null) {
    if (!audio) return null;
    return this.putFile(path || `${userId}/${day}-voice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${audio.ext}`, audio.blob, audio.type);
  }

  /** Sends a save's files at the same time (v362: one after another made a photo with its original and voice note wait
   *  for each in turn). Gives their paths in order (null for one not needed); if any fails, the ones that got there are
   *  removed and its error is thrown. */
  async putTogether(sends) {
    const done = await Promise.allSettled(sends.map((send) => Promise.resolve().then(send)));
    const failed = done.find((d) => d.status === "rejected");
    if (failed) { await this.removeFiles(done.map((d) => (d.status === "fulfilled" ? d.value : null))); throw failed.reason; }
    return done.map((d) => d.value ?? null);
  }

  async removeFiles(paths) {
    paths = paths.filter(Boolean);
    if (!paths.length) return;
    // Storage hands back its error rather than throwing it. A file that stays behind only takes up room,
    // so it's logged, never shown, and whatever called this carries on.
    const { error } = (await this.sb.storage.from("photos").remove(paths)) || {};
    if (error) logQuietly("remove files")(error);
    paths.forEach(forgetBlob);
  }

  async uploadPhoto({ day, caption, blob, previous, audio, original, edit, mood, place, keepPrevious, question, pin = {} }) {
    const userId = await this.getUserId();
    const [path, audio_path, original_path] = await this.putTogether([
      () => this.putFile(pin.path || `${userId}/${day}-${Date.now()}.jpg`, blob, "image/jpeg"),
      () => this.uploadAudio(userId, day, audio, pin.audio),
      () => (original && edit ? this.uploadJpeg(userId, day, original, "original", pin.original) : null)]);

    const row = { user_id: userId, day, caption, path, created_at: pin.at || new Date().toISOString() };
    if (pin.id && !previous) row.id = pin.id; // a first photo made offline keeps the id it was given on the phone
    if (audio_path || previous?.audio_path) row.audio_path = audio_path;
    if (mood !== undefined) row.mood = mood;
    if (place !== undefined) row.place = place;
    if (question && this.hasQuestion) row.question = question;
    if (original_path) { row.original_path = original_path; row.edit = edit; }
    else if (edit) { row.edit = edit; if (previous?.original_path) row.original_path = null; } // e.g. just a tune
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
      if (keepPrevious && await this.movePreviousToExtras(previous, pin.moved)) return data;
      await this.removeFiles([previous.path, previous.audio_path, previous.original_path]);
    }
    return data;
  }

  /** Saves the old main photo of a day as an extra photo. True if it worked. */
  async movePreviousToExtras(previous, id = null) {
    const row = { ...(id ? { id } : {}), user_id: previous.user_id, day: previous.day, caption: previous.caption || "", path: previous.path, created_at: previous.created_at };
    if (previous.audio_path) row.audio_path = previous.audio_path;
    if (previous.original_path && previous.edit) { row.original_path = previous.original_path; row.edit = previous.edit; }
    else if (previous.edit) row.edit = previous.edit; // e.g. just a tune, or blurred
    if (previous.place) row.place = previous.place;
    const { error } = await this.sb.from("extras").insert(row);
    // moved already (offline mode resent today's photo with the same id): the old photo's files are in use, keep them
    return !error || (!!id && error.code === "23505");
  }

  async listExtras() {
    const { data, error } = await this.sb.from("extras")
      .select("*").order("created_at");
    if (error) throw error;
    return data;
  }

  async uploadExtra({ day, blob, caption = "", audio, original, edit, place, countdown = null, pin = {} }) {
    const userId = await this.getUserId();
    const [path, audio_path, original_path] = await this.putTogether([
      () => this.uploadJpeg(userId, day, blob, "extra", pin.path),
      () => this.uploadAudio(userId, day, audio, pin.audio),
      () => (original && edit ? this.uploadJpeg(userId, day, original, "original", pin.original) : null)]);
    const row = { user_id: userId, day, caption, path };
    if (pin.id) { row.id = pin.id; row.created_at = pin.at; } // made offline: its own id and time
    if (audio_path) row.audio_path = audio_path;
    if (place) row.place = place;
    if (countdown) row.countdown_id = countdown; // added through a countdown (supabase/countdown-photos.sql)
    if (original_path) { row.original_path = original_path; row.edit = edit; }
    else if (edit) row.edit = edit; // e.g. blurred
    const { data, error } = await this.sb.from("extras").insert(row).select().single();
    if (error && error.code === "23505" && pin.id) {
      // sent before (offline mode resends with the same id): it's there, using these very files, so nothing is removed
      const again = await this.sb.from("extras").select("*").eq("id", pin.id).single();
      if (!again.error) return again.data;
    }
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
    try { await (await caches.open(PHOTO_CACHE)).put(new Request(`/__photo__/${path}`), keepResponse(path, blob)); } catch {} // no room on the phone: it's fetched again next time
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


  /** Each person's weather, shared with the other (supabase/done/weather.sql). */
  async listWeather() {
    const { data, error } = await this.sb.from("members").select("user_id, weather");
    if (error) throw error;
    return data;
  }

  /** Which cover art each of you gets (supabase/done/covers.sql). */
  async listCovers() {
    const { data, error } = await this.sb.from("members").select("user_id, cover");
    if (error) throw error;
    return data;
  }

  /** The covers each of you picked for your hidden photos (covers-pick.sql): { user_id: ["key", "letter", …] }. */
  async listCoverPicks() {
    const { data, error } = await this.sb.from("members").select("user_id, covers");
    if (error) throw error;
    return Object.fromEntries(data.map((m) => [m.user_id, m.covers || []]));
  }

  async setCoverPicks(list) {
    const userId = await this.getUserId();
    const { error } = await this.sb.from("members").update({ covers: list }).eq("user_id", userId);
    if (error) throw error;
  }

  /** The covers each of you would rather not see on the other's photos (checkin-covers-question.sql). */
  async listCoversHidden() {
    const { data, error } = await this.sb.from("members").select("user_id, covers_hidden");
    if (error) throw error;
    return Object.fromEntries(data.map((m) => [m.user_id, m.covers_hidden || []]));
  }

  async setCoversHidden(list) {
    const userId = await this.getUserId();
    const { error } = await this.sb.from("members").update({ covers_hidden: list }).eq("user_id", userId);
    if (error) throw error;
  }

  /** The daily mood check-in, one per person per day (checkin-covers-question.sql). */
  /** The setting the two of you share (supabase/explicit.sql): { explicit, changed_by, changed_at }; throws until it's run. */
  async getCoupleSettings() {
    const { data, error } = await this.sb.from("couple_settings").select("explicit, changed_by, changed_at").maybeSingle();
    if (error) throw error;
    return data || { explicit: false, changed_by: null, changed_at: null };
  }
  async setExplicit(on) {
    const { error } = await this.sb.rpc("set_explicit", { turn_on: !!on });
    if (error) throw error;
  }
  async listMoods() {
    const { data, error } = await this.sb.from("moods").select("user_id, day, mood, updated_at").order("day", { ascending: false });
    if (error) throw error;
    return data;
  }

  /** Sets (or with no mood, clears) your mood for a day. Returns the row, or null once cleared. */
  async setMood(day, mood) {
    const userId = await this.getUserId();
    if (!mood) {
      const { error } = await this.sb.from("moods").delete().eq("user_id", userId).eq("day", day);
      if (error) throw error;
      return null;
    }
    const { data, error } = await this.sb.from("moods").upsert({ day, mood }, { onConflict: "user_id,day" }).select().single();
    if (error) throw error;
    return data;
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


  async makeMain(extra) {
    const { error } = await this.sb.rpc("make_main", { extra_id: extra.id });
    if (error) throw error;
  }



  /** Surprises you can see: your own, and your partner's once their countdown's day has come. */
  /** Offline mode (v358): your own sealed letters and surprise words, kept on the phone so they open on time with no
   *  service (offline-sealed.sql). Until that's run: none, said once in the Problem log. */
  async sealedForMe() {
    const { data, error } = await this.sb.rpc("sealed_for_me");
    if (error?.code === "PGRST202" || /sealed_for_me/.test(error?.message || "")) {
      logQuietly("offline: sealed letters can't be kept yet (offline-sealed.sql not run)")(error);
      return [];
    }
    if (error) throw error;
    return data || [];
  }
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
  /** Answers to countdown surprises (supabase countdown-replies.sql): yours, and the ones to your surprises. */
  async listReplies() {
    const { data, error } = await this.sb.from("countdown_replies").select("countdown_id,to_user,user_id,body,created_at");
    if (error) throw error;
    return data;
  }
  /** Answer (or change your answer to) your partner's surprise in a countdown that has opened. */
  async saveReply(countdownId, toUser, body) {
    // Only what the rules let you write: a new answer gives the countdown, whose surprise and the words (the database
    // fills in who you are); changing it changes only the words.
    const userId = await this.getUserId(), cols = "countdown_id,to_user,user_id,body,created_at";
    const { data: had, error: e1 } = await this.sb.from("countdown_replies").select("countdown_id").eq("countdown_id", countdownId).eq("user_id", userId).maybeSingle();
    if (e1) throw e1;
    const q = had
      ? this.sb.from("countdown_replies").update({ body }).eq("countdown_id", countdownId).eq("user_id", userId)
      : this.sb.from("countdown_replies").insert({ countdown_id: countdownId, to_user: toUser, body });
    const { data, error } = await q.select(cols).single();
    if (error) throw error;
    return data;
  }
  /** Gifts: yours always; the other's only from its day (the database won't hand it over before). */
  async listGifts() {
    const { data, error } = await this.sb.from("gifts").select("id,from_user,day,title,body,path,photos,created_at").order("day");
    if (error) throw error;
    return data || [];
  }
  /** Set (or change) a gift; the id is made on the phone, so a retried first save can't make two. */
  async saveGift(row) {
    const { id, day, title, body, path, photos = [] } = row;
    const { data: had, error: e1 } = await this.sb.from("gifts").select("id").eq("id", id).maybeSingle();
    if (e1) throw e1;
    const q = had ? this.sb.from("gifts").update({ day, title, body, path, photos }).eq("id", id)
      : this.sb.from("gifts").insert({ id, day, title, body, path, photos });
    const { data, error } = await q.select("id,from_user,day,title,body,path,photos,created_at").single();
    if (error) throw error;
    return data;
  }
  async deleteGift(id) {
    const { error } = await this.sb.from("gifts").delete().eq("id", id);
    if (error) throw error;
  }
  async uploadGiftPhoto(blob, path = null) {
    return this.uploadJpeg(await this.getUserId(), new Date().toISOString().slice(0, 10), blob, "gift", path);
  }
  async uploadSecretPhoto(blob, path = null) {
    return this.uploadJpeg(await this.getUserId(), new Date().toISOString().slice(0, 10), blob, "secret", path);
  }


  /** Write a day's shared note and its drawing (undefined: leave the drawing as it is). An empty note with no drawing clears it. */
  /** base: the note's updated_at when you started writing (null: there was none). If the other one has saved it since,
   * nothing is written: it throws with changedBy (their note), so both versions can be kept. */
  async saveDayNote(day, body, drawing, base) {
    body = body.trim();
    if (base !== undefined) {
      const now = await this.sb.from("day_notes").select("*").eq("day", day).maybeSingle();
      if (now.error) throw now.error;
      const me = await this.getUserId();
      if (now.data && now.data.updated_by !== me && now.data.updated_at !== base) throw Object.assign(new Error("changed meanwhile"), { changedBy: now.data });
    }
    const keep = drawing === undefined ? (await this.sb.from("day_notes").select("drawing").eq("day", day).maybeSingle()).data?.drawing : drawing;
    if (!body && !keep) {
      const { error } = await this.sb.from("day_notes").delete().eq("day", day);
      if (error) throw error;
      return null;
    }
    const patch = drawing === undefined ? { body } : { body, drawing };
    const upd = await this.sb.from("day_notes").update(patch).eq("day", day).select();
    if (upd.error) throw upd.error;
    if (upd.data.length) return upd.data[0];
    const ins = await this.sb.from("day_notes").insert({ day, ...patch }).select().single();
    if (!ins.error) return ins.data;
    if (ins.error.code !== "23505") throw ins.error;
    // The other person saved one at the same moment: write over it.
    const again = await this.sb.from("day_notes").update(patch).eq("day", day).select().single();
    if (again.error) throw again.error;
    return again.data;
  }




  /** Put the puzzle lock on any photo, yours or your partner's, or take it off (only that setting changes). */
  async setPuzzleFor(kind, item, on, both = true) {
    const { data, error } = on || both
      ? await this.sb.rpc("set_puzzle", { item_kind: kind, item_id: item.id, puzzle: on })
      : await this.sb.rpc("puzzle_off", { item_kind: kind, item_id: item.id });
    if (error) throw error;
    return { ...item, edit: data ?? null };
  }

  /** Your settings kept on your account (supabase/done/prefs.sql): { key: value }. */
  async getPrefs() {
    const { data, error } = await this.sb.from("prefs").select("data").maybeSingle();
    if (error) throw error;
    return data?.data || {};
  }
  /** patch: only the settings that changed; null removes one. */
  async mergePrefs(patch) {
    const { error } = await this.sb.rpc("merge_prefs", { patch });
    if (error) throw error;
  }

  /** The days her period started (supabase/done/cycle.sql). */
  async listCycle() {
    const { data, error } = await this.sb.from("cycle_starts").select("user_id,day").order("day");
    if (error) throw error;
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

  /** Open-when letters (supabase/done/letters.sql), with what they say where you may read it. */
  async listLetters() {
    const { data, error } = await this.sb.from("letters").select("id,from_user,to_user,label,opened_at,created_at").order("created_at");
    if (error) throw error;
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
  /** Games played in rounds (supabase/done/rounds.sql). */
  async listRounds() {
    const since = new Date(Date.now() - 120 * 864e5).toISOString(); // the last few months is plenty
    const [rounds, events, answers, answered, ready] = await Promise.all([
      this.sb.from("game_rounds").select("id,kind,started_by,state,finished_at,created_at").gte("created_at", since).order("created_at"),
      this.sb.from("round_events").select("id,round_id,user_id,kind,data,created_at").gte("created_at", since).order("created_at"),
      this.sb.from("round_answers").select("id,round_id,user_id,answer,created_at").gte("created_at", since),
      this.sb.rpc("rounds_answered"), this.sb.rpc("naughty_ready")]);
    const error = rounds.error || events.error || answers.error || answered.error;
    if (error) throw error;
    // naughty: the naughty games wait for supabase/naughty.sql (no notifications for them, photo dares); until it's run, false
    return { rounds: rounds.data, events: events.data, answers: answers.data, answered: answered.data || [], naughty: !ready.error && ready.data === true };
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
  async uploadGamePhoto(blob, path = null) {
    return this.uploadJpeg(await this.getUserId(), new Date().toISOString().slice(0, 10), blob, "hunt", path);
  }
  /** A photo dare's answer (supabase/naughty.sql): either of you may delete it, the file too. */
  async uploadNaughtyPhoto(blob, path = null) {
    return this.uploadJpeg(await this.getUserId(), new Date().toISOString().slice(0, 10), blob, "naughty", path);
  }
  /** Deletes a photo dare and its photo (the round's events go with it). */
  async deleteDare(round, path) {
    if (path) await this.removeFiles([path]);
    const { data, error } = await this.sb.from("game_rounds").delete().eq("id", round.id).eq("kind", "dare").select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("couldn't delete it");
  }
  /** Daily games (supabase/done/games.sql): the answers you may see, and which of today's your partner has done. */
  /** Your answers (and your partner's you may see), and each daily game's latest set of questions (supabase/game-sets.sql):
   * how many your partner has answered of it, and whether they've answered one you haven't. Until that's run: today's, as before. */
  async listGames(day) {
    const cols = "id,user_id,game,day,answer,guess,n,created_at";
    const [rows, sets] = await Promise.all([this.sb.from("game_answers").select(cols).order("day"), this.sb.rpc("game_sets")]);
    if (rows.error) throw rows.error;
    if (!sets.error) {
      return { answers: rows.data, waiting: (sets.data || []).filter((s) => s.waiting).map((s) => s.game),
        sets: Object.fromEntries((sets.data || []).map((s) => [s.game, { day: s.set_day, theirs: s.theirs }])) };
    }
    const waiting = await this.sb.rpc("games_waiting", { d: day });
    if (waiting.error) throw waiting.error;
    return { answers: rows.data, waiting: waiting.data || [], sets: null };
  }
  async answerGame(row) {
    const { error } = await this.sb.from("game_answers").insert(row);
    if (error && error.code !== "23505") throw error; // 23505: the first try got there
  }
  /** The problem log (supabase/done/errors.sql). */
  async logErrors(rows) {
    const { error } = await this.sb.from("app_errors").insert(rows);
    if (error) {
      if (error.code === "23505") return true; // already there
      throw error;
    }
    return true;
  }
  async clearErrors() {
    const { error } = await this.sb.from("app_errors").delete().not("id", "is", null); // every row (a delete needs a filter)
    if (error) throw error;
  }
  async listErrors() {
    const { data, error } = await this.sb.from("app_errors").select("id,user_id,at,version,kind,message,place,device").order("at", { ascending: false }).limit(100);
    if (error) throw error;
    return data;
  }
  /** The pups (supabase/done/pups.sql): tagged photo ids and funny moments. */
  async listPups() {
    const [tags, moments] = await Promise.all([
      this.sb.from("pup_tags").select("item_id,tagged_by,created_at"),
      this.sb.from("pup_moments").select("id,user_id,day,body,path,created_at").order("created_at")]);
    const error = tags.error || moments.error;
    if (error) throw error;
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
  async uploadPupPhoto(day, blob, path = null) {
    return this.uploadJpeg(await this.getUserId(), day, blob, "pup", path);
  }
  async addPupMoment(row) {
    const { error } = await this.sb.from("pup_moments").insert(row);
    if (error && error.code !== "23505") throw error; // 23505: the first try got there
  }
  async deletePupMoment(id) {
    const { error } = await this.sb.from("pup_moments").delete().eq("id", id);
    if (error) throw error;
  }
  /** The shared bucket list (supabase/done/bucket.sql). */
  async listBucket() {
    const { data, error } = await this.sb.from("bucket_items").select("id,created_by,title,emoji,done_on,done_by,created_at").order("created_at");
    if (error) throw error;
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

  /** What you've opened and solved, kept on your account (supabase/done/marks.sql). */
  async listMarks() {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.sb.from("marks").select("kind,item_id,at").range(from, from + 999);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 1000) return rows;
    }
  }
  /** rows: [{ kind, item_id, at? }]. Ones already there are left as they are. */
  async addMarks(rows) {
    const userId = await this.getUserId();
    for (let i = 0; i < rows.length; i += 500) {
      // every row gets a time: in a mixed batch, a missing one would be sent as empty, not "now"
      const batch = rows.slice(i, i + 500).map((r) => ({ user_id: userId, ...r, at: r.at || new Date().toISOString() }));
      const { error } = await this.sb.from("marks").upsert(batch, { onConflict: "user_id,kind,item_id", ignoreDuplicates: true });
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



  /** Rows of a table, oldest first. */
  async list(table) {
    const { data, error } = await this.sb.from(table).select("*").order("created_at");
    if (error) throw error;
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
      // the earlier try got through after all (or, for an id made on the phone, a slow first send offline mode resent)
      if ((attempt > 0 || this.resending || row.id) && error.code === "23505" && withId.id) {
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
    await this.removeFiles([row.audio_path, row.video_path]).catch(logQuietly("tidy up a deleted item's files"));
  }

  async addReaction({ item, emoji = null, comment = null, audio = null, blur = false, pin = {} }) {
    const userId = await this.getUserId();
    const audio_path = await this.uploadAudio(userId, item.day, audio, pin.audio);
    try {
      return await this.insert("reactions", {
        ...(pin.id ? { id: pin.id, created_at: pin.at } : {}),
        user_id: userId,
        item_id: item.id,
        item_kind: item.kind,
        emoji,
        comment,
        audio_path,
        ...(blur ? { blur } : {})
      }); // blur needs supabase/done/comment-blur.sql
    } catch (e) { await this.removeFiles([audio_path]); throw e; }
  }

  async uploadVideoExtra({ day, poster, video, place = null, edit = null, countdown = null, pin = {} }) {
    const userId = await this.getUserId();
    const path = await this.uploadJpeg(userId, day, poster, "clip", pin.path);
    let video_path = null;
    try {
      video_path = await this.putFile(pin.video || `${userId}/${day}-video-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${video.ext}`, video.blob, video.type, { keep: false });
      const row = { user_id: userId, day, caption: "", path, video_path, ...(pin.id ? { id: pin.id, created_at: pin.at } : {}) };
      if (place) row.place = place;
      if (edit) row.edit = edit;
      if (countdown) row.countdown_id = countdown; // filmed at an event, added through its countdown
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

  // ----- restore from a phone's backup (supabase/restore.sql) -----

  /** What was deleted on purpose (since a time, or all): { kind, item_key, at }. */
  async listDeleted(since = null) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      let q = this.sb.from("deleted_items").select("kind,item_key,at").order("at");
      if (since) q = q.gt("at", since);
      const { data, error } = await q.range(from, from + 999);
      if (error) throw error;
      out.push(...data);
      if (data.length < 1000) return out;
    }
  }

  /** Which of these rows are on the account now, as keys (key columns joined by "|"). */
  async existingKeys(table, keyCols, rows) {
    const have = new Set(), first = [...new Set(rows.map((r) => r[keyCols[0]]))];
    for (let i = 0; i < first.length; i += 100) {
      const { data, error } = await this.sb.from(table).select(keyCols.join(",")).in(keyCols[0], first.slice(i, i + 100));
      if (error) throw error;
      data.forEach((r) => have.add(keyCols.map((c) => r[c] ?? "").join("|")));
    }
    return have;
  }

  /** Puts rows back exactly as they were (restore_row checks they're yours); any already there are left alone. */
  async putBack(table, rows) {
    for (const item of rows) {
      const { error } = await retryNetwork(() => this.sb.rpc("restore_row", { t: table, item }));
      if (error) throw error;
    }
  }

  /** Puts a file back at its old name (fine if it's still there). */
  async putBackFile(path, blob) {
    try { await this.putFile(path, blob, blob.type || typeFor(path), { keep: false }); }
    catch (e) { if (!/already exists|duplicate/i.test(e?.message || "")) throw e; }
  }

  /** Leaves the other person's missing things for them to take back. */
  async handOver(rows) {
    const { error } = await retryNetwork(() => this.sb.from("handovers").insert(rows));
    if (error) throw error;
  }
  async listHandovers() {
    const { data, error } = await this.sb.from("handovers").select("*").order("created_at");
    if (error) throw error;
    return data;
  }
  async dropHandovers(ids) {
    if (!ids.length) return;
    const { error } = await this.sb.from("handovers").delete().in("id", ids);
    if (error) throw error;
  }

  subscribe(onChange, extraTables = []) {
    this.unsubscribe();
    let ch = this.sb.channel("photos-feed");
    for (const table of new Set(["photos", "extras", "reactions", "notes", "countdowns", "trips", ...extraTables])) {
      ch = ch.on("postgres_changes", { event: "*", schema: "public", table }, () => onChange(table)); // which table: only its lists load
    }
    this.channel = ch.subscribe();
  }

  unsubscribe() {
    if (this.channel) { this.sb.removeChannel(this.channel); this.channel = null; }
  }
}
