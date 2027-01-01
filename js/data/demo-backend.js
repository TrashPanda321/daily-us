// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Demo mode: everything in this browser, with a pretend partner, for trying the app out.
import { PHOTO_CACHE, cachedBlob, dayKey, forgetBlob } from "./shared.js";

const DEMO_KEY = "daily-us-demo";
const ME = "demo-me", PARTNER = "demo-partner";

export class DemoBackend {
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
    // A photo from 4 weeks ago (for "On this day"), moods, places, a trip,
    // a love note and a reaction from Sam, and a countdown.
    const monthAgo = new Date(today); monthAgo.setDate(monthAgo.getDate() - 28); // "4 weeks ago" (v345)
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
    this.db.trips = [{
      id: crypto.randomUUID(),
      created_by: ME,
      name: "Portugal",
      emoji: "🇵🇹",
      start_day: dAgo(5),
      end_day: dAgo(2),
      created_at: new Date().toISOString()
    }];
    this.db.countdowns = [{
      id: crypto.randomUUID(),
      created_by: PARTNER,
      title: "See each other",
      emoji: "💕",
      day: dIn(12),
      created_at: new Date().toISOString()
    }];
    this.db.notes = [{
      id: crypto.randomUUID(),
      from_user: PARTNER,
      to_user: ME,
      day: dayKey(today),
      body: "Can't wait to see you this weekend. Love you! 💌",
      opened_at: null,
      created_at: new Date().toISOString()
    }];
    const myYesterday = this.db.photos.find((p) => p.user_id === ME && p.day === dAgo(1));
    this.db.reactions = myYesterday ? [
      {
        id: crypto.randomUUID(),
        user_id: PARTNER,
        item_id: myYesterday.id,
        item_kind: "main",
        emoji: "😍",
        comment: null,
        audio_path: null,
        created_at: new Date().toISOString()
      },
      {
        id: crypto.randomUUID(),
        user_id: PARTNER,
        item_id: myYesterday.id,
        item_kind: "main",
        emoji: null,
        comment: "Love this one!",
        audio_path: null,
        created_at: new Date().toISOString()
      },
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
    Object.assign(this.db, { signedIn: true, email, codeOk: false }); // a new sign-in gives its code again
    this.save(); this.authCb?.("SIGNED_IN");
  }
  // sign-in security (the demo's code is always 123456)
  async changePassword(password) { if (password.length < 12) throw new Error("Password should be at least 12 characters."); }
  async needsCode() { return !!this.db.twoStep && !this.db.codeOk; }
  async twoStepOn() { return !!this.db.twoStep; }
  async startTwoStep() {
    const qr = "data:image/svg+xml;utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="5" height="5"/></svg>');
    return { factorId: "demo-factor", qr, secret: "DEMODEMODEMODEMO" };
  }
  async verifyCode(code) {
    if (code !== "123456") throw new Error("Invalid TOTP code entered");
    this.db.twoStep = true; this.db.codeOk = true; this.save();
  }
  async stopTwoStep() { this.db.twoStep = false; this.save(); }

  async signOut() { this.db.signedIn = false; this.save(); this.authCb?.("SIGNED_OUT"); }

  async listMembers() { return structuredClone(this.db.members); }
  async updateName(name) { this.db.members[0].display_name = name; this.save(); }
  async updatePrefs(prefs) { Object.assign(this.db.members[0], prefs); this.save(); }
  async listReactLooks() { return Object.fromEntries(this.db.members.map((m) => [m.user_id, m.reacts_look ?? null])); }
  async setReactLook(style) { this.db.members[0].reacts_look = style; this.save(); }
  async savePushSubscription() {}
  async saveAppToken() {}
  async appUpdate() { return null; } // guest mode: no app updates
  async listAppNotices() { return structuredClone(this.db.app_notices || []); }
  async clearAppNotices(ids) { this.db.app_notices = (this.db.app_notices || []).filter((n) => !ids.includes(n.id)); this.save(); }
  async removePushSubscription() {}
  async sendTestPush() {
    const reg = await navigator.serviceWorker?.ready;
    await reg?.showNotification("Notifications are on 🔔", { body: "Demo mode: this one came from your own phone.", icon: "icon-192.png" });
    return { sent: reg ? 1 : 0, devices: 1 };
  }
  async listPhotos() {
    return structuredClone(this.db.photos).sort((a, b) => b.day.localeCompare(a.day));
  }

  async sealedForMe() { return []; } // the demo's partner writes no sealed letters
  async listSecrets() { return structuredClone(this.db.countdown_secrets || []); }
  async surpriseOwners() { return (this.db.countdown_secrets || []).map(({ countdown_id, user_id }) => ({ countdown_id, user_id })); }
  async listReplies() { return structuredClone(this.db.countdown_replies || []); }
  async saveReply(countdownId, toUser, body) {
    const list = (this.db.countdown_replies ||= []), row = { countdown_id: countdownId, to_user: toUser, user_id: ME, body, created_at: new Date().toISOString() };
    const i = list.findIndex((r) => r.countdown_id === countdownId && r.user_id === ME);
    if (i >= 0) list[i] = row; else list.push(row);
    this.save();
    return structuredClone(row);
  }
  async saveSecret(countdownId, body, path) {
    const list = (this.db.countdown_secrets ||= []);
    const i = list.findIndex((s) => s.countdown_id === countdownId && s.user_id === ME);
    if (!body && !path) { if (i >= 0) list.splice(i, 1); this.save(); return null; }
    const row = { countdown_id: countdownId, user_id: ME, body, path, created_at: new Date().toISOString() };
    if (i >= 0) list[i] = row; else list.push(row);
    this.save();
    return structuredClone(row);
  }
  async uploadSecretPhoto(blob, pinned = null) {
    const path = pinned || `${ME}/secret-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    await cachedBlob(path, async () => blob);
    return path;
  }
  /** Gifts: yours always; the other's only from its day (as the database does). */
  async listGifts() {
    const d = new Date(), t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return structuredClone((this.db.gifts ||= []).filter((g) => g.from_user === ME || g.day <= t));
  }
  async saveGift(row) {
    const list = (this.db.gifts ||= []), i = list.findIndex((g) => g.id === row.id);
    const saved = { ...(i >= 0 ? list[i] : { from_user: ME, created_at: new Date().toISOString() }), ...row };
    if (i >= 0) list[i] = saved; else list.push(saved);
    this.save();
    return structuredClone(saved);
  }
  async deleteGift(id) { this.db.gifts = (this.db.gifts || []).filter((g) => g.id !== id); this.save(); }
  async uploadGiftPhoto(blob, pinned = null) {
    const path = pinned || `${ME}/gift-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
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
      answered: answers.map((a) => ({ round_id: a.round_id, user_id: a.user_id })), naughty: true };
  }
  async startRound(row) { (this.db.game_rounds ||= []).push({ state: {}, ...row, started_by: ME, finished_at: null, created_at: new Date().toISOString() });
    this.save(); }
  async finishRound(id) { const r = (this.db.game_rounds || []).find((x) => x.id === id); if (r && !r.finished_at) { r.finished_at = new Date().toISOString();
    this.save(); } }
  async roundEvent(row) { (this.db.round_events ||= []).push({ data: {}, ...row, user_id: ME, created_at: new Date().toISOString() }); this.save(); }
  async answerRound(row) {
    const all = this.db.round_answers ||= [];
    if (!all.some((a) => a.round_id === row.round_id && a.user_id === ME)) all.push({ ...row, user_id: ME, created_at: new Date().toISOString() });
    this.save();
  }
  async uploadNaughtyPhoto(blob, pinned = null) {
    const path = pinned || `${ME}/naughty-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    await cachedBlob(path, async () => blob);
    return path;
  }
  async deleteDare(round, path) {
    if (path) forgetBlob(path);
    this.db.game_rounds = (this.db.game_rounds || []).filter((r) => !(r.id === round.id && r.kind === "dare"));
    this.db.round_events = (this.db.round_events || []).filter((e) => e.round_id !== round.id);
    this.save();
  }
  async uploadGamePhoto(blob, pinned = null) {
    const path = pinned || `${ME}/hunt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    await cachedBlob(path, async () => blob);
    return path;
  }
  async listGames(day) {
    const all = this.db.game_answers ||= [];
    const mine = (x) => all.some((y) => y.user_id === ME && y.game === x.game && y.day === x.day && (y.n || 0) === (x.n || 0));
    const sets = {}, waiting = [];
    for (const g of [...new Set(all.map((x) => x.game))]) {
      const d = all.filter((x) => x.game === g).map((x) => x.day).sort().at(-1), theirs = all.filter((x) => x.game === g && x.day === d && x.user_id !== ME);
      sets[g] = { day: d, theirs: theirs.length };
      if (theirs.some((x) => !mine(x))) waiting.push(g);
    }
    return { answers: structuredClone(all.filter((x) => x.user_id === ME || mine(x))), waiting, sets };
  }
  async answerGame(row) {
    const all = this.db.game_answers ||= [];
    const same = (x) => x.user_id === ME && x.game === row.game && x.day === row.day && (x.n || 0) === (row.n || 0);
    if (!all.some(same)) all.push({ guess: null, ...row, user_id: ME, created_at: new Date().toISOString() });
    this.save();
  }
  async logErrors(rows) {
    const all = this.db.app_errors ||= [];
    for (const r of rows) if (!all.some((x) => x.id === r.id)) all.push({ ...r, user_id: ME });
    this.save(); return true;
  }
  async clearErrors() { this.db.app_errors = []; this.save(); }
  async listErrors() { return structuredClone(this.db.app_errors || []).sort((a, b) => b.at.localeCompare(a.at)); }
  async listPups() { return { tags: structuredClone(this.db.pup_tags ||= []), moments: structuredClone(this.db.pup_moments ||= []) }; }
  async tagPup(itemId) {
    if (!(this.db.pup_tags ||= []).some((t) => t.item_id === itemId)) this.db.pup_tags.push({ item_id: itemId, tagged_by: ME, created_at: new Date().toISOString() });
    this.save();
  }
  async untagPup(itemId) { this.db.pup_tags = (this.db.pup_tags || []).filter((t) => t.item_id !== itemId); this.save(); }
  async uploadPupPhoto(day, blob, pinned = null) {
    const path = pinned || `${ME}/${day}-pup-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    await cachedBlob(path, async () => blob);
    return path;
  }
  async addPupMoment(row) { (this.db.pup_moments ||= []).push({ ...row, user_id: ME, created_at: new Date().toISOString() }); this.save(); }
  async deletePupMoment(id) { this.db.pup_moments = (this.db.pup_moments || []).filter((x) => !(x.id === id && x.user_id === ME)); this.save(); }
  async listBucket() { return structuredClone(this.db.bucket ||= []); }
  async addBucket(row) { (this.db.bucket ||= []).push({
    emoji: "✨",
    ...row,
    created_by: ME,
    done_on: null,
    done_by: null,
    created_at: new Date().toISOString()
  });
    this.save(); }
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
  async saveDayNote(day, body, drawing, base) {
    body = body.trim();
    const list = (this.db.day_notes ||= []);
    const at = list.findIndex((n) => n.day === day);
    if (base !== undefined && at >= 0 && list[at].updated_by !== ME && list[at].updated_at !== base) {
      throw Object.assign(new Error("changed meanwhile"), { changedBy: structuredClone(list[at]) });
    }
    const keep = drawing === undefined ? list[at]?.drawing || null : drawing;
    if (!body && !keep) { if (at >= 0) list.splice(at, 1); this.save(); return null; }
    const now = new Date().toISOString();
    const row = at >= 0 ? Object.assign(list[at], { body, drawing: keep, updated_by: ME, updated_at: now })
      : { id: crypto.randomUUID(), day, body, drawing: keep, updated_by: ME, created_at: now, updated_at: now };
    if (at < 0) list.push(row);
    this.save();
    return structuredClone(row);
  }
  async listCovers() { return [{ user_id: ME, cover: "key" }, { user_id: PARTNER, cover: "steam" }]; }
  async listCoverPicks() { return Object.fromEntries(this.db.members.map((m) => [m.user_id, m.covers || []])); }
  async setCoverPicks(list) { this.db.members[0].covers = list; this.save(); }
  async listCoversHidden() { return Object.fromEntries(this.db.members.map((m) => [m.user_id, m.covers_hidden || []])); }
  async setCoversHidden(list) { this.db.members[0].covers_hidden = list; this.save(); }
  /** The mood check-ins; the first time, the moods already on photos carry over (as checkin-covers-question.sql does). */
  demoMoods() {
    return (this.db.moods ||= this.db.photos.filter((p) => p.mood)
      .map((p) => ({ user_id: p.user_id, day: p.day, mood: p.mood, updated_at: p.created_at })));
  }
  async getCoupleSettings() { return structuredClone(this.db.couple || { explicit: false, changed_by: null, changed_at: null }); }
  async setExplicit(on) { this.db.couple = { explicit: !!on, changed_by: ME, changed_at: new Date().toISOString() }; this.save(); }
  async listMoods() { return structuredClone(this.demoMoods()).sort((a, b) => b.day.localeCompare(a.day)); }
  async setMood(day, mood) {
    const list = this.demoMoods(), at = list.findIndex((m) => m.user_id === ME && m.day === day);
    if (at >= 0) list.splice(at, 1);
    const row = mood ? { user_id: ME, day, mood, updated_at: new Date().toISOString() } : null;
    if (row) list.push(row);
    this.save();
    return row && structuredClone(row);
  }
  async listWeather() {
    const at = new Date().toISOString();
    return [
      { user_id: ME, weather: {
        town: "Maple Grove, FL",
        temp: 74,
        sky: "Showers & T-storms",
        day: true,
        hi: 76,
        lo: 67,
        rain: 80,
        tz: "America/New_York",
        at
      } },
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
    if (row.id && (this.db[table] || []).some((r) => r.id === row.id)) throw Object.assign(new Error("duplicate key"), { code: "23505" });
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
  async addReaction({ item, emoji = null, comment = null, audio = null, blur = false, pin = {} }) {
    const audio_path = await this.demoAudio(item.day, audio, pin.audio);
    return this.insert("reactions", { ...(pin.id ? { id: pin.id, created_at: pin.at } : {}),
      user_id: ME, item_id: item.id, item_kind: item.kind, emoji, comment, audio_path, ...(blur ? { blur } : {}) });
  }
  async uploadVideoExtra({ day, poster, video, place = null, edit = null, countdown = null, pin = {} }) {
    const path = pin.path || `${ME}/${day}-clip-${Date.now()}.jpg`;
    const video_path = pin.video || `${ME}/${day}-video-${Date.now()}.${video.ext}`;
    await cachedBlob(path, async () => poster);
    await cachedBlob(video_path, async () => video.blob);
    const extra = { id: pin.id || crypto.randomUUID(), user_id: ME, day, caption: "", path, video_path, place, edit, countdown_id: countdown,
      created_at: pin.at || new Date().toISOString() };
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
      const path = changes.pin?.path || `${ME}/${item.day}-edit-${Date.now()}.jpg`;
      await cachedBlob(path, async () => changes.blob);
      if (changes.keepOriginal) { row.original_path = Array.isArray(changes.edit?.layers)
        ? (row.original_path || row.path)
        : null; row.edit = changes.edit || null; }
      row.path = path;
    }
    if (changes.audio !== undefined) row.audio_path = await this.demoAudio(item.day, changes.audio, changes.pin?.audio);
    this.save();
    return structuredClone(row);
  }

  async demoAudio(day, audio, pinned = null) {
    if (!audio) return null;
    const path = pinned || `${ME}/${day}-voice-${Date.now()}.${audio.ext}`;
    await cachedBlob(path, async () => audio.blob);
    return path;
  }

  async uploadPhoto({ day, caption, blob, previous, audio, original, edit, mood = null, place = null, keepPrevious, question = null, pin = {} }) {
    const path = pin.path || `${ME}/${day}-${Date.now()}.jpg`;
    let original_path = null;
    if (original && edit) { original_path = pin.original || `${ME}/${day}-original-${Date.now()}.jpg`; await cachedBlob(original_path, async () => original); }
    await cachedBlob(path, async () => blob);
    const audio_path = await this.demoAudio(day, audio, pin.audio);
    this.db.photos = this.db.photos.filter((p) => !(p.user_id === ME && p.day === day));
    const photo = {
      id: previous?.id || pin.id || crypto.randomUUID(),
      user_id: ME,
      day,
      caption,
      path,
      audio_path,
      original_path,
      edit: edit || null,
      mood,
      place,
      question,
      created_at: pin.at || new Date().toISOString()
    };
    this.db.photos.push(photo);
    if (previous && keepPrevious) {
      // the old main photo moves down into the extras
      (this.db.extras ||= []).push({ id: pin.moved || crypto.randomUUID(), user_id: ME, day, caption: previous.caption || "", path: previous.path,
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

  async uploadExtra({ day, blob, caption = "", audio, original, edit, place = null, countdown = null, pin = {} }) {
    const path = pin.path || `${ME}/${day}-extra-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    let original_path = null;
    if (original && edit) { original_path = pin.original || `${ME}/${day}-original-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
      await cachedBlob(original_path, async () => original); }
    await cachedBlob(path, async () => blob);
    const audio_path = await this.demoAudio(day, audio, pin.audio);
    if (pin.id && (this.db.extras || []).some((e) => e.id === pin.id)) throw Object.assign(new Error("duplicate key"), { code: "23505" }); // sent before
    const extra = {
      id: pin.id || crypto.randomUUID(),
      user_id: ME,
      day,
      caption,
      path,
      audio_path,
      original_path,
      edit: original_path ? edit : (edit || null),
      place,
      ...(countdown ? { countdown_id: countdown } : {}),
      created_at: pin.at || new Date().toISOString()
    };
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

  // ----- restore (the demo keeps the bucket list under "bucket") -----
  rows(table) { return (this.db[table === "bucket_items" ? "bucket" : table] ||= []); }
  async listDeleted(since = null) { return structuredClone((this.db.deleted_items || []).filter((d) => !since || d.at > since)); }
  async existingKeys(table, keyCols, rows) {
    const want = new Set(rows.map((r) => keyCols.map((c) => r[c] ?? "").join("|")));
    return new Set(this.rows(table).map((r) => keyCols.map((c) => r[c] ?? "").join("|")).filter((k) => want.has(k)));
  }
  async putBack(table, rows, keyCols) {
    const have = await this.existingKeys(table, keyCols, rows);
    this.rows(table).push(...structuredClone(rows.filter((r) => !have.has(keyCols.map((c) => r[c] ?? "").join("|")))));
    this.save();
  }
  async putBackFile(path, blob) { await forgetBlob(path); await cachedBlob(path, async () => blob); }
  async handOver(rows) {
    (this.db.handovers ||= []).push(...rows.map((r) => ({ id: crypto.randomUUID(), from_user: ME, created_at: new Date().toISOString(), ...r })));
    this.save();
  }
  async listHandovers() { return structuredClone(this.db.handovers || []); }
  async dropHandovers(ids) { this.db.handovers = (this.db.handovers || []).filter((h) => !ids.includes(h.id)); this.save(); }
  async removeFiles(paths) { paths.filter(Boolean).forEach(forgetBlob); }

  async loadImage(path) {
    return cachedBlob(path, async () => sceneImage("🖼️", "#eee", "#999"));
  }
  async fetchFile(path) { return this.loadImage(path); }
  async reloadImage(path) { return this.loadImage(path); }

  subscribe() {}
  unsubscribe() {}

  async resetDemo() { localStorage.removeItem(DEMO_KEY); try { await caches.delete(PHOTO_CACHE); } catch {} } // no photo cache on this phone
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
