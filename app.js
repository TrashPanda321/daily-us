import { createBackend, dayKey, clearLocalMedia, isNetworkError } from "./backend.js";

// Don't run inside another website's frame (stops tricks that hide the app under fake buttons).
if (window.top !== window.self) { document.documentElement.innerHTML = ""; throw new Error("Daily Us can't run inside another page."); }
import { openEditor } from "./editor.js";
import { openRecorder, canRecord, fmt as fmtTime } from "./recorder.js";
import { questionFor, onThisDay, daysUntil, milestones, bestStreak, MOODS, THEMES, currentTheme, applyTheme, THEME_KEY,
  holidayAutoOn, setHolidayAuto, skippedHolidays, toggleHolidaySkip, upcomingHolidays, activeHoliday, pauseHoliday, holidayOn, shownTheme } from "./daily.js";
import { currentPlace, mapsLink } from "./places.js";
import { stripVideoLocation } from "./privacy.js";
import { effectHTML, overlayEffect } from "./effects.js";
import { openDrawPad, showDrawing, drawingThumb, isDrawing } from "./draw.js";
import { Zip, PART_BYTES, saveZip, cleanName, fmtBytes } from "./export.js";
import { startLock, lockIfDue, lockEnabled, lockSupported, setupLock, changeLock, disableLock, clearLock, LOCK_ARTS, lockArt, setLockArt, previewLock } from "./lock.js";
import { startSlideshow, slidePrefs, setSlidePrefs, MUSIC_STYLES, createMusic } from "./slideshow.js";
import { periods, periodDays, periodTitle, periodLabel, periodStats, monthGrid, weekdayLetters, drawCollage, shiftPeriod, periodKeyFor } from "./recaps.js";

const api = createBackend();
const cfg = window.DAILY_US_CONFIG || {};
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const $app = document.getElementById("app");
const $overlay = document.getElementById("overlay");
const $toast = document.getElementById("toast");

const state = {
  userId: null,
  email: "",
  members: [],
  photos: [],
  tab: "today",
  authMode: "signin",
  posting: false,
  installPrompt: null,
  loadError: null,
  push: "checking", // checking | unsupported | needs-install | denied | off | on
  extras: [],
  extrasEnabled: true, // false until the extras table exists
  memView: "days",     // days | weeks | months
  openDayKey: null,
  adding: false,
  voiceEnabled: false, // true once supabase/voice.sql has been run
  editEnabled: false,  // true once supabase/edit.sql has been run
  mods: false,         // true once supabase/mods.sql has been run
  drawEnabled: false,  // true once supabase/drawings.sql has been run
  noteReactions: false, // true once supabase/note-reactions.sql has been run
  blurShared: false, // true once supabase/blur.sql has been run: either of you can blur/unblur any photo
  chatEnabled: false,  // true once supabase/chat.sql has been run
  dayNotesEnabled: false, // true once supabase/day-notes.sql has been run
  dayNotes: [],        // "What we did": one shared note per day
  organize: false,     // true once supabase/organize.sql has been run
  messages: [],
  chatDraft: "",
  reactions: [],
  notes: [],
  countdowns: [],
  trips: [],
};
const imageUrls = new Map(); // path -> object URL

// ---------- helpers ----------

const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = () => dayKey(new Date());

function parseDay(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function dayTitle(key) {
  const t = today();
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (key === t) return "Today";
  if (key === dayKey(y)) return "Yesterday";
  return parseDay(key).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

function toast(msg, ms = 2800) {
  $toast.textContent = msg;
  $toast.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $toast.classList.remove("show"), ms);
}

function friendlyError(err) {
  const m = err?.message || String(err);
  if (/Invalid login/i.test(m)) return "Wrong email or password.";
  if (/Email not confirmed/i.test(m)) return "Please confirm your email first (check your inbox).";
  if (isNetworkError(err) || /network/i.test(m)) return "Couldn't reach the server. Check your connection and try again.";
  return m;
}

const me = () => state.members.find((m) => m.user_id === state.userId);
const partner = () => state.members.find((m) => m.user_id !== state.userId);
// What you call your partner on this phone; empty means the name they picked for themselves.
// Kept per partner, so a different account signing in on this phone doesn't inherit it.
const nickKey = () => `daily-us-partner-nick-${partner()?.user_id || ""}`;
const partnerNick = () => { try { return partner() ? (localStorage.getItem(nickKey()) || "").trim() : ""; } catch { return ""; } };
const partnerOwnName = () => partner()?.display_name || "Your partner";
const partnerName = () => (partner() && partnerNick()) || partnerOwnName();
const isMember = () => !!me();

function entries(day) {
  const ps = state.photos.filter((p) => p.day === day);
  return { mine: ps.find((p) => p.user_id === state.userId), theirs: ps.find((p) => p.user_id !== state.userId) };
}

/** Your partner's photos for today stay hidden until you've posted yours. */
function isHidden(item) {
  return item.user_id !== state.userId && item.day === today() && !entries(today()).mine;
}

const APP_VERSION = 79; // keep in step with VERSION in sw.js
let exportJob = null; // the "Download all our photos" in progress, if any
let daySave = null; // a day's photos fetched and waiting for a tap to save them
// What this phone has already put in its Photos (by file), so "Save this day" doesn't make doubles.
const SAVED_KEY = "daily-us-saved-to-photos";
const savedToPhotos = new Set((() => { try { return JSON.parse(localStorage.getItem(SAVED_KEY)) || []; } catch { return []; } })());
const mediaPath = (it) => it.video_path || it.path;
const isSaved = (path) => savedToPhotos.has(path);
function forgetSaved(paths) {
  for (const p of paths) savedToPhotos.delete(p);
  try { localStorage.setItem(SAVED_KEY, JSON.stringify([...savedToPhotos])); } catch {}
}
function markSaved(paths) {
  for (const p of paths) { savedToPhotos.delete(p); savedToPhotos.add(p); }
  const keep = [...savedToPhotos].slice(-5000);
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(keep)); } catch {}
}
const POS_LAST = 1e15;
function extrasOf(day, userId) {
  return state.extras.filter((e) => e.day === day && e.user_id === userId)
    .sort((a, b) => (a.position ?? POS_LAST) - (b.position ?? POS_LAST) || (a.created_at || "").localeCompare(b.created_at || ""));
}

/** Everything one person shared on a day: main photo first, then extras. */
function itemsOf(day, userId) {
  const main = state.photos.find((p) => p.day === day && p.user_id === userId);
  return [...(main ? [{ ...main, kind: "main" }] : []), ...extrasOf(day, userId).map((e) => ({ ...e, kind: "extra" }))];
}

// ---------- new from your partner: a heart on what you haven't opened yet ----------
// Kept on this phone. Anything already there the first time this runs counts as seen.
const SEEN_KEY = "daily-us-seen", SEEN_SINCE_KEY = "daily-us-seen-since";
const seenItems = new Set((() => { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || []; } catch { return []; } })());
let seenSince = Number(localStorage.getItem(SEEN_SINCE_KEY)) || 0;
if (!seenSince) { seenSince = Date.now(); try { localStorage.setItem(SEEN_SINCE_KEY, String(seenSince)); } catch {} }

function isNew(item) {
  return !!item && !!state.userId && item.user_id !== state.userId && !seenItems.has(item.id)
    && Date.parse(item.created_at || 0) > seenSince && !isHidden(item);
}
/** Everything new from your partner, newest first. */
function newItems() {
  const p = partner();
  if (!p) return [];
  return [...state.photos.filter((x) => x.user_id === p.user_id).map((x) => ({ ...x, kind: "main" })),
          ...state.extras.filter((x) => x.user_id === p.user_id).map((x) => ({ ...x, kind: "extra" }))]
    .filter(isNew).sort((a, b) => b.day.localeCompare(a.day) || (b.created_at || "").localeCompare(a.created_at || ""));
}
const dayHasNew = (day, userId = partner()?.user_id) => !!userId && itemsOf(day, userId).some(isNew);
const newHeart = (attrs) => `<span class="new-heart" ${attrs} aria-label="New">${HEART_SVG}</span>`;
const HEART_SVG = `<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21s-8.5-5.3-10.6-10.2C-.2 6.9 2.3 2 6.7 2c2.4 0 4 1.3 5.3 3.1C13.3 3.3 14.9 2 17.3 2c4.4 0 6.9 4.9 5.3 8.8C20.5 15.7 12 21 12 21z"/></svg>`;

function markSeen(ids) {
  let changed = false;
  for (const id of ids) if (id && !seenItems.has(id)) { seenItems.add(id); changed = true; }
  if (!changed) return;
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seenItems].slice(-5000))); } catch {}
  refreshHearts();
}

/** Take hearts off things you've now seen, wherever they are on screen. */
function refreshHearts() {
  document.querySelectorAll(".new-heart[data-new-id]").forEach((h) => { if (seenItems.has(h.dataset.newId)) h.remove(); });
  document.querySelectorAll(".new-heart[data-new-day]").forEach((h) => { if (!dayHasNew(h.dataset.newDay, h.dataset.newUser || undefined)) h.remove(); });
  const card = document.getElementById("new-card");
  if (card) card.outerHTML = newCard();
  document.querySelector("nav.tabbar")?.replaceWith(Object.assign(document.createElement("div"), { innerHTML: tabBar() }).firstElementChild);
}

function newCard() {
  const items = newItems();
  if (!items.length) return `<div id="new-card" hidden></div>`;
  const shown = items.slice(0, 6);
  return `<section class="card new-card" id="new-card">
    <div class="new-head"><b>${HEART_SVG} New from ${esc(partnerName())} · ${items.length}</b>
      <button class="link small" data-action="seen-all">Mark all seen</button></div>
    <div class="strip">${shown.map((it, i) => thumb(it, `data-action="open-new" data-index="${i}"`)).join("")}
      ${items.length > shown.length ? `<button class="thumb more" data-action="open-new" data-index="${shown.length}">+${items.length - shown.length}</button>` : ""}</div>
  </section>`;
}

function days() {
  return [...new Set([...state.photos, ...state.extras].map((p) => p.day))].sort().reverse();
}

function streak() {
  const both = new Set();
  const byDay = {};
  for (const p of state.photos) (byDay[p.day] ||= new Set()).add(p.user_id);
  for (const [d, s] of Object.entries(byDay)) if (s.size >= 2) both.add(d);
  const d = new Date();
  if (!both.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (both.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// Loads any <img data-path> that doesn't have its picture yet.
function hydrateImages(root = document) {
  applyBlur(root);
  root.querySelectorAll("img[data-path]").forEach(async (img) => {
    const path = img.dataset.path;
    if (imageUrls.has(path)) { img.src = imageUrls.get(path); return; }
    try {
      const blob = await api.loadImage(path);
      const url = URL.createObjectURL(blob);
      imageUrls.set(path, url);
      if (img.dataset.path === path) img.src = url;
    } catch { img.closest(".tile")?.classList.add("broken"); }
  });
}

// Resize to max 2560px and re-encode as JPEG (~0.6–1.2 MB): sharp enough to zoom in on.
async function preparePhoto(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => createImageBitmap(file));
  const max = 2560;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read that photo."))), "image/jpeg", 0.88));
}

// ---------- data ----------

async function loadAll() {
  try {
    const [members, photos, extras] = await Promise.all([api.listMembers(), api.listPhotos(), api.listExtras()]);
    state.members = members;
    state.photos = photos;
    state.extrasEnabled = extras !== null;
    state.extras = extras || [];
    state.loadError = null;
    if (!state.voiceEnabled) state.voiceEnabled = await api.voiceSupported().catch(() => false);
    if (!state.editEnabled) state.editEnabled = await api.editSupported().catch(() => false);
    if (!state.mods) state.mods = await api.modsSupported().catch(() => false);
    if (state.mods && !state.drawEnabled) state.drawEnabled = await api.drawingsSupported().catch(() => false);
    if (state.mods && !state.noteReactions) state.noteReactions = await api.noteReactionsSupported().catch(() => false);
    if (state.editEnabled && !state.blurShared) state.blurShared = await api.sharedBlurSupported().catch(() => false);
    if (state.mods && !state.chatEnabled) state.chatEnabled = await api.chatSupported().catch(() => false);
    if (state.mods && !state.organize) state.organize = await api.organizeSupported().catch(() => false);
    if (state.chatEnabled) { state.messages = await api.list("messages").catch(() => state.messages); syncChatReads(); }
    if (state.mods && !state.dayNotesEnabled) state.dayNotesEnabled = await api.dayNotesSupported().catch(() => false);
    if (state.dayNotesEnabled) state.dayNotes = await api.list("day_notes").catch(() => state.dayNotes);
    if (state.mods) {
      const [reactions, notes, countdowns, trips] = await Promise.all(
        ["reactions", "notes", "countdowns", "trips"].map((t) => api.list(t).catch(() => [])));
      Object.assign(state, { reactions, notes, countdowns, trips });
    }
  } catch (e) {
    // Keep showing what we already have; only block the screen if we have nothing.
    if (!state.members.length) state.loadError = friendlyError(e);
    throw e;
  }
}

async function refresh({ quiet = true } = {}) {
  try {
    await loadAll();
    render();
    refreshDayNote();
    celebrateMilestones();
    showNewDrawings();
  } catch (e) {
    if (!quiet) toast(friendlyError(e));
  }
}

// ---------- push notifications ----------

function b64urlToBytes(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

async function swRegistration() {
  return withTimeout(navigator.serviceWorker.ready, 5000);
}

async function checkPush() {
  try {
    if (isIOS && !isStandalone()) state.push = "needs-install";
    else if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) state.push = "unsupported";
    else if (Notification.permission === "denied") state.push = "denied";
    else if (Notification.permission !== "granted") state.push = "off";
    else {
      const sub = await (await swRegistration()).pushManager.getSubscription();
      state.push = sub || api.mode === "demo" ? "on" : "off";
      if (sub) api.savePushSubscription(sub).catch(() => {}); // keep the server's copy fresh
    }
  } catch {
    state.push = "unsupported";
  }
}

async function enablePush() {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    state.push = permission === "denied" ? "denied" : "off";
    return render();
  }
  try {
    if (api.mode !== "demo") {
      const reg = await swRegistration();
      const sub = (await reg.pushManager.getSubscription()) ||
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(await api.getVapidKey()) }));
      await api.savePushSubscription(sub);
    }
    await savePrefs({});
    state.push = "on";
    localStorage.removeItem("daily-us-push-nudge-dismissed");
    toast("Notifications on 🔔");
  } catch (e) {
    toast(`Couldn't turn on notifications: ${friendlyError(e)}`, 6000);
  }
  render();
}

async function disablePush() {
  try {
    const sub = await (await swRegistration()).pushManager.getSubscription();
    if (sub) {
      await api.removePushSubscription(sub.endpoint);
      await sub.unsubscribe();
    }
  } catch {}
  state.push = "off";
  render();
  toast("Notifications off on this phone");
}

async function savePrefs(prefs) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const all = { ...prefs, tz };
  await api.updatePrefs(all);
  Object.assign(me() || {}, all);
}

function hourOptions(selected) {
  let html = `<option value="" ${selected == null ? "selected" : ""}>Off</option>`;
  for (let h = 6; h <= 23; h++) {
    const label = new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: "numeric" });
    html += `<option value="${h}" ${selected === h ? "selected" : ""}>${esc(label)}</option>`;
  }
  return html;
}

function notificationsCard() {
  const m = me() || {};
  let inner;
  switch (state.push) {
    case "needs-install":
      inner = `<p class="muted">On iPhone, notifications work once Daily Us is on your Home Screen. Tap <b>Share</b> → <b>Add to Home Screen</b>, then open it from the icon.</p>`;
      break;
    case "unsupported":
      inner = `<p class="muted">This browser can't show notifications. On Android use Chrome; on iPhone add Daily Us to your Home Screen.</p>`;
      break;
    case "denied":
      inner = `<p class="muted">Notifications are blocked for Daily Us. ${isIOS
        ? "Open the iPhone <b>Settings</b> app → <b>Notifications</b> → <b>Daily Us</b> and allow them."
        : "Long-press the Daily Us icon → <b>App info</b> → <b>Notifications</b> and allow them."}</p>`;
      break;
    case "on":
      inner = `
        <label class="switch-row"><span>When ${esc(partnerName())} posts</span>
          <input type="checkbox" class="switch" data-pref="notify_partner" ${m.notify_partner !== false ? "checked" : ""}></label>
        <label class="switch-row"><span>Daily reminder</span>
          <select data-pref="remind_hour">${hourOptions(m.remind_hour ?? null)}</select></label>
        <p class="muted small-text">The reminder is skipped on days you've already posted.</p>
        <div class="row-buttons">
          <button class="btn small" data-action="push-test">Send a test</button>
          <button class="btn small" data-action="push-off">Turn off on this phone</button>
        </div>`;
      break;
    default:
      inner = `<p class="muted">Get a nudge when ${esc(partnerName())} posts, and an optional daily reminder.</p>
        <button class="btn primary" data-action="push-on">🔔 Turn on notifications</button>`;
  }
  return `<div class="card notif"><h2>Notifications</h2>${inner}</div>`;
}

function pushNudge() {
  if (state.push !== "off" || localStorage.getItem("daily-us-push-nudge-dismissed")) return "";
  return `<div class="card hint"><span>🔔 Want to know when ${esc(partnerName())} posts?</span>
    <button class="btn small primary" data-action="push-on">Turn on</button>
    <button class="link" data-action="push-nudge-dismiss">Not now</button></div>`;
}

// ---------- views ----------

function tile(photo, { locked = false, empty = "Nothing yet", big = false, more = 0, fresh = null } = {}) {
  if (!photo) {
    return `<div class="tile empty"><div class="empty-inner"><span class="empty-icon">⏳</span><span>${esc(empty)}</span></div>
      ${more && !locked ? `<span class="more-badge">+${more}</span>` : ""}</div>`;
  }
  const src = imageUrls.get(photo.path) || "";
  return `<div class="tile ${locked ? "locked" : ""} ${big ? "big" : ""}">
      <img alt="" data-path="${esc(photo.path)}" ${src ? `src="${src}"` : ""}>
      ${!locked && photo.edit?.effect ? effectHTML(photo.edit.effect) : ""}
      ${locked ? `<div class="lock"><span>🔒</span><b>Post yours to see</b></div>` : ""}
      ${photo.audio_path && !locked ? `<span class="voice-badge" title="Has a voice note">🎙️</span>` : ""}
      ${photoMusicOf(photo) && !locked ? `<span class="music-badge" title="Has a tune">🎵</span>` : ""}
      ${more && !locked ? `<span class="more-badge">+${more}</span>` : ""}
      ${!locked && (fresh ?? isNew(photo)) ? newHeart(fresh ? `data-new-day="${photo.day}" data-new-user="${photo.user_id}"` : `data-new-id="${photo.id}"`) : ""}
    </div>`;
}

function thumb(item, attrs = "") {
  const src = imageUrls.get(item.path) || "";
  return `<button class="thumb" ${attrs}><img alt="" data-path="${esc(item.path)}" ${src ? `src="${src}"` : ""}>${item.audio_path ? `<span class="voice-badge small">🎙️</span>` : ""}${photoMusicOf(item) ? `<span class="music-badge small">🎵</span>` : ""}${item.video_path ? `<span class="play-badge">▶</span>` : ""}${isNew(item) ? newHeart(`data-new-id="${item.id}"`) : ""}</button>`;
}

/** Small row of extra photos under a main tile on Today. */
function extrasStrip(day, userId, locked) {
  const ex = extrasOf(day, userId);
  if (!ex.length) return "";
  if (locked) return `<div class="strip-note muted">+${ex.length} more 🔒</div>`;
  const shown = ex.slice(0, 3);
  return `<div class="strip">
    ${shown.map((e) => thumb(e, `data-action="open-viewer" data-day="${day}" data-user="${userId}" data-id="${e.id}"`)).join("")}
    ${ex.length > 3 ? `<button class="thumb more" data-action="open-day" data-day="${day}">+${ex.length - 3}</button>` : ""}
  </div>`;
}

function timeOf(photo) {
  return new Date(photo.created_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function viewAuth() {
  const signup = state.authMode === "signup";
  return `<main class="auth">
    <div class="logo">💗</div>
    <h1>Daily Us</h1>
    <p class="muted">One photo a day, each.<br>Just the two of you.</p>
    ${api.mode === "demo" ? `<p class="demo-note">Demo mode: nothing leaves this phone. Type anything to look around.</p>` : ""}
    <form id="auth-form" class="card form">
      ${signup ? `<label>Your name<input name="name" autocomplete="given-name" required maxlength="40"></label>` : ""}
      <label>Email<input name="email" type="email" autocomplete="email" required></label>
      <label>Password<input name="password" type="password" autocomplete="${signup ? "new-password" : "current-password"}" required minlength="6"></label>
      <button class="btn primary" type="submit">${signup ? "Create account" : "Sign in"}</button>
    </form>
    <button class="link" data-action="toggle-auth">${signup ? "Already have an account? Sign in" : "New here? Create an account"}</button>
  </main>`;
}

function viewLoadError() {
  return `<main class="auth">
    <div class="logo">⚠️</div>
    <h1>Couldn't load</h1>
    <p class="muted">${esc(state.loadError)}</p>
    <button class="btn primary" data-action="retry">Try again</button>
    <button class="link" data-action="signout">Sign out</button>
  </main>`;
}

function viewNotMember() {
  return `<main class="auth">
    <div class="logo">🔒</div>
    <h1>This album is full</h1>
    <p class="muted">Daily Us is for two people, and both spots are already taken. If this is a mistake, sign in with the account you used before.</p>
    <button class="btn" data-action="signout">Sign out</button>
  </main>`;
}

function viewToday() {
  const t = today();
  const { mine, theirs } = entries(t);
  const s = streak();
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  return `<header class="top">
      <div><div class="eyebrow">${esc(dateLabel)}</div><h1>Today</h1></div>
      ${s > 0 ? `<div class="chip">🔥 ${s} day${s === 1 ? "" : "s"}</div>` : ""}
    </header>
    ${activeTripBanner()}
    ${questionCard()}
    <section class="pair">
      <figure>
        ${mine ? `<button class="tile-btn" data-action="open-viewer" data-day="${t}" data-user="${state.userId}" data-id="${mine.id}" aria-label="Open your photo">${tile(mine)}</button>` : tile(mine, { empty: "Your photo goes here" })}
        <figcaption><div class="fig-head"><b>You ${esc(mine?.mood || "")}</b>${state.organize && extrasOf(t, state.userId).length ? `<button class="link small arrange-link" data-action="arrange-day" data-day="${t}">↕ Arrange</button>` : ""}</div>${mine?.caption ? `<span>${esc(mine.caption)}</span>` : ""}${placeLine(mine)}${reactionSummary(mine)}</figcaption>
        ${extrasStrip(t, state.userId, false)}
      </figure>
      <figure>
        ${theirs && mine ? `<button class="tile-btn" data-action="open-viewer" data-day="${t}" data-user="${theirs.user_id}" data-id="${theirs.id}" aria-label="Open ${esc(partnerName())}'s photo">${tile(theirs)}</button>` : tile(theirs, { locked: !mine, empty: `Waiting for ${partnerName()}…` })}
        <figcaption><b>${esc(partnerName())} ${mine ? esc(theirs?.mood || "") : ""}</b>${mine && theirs?.caption ? `<span>${esc(theirs.caption)}</span>` : ""}${mine ? placeLine(theirs) + reactionSummary(theirs) : ""}</figcaption>
        ${partner() ? extrasStrip(t, partner().user_id, !mine) : ""}
      </figure>
    </section>
    ${newCard()}
    ${notesCard()}
    ${!partner() ? `<div class="card hint"><span>👋 Send ${api.mode === "demo" ? "" : "this app's link to "}your partner so they can create their account. You'll see their photos here once they post.</span></div>` : ""}
    ${mine && state.extrasEnabled ? `
    <section class="actions">
      <label class="btn primary ${state.adding ? "disabled" : ""}">
        ➕ Add more ${state.mods ? "photos or videos" : "photos"}
        <input class="file" type="file" accept="${extraAccept()}" multiple data-pick-extra data-day="${t}">
      </label>
      ${askPhotoOrVideo()
        ? `<button class="btn ${state.adding ? "disabled" : ""}" data-action="take-choice" data-day="${t}">📷 Take another</button>`
        : `<label class="btn ${state.adding ? "disabled" : ""}">
        📷 Take another
        <input class="file" type="file" accept="${extraAccept()}" capture="environment" data-pick-extra data-day="${t}">
      </label>`}
      <div class="retake-row muted">Change today's main photo:
        <label class="link inline ${state.posting ? "disabled" : ""}">Retake<input class="file" type="file" accept="image/*" capture="environment" data-pick></label>·
        <label class="link inline ${state.posting ? "disabled" : ""}">Library<input class="file" type="file" accept="image/*" data-pick></label>
      </div>
    </section>` : `
    <section class="actions">
      <label class="btn ${mine ? "" : "primary"} ${state.posting ? "disabled" : ""}">
        📷 ${mine ? "Retake" : "Take today's photo"}
        <input class="file" type="file" accept="image/*" capture="environment" data-pick>
      </label>
      <label class="btn ${state.posting ? "disabled" : ""}">
        🖼️ Choose from library
        <input class="file" type="file" accept="image/*" data-pick>
      </label>
    </section>`}
    ${countdownsCard()}
    ${onThisDayCard()}
    ${pushNudge()}
    ${installHint()}`;
}

function memoriesSwitcher() {
  const opts = [["days", "Days"], ["weeks", "Weeks"], ["months", "Months"], ...(state.mods ? [["trips", "Trips"]] : [])];
  return `<div class="segmented ${opts.length === 4 ? "four" : ""}" role="tablist">${opts.map(([id, label]) =>
    `<button role="tab" aria-selected="${state.memView === id}" class="${state.memView === id ? "on" : ""}" data-action="mem-view" data-view="${id}">${label}</button>`).join("")}</div>`;
}

function statsLine(st) {
  return `${st.together} of ${st.elapsed} day${st.elapsed === 1 ? "" : "s"} together · ${st.photoCount} photo${st.photoCount === 1 ? "" : "s"}${st.best > 1 ? ` · 🔥 ${st.best}` : ""}`;
}

/** The two photos of one day for recap grids, respecting today's lock. */
function dayPair(day) {
  const { mine, theirs } = entries(day);
  return { mine, theirs: theirs && !isHidden(theirs) ? theirs : null, lockedTheirs: !!theirs && isHidden(theirs) };
}

function miniTile(photo, locked = false) {
  if (locked) return `<div class="mini locked-mini">🔒</div>`;
  if (!photo) return `<div class="mini"></div>`;
  const src = imageUrls.get(photo.path) || "";
  return `<div class="mini"><img alt="" data-path="${esc(photo.path)}" ${src ? `src="${src}"` : ""}>${dayHasNew(photo.day, photo.user_id) ? newHeart(`data-new-day="${photo.day}" data-new-user="${photo.user_id}"`) : ""}</div>`;
}

function weekGrid(key, tappable = false) {
  const ds = periodDays("week", key);
  const letters = weekdayLetters();
  const pairs = ds.map(dayPair);
  const t = today();
  // Inside a week's page each tile opens its day (not in the Memories list, where the whole card is a button).
  const tap = (html, d) => tappable && d <= t
    ? `<button class="mini-btn" data-action="open-day" data-day="${d}" data-back="week:${key}" aria-label="${esc(dayTitle(d))}">${html}</button>` : html;
  return `<div class="week-grid">
    ${letters.map((l) => `<div class="wk-letter">${esc(l)}</div>`).join("")}
    ${pairs.map((p, i) => tap(miniTile(p.mine), ds[i])).join("")}
    ${pairs.map((p, i) => tap(miniTile(p.theirs, p.lockedTheirs), ds[i])).join("")}
  </div>`;
}

// Both moods side by side; a faint dot only stands in for a missing one when the other is there.
function moodPair(a, b, two) {
  if (!a && !b) return "";
  const one = (m) => m ? esc(m) : `<span class="mood-none">·</span>`;
  return two ? one(a) + one(b) : one(a);
}

function moodCalendar(key) {
  const cells = monthGrid(key);
  const t = today();
  const moodOf = (d, uid) => state.photos.find((p) => p.day === d && p.user_id === uid && !isHidden(p))?.mood || "";
  const pid = partner()?.user_id;
  const any = cells.some((d) => d && (moodOf(d, state.userId) || (pid && moodOf(d, pid))));
  if (!any && !state.dayNotesEnabled) return "";
  const back = `month:${key}`;
  return `<div class="card"><div class="ms-head"><b>Moods${state.dayNotesEnabled ? " & what we did" : ""}</b><span class="muted">you · ${esc(partnerName())}</span></div>
    ${state.dayNotesEnabled ? `<p class="muted small-text mood-hint">Tap a day to see it or write what you did 📝</p>` : ""}
    <div class="month-grid mood-grid">
    ${weekdayLetters().map((l) => `<div class="wk-letter">${esc(l)}</div>`).join("")}
    ${cells.map((d) => {
      if (!d) return `<div></div>`;
      const inner = `<span class="cal-num">${Number(d.slice(8))}</span>
        <span class="mood-pair">${moodPair(moodOf(d, state.userId), pid ? moodOf(d, pid) : "", !!pid)}</span>
        ${dayNote(d) ? `<span class="mood-note" aria-label="has a note">📝</span>` : ""}`;
      return d > t ? `<div class="mood-cell future">${inner}</div>`
        : `<button class="mood-cell" data-action="open-day" data-day="${d}" data-back="${back}" aria-label="${esc(dayTitle(d))}">${inner}</button>`;
    }).join("")}
  </div></div>`;
}

function monthCalendar(key, tappable = false) {
  const cells = monthGrid(key);
  const t = today();
  return `<div class="month-grid">
    ${weekdayLetters().map((l) => `<div class="wk-letter">${esc(l)}</div>`).join("")}
    ${cells.map((d) => {
      if (!d) return `<div></div>`;
      const p = dayPair(d);
      const imgs = [p.mine, p.theirs].filter(Boolean);
      const inner = `${imgs.map((ph) => `<img alt="" data-path="${esc(ph.path)}" ${imageUrls.get(ph.path) ? `src="${imageUrls.get(ph.path)}"` : ""}>`).join("")}
        <span class="cal-num ${imgs.length ? "on-photo" : ""}">${Number(d.slice(8))}</span>
        ${dayHasNew(d) ? newHeart(`data-new-day="${d}"`) : ""}`;
      const cls = `cal-cell ${d > t ? "future" : ""} ${imgs.length === 2 ? "two" : ""}`;
      return tappable && d <= t
        ? `<button class="${cls}" data-action="open-day" data-day="${d}" data-back="month:${key}" aria-label="${esc(dayTitle(d))}">${inner}</button>`
        : `<div class="${cls}">${inner}</div>`;
    }).join("")}
  </div>`;
}

function viewMemories() {
  const ds = days();
  if (!ds.length) {
    return `<header class="top"><h1>Memories</h1></header>
      <div class="empty-state"><div class="big-emoji">📸</div><p>Every day you post shows up here.</p></div>`;
  }
  const together = new Set(state.photos.map((p) => p.day)).size;
  let body;
  if (state.memView === "trips" && state.mods) {
    body = viewTrips();
  } else if (state.memView === "weeks" || state.memView === "months") {
    const kind = state.memView === "weeks" ? "week" : "month";
    body = `<section class="recaps">${periods(kind, state.photos, state.extras).map((key) => {
      const st = periodStats(periodDays(kind, key), state.photos, state.extras, state.userId);
      return `<div class="day-row-wrap"><button class="recap-card card" data-action="open-recap" data-kind="${kind}" data-key="${key}">
        <div class="recap-head"><b>${esc(periodTitle(kind, key))}</b><span class="chev">›</span></div>
        <div class="muted recap-stats">${esc(statsLine(st))}</div>
        ${kind === "week" ? weekGrid(key) : monthCalendar(key)}
      </button>${saveSetButton(`${kind}:${key}`, true)}</div>`;
    }).join("")}</section>`;
  } else {
    body = `<section class="days">
      ${ds.map((d) => {
        const { mine, theirs } = entries(d);
        const locked = d === today() && !mine;
        const p = partner()?.user_id;
        return `<div class="day-row-wrap"><button class="day-row" data-action="open-day" data-day="${d}">
          <div class="day-title">${esc(dayTitle(d))}${notesOnDay(d).length ? ` <span class="day-notes-chip">💌 ${notesOnDay(d).length}</span>` : ""}</div>
          <div class="pair small">
            ${tile(mine, { empty: "You skipped", more: extrasOf(d, state.userId).length })}
            ${tile(theirs, { locked, empty: `${partnerName()} skipped`, more: p ? extrasOf(d, p).length : 0, fresh: theirs ? dayHasNew(d) : null })}
          </div>
        </button>${saveDayButton(d, true)}</div>`;
      }).join("")}
    </section>`;
  }
  return `<header class="top"><div><div class="eyebrow">${together} day${together === 1 ? "" : "s"} of photos</div><h1>Memories</h1></div></header>
    ${state.memView === "days" ? milestonesCard() : ""}
    ${memoriesSwitcher()}
    ${body}`;
}

function viewSettings() {
  return `<header class="top"><h1>Settings</h1></header>
    <form id="name-form" class="card form names-form">
      <h2>Names</h2>
      <label>Your name<input name="name" maxlength="40" required value="${esc(me()?.display_name || "")}"></label>
      ${partner() ? `<p class="muted small">${esc(partnerOwnName())} sees this unless they give you a different name on their phone.</p>
      <label>${esc(partnerOwnName())}'s name on this phone<input name="nick" maxlength="40" placeholder="${esc(partnerOwnName())}" value="${esc(partnerNick())}"></label>
      <p class="muted small">Only changes it here. Leave it empty to use the name ${esc(partnerOwnName())} picked.</p>` : ""}
      <button class="btn" type="submit">Save names</button>
    </form>
    ${notificationsCard()}
    ${slideshowCard()}
    ${themeCard()}
    ${lockCard()}
    ${exportCard()}
    ${state.mods ? privacyCard() : ""}
    <div class="card list">
      <div class="row"><span>Signed in as</span><span class="muted">${esc(state.email)}</span></div>
      <div class="row"><span>Partner</span><span class="muted">${partner() ? esc(partnerName()) : "Not joined yet"}</span></div>
      <div class="row"><span>Photos</span><span class="muted">${state.photos.length + state.extras.length}</span></div>
    </div>
    ${installHint(true)}
    <div class="card list">
      <button class="row btn-row" data-action="refresh">↻ Sync now</button>
      <button class="row btn-row danger" data-action="signout">Sign out</button>
      ${api.mode === "demo" ? `<button class="row btn-row danger" data-action="reset-demo">Reset demo</button>` : ""}
    </div>
    <p class="footnote muted">Daily Us · your photos are private to the two of you.<br>Version ${APP_VERSION}<br>© 2026 The Daily Us Authors. All rights reserved.</p>`;
}

function isStandalone() {
  return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}

function installHint(always = false) {
  if (isStandalone()) return "";
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (state.installPrompt) {
    return `<div class="card hint"><span>📲 Put Daily Us on your home screen.</span><button class="btn small primary" data-action="install">Install</button></div>`;
  }
  if (ios) return `<div class="card hint"><span>📲 To get the app icon, tap <b>Share</b> <span class="share-glyph">⬆︎</span> then <b>Add to Home Screen</b>.</span></div>`;
  if (always) return `<div class="card hint"><span>📲 To get the app icon, open your browser menu <b>⋮</b> and tap <b>Add to Home screen</b> or <b>Install app</b>.</span></div>`;
  return "";
}

function tabBar() {
  const tabs = [["today", "📷", "Today"], ["memories", "💞", "Memories"],
    ...(state.chatEnabled && partner() ? [["chat", "💬", "Chat"]] : []), ["settings", "⚙️", "Settings"]];
  const unread = unreadChat();
  const fresh = newItems(), t = today();
  const count = { chat: unread, today: fresh.filter((i) => i.day === t).length, memories: fresh.filter((i) => i.day !== t).length };
  const badge = (id) => {
    const n = count[id] || 0;
    if (!n) return "";
    if (id === "chat") return `<i class="tab-badge">${n > 9 ? "9+" : n}</i>`;
    return `<i class="tab-heart">${HEART_SVG}<b>${n > 9 ? "9+" : n}</b></i>`;
  };
  return `<nav class="tabbar">${tabs.map(([id, icon, label]) =>
    `<button data-action="tab" data-tab="${id}" class="${state.tab === id ? "active" : ""}" aria-label="${label}${count[id] ? `, ${count[id]} new` : ""}">
      <span class="tab-icon">${icon}${badge(id)}</span><span>${label}</span></button>`).join("")}</nav>`;
}

function render() {
  if (!state.userId) {
    $app.innerHTML = viewAuth();
  } else if (state.loadError) {
    $app.innerHTML = viewLoadError();
  } else if (!isMember()) {
    $app.innerHTML = viewNotMember();
  } else {
    if (state.tab === "chat" && !(state.chatEnabled && partner())) state.tab = "today";
    const chatFocused = document.activeElement?.id === "chat-input";
    const body = state.tab === "memories" ? viewMemories() : state.tab === "settings" ? viewSettings() : state.tab === "chat" ? viewChat() : viewToday();
    $app.innerHTML = `${api.mode === "demo" ? `<div class="demo-banner">Demo mode: photos stay on this device</div>` : ""}
      <main class="screen ${state.tab === "chat" ? "chat-screen" : ""}">${body}</main>${tabBar()}`;
    document.body.classList.toggle("chat-mode", state.tab === "chat");
    if (state.tab === "chat") afterChatRender(chatFocused);
  }
  hydrateImages($app);
  hydrateDrawings($app);
}

// ---------- overlays ----------

function openOverlay(html) {
  $overlay.innerHTML = `<div class="sheet-backdrop" data-action="close-overlay"></div><div class="sheet">${html}</div>`;
  $overlay.classList.add("open");
  document.body.classList.add("no-scroll");
  hydrateImages($overlay);
  hydrateDrawings($overlay);
}

function closeOverlay() {
  stopClipPreview();
  clipSheet = null;
  state.openDayKey = null;
  $overlay.classList.remove("open");
  $overlay.innerHTML = "";
  document.body.classList.remove("no-scroll");
  exportJob = null; // closing the download screen stops the download
  daySave = null;
  lockIfDue();
}

let draft = null; // { original, blob, url, edit }

function openCompose(blob, day = null) {
  if (draft) URL.revokeObjectURL(draft.url);
  if (day === today()) day = null;
  draft = { original: blob, blob, url: URL.createObjectURL(blob), edit: null, mood: null, place: null, day, music: null, blur: false };
  openOverlay(`
    <div class="sheet-head">
      <button class="link" data-action="${day ? "compose-back" : "close-overlay"}">Cancel</button>
      <b>${day ? `Photo for ${esc(fmtDay(day))}` : "Today's photo"}</b>
      <button class="link strong" data-action="post">Share</button>
    </div>
    <img class="preview" id="compose-preview" src="${draft.url}" alt="Preview">
    <div class="compose-tools">
      <button class="btn decorate-btn" data-action="decorate">✨ Decorate</button>
      ${voiceButton(draft.audio, `data-action="record-voice"`)}
    </div>
    ${metaBox(draft)}
    <textarea id="caption" rows="2" maxlength="500" placeholder="Add a caption (optional)${day ? "" : ` · ${esc(questionFor(today()))}`}"></textarea>
    ${musicPicker(null, "draft")}
    ${blurSwitch(false, "draft")}`);
}

// ---------- voice notes ----------

const voiceAvailable = () => state.voiceEnabled && canRecord();

function voiceButton(audio, attrs) {
  if (!voiceAvailable()) return "";
  return `<button class="btn voice-btn ${audio ? "has" : ""}" ${attrs}>${audio ? (audio.seconds ? `🎙️ ${fmtTime(audio.seconds)} ✓` : "🎙️ Voice note ✓") : "🎙️ Voice note"}</button>`;
}

async function recordFor(target, rerender) {
  const r = await openRecorder(target.audio || null);
  if (r === null) return;
  target.audio = r === "remove" ? null : r;
  rerender();
}

function refreshComposeVoice() {
  const b = document.querySelector('[data-action="record-voice"]');
  if (b) b.outerHTML = voiceButton(draft?.audio, `data-action="record-voice"`);
}

let playingNote = null; // { audio, button }
async function toggleVoiceNote(path, button) {
  if (playingNote) {
    const same = playingNote.path === path;
    playingNote.audio.pause();
    playingNote.button.textContent = "▶ 🎙️ Voice note";
    playingNote = null;
    if (same) return;
  }
  button.textContent = "Loading…";
  try {
    if (!imageUrls.has(path)) imageUrls.set(path, URL.createObjectURL(await api.loadImage(path)));
    const audio = new Audio(imageUrls.get(path));
    playingNote = { audio, button, path };
    audio.onended = () => { if (playingNote?.audio === audio) { button.textContent = "▶ 🎙️ Voice note"; playingNote = null; } };
    await audio.play();
    button.textContent = "⏸ 🎙️ Playing…";
  } catch (e) {
    button.textContent = "▶ 🎙️ Voice note";
    playingNote = null;
    toast(`Couldn't play the voice note: ${friendlyError(e)}`);
  }
}

function stopVoiceNote() {
  if (!playingNote) return;
  playingNote.audio.pause();
  playingNote = null;
}

function decoratePhrases() {
  const d = new Date();
  const n = streak();
  return [
    d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }),
    "Good morning ☀️", "Good night 🌙", "Miss you 💕", "Love you ❤️", "Thinking of you",
    "Wish you were here", "Date night 🍷", "Coffee first ☕", "Us 💑", "Hi cutie 😘",
    ...(n > 1 ? [`${n} day streak 🔥`] : []),
  ];
}

async function decorate() {
  if (!draft) return;
  const result = await openEditor(draft.original, { edit: draft.edit, phrases: decoratePhrases() });
  if (!result || !draft) return;
  URL.revokeObjectURL(draft.url);
  draft.blob = result.blob;
  draft.edit = result.edit;
  draft.url = URL.createObjectURL(result.blob);
  const img = document.getElementById("compose-preview");
  if (img) img.src = draft.url;
}

// ================= mods: reactions, notes, prompts, memories, trips… =================

const nameOf = (uid) => (uid === state.userId ? "You" : partnerName());
const kindOf = (item) => item.kind || (state.photos.some((p) => p.id === item.id) ? "main" : "extra");
const fmtDay = (day) => parseDay(day).toLocaleDateString(undefined, { month: "short", day: "numeric" });
function findItem(id, kind) {
  const list = kind === "main" ? state.photos : kind === "note" ? state.notes : state.extras;
  const it = list.find((x) => x.id === id);
  return it ? { ...it, kind } : null;
}
function refreshOpenViews() {
  // Redrawing the reactions would empty a comment you're halfway through typing: keep it, and your place in it.
  const typed = [...document.querySelectorAll("form[data-comment-form]")].map((f) => {
    const input = f.querySelector("input[name=c]");
    return { id: f.dataset.id, value: input?.value || "", focused: document.activeElement === input,
             start: input?.selectionStart, end: input?.selectionEnd };
  }).filter((t) => t.value || t.focused);
  render();
  if (viewer) renderViewer();
  // reactions shown on an open love note or drawing
  document.querySelectorAll("[data-note-react]").forEach((host) => {
    const n = state.notes.find((x) => x.id === host.dataset.noteReact);
    if (n) host.innerHTML = reactionsPanel({ ...n, kind: "note" }, { voice: host.dataset.voice !== "no" });
  });
  for (const t of typed) {
    const input = document.querySelector(`form[data-comment-form][data-id="${CSS.escape(t.id)}"] input[name=c]`);
    if (!input) continue;
    input.value = t.value;
    if (t.focused) { input.focus({ preventScroll: true }); try { input.setSelectionRange(t.start ?? t.value.length, t.end ?? t.value.length); } catch {} }
  }
}

// ---------- reactions, comments, voice reactions ----------
const QUICK = ["❤️", "😍", "🥰", "😘", "😂", "🤣", "🥹", "😭", "😮", "😢", "🔥", "👏", "🙌", "💯", "💕"];
const reactionsFor = (id) => state.reactions.filter((r) => r.item_id === id);

function reactionSummary(item) {
  if (!state.mods || !item) return "";
  const rs = reactionsFor(item.id);
  if (!rs.length) return "";
  const emojis = [...new Set(rs.filter((r) => r.emoji).map((r) => r.emoji))].slice(0, 4).join("");
  const talk = rs.filter((r) => r.comment || r.audio_path).length;
  return `<span class="react-sum">${esc(emojis)}${talk ? ` 💬 ${talk}` : ""}</span>`;
}

function reactionsPanel(item, { voice = true } = {}) {
  if (!state.mods) return "";
  const kind = kindOf(item);
  const rs = reactionsFor(item.id);
  const counts = {};
  for (const r of rs) if (r.emoji) counts[r.emoji] = (counts[r.emoji] || 0) + 1;
  const mine = new Set(rs.filter((r) => r.emoji && r.user_id === state.userId).map((r) => r.emoji));
  const extra = Object.keys(counts).filter((e) => !QUICK.includes(e));
  const talk = rs.filter((r) => r.comment || r.audio_path);
  const attrs = `data-id="${item.id}" data-kind="${kind}"`;
  return `<div class="reactions">
    <div class="react-row">
      ${voice && voiceAvailable() ? `<button class="react-btn" data-action="react-voice" ${attrs} aria-label="Voice reaction">🎙️</button>` : ""}
      ${[...QUICK, ...extra].map((e) => `<button class="react-btn ${mine.has(e) ? "on" : ""}" data-action="react" ${attrs} data-emoji="${esc(e)}">${esc(e)}${counts[e] ? `<small>${counts[e]}</small>` : ""}</button>`).join("")}
    </div>
    ${talk.length ? `<div class="comments">${talk.map((r) => `
      <div class="comment"><b>${esc(nameOf(r.user_id))}</b>
        ${r.comment ? `<span>${esc(r.comment)}</span>` : ""}
        ${r.audio_path ? `<button class="btn small voice-play" data-action="play-voice" data-path="${esc(r.audio_path)}">▶ 🎙️ Voice note</button>` : ""}
        ${r.user_id === state.userId ? `<button class="c-del" data-action="unreact" data-rid="${r.id}" aria-label="Delete">✕</button>` : ""}
      </div>`).join("")}</div>` : ""}
    <form class="comment-form" data-comment-form ${attrs}>
      <input name="c" maxlength="500" placeholder="Add a comment…" autocomplete="off">
      <button class="btn small" type="submit">Send</button>
    </form>
  </div>`;
}

async function toggleReaction(id, kind, emoji) {
  const existing = state.reactions.find((r) => r.item_id === id && r.user_id === state.userId && r.emoji === emoji);
  try {
    if (existing) {
      state.reactions = state.reactions.filter((r) => r.id !== existing.id);
      refreshOpenViews();
      await api.remove("reactions", existing);
    } else {
      const item = findItem(id, kind);
      if (!item) return;
      const r = await api.addReaction({ item, emoji });
      state.reactions.push(r);
      refreshOpenViews();
    }
  } catch (e) { toast(friendlyError(e)); await refresh(); }
}

async function addComment(id, kind, text) {
  const item = findItem(id, kind);
  if (!item || !text) return;
  const r = await api.addReaction({ item, comment: text });
  state.reactions.push(r);
  refreshOpenViews();
}

async function voiceReaction(id, kind) {
  const item = findItem(id, kind);
  if (!item) return;
  const rec = await openRecorder(null);
  if (!rec || rec === "remove") return;
  toast("Sending…", 30000);
  try {
    const r = await api.addReaction({ item, audio: rec });
    state.reactions.push(r);
    toast("Voice reaction sent 🎙️");
    refreshOpenViews();
  } catch (e) { toast(`Couldn't send: ${friendlyError(e)}`, 5000); }
}

async function removeReaction(rid) {
  const r = state.reactions.find((x) => x.id === rid);
  if (!r || !confirm("Delete this?")) return;
  state.reactions = state.reactions.filter((x) => x.id !== rid);
  refreshOpenViews();
  try { await api.remove("reactions", r); } catch (e) { toast(friendlyError(e)); await refresh(); }
}

// ---------- question of the day ----------
function questionCard() {
  return `<section class="card question"><div class="eyebrow">Today's question</div><b>${esc(questionFor(today()))}</b></section>`;
}

// ---------- vanishing chat ----------
// A message vanishes once the person it's for has read it and left the chat.
const readThisVisit = new Set(); // messages to me that I read during this visit to the chat

const unreadChat = () => state.messages.filter((m) => m.to_user === state.userId && !m.read_at).length;

function visibleMessages() {
  return state.messages
    .filter((m) => !(m.to_user === state.userId && m.read_at && !readThisVisit.has(m.id))) // read before: already gone
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

function viewChat() {
  const name = esc(partnerName());
  const list = visibleMessages();
  const lastMine = [...list].reverse().find((m) => m.from_user === state.userId);
  const time = (m) => esc(new Date(m.created_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }));
  return `<div class="chat-view">
    <header class="chat-head"><h1>${name} <span>💕</span></h1><p>Messages vanish once they've been read 🌙</p></header>
    <div class="chat-list">${list.length ? list.map((m) => {
      const mine = m.from_user === state.userId;
      return `<div class="bubble ${mine ? "mine" : "theirs"}"><span class="bubble-text">${esc(m.body)}</span>
        <span class="bubble-meta">${time(m)}${mine && m.id === lastMine?.id ? ` · ${m.read_at ? "Seen 💕" : "Sent"}` : ""}</span></div>`;
    }).join("") : `<div class="chat-empty"><div class="big-emoji">💌</div><p>Say something sweet to ${name}.<br>Once it's read, it disappears.</p></div>`}</div>
    <form class="chat-compose" data-chat-form>
      <input id="chat-input" name="m" maxlength="1000" placeholder="Message ${name}…" autocomplete="off" enterkeyhint="send" value="${esc(state.chatDraft)}">
      <button class="chat-send" type="submit" aria-label="Send">➤</button>
    </form>
  </div>`;
}

/** Opening the chat: anything read on an earlier visit is gone for good. */
function enterChat() {
  readThisVisit.clear();
  vanishReadMessages();
}

// Messages I've read that the server hasn't heard about yet. Kept on the phone, so a "read" that
// got lost (no signal, the app put to sleep mid-send) is sent again later instead of the message
// staying on the other phone forever.
const READ_KEY = "daily-us-chat-read";
const readPending = new Set((() => { try { return JSON.parse(localStorage.getItem(READ_KEY) || "[]"); } catch { return []; } })());
const saveReadPending = () => { try { localStorage.setItem(READ_KEY, JSON.stringify([...readPending])); } catch {} };
const sendingRead = new Map(); // id -> promise, so one message isn't sent twice at once

/** Tells the server a message to me was read. Resolves true once it's stamped there. */
function sendRead(m) {
  if (sendingRead.has(m.id)) return sendingRead.get(m.id);
  const p = api.update("messages", m.id, { read_at: m.read_at || new Date().toISOString() })
    .then((row) => {
      if (!row?.read_at) return false;
      m.read_at = row.read_at;
      readPending.delete(m.id); saveReadPending();
      return true;
    })
    .catch(() => false)
    .finally(() => sendingRead.delete(m.id));
  sendingRead.set(m.id, p);
  return p;
}

/** After loading messages: re-send reads that didn't get through, and forget ones that are gone. */
function syncChatReads() {
  for (const m of state.messages) {
    if (m.to_user !== state.userId || m.read_at || !readPending.has(m.id)) continue;
    m.read_at = new Date().toISOString(); // already read on this phone: don't show it as new again
    sendRead(m);
  }
  let changed = false;
  for (const id of readPending) if (!state.messages.some((m) => m.id === id)) { readPending.delete(id); changed = true; }
  if (changed) saveReadPending();
  // read on an earlier visit but still here (its delete didn't get through): finish the job
  if (state.messages.some((m) => m.to_user === state.userId && m.read_at && !readThisVisit.has(m.id))) vanishReadMessages({ keepThisVisit: true });
}

/** Marks what's on screen as read, keeps the newest message in view. */
function afterChatRender(refocus) {
  const input = document.getElementById("chat-input");
  if (refocus && input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  window.scrollTo(0, document.body.scrollHeight);
  if (document.visibilityState !== "visible") return;
  const now = new Date().toISOString();
  let marked = false;
  for (const m of state.messages) {
    if (m.to_user !== state.userId || m.read_at) continue;
    m.read_at = now;
    readThisVisit.add(m.id);
    readPending.add(m.id); marked = true;
    sendRead(m);
  }
  if (marked) saveReadPending();
  // the tab badge may have just changed
  const badge = document.querySelector(".tabbar .tab-badge");
  if (badge && !unreadChat()) badge.remove();
}

/** Deletes the messages I've read (for both of us). The server only lets a read message be
 *  deleted, so the "read" has to land first; if it can't yet, the next load tries again. */
function vanishReadMessages({ keepThisVisit = false } = {}) {
  const gone = state.messages.filter((m) => m.to_user === state.userId && m.read_at && !(keepThisVisit && readThisVisit.has(m.id)));
  if (!gone.length) return;
  state.messages = state.messages.filter((m) => !gone.includes(m));
  if (!keepThisVisit) readThisVisit.clear();
  for (const m of gone) {
    (readPending.has(m.id) ? sendRead(m) : Promise.resolve(true))
      .then((ok) => ok && api.remove("messages", m))
      .catch(() => {});
  }
}

async function sendChat(text) {
  if (!partner() || !text) return;
  const m = await api.insert("messages", { from_user: state.userId, to_user: partner().user_id, body: text });
  state.messages.push(m);
  state.chatDraft = "";
  render();
  document.getElementById("chat-input")?.focus();
}

// ---------- love notes ----------
function notesCard() {
  if (!state.mods || !partner()) return "";
  const t = today();
  const posted = !!entries(t).mine;
  // All waiting notes, unopened first, then the newest; past two they scroll inside their box so the page stays short.
  const waiting = state.notes.filter((n) => n.to_user === state.userId && (n.day === t || !n.opened_at));
  const incoming = waiting
    .sort((a, b) => (!a.opened_at === !b.opened_at ? 0 : a.opened_at ? 1 : -1) || b.created_at.localeCompare(a.created_at));
  const extra = 0;
  const sent = state.notes.filter((n) => n.from_user === state.userId && n.day === t);
  const notes = incoming.map((n) => {
    if (isDrawing(n.drawing)) return drawingNote(n);
    if (n.day === t && !posted) return `<div class="note locked">💌 <b>${esc(partnerName())} left you a love note.</b><span class="muted">Post today's photo to open it 🔒</span></div>`;
    if (!n.opened_at) return `<button class="note sealed" data-action="open-note" data-id="${n.id}">💌 <b>A love note from ${esc(partnerName())}</b><span>Tap to open</span></button>`;
    const tap = state.noteReactions || state.organize;
    return `<button class="note open ${tap ? "tappable" : ""}" ${tap ? `data-action="note-sheet" data-id="${n.id}"` : ""}>
      <span class="note-from">💌 From ${esc(partnerName())}${n.starred && state.organize ? ` <span class="note-fav" aria-label="Favorite">⭐</span>` : ""}</span><span class="note-text">${esc(n.body)}</span>${noteReactLine(n)}</button>`;
  }).join("");
  const shown = new Set(incoming.map((n) => n.id));
  const history = noteHistory();
  const moreInHistory = extra > 0 || (state.organize ? history.length > 0 : history.some((n) => !shown.has(n.id)));
  const sentText = sentStatus(sent);
  return `<section class="card notes-card">${incoming.length ? scrollBox(notes, incoming.length, "notes") : ""}
    <div class="note-actions">
      <button class="btn small" data-action="write-note">💌 ${sent.length ? "Write another love note" : "Leave a love note"}</button>
      ${state.drawEnabled ? `<button class="btn small" data-action="draw-note">✏️ Draw</button>` : ""}
    </div>
    ${sent.length ? `<p class="muted small">${sentText}</p>` : ""}
    ${moreInHistory ? `<div class="note-actions">
      <button class="btn small" data-action="all-notes" data-show="all">💌 ${extra > 0 ? `${extra} more · ` : ""}All your love notes</button>
      ${state.organize ? `<button class="btn small" data-action="all-notes" data-show="favorites">⭐ Favorites</button>` : ""}
    </div>` : ""}
  </section>`;
}

/** "1 note waiting for Sam · Sam opened your drawing 💕" — only unopened ones count as waiting. */
function sentStatus(sent) {
  const name = esc(partnerName());
  const waiting = sent.filter((n) => !n.opened_at), opened = sent.filter((n) => n.opened_at);
  const words = (list) => {
    const d = list.filter((n) => isDrawing(n.drawing)).length, w = list.length - d;
    return [w && (w === 1 ? "1 note" : `${w} notes`), d && (d === 1 ? "1 drawing" : `${d} drawings`)].filter(Boolean).join(" and ");
  };
  const parts = [];
  if (waiting.length) {
    // written notes stay locked until they've posted today's photo; drawings don't
    const lockedNote = waiting.some((n) => !isDrawing(n.drawing)) && !entries(today()).theirs;
    parts.push(`${words(waiting)} waiting for ${name}${lockedNote ? " (they can open notes after they post)" : ""}.`);
  }
  if (opened.length) {
    parts.push(opened.length === 1
      ? `${name} opened your ${isDrawing(opened[0].drawing) ? "drawing" : "note"} 💕`
      : `${name} opened ${words(opened)} 💕`);
  }
  return parts.join(" ");
}

// ---------- drawings (kept with the love notes) ----------
function drawingNote(n) {
  const from = n.from_user === state.userId ? "You" : partnerName();
  if (!n.opened_at && n.to_user === state.userId) {
    return `<button class="note sealed" data-action="open-note" data-id="${n.id}">✏️ <b>${esc(from)} drew you something</b><span>Tap to watch</span></button>`;
  }
  return `<button class="note open drawing-note" data-action="view-drawing" data-id="${n.id}">
    <span class="dthumb" data-dthumb="${n.id}"></span>
    <span><span class="note-from">✏️ From ${esc(from)}</span><span class="muted small">Tap to watch it again</span>${noteReactLine(n)}</span>
  </button>`;
}

/** Reactions on a note, in a line: "❤️😂 · 💬 2", or a hint to react. */
function noteReactLine(n) {
  if (!state.noteReactions) return "";
  const rs = reactionsFor(n.id);
  if (!rs.length) return n.to_user === state.userId ? `<span class="muted small note-react-hint">Tap to react 💕</span>` : "";
  return `<span class="note-react-line">${reactionSummary(n)}</span>`;
}

function hydrateDrawings(root) {
  root.querySelectorAll("[data-dthumb]").forEach((el) => {
    if (el.firstChild) return;
    const n = state.notes.find((x) => x.id === el.dataset.dthumb);
    if (n && isDrawing(n.drawing)) el.appendChild(drawingThumb(n.drawing, Number(el.dataset.w) || 54));
  });
}

/** Every note and drawing you can look back at: ones you sent, and ones sent to you that you've opened. */
// Sort key: your own order if you've moved it, otherwise newest first.
const noteKey = (n) => n.position ?? -Date.parse(n.created_at) / 1000;
function noteHistory() {
  return state.notes.filter((n) => n.from_user === state.userId || (n.to_user === state.userId && n.opened_at))
    .sort((a, b) => (b.starred === true) - (a.starred === true) || noteKey(a) - noteKey(b));
}

let notesView = { show: "all", reorder: false };
function allNotes(show = notesView.show, reorder = false) {
  notesView = { show, reorder: reorder && state.organize };
  const all = noteHistory();
  const hasDrawings = all.some((n) => isDrawing(n.drawing)), hasNotes = all.some((n) => !isDrawing(n.drawing));
  if (show === "favorites" && !state.organize) show = "all";
  const list = all.filter((n) => show === "all" || (show === "favorites" ? n.starred : (show === "drawings") === isDrawing(n.drawing)));
  const tabs = [["all", "All"], ...(hasDrawings && hasNotes ? [["notes", "💌 Notes"], ["drawings", "✏️ Drawings"]] : []), ...(state.organize ? [["favorites", "⭐ Favorites"]] : [])];
  const empty = show === "favorites" ? "No favorites yet. Tap ☆ on a love note or drawing to add it here." : "Nothing here yet.";
  const date = (n) => esc(new Date(n.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: new Date(n.created_at).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }));
  const who = (n) => (n.from_user === state.userId ? `To ${esc(partnerName())}` : `From ${esc(partnerName())}`);
  const status = (n) => (n.from_user === state.userId ? (n.opened_at ? " · opened 💕" : " · not opened yet") : "");
  const item = (n) => isDrawing(n.drawing)
    ? `<button class="note open drawing-note" data-action="view-drawing" data-id="${n.id}">
        <span class="dthumb" data-dthumb="${n.id}"></span>
        <span><span class="note-from">✏️ ${who(n)}</span><span class="muted small">${date(n)}${status(n)} · tap to watch</span>${noteReactLine(n)}</span>
      </button>`
    : `<button class="note open ${state.noteReactions ? "tappable" : ""}" ${state.noteReactions ? `data-action="note-sheet" data-id="${n.id}"` : ""}>
        <span class="note-from">💌 ${who(n)} <span class="muted small">· ${date(n)}${status(n)}</span></span><span class="note-text">${esc(n.body)}</span>${noteReactLine(n)}</button>`;
  const row = (n) => state.organize ? `<div class="hist-row ${n.starred ? "starred" : ""}" data-id="${n.id}">
      ${item(n)}
      <div class="hist-side">
        ${notesView.reorder ? `<span class="drag-handle" aria-label="Drag to move">⠿</span>`
          : starBtn(n)}
      </div></div>` : item(n);
  const editBtn = state.organize && list.length > 1
    ? `<button class="link" data-action="notes-reorder">${notesView.reorder ? "Done" : "↕ Reorder"}</button>` : "<span></span>";
  openOverlay(`
    <div class="sheet-head"><button class="link" data-action="close-overlay">Close</button><b>Love notes</b>${editBtn}</div>
    <div class="sheet-scroll">
      ${tabs.length > 1 ? `<div class="segmented mini-seg notes-filter">${tabs.map(([v, l]) =>
        `<button class="${show === v ? "on" : ""}" data-action="all-notes" data-show="${v}">${l}</button>`).join("")}</div>` : ""}
      ${notesView.reorder ? `<p class="muted small reorder-hint">Drag ⠿ to move. Starred ones stay at the top.</p>` : ""}
      <div class="notes-history ${notesView.reorder ? "reordering" : ""}">${list.map(row).join("") || `<p class="muted small">${empty}</p>`}</div>
    </div>`);
  if (notesView.reorder) {
    makeSortable($overlay.querySelector(".notes-history"), ".hist-row", ".drag-handle", (ids, movedId) => moveNote(ids, movedId));
  }
}

/** ☆/⭐ to keep a note or drawing in the favorites (at the top of "All your love notes"). */
const canStar = (n) => state.organize && (n.from_user === state.userId || (n.to_user === state.userId && n.opened_at));
const starBtn = (n, cls = "") => `<button class="note-star ${cls} ${n.starred ? "on" : ""}" data-action="star-note" data-id="${n.id}" data-star-for="${n.id}"
  aria-pressed="${!!n.starred}" aria-label="${n.starred ? "Remove from favorites" : "Add to favorites"}">${n.starred ? "⭐" : "☆"}</button>`;
function showStar(n) {
  document.querySelectorAll(`[data-star-for="${n.id}"]`).forEach((b) => {
    b.classList.toggle("on", !!n.starred); b.textContent = n.starred ? "⭐" : "☆";
    b.setAttribute("aria-pressed", String(!!n.starred)); b.setAttribute("aria-label", n.starred ? "Remove from favorites" : "Add to favorites");
  });
  if ($overlay.querySelector(".notes-history")) allNotes(notesView.show, notesView.reorder); // re-sort the list
}
async function starNote(id) {
  const n = state.notes.find((x) => x.id === id);
  if (!n) return;
  n.starred = !n.starred;
  showStar(n);
  if (n.starred && !$overlay.querySelector(".notes-history")) toast("Saved to Favorites ⭐");
  try { await api.update("notes", id, { starred: n.starred }); }
  catch (e) { n.starred = !n.starred; showStar(n); toast(friendlyError(e)); }
}

/** A note was dragged to a new place: give it a key between its new neighbours (in its own group). */
async function moveNote(ids, movedId) {
  const n = state.notes.find((x) => x.id === movedId);
  if (!n) return;
  const same = ids.map((id) => state.notes.find((x) => x.id === id)).filter((x) => x && !!x.starred === !!n.starred);
  const i = same.findIndex((x) => x.id === movedId);
  const prev = same[i - 1], next = same[i + 1];
  const position = prev && next ? (noteKey(prev) + noteKey(next)) / 2 : prev ? noteKey(prev) + 1 : next ? noteKey(next) - 1 : 0;
  const before = n.position;
  n.position = position;
  allNotes(notesView.show, true);
  try { await api.update("notes", movedId, { position }); }
  catch (e) { n.position = before; allNotes(notesView.show, true); toast(friendlyError(e)); }
}

// ---------- arrange a day's photos ----------
function arrangeDay(day) {
  const main = state.photos.find((p) => p.day === day && p.user_id === state.userId);
  const ex = extrasOf(day, state.userId);
  const pic = (item) => {
    const src = imageUrls.get(item.path) || "";
    return `<span class="arr-thumb"><img alt="" data-path="${esc(item.path)}" ${src ? `src="${src}"` : ""}>${item.video_path ? `<span class="play-badge">▶</span>` : ""}</span>`;
  };
  const label = (item) => esc(item.caption || (item.video_path ? "Video" : "Photo"));
  openOverlay(`
    <div class="sheet-head"><button class="link" data-action="open-day-again" data-day="${day}">‹ Back</button><b>Arrange</b><span></span></div>
    <div class="sheet-scroll">
      <p class="muted small">Drag ⠿ to change the order. “Make main” swaps a photo with your main one. Reactions stay with their photo.</p>
      ${main ? `<div class="arr-row arr-main">${pic(main)}<span class="arr-label"><b>⭐ Main photo</b><span class="muted small">${label(main)}</span></span></div>` : ""}
      <div class="arr-list">${ex.map((e) => `<div class="arr-row" data-id="${e.id}">${pic(e)}
        <span class="arr-label">${label(e)}</span>
        ${main && !e.video_path ? `<button class="btn small" data-action="make-main" data-id="${e.id}" data-day="${day}">Make main</button>` : ""}
        <span class="drag-handle" aria-label="Drag to move">⠿</span></div>`).join("")}</div>
    </div>`);
  makeSortable($overlay.querySelector(".arr-list"), ".arr-row", ".drag-handle", (ids) => saveExtrasOrder(day, ids));
}

async function saveExtrasOrder(day, ids) {
  const changed = [];
  ids.forEach((id, i) => {
    const e = state.extras.find((x) => x.id === id);
    if (e && e.position !== i) { changed.push({ e, before: e.position }); e.position = i; }
  });
  render();
  try { await Promise.all(changed.map(({ e }) => api.update("extras", e.id, { position: e.position }))); }
  catch (err) { changed.forEach(({ e, before }) => (e.position = before)); toast(friendlyError(err)); arrangeDay(day); }
}

async function makeMain(id, day) {
  const e = state.extras.find((x) => x.id === id);
  if (!e) return;
  try {
    await api.makeMain(e);
    await loadAll();
    render();
    arrangeDay(day);
    toast("Main photo changed ⭐");
  } catch (err) { toast(friendlyError(err), 5000); }
}

/**
 * Drag-to-reorder for a list (works with fingers and a mouse). Only the handle starts a drag.
 * onDrop(ids, movedId) gets the new order of row ids.
 */
function makeSortable(list, rowSel, handleSel, onDrop) {
  if (!list) return;
  let drag = null;
  list.addEventListener("pointerdown", (e) => {
    const handle = e.target.closest(handleSel);
    if (!handle) return;
    const row = handle.closest(rowSel);
    if (!row) return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    drag = { row, handle, id: e.pointerId, startY: e.clientY, start: [...list.querySelectorAll(rowSel)].map((r) => r.dataset.id).join() };
    row.classList.add("dragging");
  });
  list.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const rows = [...list.querySelectorAll(rowSel)].filter((r) => r !== drag.row);
    const after = rows.find((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
    if (after) { if (after.previousElementSibling !== drag.row) list.insertBefore(drag.row, after); }
    else if (list.lastElementChild !== drag.row) list.appendChild(drag.row);
    // keep the dragged row under the finger near the screen edges
    const sc = list.closest(".sheet-scroll");
    if (sc) { const b = sc.getBoundingClientRect(); if (e.clientY < b.top + 40) sc.scrollTop -= 8; else if (e.clientY > b.bottom - 40) sc.scrollTop += 8; }
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.row.classList.remove("dragging");
    const ids = [...list.querySelectorAll(rowSel)].map((r) => r.dataset.id);
    const moved = drag.row.dataset.id, changed = ids.join() !== drag.start;
    drag = null;
    if (changed) onDrop(ids, moved);
  };
  list.addEventListener("pointerup", end);
  list.addEventListener("pointercancel", end);
}

let drawingShowing = false;
const drawingsSeen = new Set();
/** Pops up (and plays) any new drawing from your partner when you open the app. */
async function showNewDrawings() {
  if (drawingShowing || !state.userId || document.visibilityState !== "visible") return;
  if (document.querySelector(".editor") || $overlay.classList.contains("open")) return; // don't interrupt; next time
  const n = state.notes.find((x) => x.to_user === state.userId && !x.opened_at && isDrawing(x.drawing) && !drawingsSeen.has(x.id));
  if (!n) return;
  drawingShowing = true;
  drawingsSeen.add(n.id);
  try {
    await watchDrawing(n);
  } finally {
    drawingShowing = false;
  }
  showNewDrawings();
}

async function watchDrawing(n) {
  if (!n.opened_at && n.to_user === state.userId) {
    n.opened_at = new Date().toISOString();
    api.update("notes", n.id, { opened_at: n.opened_at }).catch(() => {});
  }
  const from = n.from_user === state.userId ? "You" : partnerName();
  let below = null;
  if (state.noteReactions) {
    below = document.createElement("div");
    below.className = "draw-reactions";
    below.dataset.noteReact = n.id;
    below.dataset.voice = "no"; // the voice recorder would open behind the full-screen viewer
    below.innerHTML = reactionsPanel({ ...n, kind: "note" }, { voice: false });
  }
  let side = null;
  if (canStar(n)) { side = document.createElement("span"); side.className = "dv-side"; side.innerHTML = starBtn(n, "head-star"); }
  const done = showDrawing(n.drawing, { title: `✏️ From ${from}`, below, side });
  render();
  await done;
}

async function drawNote() {
  if (!partner()) return;
  closeOverlay();
  const d = await openDrawPad({ to: partnerName() });
  if (!d) return;
  try {
    const note = await api.insert("notes", { to_user: partner().user_id, day: today(), body: "✏️ Drawing", drawing: d });
    state.notes.push(note);
    render(); toast("Drawing sent ✏️");
  } catch (e) {
    toast(friendlyError(e), 5000);
  }
}

function writeNote() {
  openOverlay(`
    <div class="sheet-head"><button class="link" data-action="close-overlay">Cancel</button><b>Love note</b><span></span></div>
    <form class="form note-form" data-note-form>
      <textarea name="body" rows="6" maxlength="1000" placeholder="Write something sweet… ${esc(partnerName())} can open it after posting today's photo." required></textarea>
      <button class="btn primary" type="submit">💌 Send note</button>
      ${state.drawEnabled ? `<button class="btn" type="button" data-action="draw-note">✏️ Draw something instead</button>` : ""}
    </form>`);
  setTimeout(() => $overlay.querySelector("textarea")?.focus(), 300);
}

async function openNote(id) {
  const n = state.notes.find((x) => x.id === id);
  if (!n) return;
  if (isDrawing(n.drawing)) { drawingsSeen.add(n.id); return watchDrawing(n); }
  n.opened_at = new Date().toISOString();
  render();
  try { await api.update("notes", id, { opened_at: n.opened_at }); } catch {}
}

/** A written love note on its own, with reactions under it. */
function noteSheet(id, fromDay = null) {
  const n = state.notes.find((x) => x.id === id);
  if (!n) return;
  if (isDrawing(n.drawing)) { closeOverlay(); watchDrawing(n); return; }
  const who = n.from_user === state.userId ? `To ${esc(partnerName())}` : `From ${esc(partnerName())}`;
  openOverlay(`
    <div class="sheet-head">${fromDay ? `<button class="link" data-action="open-day-again" data-day="${fromDay}">‹ Back</button>` : `<button class="link" data-action="close-overlay">Close</button>`}<b>Love note</b>${canStar(n) ? starBtn(n, "head-star") : "<span></span>"}</div>
    <div class="sheet-scroll">
      <div class="note open"><div class="note-from">💌 ${who} <span class="muted small">· ${esc(fmtDay(n.day))}</span></div><p>${esc(n.body)}</p></div>
      ${state.noteReactions ? `<div data-note-react="${n.id}">${reactionsPanel({ ...n, kind: "note" })}</div>` : ""}
    </div>`);
}

// ---------- on this day ----------
function onThisDayCard() {
  const hits = onThisDay(today(), (d) => state.photos.some((p) => p.day === d));
  if (!hits.length) return "";
  return `<section class="card otd"><b>On this day</b>
    <div class="otd-row">${hits.map((h) => {
      const { mine, theirs } = entries(h.day);
      const ph = mine || theirs;
      return `<button class="otd-item" data-action="open-day" data-day="${h.day}">
        <div class="otd-img"><img alt="" data-path="${esc(ph.path)}" ${imageUrls.get(ph.path) ? `src="${imageUrls.get(ph.path)}"` : ""}></div>
        <span>${h.label}</span></button>`;
    }).join("")}</div></section>`;
}

// ---------- countdowns ----------
/** Cards stacked as usual; past a few, they sit in a box you scroll up and down so Today stays short. */
function scrollBox(itemsHtml, count, kind) {
  const limit = kind === "notes" ? 2 : 3;
  if (count <= limit) return `<div class="stack-box">${itemsHtml}</div>`;
  return `<div class="stack-box scroll ${kind}" aria-label="${count} ${kind}, scroll for more">${itemsHtml}</div>
    <div class="scroll-more muted">↕ Scroll for all ${count}</div>`;
}

function countdownsCard() {
  if (!state.mods) return "";
  const t = today();
  const up = state.countdowns.filter((c) => daysUntil(c.day, t) >= 0).sort((a, b) => a.day.localeCompare(b.day));
  return `<section class="card countdowns">
    ${up.length ? scrollBox(up.map((c) => {
      const n = daysUntil(c.day, t);
      return `<div class="cd"><span class="cd-emoji">${esc(c.emoji)}</span>
        <div class="cd-text"><b>${esc(c.title)}</b><span class="muted">${esc(fmtDay(c.day))}</span></div>
        <div class="cd-n">${n === 0 ? "<b>Today! 🎉</b>" : `<b>${n}</b><span>day${n === 1 ? "" : "s"}</span>`}</div></div>`;
    }).join(""), up.length, "countdowns") : ""}
    <button class="link cd-manage" data-action="manage-countdowns">${up.length ? "Manage countdowns" : "⏳ Add a countdown: your next date, a trip, an anniversary…"}</button>
  </section>`;
}

const CD_EMOJI = ["💕", "✈️", "💍", "🎂", "🏖️", "🎄", "🎉", "🍷", "🏡", "🎟️", "📅"];
function manageCountdowns() {
  const t = today();
  const all = state.countdowns.slice().sort((a, b) => a.day.localeCompare(b.day));
  openOverlay(`
    <div class="sheet-head"><span></span><b>Countdowns</b><button class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll">
      ${all.length ? `<div class="card list">${all.map((c) => {
        const n = daysUntil(c.day, t);
        return `<div class="row"><span>${esc(c.emoji)} ${esc(c.title)} <span class="muted">· ${esc(fmtDay(c.day))}${n < 0 ? " (past)" : n === 0 ? " · today" : ` · ${n}d`}</span></span>
          <button class="link danger-link" data-action="delete-countdown" data-id="${c.id}">Delete</button></div>`;
      }).join("")}</div>` : ""}
      <form class="card form" data-countdown-form>
        <label>What are you counting down to?<input name="title" maxlength="80" placeholder="Seeing each other" required></label>
        <label>Date<input name="day" type="date" min="${t}" required></label>
        <div class="emoji-pick">${CD_EMOJI.map((e, i) => `<label><input type="radio" name="emoji" value="${e}" ${i === 0 ? "checked" : ""}><span>${e}</span></label>`).join("")}</div>
        <button class="btn primary" type="submit">Add countdown</button>
      </form>
    </div>`);
}

// ---------- milestones ----------
function milestoneStats() {
  const byDay = {};
  for (const p of state.photos) (byDay[p.day] ||= new Set()).add(p.user_id);
  const both = Object.keys(byDay).filter((d) => byDay[d].size >= 2);
  const all = [...state.photos, ...state.extras];
  return {
    streak: streak(), best: bestStreak(both), together: both.length, photos: all.length,
    voice: all.filter((x) => x.audio_path).length, trips: state.trips.length, reactions: state.reactions.length,
  };
}

function milestonesCard() {
  const ms = milestones(milestoneStats());
  const got = ms.filter((m) => m.got);
  const next = ms.find((m) => !m.got);
  if (!got.length && !next) return "";
  return `<section class="card milestones"><div class="ms-head"><b>Milestones</b><span class="muted">${got.length} / ${ms.length}</span></div>
    <div class="ms-row">${got.map((m) => `<div class="badge" title="${esc(m.title)}"><span>${m.icon}</span><small>${esc(m.title)}</small></div>`).join("")}
    ${next ? `<div class="badge next"><span>${next.icon}</span><small>Next: ${esc(next.title)}</small></div>` : ""}</div></section>`;
}

const MS_KEY = "daily-us-milestones-seen";
function celebrateMilestones() {
  if (!state.members.length) return;
  const got = milestones(milestoneStats()).filter((m) => m.got);
  const seenRaw = localStorage.getItem(MS_KEY);
  localStorage.setItem(MS_KEY, JSON.stringify(got.map((m) => m.id)));
  if (seenRaw === null) return; // first time: don't celebrate old ones
  const seen = new Set(JSON.parse(seenRaw));
  const fresh = got.filter((m) => !seen.has(m.id));
  if (!fresh.length) return;
  toast(`${fresh[0].icon} New milestone: ${fresh[0].title}!`, 5000);
  confetti();
}

function confetti() {
  const box = document.createElement("div");
  box.className = "confetti";
  box.innerHTML = Array.from({ length: 36 }, (_, i) =>
    `<i style="left:${Math.random() * 100}%;animation-delay:${Math.random() * 0.6}s;background:${["#f4577e", "#ffd23f", "#4fc3f7", "#7ed957", "#b388ff"][i % 5]}"></i>`).join("");
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3500);
}

// ---------- mood & place on a photo ----------
function metaTarget() { return editing || draft; }

function metaBox(target, { mood = true } = {}) {
  if (!state.mods || !target) return "";
  return `<div id="meta-box" class="meta-box">
    ${mood ? `<div class="mood-row" role="group" aria-label="Mood">${MOODS.map((m) => `<button class="mood ${target.mood === m ? "on" : ""}" data-action="set-mood" data-v="${m}">${m}</button>`).join("")}</div>` : ""}
    <div class="place-row">${target.place
      ? `<span class="place-tag">📍 ${esc(target.place.name)}</span><button class="link" data-action="clear-place">Remove</button>`
      : `<form class="place-form" data-place-form><input name="p" maxlength="80" placeholder="📍 Add a place (optional)" autocomplete="off"><button class="btn small" type="submit">Add</button></form>
         <button class="link locate" data-action="locate">📍 Use my location</button>`}</div>
  </div>`;
}

function refreshMetaBox() {
  const box = document.getElementById("meta-box");
  const t = metaTarget();
  if (box && t) box.outerHTML = metaBox(t, { mood: t === draft || editing?.kind === "main" });
}

async function locate(button) {
  const t = metaTarget();
  if (!t) return;
  button.textContent = "Finding you…";
  try { t.place = await currentPlace(); refreshMetaBox(); }
  catch (e) { button.textContent = "📍 Use my location"; toast(e.message, 5000); }
}

function placeLine(item) {
  if (!item?.place?.name) return "";
  return `<a class="place-link" href="${esc(mapsLink(item.place))}" target="_blank" rel="noopener">📍 ${esc(item.place.name)}</a>`;
}

// ---------- video clips (extras only) ----------
async function prepareVideo(file) {
  if (file.size > 50 * 1024 * 1024) throw new Error("That video is over 50 MB. Try a shorter clip. Recorded videos are large, so about 20 seconds is safest.");
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
  await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error("Couldn't read that video.")); });
  if (v.duration > 31) { URL.revokeObjectURL(url); throw new Error("Clips can be up to 30 seconds. Trim it first, then try again."); }
  v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
  await new Promise((res) => { v.onseeked = res; setTimeout(res, 2500); });
  const max = 1080, k = Math.min(1, max / Math.max(v.videoWidth || max, v.videoHeight || max));
  const c = document.createElement("canvas");
  c.width = Math.round((v.videoWidth || 720) * k); c.height = Math.round((v.videoHeight || 1280) * k);
  c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  const poster = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read that video."))), "image/jpeg", 0.8));
  const type = file.type || "video/mp4";
  const ext = type.includes("quicktime") ? "mov" : type.includes("webm") ? "webm" : "mp4";
  const { blob } = await stripVideoLocation(file); // remove where it was filmed
  return { poster, video: { blob, type: type.split(";")[0], ext } };
}

/** Photo pickers also take videos once clips are turned on (mods.sql). */
function extraAccept() { return state.mods ? "image/*,video/*" : "image/*"; }
const isVideoFile = (f) => (f.type || "").startsWith("video/") || /\.(mov|mp4|m4v|webm|3gp)$/i.test(f.name || "");

// Android's camera only opens in photo mode when one picker allows both, so there
// the app asks first. iPhone's camera has its own Photo / Video switch.
const isAndroid = /Android/i.test(navigator.userAgent);
function askPhotoOrVideo() { return state.mods && isAndroid; }

function openTakeChoice(day) {
  openOverlay(`
    <div class="sheet-head"><button class="link" data-action="close-overlay">Cancel</button><b>Take another</b><span></span></div>
    <div class="take-choice">
      <label class="btn primary">📷 Photo
        <input class="file" type="file" accept="image/*" capture="environment" data-pick-extra data-day="${day}"></label>
      <label class="btn primary">🎥 Video
        <input class="file" type="file" accept="video/*" capture="environment" data-pick-extra data-day="${day}"></label>
    </div>
    <p class="muted small take-hint">Videos can be up to 30 seconds.</p>`);
}

/** Photos go to the photo review; a video goes to the clip screen (one at a time). */
function pickedExtras(files, day) {
  const videos = state.mods ? files.filter(isVideoFile) : [];
  const photos = files.filter((f) => !videos.includes(f));
  if (photos.length) {
    reviewExtras(photos, day);
    if (videos.length) setTimeout(() => toast("Videos go one at a time. Add your video on its own.", 5000), 1500);
  } else if (videos.length) {
    if (videos.length > 1) toast("Videos go one at a time, starting with the first.", 4000);
    reviewClip(videos[0], day);
  }
}

/** Pick background music, then send. */
async function reviewClip(file, day) {
  if (state.adding) return;
  if (!state.editEnabled) { addVideo(file, day); return; } // no place to save music yet
  const returnTo = state.openDayKey;
  toast("Getting your clip ready…", 120000);
  let prepared;
  try { prepared = await prepareVideo(file); }
  catch (e) { toast(`Couldn't add the clip: ${friendlyError(e)}`, 6000); return; }
  $toast.classList.remove("show");
  const url = URL.createObjectURL(file);
  openClipSheet({
    url, title: "New clip", saveLabel: "Send", returnTo,
    onSave: (c) => { URL.revokeObjectURL(url); addVideo(prepared, day, clipEdit(c)); },
    onCancel: () => URL.revokeObjectURL(url),
  });
}

async function addVideo(file, day, edit = null) {
  if (state.adding) return;
  state.adding = true; render();
  toast("Getting your clip ready…", 120000);
  try {
    const { poster, video } = file instanceof Blob ? await prepareVideo(file) : file;
    toast("Uploading your clip… keep the app open", 300000);
    const extra = await api.uploadVideoExtra({ day, poster, video, edit });
    imageUrls.set(extra.path, URL.createObjectURL(poster));
    state.extras.push(extra);
    toast("Clip added 🎬");
  } catch (e) {
    toast(`Couldn't add the clip: ${friendlyError(e)}`, 6000);
  } finally {
    state.adding = false; render();
  }
}

async function mediaUrl(path) {
  if (!imageUrls.has(path)) imageUrls.set(path, URL.createObjectURL(await api.loadImage(path)));
  return imageUrls.get(path);
}

function hydrateVideos(root) {
  root.querySelectorAll("video[data-video-path]").forEach(async (v) => {
    try {
      v.src = await mediaUrl(v.dataset.videoPath);
      if (v.dataset.music) wireClipMusic(v); // waits for a tap so the music can play too
      else v.play?.().catch(() => {});
    } catch { toast("Couldn't load that clip."); }
  });
}

// ---------- background music on clips ----------
// Saved as extras.edit = { music, sound }: a music style from the slideshow list,
// and whether the clip's own sound plays too. The music is generated live while it plays.
let clipSheet = null;   // { url, music, sound, title, saveLabel, onSave, onCancel, returnTo }
let clipPreview = null; // music playing in the sheet
let viewerMusic = null; // music playing in the viewer

const clipMusicOf = (item) => (item?.video_path && item.edit?.music ? { music: item.edit.music, sound: item.edit.sound !== false } : null);
const clipEdit = (c) => (c.music || !c.sound ? { music: c.music || null, sound: c.sound } : null);
const musicLabel = (id) => MUSIC_STYLES.find((m) => m.id === id)?.label || "🎵 Music";

// ---------- a tune with a photo ----------
// Saved in the photo's edit next to its decorations: edit = { frame, layers, …, music }. Decorating only ever
// sees the decorations part, and the tune is put back on when saving.
const photoMusicOf = (item) => (!item?.video_path && MUSIC_STYLES.some((m) => m.id === item?.edit?.music && m.id !== "off") ? item.edit.music : null);
const decoOf = (edit) => (edit && Array.isArray(edit.layers) ? (({ music, snow, blur, ...d }) => d)(edit) : null);
const withMusic = (deco, music) => (deco || music ? { ...(deco || {}), ...(music ? { music } : {}) } : null);
const canPickMusic = () => state.editEnabled && state.mods;

function musicPicker(current, target) {
  if (!canPickMusic()) return "";
  return `<div class="photo-music"><h3 class="clip-h">🎵 Add a tune</h3>
    <div class="clip-music">${MUSIC_STYLES.map((m) => `<button class="chip ${(current || "off") === m.id ? "on" : ""}" data-action="photo-music" data-for="${target}" data-v="${m.id}">${m.id === "off" ? "🔇 None" : m.label}</button>`).join("")}</div>
    <p class="muted small-text">Plays when ${esc(partnerName())} opens the photo.</p></div>`;
}

// ---------- blurred until tapped: for photos you don't want popping up when the app opens ----------
// Saved as edit.blur = true next to the photo's other extras, so it's blurred on both phones.
// (A few early ones were saved as edit.snow; they count too.)
const blurOn = (item) => !!(item?.edit?.blur || item?.edit?.snow);
const canBlur = () => state.editEnabled;
/** Your own photos always; your partner's too once supabase/blur.sql is set up. */
const canToggleBlur = (item) => canBlur() && !!item && (item.user_id === state.userId || state.blurShared);
/** The edit with blur turned on or off; null when nothing's left in it. */
function setBlur(edit, on) {
  const e = { ...(edit || {}) };
  delete e.snow;
  if (on) e.blur = true; else delete e.blur;
  return Object.keys(e).length ? e : null;
}
const revealed = new Set(); // showing in the viewer right now; blurred again when it closes or the app is put away
function blurredPaths() {
  const s = new Set();
  for (const it of state.photos) if (blurOn(it)) s.add(it.path);
  for (const it of state.extras) if (blurOn(it)) s.add(it.path);
  return s;
}
const BLUR_HEART = `<svg class="blur-heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.2 0 3.7 1.2 5.2 3 1.5-1.8 3-3 5.2-3 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z"/></svg>`;
const BLUR_COVER = `<span class="blur-cover" aria-label="Blurred photo"><span class="blur-badge">${BLUR_HEART}<span class="blur-text">Tap to peek</span></span></span>`;
/** Blurs every hidden picture in root: tiles, thumbnails, calendars, trips… */
function applyBlur(root) {
  const blurred = blurredPaths();
  root.querySelectorAll("img[data-path]").forEach((img) => {
    if (img.closest("#viewer")) return; // the viewer covers (and uncovers) its own photo
    const on = blurred.has(img.dataset.path) && !img.closest(".locked"); // a locked tile is already hidden
    img.classList.toggle("blurred", on);
    const host = img.parentElement;
    const cover = img.nextElementSibling?.classList.contains("blur-cover") ? img.nextElementSibling : null;
    if (on && !cover && host.querySelectorAll(":scope > img").length === 1) {
      if (getComputedStyle(host).position === "static") host.classList.add("blur-host");
      img.insertAdjacentHTML("afterend", BLUR_COVER); // right after the picture, so badges stay on top
    } else if (!on && cover) cover.remove();
  });
}
function blurSwitch(on, target) {
  if (!canBlur()) return "";
  return `<label class="switch-row blur-row"><span><b>🙈 Blur until tapped</b><span class="muted small">Stays blurred until it's tapped, so it won't pop up when the app opens.</span></span>
    <input type="checkbox" class="switch" data-blur-for="${target}" ${on ? "checked" : ""}></label>`;
}
/** From the viewer: cover or uncover one of your photos straight away. */
async function toggleBlur(id) {
  const list = state.photos.some((p) => p.id === id) ? state.photos : state.extras;
  const item = list.find((x) => x.id === id);
  if (!item || state.posting || !canToggleBlur(item)) return;
  const on = !blurOn(item);
  try {
    const kind = list === state.photos ? "main" : "extra";
    const mine = item.user_id === state.userId;
    const updated = mine ? await api.updateItem(kind, item, { edit: setBlur(item.edit, on) }) : await api.setBlurFor(kind, item, on);
    const i = list.findIndex((x) => x.id === id);
    if (i >= 0) list[i] = updated;
    if (viewer) { const j = viewer.items.findIndex((x) => x.id === id); if (j >= 0) viewer.items[j] = { ...updated, kind: viewer.items[j].kind }; }
    if (on) revealed.add(id); // you're looking at it: keep it showing until you leave
    toast(on ? `Blurred 🙈 It stays hidden until it's tapped${mine ? "" : ", for both of you"}.` : mine ? "Unblurred 💗" : "Unblurred for both of you 💗");
  } catch (e) { toast(`Couldn't save: ${friendlyError(e)}`, 5000); }
  render(); renderViewer();
}

let photoPreviewTimer = null;
/** Tap a tune: remember it and play a few seconds of it (from the tap, so phones allow the sound). */
function pickPhotoMusic(id, target) {
  const music = id === "off" ? null : id;
  target.music = music;
  $overlay.querySelectorAll("[data-action=photo-music]").forEach((b) => b.classList.toggle("on", b.dataset.v === (music || "off")));
  stopClipPreview(); clearTimeout(photoPreviewTimer);
  if (music) {
    clipPreview = createMusic(music);
    clipPreview?.start();
    photoPreviewTimer = setTimeout(stopClipPreview, 9000);
  }
}

// short, so it fits on the row under the photo: "▶ 🎹 Play" / "■ 🎹 Stop"
const tuneButtonText = (id, playing) => `${playing ? "■" : "▶"} ${musicLabel(id).split(" ")[0]} ${playing ? "Stop" : "Play"}`;
function togglePhotoMusic(btn) {
  if (viewerMusic) { stopViewerMusic(); btn.textContent = tuneButtonText(btn.dataset.music, false); return; }
  viewerMusic = createMusic(btn.dataset.music);
  viewerMusic?.start();
  btn.textContent = tuneButtonText(btn.dataset.music, true);
}

function stopClipPreview() { clipPreview?.stop(); clipPreview = null; }
function stopViewerMusic() { viewerMusic?.stop(); viewerMusic = null; }

function openClipSheet(opts) {
  clipSheet = { music: null, sound: true, ...opts };
  const c = clipSheet;
  openOverlay(`
    <div class="sheet-head">
      <button class="link" data-action="clip-cancel">Cancel</button>
      <b>${esc(c.title)}</b>
      <button class="link strong" data-action="clip-save">${esc(c.saveLabel)}</button>
    </div>
    <div class="sheet-scroll">
      <video class="clip-preview" playsinline controls loop src="${c.url}" ${c.sound ? "" : "muted"}></video>
      <h3 class="clip-h">🎵 Background music</h3>
      <div class="clip-music">${MUSIC_STYLES.map((m) => `<button class="chip ${(c.music || "off") === m.id ? "on" : ""}" data-action="clip-music" data-v="${m.id}">${m.id === "off" ? "🔇 None" : m.label}</button>`).join("")}</div>
      <label class="switch-row clip-sound"><span>🔊 Keep the clip's own sound</span><input type="checkbox" class="switch" data-clip-sound ${c.sound ? "checked" : ""}></label>
      <p class="muted small">Tap a song to hear it with your clip. It plays for both of you, in the viewer and in slideshows.</p>
    </div>
    <button class="btn primary" data-action="clip-save">${esc(c.saveLabel)}</button>`);
  state.openDayKey = c.returnTo || null;
  const v = $overlay.querySelector(".clip-preview");
  v.muted = !c.sound;
  v.onplay = () => clipPreview?.start();
  v.onpause = () => clipPreview?.pause();
}

/** Called from a tap, so phones let the music start. */
function pickClipMusic(id) {
  const c = clipSheet;
  if (!c) return;
  c.music = id === "off" ? null : id;
  $overlay.querySelectorAll("[data-action=clip-music]").forEach((b) => b.classList.toggle("on", b.dataset.v === id));
  stopClipPreview();
  const v = $overlay.querySelector(".clip-preview");
  if (c.music) {
    clipPreview = createMusic(c.music);
    if (c.sound) clipPreview?.duck(true);
  }
  if (v) { v.currentTime = 0; v.play().catch(() => {}); if (!v.paused || c.music) clipPreview?.start(); }
}

function setClipSound(on) {
  const c = clipSheet;
  if (!c) return;
  c.sound = on;
  const v = $overlay.querySelector(".clip-preview");
  if (v) v.muted = !on;
  clipPreview?.duck(on);
}

function finishClipSheet(save) {
  const c = clipSheet;
  if (!c) return;
  clipSheet = null;
  closeOverlay();
  if (save) c.onSave(c); else { c.onCancel?.(); if (c.returnTo) openDay(c.returnTo); }
}

async function changeClipMusic(id) {
  const item = state.extras.find((x) => x.id === id);
  if (!item) return;
  const cur = clipMusicOf(item) || { music: null, sound: item.edit?.sound !== false };
  closeViewer();
  const returnTo = state.openDayKey;
  try {
    const url = await mediaUrl(item.video_path);
    openClipSheet({
      url, title: "Clip music", saveLabel: "Save", returnTo, music: cur.music, sound: cur.sound,
      onSave: async (c) => {
        const edit = setBlur(clipEdit(c), blurOn(item));
        if (JSON.stringify(edit) === JSON.stringify(item.edit || null)) { if (returnTo) openDay(returnTo); return; }
        toast("Saving…", 30000);
        try {
          const updated = await api.updateItem("extra", item, { edit });
          const i = state.extras.findIndex((x) => x.id === updated.id);
          if (i >= 0) state.extras[i] = updated;
          toast("Saved 💗");
        } catch (e) { toast(`Couldn't save: ${friendlyError(e)}`, 6000); }
        render();
        if (returnTo) openDay(returnTo);
      },
    });
  } catch { toast("Couldn't load that clip."); }
}

/** Viewer: clip and music play, pause and stop together. */
function wireClipMusic(v) {
  const sound = v.dataset.sound !== "off";
  v.muted = !sound;
  const ensure = () => {
    if (!viewerMusic) { viewerMusic = createMusic(v.dataset.music); if (sound) viewerMusic?.duck(true); }
    return viewerMusic;
  };
  v.onplay = () => { ensure()?.start(); v.parentElement.querySelector(".clip-play")?.remove(); };
  v.onpause = () => viewerMusic?.pause();
  v.onended = () => viewerMusic?.pause();
  v._ensureMusic = ensure;
}

function playClipWithMusic() {
  const v = $viewer.querySelector("video[data-music]");
  if (!v) return;
  v._ensureMusic?.(); // inside the tap
  v.currentTime = 0;
  v.play().catch(() => {});
}

// ---------- location privacy ----------
function lockCard() {
  if (!lockSupported()) return "";
  const on = lockEnabled();
  return `<div class="card notif"><h2>🔒 App lock</h2>
    <p class="muted small">${on
      ? "On. Daily Us asks for your passcode when you open it, or come back after a minute away."
      : "Ask for a 4-digit passcode when Daily Us opens. It's saved on this phone only, so you each set your own."}</p>
    ${on
      ? `<button class="btn primary wide" data-action="lock-change">🔑 Change passcode</button>
         <button class="link danger lock-off" data-action="lock-off">Turn off app lock</button>`
      : `<button class="btn primary" data-action="lock-on">Set a passcode</button>`}
    <h3 class="themes-h">Lock screen picture</h3>
    <div class="lock-arts">${LOCK_ARTS.map((a) => `<button class="lock-art ${a.id === lockArt().id ? "on" : ""}" data-action="lock-art" data-v="${a.id}" aria-pressed="${a.id === lockArt().id}">
      ${a.thumb ? `<img src="${a.thumb}" alt="">` : `<span class="lock-art-drawn">💗🔒</span>`}<span>${esc(a.label)}</span></button>`).join("")}</div>
    <button class="btn small lock-preview" data-action="lock-preview">👀 Preview</button>
  </div>`;
}

// ---------- download all our photos ----------
function exportEntries() {
  const days = [...new Set([...state.photos, ...state.extras].map((x) => x.day))].sort();
  const files = [];
  for (const day of days) {
    const n = {};
    for (const it of dayItems(day)) {
      const who = cleanName(it.user_id === state.userId ? (me()?.display_name || "You") : partnerName());
      const k = (n[who] = (n[who] || 0) + 1);
      const when = new Date(it.created_at || `${day}T12:00:00`);
      const ext = (p, d) => (p.match(/\.([a-z0-9]{2,4})$/i)?.[1] || d).toLowerCase();
      const caption = [it.mood, it.caption, it.place?.name ? `📍 ${it.place.name}` : ""].filter(Boolean).join("  ");
      const line = caption ? `${day}  ${who} ${k}${it.kind === "main" ? " (main photo)" : it.video_path ? " (clip)" : ""}: ${caption}` : null;
      const base = { day, when, line };
      if (it.video_path) files.push({ ...base, path: it.video_path, name: `${day}/${who} ${k} clip.${ext(it.video_path, "mp4")}` });
      else if (it.path) files.push({ ...base, path: it.path, name: `${day}/${who} ${k}${it.kind === "main" ? " (main)" : ""}.jpg` });
      if (it.audio_path) files.push({ ...base, line: null, path: it.audio_path, name: `${day}/${who} ${k} voice note.${ext(it.audio_path, "m4a")}` });
    }
  }
  return files;
}

function exportCard() {
  const total = state.photos.length + state.extras.length;
  if (!total) return "";
  return `<div class="card notif"><h2>📦 Download all our photos</h2>
    <p class="muted small">Saves every photo, clip and voice note from both of you as .zip files, with a folder for each day and a list of your captions. Big collections come in parts of up to ${fmtBytes(PART_BYTES)}.</p>
    <button class="btn" data-action="export-start">⬇︎ Download all our photos</button>
  </div>`;
}

function exportSheet() {
  const j = exportJob;
  if (!j) return;
  const done = j.i >= j.files.length && !j.carry && !j.ready;
  const body = j.ready
    ? `<p><b>${j.ready.label}</b> is ready</p>
       <p class="muted small">${j.ready.count} files · ${fmtBytes(j.ready.size)}${j.ready.part > 1 || j.i < j.files.length || j.carry ? ` · part ${j.ready.part}` : ""}</p>
       <button class="btn primary wide" data-action="export-save">💾 Save it</button>
       <p class="muted small">${/iphone|ipad|ipod/i.test(navigator.userAgent) ? "Choose <b>Save to Files</b>. " : ""}${j.i < j.files.length || j.carry ? "The next part gets ready once this one is saved." : ""}</p>`
    : done
      ? `<p><b>All done 💗</b></p><p class="muted small">${j.saved} file${j.saved === 1 ? "" : "s"} saved${j.part > 2 ? ` in ${j.part - 1} parts` : ""}.${j.failed ? ` ${j.failed} couldn't be downloaded. Try again later to get them.` : ""}</p>`
      : `<p>Getting your photos ready…</p>
         <div class="exp-bar"><span style="width:${Math.round(100 * j.i / Math.max(1, j.files.length))}%"></span></div>
         <p class="muted small" id="exp-count">${j.i} of ${j.files.length}</p>`;
  const inner = `<div class="sheet-head"><button class="link" data-action="export-cancel">${done ? "Close" : "Cancel"}</button><b>Download</b><span></span></div>
    <div class="sheet-scroll exp-body">${body}</div>`;
  const open = document.getElementById("export-sheet");
  if (open) open.innerHTML = inner; // update in place, no slide-in again
  else openOverlay(`<div id="export-sheet">${inner}</div>`);
}
function exportProgress() {
  const j = exportJob, bar = document.querySelector("#export-sheet .exp-bar span"), c = document.getElementById("exp-count");
  if (!j || !bar) return;
  bar.style.width = `${Math.round(100 * j.i / Math.max(1, j.files.length))}%`;
  c.textContent = `${j.i} of ${j.files.length}`;
}

function finishPart() {
  const j = exportJob;
  const lines = [...new Set(j.lines)];
  const notes = `Daily Us 💗\n${j.from === j.to ? j.from : `${j.from} to ${j.to}`}\n\n${lines.length ? lines.join("\n") : "No captions in these days."}\n`;
  return j.zip.add("captions.txt", new Blob([notes], { type: "text/plain" }), new Date()).then(() => {
    const short = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    const label = j.from === j.to ? short(j.from) : `${short(j.from)} – ${short(j.to)}`;
    j.ready = { blob: j.zip.toBlob(), size: j.zip.size, count: j.zip.count - 1, part: j.part,
      label, name: `daily-us-${j.from}${j.from === j.to ? "" : `-to-${j.to}`}.zip` };
    j.part += 1;
    j.zip = new Zip(); j.lines = []; j.from = j.to = null;
  });
}

async function runExport() {
  const j = exportJob;
  exportSheet();
  while (exportJob === j && (j.carry || j.i < j.files.length)) {
    let item = j.carry, blob = j.carryBlob;
    if (!item) {
      item = j.files[j.i];
      try { blob = await api.fetchFile(item.path); }
      catch { j.failed += 1; j.i += 1; exportProgress(); continue; }
      if (exportJob !== j || !document.getElementById("export-sheet")) { if (exportJob === j) exportJob = null; return; }
      j.i += 1;
    }
    j.carry = j.carryBlob = null;
    if (j.zip.count && j.zip.size + blob.size > PART_BYTES) {
      j.carry = item; j.carryBlob = blob; // goes in the next part
      await finishPart(); exportSheet(); return; // wait for "Save it"
    }
    await j.zip.add(item.name, blob, item.when);
    j.saved += 1;
    if (item.line) j.lines.push(item.line);
    j.from = j.from && j.from < item.day ? j.from : item.day;
    j.to = j.to && j.to > item.day ? j.to : item.day;
    exportProgress();
  }
  if (exportJob !== j) return;
  if (j.zip.count) await finishPart();
  exportSheet();
}

async function signOutNow() {
  clearLock(); // a passcode belongs to whoever set it
  try {
    const sub = await (await swRegistration()).pushManager.getSubscription();
    if (sub) { await api.removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
  } catch {}
  await api.signOut();
}

function privacyCard() {
  const n = [...state.photos, ...state.extras].filter((x) => x.user_id === state.userId && x.place).length;
  return `<div class="card notif"><h2>Location privacy</h2>
    <p class="muted small">Places are only added when you tap 📍, and only you two can see them. They're saved to about 1 km (the town, not your street). Hidden GPS data is removed from every photo and video before it's sent.</p>
    ${n ? `<button class="btn" data-action="clear-places">Remove my locations (${n})</button>` : `<p class="muted small">None of your photos have a location.</p>`}
  </div>`;
}

async function clearPlaces() {
  if (!confirm("Remove the location from all of your photos and clips? This can't be undone.")) return;
  try {
    await api.clearMyPlaces();
    for (const x of [...state.photos, ...state.extras]) if (x.user_id === state.userId) x.place = null;
    toast("Locations removed 🔒");
  } catch (e) { toast(`Couldn't remove them: ${friendlyError(e)}`, 6000); }
  render();
}

// ---------- themes ----------
const themeSwatch = (t, cur) => `<button class="theme-swatch ${t.id === cur ? "on" : ""}" data-action="theme" data-v="${t.id}">
      <i style="background:${t.swatch}">${t.icon || ""}</i><span>${t.label}</span></button>`;
// Light or dark: mode.js applies it in the page's head so nothing flashes; this just saves the choice.
const MODE_KEY = "daily-us-mode";
const MODES = [["auto", "🌗 Auto"], ["light", "☀️ Light"], ["dark", "🌙 Dark"]];
const currentMode = () => { const m = localStorage.getItem(MODE_KEY); return MODES.some(([id]) => id === m) ? m : "auto"; };
function setMode(v) {
  if (v === "auto") localStorage.removeItem(MODE_KEY); else localStorage.setItem(MODE_KEY, v);
  window.dailyUsApplyMode?.();
}

function themeCard() {
  const cur = shownTheme();
  const mode = currentMode();
  const alwaysDark = ["midnight", "halloween", "newyear"].includes(cur);
  const auto = holidayAutoOn(), skip = skippedHolidays(), active = activeHoliday();
  const themeOf = (id) => THEMES.find((t) => t.id === id);
  const md = (d) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const usual = themeOf(currentTheme()) || THEMES[0];
  const paused = auto && !active && holidayOn();
  return `<div class="card notif"><h2>Theme</h2>
    <h3 class="themes-h first">Appearance</h3>
    <div class="segmented mode-seg" role="radiogroup" aria-label="Appearance">${MODES.map(([id, label]) =>
      `<button class="${mode === id ? "on" : ""}" role="radio" aria-checked="${mode === id}" data-action="mode" data-v="${id}">${label}</button>`).join("")}</div>
    <p class="muted small mode-note">${mode === "auto" ? "Matches your phone's light or dark setting." : mode === "dark" ? "Dark all the time, easy on the eyes at night." : "Light all the time."}${alwaysDark ? ` ${esc(THEMES.find((t) => t.id === cur)?.label || "This theme")} is always dark.` : ""}</p>
    <h3 class="themes-h">Colors</h3>
    <div class="themes">${THEMES.filter((t) => !t.holiday).map((t) => themeSwatch(t, cur)).join("")}</div>
    <h3 class="themes-h">🎉 Holidays</h3>
    <div class="themes">${THEMES.filter((t) => t.holiday).map((t) => themeSwatch(t, cur)).join("")}</div>
    <label class="switch-row holiday-auto"><span><b>🗓️ Switch for holidays</b><span class="muted small">Changes to the holiday theme by itself, then back to ${esc(usual.label)}.</span></span>
      <input type="checkbox" class="switch" data-holiday-auto ${auto ? "checked" : ""}></label>
    ${active ? `<p class="holiday-now">${themeOf(active.id)?.icon || "🎉"} It's ${esc(themeOf(active.id)?.label || "holiday")} time, back to ${esc(usual.label)} after ${md(active.end)}. Tap any theme to keep that one instead.</p>` : ""}
    ${paused ? `<p class="holiday-now">You picked your own theme, so ${esc(themeOf(paused.id)?.label || "this holiday")} is off until next time.</p>` : ""}
    ${auto ? `<div class="holiday-list"><div class="muted small">Tap to leave a holiday out:</div>
      ${upcomingHolidays().map((h) => `<button class="holiday-chip ${skip.includes(h.id) ? "off" : ""}" data-action="holiday-skip" data-v="${h.id}" aria-pressed="${!skip.includes(h.id)}">
        <span>${themeOf(h.id)?.icon || ""} ${esc(themeOf(h.id)?.label || h.id)}</span><span class="muted">${md(h.start)} – ${md(h.end)}</span><b>${skip.includes(h.id) ? "Off" : "On"}</b></button>`).join("")}</div>` : ""}
    <p class="muted small">Just for this phone, so you can each pick your own.</p></div>`;
}

// ---------- trips ----------
const TRIP_EMOJI = ["✈️", "🏖️", "🏔️", "🚗", "🏕️", "🗺️", "🌴", "🏙️", "🚢", "🎢", "❄️", "🌸"];
const tripItemsOf = (trip) => {
  const p = partner();
  const out = [];
  for (let d = trip.start_day; d <= trip.end_day; d = shiftDay(d, 1)) {
    out.push(...itemsOf(d, state.userId), ...(p ? itemsOf(d, p.user_id) : []));
  }
  return out.filter((i) => !isHidden(i)).sort((a, b) => a.day.localeCompare(b.day) || (a.created_at || "").localeCompare(b.created_at || ""));
};
function shiftDay(day, n) { const d = parseDay(day); d.setDate(d.getDate() + n); return dayKey(d); }
const tripDates = (t) => t.start_day === t.end_day ? fmtDay(t.start_day) : `${fmtDay(t.start_day)} – ${fmtDay(t.end_day)}`;
const tripPlaces = (items) => [...new Map(items.filter((i) => i.place?.name).map((i) => [i.place.name, i.place])).values()];

function activeTripBanner() {
  if (!state.mods) return "";
  const t = today();
  const trip = state.trips.find((x) => x.start_day <= t && t <= x.end_day);
  if (!trip) return "";
  const n = daysUntil(t, trip.start_day) + 1, total = daysUntil(trip.end_day, trip.start_day) + 1;
  return `<button class="card trip-banner" data-action="open-trip" data-id="${trip.id}">${esc(trip.emoji)} <b>Day ${n} of ${total}</b> · ${esc(trip.name)}<span class="chev">›</span></button>`;
}

function viewTrips() {
  const trips = state.trips.slice().sort((a, b) => b.start_day.localeCompare(a.start_day));
  return `<section class="recaps">
    <button class="btn primary" data-action="new-trip">➕ Add a trip</button>
    ${trips.length ? trips.map((t) => {
      const items = tripItemsOf(t);
      const places = tripPlaces(items);
      const cover = items[0];
      return `<button class="recap-card card trip-card" data-action="open-trip" data-id="${t.id}">
        <div class="recap-head"><b>${esc(t.emoji)} ${esc(t.name)}</b><span class="chev">›</span></div>
        <div class="muted recap-stats">${esc(tripDates(t))} · ${items.length} photo${items.length === 1 ? "" : "s"}${places.length ? ` · ${places.length} place${places.length === 1 ? "" : "s"}` : ""}</div>
        ${cover ? `<div class="trip-strip">${items.slice(0, 4).map((i) => `<div class="mini"><img alt="" data-path="${esc(i.path)}" ${imageUrls.get(i.path) ? `src="${imageUrls.get(i.path)}"` : ""}></div>`).join("")}</div>` : `<p class="muted">No photos in these dates yet.</p>`}
      </button>`;
    }).join("") : `<div class="empty-state small-empty"><div class="big-emoji">🧳</div><p>Add a trip and every photo from those days becomes its own album, with places and a slideshow.</p></div>`}
  </section>`;
}

function tripForm(trip = null) {
  const t = today();
  openOverlay(`
    <div class="sheet-head"><button class="link" data-action="close-overlay">Cancel</button><b>${trip ? "Edit trip" : "New trip"}</b><span></span></div>
    <div class="sheet-scroll">
      <form class="card form" data-trip-form ${trip ? `data-id="${trip.id}"` : ""}>
        <label>Trip name<input name="name" maxlength="80" placeholder="Portugal" value="${esc(trip?.name || "")}" required></label>
        <label>First day<input name="start_day" type="date" value="${trip?.start_day || t}" required></label>
        <label>Last day<input name="end_day" type="date" value="${trip?.end_day || t}" required></label>
        <div class="emoji-pick">${TRIP_EMOJI.map((e, i) => `<label><input type="radio" name="emoji" value="${e}" ${(trip ? trip.emoji === e : i === 0) ? "checked" : ""}><span>${e}</span></label>`).join("")}</div>
        <button class="btn primary" type="submit">${trip ? "Save trip" : "Add trip"}</button>
      </form>
      <p class="muted small">Tip: tag places on your photos (📍 when posting) to see them listed on the trip.</p>
    </div>`);
}

function openTrip(id) {
  const trip = state.trips.find((x) => x.id === id);
  if (!trip) return;
  const items = tripItemsOf(trip);
  const places = tripPlaces(items);
  const days = daysUntil(trip.end_day, trip.start_day) + 1;
  state.recapItems = items;
  openOverlay(`
    <div class="sheet-head"><span></span><b>${esc(trip.emoji)} ${esc(trip.name)}</b><button class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll">
      <p class="muted trip-dates">${esc(tripDates(trip))}</p>
      <div class="stat-tiles">
        <div class="stat"><b>${days}</b><span>day${days === 1 ? "" : "s"}</span></div>
        <div class="stat"><b>${items.length}</b><span>photo${items.length === 1 ? "" : "s"}</span></div>
      </div>
      ${items.length >= 2 ? `<button class="btn primary slideshow-btn" data-action="play-trip" data-id="${trip.id}">▶ Play trip slideshow</button>` : ""}
      ${places.length ? `<div class="card"><b>Places</b><div class="places">${places.map((p) => `<a class="place-link" href="${esc(mapsLink(p))}" target="_blank" rel="noopener">📍 ${esc(p.name)}</a>`).join("")}</div></div>` : ""}
      ${items.length ? `<div class="extras-grid">${items.map((it, i) => thumb(it, `data-action="open-recap-photo" data-index="${i}"`)).join("")}</div>` : `<p class="muted">Photos you both take between these dates will show up here.</p>`}
      <div class="detail-actions">
        <button class="btn small" data-action="edit-trip" data-id="${trip.id}">✏️ Edit trip</button>
        <button class="btn small danger" data-action="delete-trip" data-id="${trip.id}">Delete trip</button>
      </div>
    </div>`);
}

// ---------- editing a photo you already shared ----------

let editing = null; // { item, kind, original, blob, edit, url, audio (undefined = unchanged), existingAudio, returnTo }

async function openEditItem(item) {
  closeViewer();
  const returnTo = state.openDayKey;
  toast("Opening…", 15000);
  try {
    const current = await api.loadImage(item.path);
    const original = item.original_path ? await api.loadImage(item.original_path).catch(() => null) : null;
    let existingAudio = null;
    if (item.audio_path) existingAudio = { blob: await api.loadImage(item.audio_path), type: "", ext: "", seconds: 0 };
    editing = {
      item, kind: item.kind || (state.photos.some((p) => p.id === item.id) ? "main" : "extra"),
      original: original || current, edit: original ? decoOf(item.edit) : null, music: photoMusicOf(item),
      blob: null, url: URL.createObjectURL(current), audio: undefined, existingAudio, returnTo,
      mood: item.mood || null, place: item.place || null, blur: blurOn(item),
    };
    $toast.classList.remove("show");
    renderEditItem();
  } catch (e) {
    toast(`Couldn't open that photo: ${friendlyError(e)}`, 5000);
  }
}

function renderEditItem() {
  const e = editing;
  if (!e) return;
  const audio = e.audio !== undefined ? e.audio : e.existingAudio;
  const caption = document.getElementById("edit-caption")?.value ?? e.item.caption ?? "";
  openOverlay(`
    <div class="sheet-head">
      <button class="link" data-action="edit-cancel">Cancel</button>
      <b>Edit photo</b>
      <button class="link strong" data-action="edit-save">Save</button>
    </div>
    <img class="preview" src="${e.url}" alt="Preview">
    <div class="compose-tools">
      <button class="btn decorate-btn" data-action="edit-decorate">✨ ${e.edit || e.blob ? "Change decorations" : "Decorate"}</button>
      ${voiceButton(audio, `data-action="edit-voice"`)}
    </div>
    ${metaBox(e, { mood: e.kind === "main" })}
    ${e.kind === "main" ? `<textarea id="edit-caption" rows="2" maxlength="500" placeholder="Add a caption (optional)">${esc(caption)}</textarea>` : ""}
    ${e.item.video_path ? "" : musicPicker(e.music, "edit")}
    ${blurSwitch(e.blur, "edit")}
    ${!state.editEnabled && !e.item.original_path && e.item.path ? `<p class="muted small edit-note">New decorations go on top of the current picture.</p>` : ""}`);
  state.openDayKey = e.returnTo;
}

async function editDecorate() {
  const e = editing;
  if (!e) return;
  const result = await openEditor(e.original, { edit: e.edit, phrases: decoratePhrases() });
  if (!result || editing !== e) return;
  URL.revokeObjectURL(e.url);
  e.blob = result.blob;
  e.edit = result.edit.layers.length || result.edit.frame !== "none" ? result.edit : null;
  e.url = URL.createObjectURL(result.blob);
  renderEditItem();
}

async function editVoice() {
  const e = editing;
  if (!e) return;
  const current = e.audio !== undefined ? e.audio : e.existingAudio;
  const r = await openRecorder(current);
  if (r === null || editing !== e) return;
  e.audio = r === "remove" ? null : r;
  renderEditItem();
}

function cancelEdit() {
  const e = editing;
  editing = null;
  if (e) URL.revokeObjectURL(e.url);
  closeOverlay();
  if (e?.returnTo) openDay(e.returnTo);
}

async function saveEdit() {
  const e = editing;
  if (!e || state.posting) return;
  const changes = {};
  if (e.kind === "main") {
    const caption = document.getElementById("edit-caption")?.value.trim() ?? "";
    if (caption !== (e.item.caption || "")) changes.caption = caption;
  }
  const musicChanged = (e.music || null) !== photoMusicOf(e.item);
  if (e.blob) { changes.blob = e.blob; changes.edit = withMusic(e.edit, e.music); changes.keepOriginal = state.editEnabled; }
  else if (musicChanged) changes.edit = withMusic(decoOf(e.item.edit), e.music);
  if (changes.edit !== undefined) changes.edit = setBlur(changes.edit, e.blur);
  else if (e.blur !== blurOn(e.item)) changes.edit = setBlur(e.item.edit, e.blur);
  if (e.audio !== undefined) changes.audio = e.audio;
  if (state.mods) {
    if (e.kind === "main" && (e.mood || null) !== (e.item.mood || null)) changes.mood = e.mood;
    if (JSON.stringify(e.place || null) !== JSON.stringify(e.item.place || null)) changes.place = e.place;
  }
  editing = null;
  closeOverlay();
  if (!Object.keys(changes).length) { if (e.returnTo) openDay(e.returnTo); return; }
  state.posting = true;
  render();
  toast("Saving…", 60000);
  try {
    const updated = await api.updateItem(e.kind, e.item, changes);
    if (e.blob) imageUrls.set(updated.path, e.url);
    const list = e.kind === "main" ? state.photos : state.extras;
    const i = list.findIndex((x) => x.id === updated.id);
    if (i >= 0) list[i] = updated;
    toast("Saved 💗");
  } catch (err) {
    toast(`Couldn't save: ${friendlyError(err)}`, 6000);
  } finally {
    state.posting = false;
    render();
    if (e.returnTo) openDay(e.returnTo);
  }
}

// ---------- slideshow ----------

const SLIDESHOW_MIN = 6; // offered when there are more than 5 photos

function slideshowButton(count, attrs) {
  return count >= SLIDESHOW_MIN ? `<button class="btn primary slideshow-btn" ${attrs}>▶ Play slideshow · ${count} photos</button>` : "";
}

function playSlideshow(items, title) {
  items = items.filter((it) => !blurOn(it)); // blurred photos stay hidden, so they sit slideshows out
  if (!items.length) { toast("Those photos are all blurred 🙈"); return; }
  startSlideshow({
    title,
    items: items.map((it) => ({
      path: it.path,
      audio: it.audio_path || null,
      video: it.video_path || null,
      music: clipMusicOf(it)?.music || null,
      effect: !it.video_path ? it.edit?.effect || null : null,
      sound: it.video_path ? it.edit?.sound !== false : true,
      caption: it.caption,
      who: it.user_id === state.userId ? "You" : partnerName(),
      when: `${dayTitle(it.day)} · ${timeOf(it)}${it.place?.name ? ` · 📍 ${it.place.name}` : ""}`,
    })),
    loadUrl: async (path) => {
      if (imageUrls.has(path)) return imageUrls.get(path);
      const url = URL.createObjectURL(await api.loadImage(path));
      imageUrls.set(path, url);
      return url;
    },
  });
}

function dayItems(day) {
  const p = partner();
  const all = [...itemsOf(day, state.userId), ...(p ? itemsOf(day, p.user_id) : [])].filter((i) => !isHidden(i));
  // once someone has arranged their photos, keep each person's order; otherwise go by time
  if (all.some((i) => i.position != null)) return all;
  return all.sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
}

let preview = null; // { player, timer }
function stopPreview() {
  if (!preview) return;
  clearTimeout(preview.timer);
  preview.player.stop();
  preview = null;
}
function togglePreview() {
  if (preview) { stopPreview(); render(); return; }
  const player = createMusic(slidePrefs().music);
  if (!player) return;
  player.start();
  preview = { player, timer: setTimeout(() => { stopPreview(); render(); }, 15000) };
  render();
}

function slideshowCard() {
  const p = slidePrefs();
  return `<div class="card notif">
    <h2>Slideshow</h2>
    <p class="muted small">Days, weeks and months with more than 5 photos get a ▶ Play button.</p>
    <div class="switch-row"><span>Time per photo</span>
      <div class="segmented mini-seg">${[3, 4, 5].map((n) => `<button class="${p.delay === n ? "on" : ""}" data-action="slide-delay" data-v="${n}">${n}s</button>`).join("")}</div>
    </div>
    <div class="switch-row"><span>Sound</span>
      <span class="sound-pick">
        <select data-slide-music>${MUSIC_STYLES.map((m) => `<option value="${m.id}" ${p.music === m.id ? "selected" : ""}>${m.label}</option>`).join("")}</select>
        ${p.music !== "off" ? `<button class="btn small" data-action="preview-sound">${preview ? "■ Stop" : "▶ Preview"}</button>` : ""}
      </span>
    </div>
  </div>`;
}

// ---------- "What we did": one shared note per day ----------
const dayNote = (day) => state.dayNotesEnabled ? state.dayNotes.find((n) => n.day === day) || null : null;

function dayNoteCard(day, editing = false) {
  if (!state.dayNotesEnabled || day > today()) return "";
  const n = dayNote(day);
  if (editing) {
    return `<div class="card day-note editing" id="day-note" data-day="${day}">
      <div class="day-note-head"><b>📝 What we did</b></div>
      <textarea id="day-note-text" rows="5" maxlength="2000" placeholder="Dinner at our spot, a walk, a movie…">${esc(n?.body || "")}</textarea>
      <div class="row-btns">
        <button class="btn small" data-action="day-note-cancel" data-day="${day}">Cancel</button>
        <button class="btn small primary" data-action="day-note-save" data-day="${day}">Save</button>
      </div></div>`;
  }
  if (!n) {
    return `<div class="card day-note" id="day-note" data-day="${day}">
      <button class="day-note-add" data-action="day-note-edit" data-day="${day}">📝 <span>Write what we did this day</span></button></div>`;
  }
  const by = n.updated_by === state.userId ? "You" : partnerName();
  const when = new Date(n.updated_at || n.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `<div class="card day-note" id="day-note" data-day="${day}">
    <div class="day-note-head"><b>📝 What we did</b><button class="link small" data-action="day-note-edit" data-day="${day}">✏️ Edit</button></div>
    <p class="day-note-body">${esc(n.body)}</p>
    <div class="muted small-text">${esc(by)} · ${esc(when)}</div></div>`;
}

/** Show the other person's change to the open day's note, unless you're in the middle of writing one. */
function refreshDayNote() {
  const el = document.getElementById("day-note");
  if (!el || el.classList.contains("editing")) return;
  el.outerHTML = dayNoteCard(el.dataset.day);
}

async function saveDayNote(day, btn) {
  const text = document.getElementById("day-note-text")?.value || "";
  btn.disabled = true; btn.textContent = "Saving…";
  try {
    const row = await api.saveDayNote(day, text);
    state.dayNotes = state.dayNotes.filter((n) => n.day !== day);
    if (row) state.dayNotes.push(row);
    const el = document.getElementById("day-note");
    if (el) el.outerHTML = dayNoteCard(day);
    toast(row ? "Saved 💗" : "Note cleared");
  } catch (e) {
    btn.disabled = false; btn.textContent = "Save";
    toast(`Couldn't save: ${friendlyError(e)}`, 5000);
  }
}

// ---------- love notes kept in Memories: each day's page shows the notes and drawings sent that day ----------
const notesOnDay = (day) => state.mods ? state.notes.filter((n) => n.day === day).sort((a, b) => a.created_at.localeCompare(b.created_at)) : [];

function dayLoveNotes(day) {
  const list = notesOnDay(day);
  if (!list.length) return "";
  const posted = !!entries(day).mine;
  const item = (n) => {
    if (isDrawing(n.drawing)) return drawingNote(n);
    if (n.to_user === state.userId) {
      if (day === today() && !posted) return `<div class="note locked">💌 <b>${esc(partnerName())} left you a love note.</b><span class="muted">Post today's photo to open it 🔒</span></div>`;
      if (!n.opened_at) return `<button class="note sealed" data-action="open-note" data-id="${n.id}">💌 <b>A love note from ${esc(partnerName())}</b><span>Tap to open</span></button>`;
      return `<button class="note open tappable" data-action="note-sheet" data-id="${n.id}" data-from-day="${day}">
        <span class="note-from">💌 From ${esc(partnerName())}</span><span class="note-text">${esc(n.body)}</span>${noteReactLine(n)}</button>`;
    }
    return `<button class="note open mine tappable" data-action="note-sheet" data-id="${n.id}" data-from-day="${day}">
      <span class="note-from">💌 To ${esc(partnerName())} <span class="muted small">· ${n.opened_at ? "opened 💕" : "not opened yet"}</span></span>
      <span class="note-text">${esc(n.body)}</span>${noteReactLine(n)}</button>`;
  };
  return `<section class="card day-love-notes"><div class="day-note-head"><b>💌 Love notes</b><span class="muted small-text">${list.length}</span></div>
    ${scrollBox(list.map(item).join(""), list.length, "notes")}</section>`;
}

function openDay(day, back) {
  if (back !== undefined) state.dayBack = back ? { day, back } : null;
  const backTo = state.dayBack?.day === day ? state.dayBack.back : null;
  state.openDayKey = day;
  const { mine, theirs } = entries(day);
  const locked = day === today() && !mine;
  const part = (photo, name, userId, isMine) => {
    const hidden = !isMine && locked;
    const ex = userId ? extrasOf(day, userId) : [];
    return `
    <section class="detail">
      <div class="detail-head"><b>${esc(name)}</b>${photo && !hidden ? `<span class="muted">${esc(timeOf(photo))}</span>` : ""}</div>
      ${isMine && !photo && day < today()
        ? `<label class="tile empty tile-add ${state.posting ? "disabled" : ""}"><span class="empty-inner"><span class="empty-icon">📷</span><b>Add your photo for this day</b><span class="muted">Tap to pick one from your library</span></span>
            <input class="file" type="file" accept="image/*" data-pick data-day="${day}"></label>`
        : photo
        ? `<button class="tile-btn" ${hidden ? "disabled" : `data-action="open-viewer" data-day="${day}" data-user="${userId}" data-id="${photo.id}"`}>${tile(photo, { locked: hidden, big: true })}</button>`
        : tile(null, { empty: ex.length ? "No main photo" : "No photo this day", big: true })}
      ${photo && !hidden && photo.caption ? `<p>${esc(photo.caption)}</p>` : ""}
      ${photo && !hidden ? `<div class="detail-meta">${photo.mood ? `<span>${esc(photo.mood)}</span>` : ""}${placeLine(photo)}${reactionSummary(photo)}</div>` : ""}
      ${photo && !hidden ? `<div class="detail-actions">
          <button class="btn small" data-action="save-photo" data-path="${esc(photo.path)}" data-day="${day}">${isSaved(photo.path) ? "✓ Saved to Photos" : "📲 Save to Photos"}</button>
          ${isMine ? `<button class="btn small" data-action="edit-item" data-id="${photo.id}" data-kind="main">✏️ Edit</button>` : ""}
          ${isMine ? `<button class="btn small danger" data-action="delete-photo" data-id="${photo.id}">Delete</button>` : ""}
        </div>` : ""}
      ${ex.length ? (hidden
        ? `<p class="muted">+${ex.length} more photo${ex.length === 1 ? "" : "s"} 🔒</p>`
        : `<div class="extras-head muted">${ex.length} more photo${ex.length === 1 ? "" : "s"}${isMine && state.organize ? ` <button class="link small arrange-link" data-action="arrange-day" data-day="${day}">↕ Arrange</button>` : ""}</div>
           <div class="extras-grid">${ex.map((e) => thumb(e, `data-action="open-viewer" data-day="${day}" data-user="${userId}" data-id="${e.id}"`)).join("")}</div>`) : ""}
      ${isMine && state.extrasEnabled && (photo || day >= today()) ? `<label class="btn small add-more ${state.adding ? "disabled" : ""}">➕ Add ${state.mods ? "photos or videos" : "photos"} to this day
          <input class="file" type="file" accept="${extraAccept()}" multiple data-pick-extra data-day="${day}"></label>` : ""}
    </section>`;
  };
  openOverlay(`
    <div class="sheet-head">${backTo ? `<button class="link" data-action="day-back">‹ Back</button>` : "<span></span>"}<b>${esc(dayTitle(day))}</b><button class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll">${slideshowButton(dayItems(day).length, `data-action="play-day" data-day="${day}"`)}${dayItems(day).length ? saveDayButton(day) : ""}${dayNoteCard(day)}${dayLoveNotes(day)}${part(mine, "You", state.userId, true)}${part(theirs, partnerName(), partner()?.user_id, false)}</div>`);
}

// ---------- photo viewer ----------

let viewer = null; // { items, index }
const $viewer = document.createElement("div");
$viewer.id = "viewer";
document.body.appendChild($viewer);

function openViewer(items, index) {
  viewer = { items, index };
  revealed.clear();
  if (items[index]) revealed.add(items[index].id); // you tapped this one to see it
  renderViewer();
}

let removeViewerEffect = () => {};
function renderViewer() {
  removeViewerEffect(); removeViewerEffect = () => {};
  stopVoiceNote();
  stopViewerMusic();
  if (!viewer) { $viewer.className = ""; $viewer.innerHTML = ""; return; }
  const item = viewer.items[viewer.index];
  if (isNew(item)) setTimeout(() => markSeen([item.id]), 0);
  const who = item.user_id === state.userId ? "You" : partnerName();
  const mineItem = item.user_id === state.userId;
  const covered = blurOn(item) && !revealed.has(item.id);
  $viewer.className = "open";
  $viewer.innerHTML = `
    <div class="v-top">
      <button class="v-btn" data-action="viewer-close" aria-label="Close">✕</button>
      <span>${viewer.index + 1} / ${viewer.items.length}</span>
      ${photoMusicOf(item) ? `<button class="photo-play" data-action="photo-play" data-music="${esc(photoMusicOf(item))}" aria-label="Play ${esc(musicLabel(photoMusicOf(item)))}">${tuneButtonText(photoMusicOf(item), false)}</button>` : `<span class="v-spacer"></span>`}
    </div>
    <div class="v-stage">
      ${viewer.index > 0 ? `<button class="v-nav prev" data-action="viewer-prev" aria-label="Previous">‹</button>` : ""}
      ${covered
        ? `<button class="v-blurred" data-blur-own data-action="unblur" data-id="${item.id}" aria-label="Blurred photo. Tap to see it">
             <img class="blurred" alt="" data-path="${esc(item.path)}" ${imageUrls.get(item.path) ? `src="${imageUrls.get(item.path)}"` : ""}>
             <span class="blur-cover big"><span class="blur-badge">${BLUR_HEART}<span class="blur-text">Tap to peek</span></span></span></button>`
        : item.video_path
        ? `<video class="v-video" controls playsinline data-video-path="${esc(item.video_path)}" poster="${imageUrls.get(item.path) || ""}" ${clipMusicOf(item) ? `data-music="${esc(item.edit.music)}" data-sound="${clipMusicOf(item).sound ? "on" : "off"}"` : ""}></video>
           ${clipMusicOf(item) ? `<button class="clip-play" data-action="clip-play">▶ Play with ${esc(musicLabel(item.edit.music))}</button>` : ""}`
        : `<img alt="" data-path="${esc(item.path)}" ${imageUrls.get(item.path) ? `src="${imageUrls.get(item.path)}"` : ""}>`}
      ${viewer.index < viewer.items.length - 1 ? `<button class="v-nav next" data-action="viewer-next" aria-label="Next">›</button>` : ""}
    </div>
    <div class="v-bottom">
      <div><b>${esc(who)} ${esc(item.mood || "")}</b> · ${esc(dayTitle(item.day))} · ${esc(timeOf(item))}${item.kind === "main" ? " · main photo" : item.video_path ? " · clip" : ""}</div>
      ${item.caption ? `<p>${esc(item.caption)}</p>` : ""}
      ${placeLine(item)}
      <div class="v-actions">
        ${item.audio_path ? `<button class="btn small voice-play" data-action="play-voice" data-path="${esc(item.audio_path)}">▶ 🎙️ Voice note</button>` : ""}
        ${covered ? "" : `<button class="btn small" data-action="save-photo" data-path="${esc(mediaPath(item))}" data-day="${item.day}">${isSaved(mediaPath(item)) ? "✓ Saved to Photos" : "📲 Save to Photos"}</button>`}
        ${canToggleBlur(item) ? `<button class="btn small" data-action="toggle-blur" data-id="${item.id}">${blurOn(item) ? "💗 Unblur" : "🙈 Blur"}</button>` : ""}
        ${mineItem && !item.video_path ? `<button class="btn small" data-action="edit-item" data-id="${item.id}" data-kind="${item.kind}">✏️ Edit</button>` : ""}
        ${mineItem && item.video_path && state.editEnabled ? `<button class="btn small" data-action="clip-change-music" data-id="${item.id}">🎵 Music</button>` : ""}
        ${mineItem && item.kind === "extra" ? `<button class="btn small danger" data-action="delete-extra" data-id="${item.id}">Delete</button>` : ""}
      </div>
      ${reactionsPanel(item)}
    </div>`;
  hydrateImages($viewer);
  hydrateVideos($viewer);
  if (item.edit?.effect && !item.video_path && !covered) removeViewerEffect = overlayEffect($viewer.querySelector(".v-stage img"), item.edit.effect);
}

function closeViewer() { viewer = null; revealed.clear(); renderViewer(); }

let touchX = null, touchY = null;
$viewer.addEventListener("touchstart", (e) => {
  // swipes on the reactions, comments or typing box scroll those, not the photos
  if (e.target.closest(".reactions, .react-row, .comments, .comment-form, input, textarea, select")) { touchX = null; return; }
  touchX = e.touches[0].clientX; touchY = e.touches[0].clientY;
}, { passive: true });
$viewer.addEventListener("touchend", (e) => {
  if (touchX === null || !viewer) return;
  const dx = e.changedTouches[0].clientX - touchX, dy = e.changedTouches[0].clientY - touchY;
  touchX = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return; // clearly sideways only
  const next = viewer.index + (dx < 0 ? 1 : -1);
  if (next >= 0 && next < viewer.items.length) { viewer.index = next; renderViewer(); }
});

// ---------- recaps ----------

function openRecap(kind, key) {
  const ds = periodDays(kind, key);
  const st = periodStats(ds, state.photos, state.extras, state.userId);
  const p = partner();
  const all = ds.flatMap((d) => [...itemsOf(d, state.userId), ...(p ? itemsOf(d, p.user_id) : [])])
    .filter((i) => !isHidden(i))
    .sort((a, b) => a.day.localeCompare(b.day) || a.created_at.localeCompare(b.created_at));
  state.recapItems = all;
  openOverlay(`
    <div class="sheet-head"><span></span><b>${esc(periodTitle(kind, key))}</b><button class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll">
      ${periodNav(kind, key)}
      <div class="stat-tiles">
        <div class="stat"><b>${st.together}</b><span>day${st.together === 1 ? "" : "s"} together</span></div>
        <div class="stat"><b>${st.photoCount}</b><span>photo${st.photoCount === 1 ? "" : "s"}</span></div>
        <div class="stat"><b>${st.best}</b><span>best streak</span></div>
        <div class="stat"><b>${st.mineDays} · ${st.theirDays}</b><span>you · ${esc(partnerName())}</span></div>
      </div>
      <div class="card">${kind === "week" ? weekGrid(key, true) : monthCalendar(key, true)}
        <p class="muted small-text tap-hint">Tap a day to open it or add photos 📷</p></div>
      ${state.mods && kind === "month" ? moodCalendar(key) : ""}
      ${slideshowButton(all.length, `data-action="play-recap" data-title="${esc(periodTitle(kind, key))}"`)}
      ${all.length ? `<button class="btn ${all.length >= SLIDESHOW_MIN ? "" : "primary"}" data-action="save-recap" data-kind="${kind}" data-key="${key}">📲 Save collage to Photos</button>
      ${saveSetButton(`${kind}:${key}`)}` : ""}
      ${all.length ? `<div class="extras-head muted">All ${all.length} photo${all.length === 1 ? "" : "s"}</div>
        <div class="extras-grid">${all.map((it, i) => thumb(it, `data-action="open-recap-photo" data-index="${i}"`)).join("")}</div>` : ""}
    </div>`);
}

/** ‹ previous · next › for a week or month page. Goes back as far as you like, forward up to now. */
function periodNav(kind, key) {
  const prev = shiftPeriod(kind, key, -1), next = shiftPeriod(kind, key, 1);
  const atNow = key >= periodKeyFor(kind, today());
  const short = (k) => kind === "month"
    ? parseDay(`${k}-01`).toLocaleDateString(undefined, { month: "short", year: k.slice(0, 4) === today().slice(0, 4) ? undefined : "numeric" })
    : fmtDay(k);
  return `<div class="period-nav">
    <button class="btn small" data-action="period-go" data-kind="${kind}" data-key="${prev}">‹ ${esc(short(prev))}</button>
    ${atNow ? `<span class="period-nav-gap"></span>` : `<button class="btn small" data-action="period-go" data-kind="${kind}" data-key="${next}">${esc(short(next))} ›</button>`}
  </div>`;
}

let readyCollage = null; // a finished collage waiting for a tap, if the phone wouldn't share it straight away

async function saveRecap(kind, key, button) {
  const name = `daily-us-${kind}-${key}.jpg`;
  if (readyCollage?.name === name) {
    const how = await saveBlob(readyCollage.blob, name);
    if (how !== "blocked") { readyCollage = null; button.textContent = "📲 Save collage to Photos"; }
    return;
  }
  button.disabled = true;
  const label = button.textContent;
  button.textContent = "Making your collage…";
  try {
    const ds = periodDays(kind, key);
    const st = periodStats(ds, state.photos, state.extras, state.userId);
    const cells = (kind === "week" ? ds : monthGrid(key)).map((d) => {
      if (!d) return null;
      const pr = dayPair(d);
      return { day: d, mine: pr.mine?.path || null, theirs: pr.theirs?.path || null };
    });
    const blurred = blurredPaths();
    cells.forEach((c) => { if (c) { c.mineBlur = blurred.has(c.mine); c.theirsBlur = blurred.has(c.theirs); } });
    const { blob, missing } = await drawCollage({
      kind,
      title: kind === "week" ? "Our week" : "Our month",
      subtitle: periodLabel(kind, key),
      stats: st,
      cells,
      myName: me()?.display_name || "You",
      partnerName: partnerName(),
      loadBlob: (path, attempt) => attempt ? api.reloadImage(path) : api.loadImage(path),
    });
    if (missing) toast(`${missing} photo${missing === 1 ? "" : "s"} couldn't load, so ${missing === 1 ? "its spot is" : "their spots are"} blank. Try again on better signal.`, 6000);
    if (await saveBlob(blob, name) === "blocked") {
      readyCollage = { name, blob };
      button.disabled = false;
      button.textContent = "📲 Tap to save collage";
      return;
    }
  } catch (e) {
    toast(`Couldn't make the collage: ${friendlyError(e)}`, 5000);
  }
  button.disabled = false;
  button.textContent = label;
}

// ---------- extras ----------

// Picked extras wait in a review sheet, where each one can be decorated before adding.
let pendingExtras = null; // { day, returnTo, items: [{ original, blob, url, edit }] }

async function reviewExtras(files, day) {
  if (!files.length || state.adding) return;
  const returnTo = $overlay.classList.contains("open") ? state.openDayKey : null;
  toast(files.length > 1 ? "Getting your photos ready…" : "Getting your photo ready…", 60000);
  const items = [];
  for (const file of files) {
    try {
      const blob = await preparePhoto(file);
      items.push({ original: blob, blob, url: URL.createObjectURL(blob), edit: null });
    } catch {}
  }
  $toast.classList.remove("show");
  if (!items.length) { toast("Couldn't read those photos."); return; }
  pendingExtras = { day, returnTo, items };
  renderExtrasReview();
}

function renderExtrasReview() {
  const p = pendingExtras;
  if (!p) return;
  const n = p.items.length;
  openOverlay(`
    <div class="sheet-head">
      <button class="link" data-action="extras-cancel">Cancel</button>
      <b>${n} photo${n === 1 ? "" : "s"}</b>
      <button class="link strong" data-action="extras-add">Add</button>
    </div>
    <p class="muted review-hint">Tap a photo to decorate it${voiceAvailable() ? ", or 🎙️ to add a voice note" : ""}.</p>
    <div class="sheet-scroll"><div class="review-grid ${n === 1 ? "single" : ""}">
      ${p.items.map((it, i) => `
        <div class="review-item">
          <button class="review-img" data-action="extras-decorate" data-i="${i}"><img src="${it.url}" alt=""></button>
          <span class="review-badge">${it.edit ? "✓ Decorated" : "✨ Decorate"}</span>
          ${voiceAvailable() ? `<button class="review-voice ${it.audio ? "has" : ""}" data-action="extras-voice" data-i="${i}">${it.audio ? `🎙️ ${fmtTime(it.audio.seconds || 0)}` : "🎙️"}</button>` : ""}
          ${n > 1 ? `<button class="review-x" data-action="extras-remove" data-i="${i}" aria-label="Remove">✕</button>` : ""}
        </div>`).join("")}
    </div></div>
    ${canBlur() ? blurSwitch(p.blur, "extras").replace("Blur until tapped", n === 1 ? "Blur until tapped" : "Blur these until tapped") : ""}
    <button class="btn primary" data-action="extras-add">Add ${n === 1 ? "photo" : `${n} photos`} to ${esc(dayTitle(p.day))}</button>`);
  state.openDayKey = p.returnTo;
}

async function decorateExtra(i) {
  const it = pendingExtras?.items[i];
  if (!it) return;
  const result = await openEditor(it.original, { edit: it.edit, phrases: decoratePhrases() });
  if (!result || !pendingExtras) return;
  URL.revokeObjectURL(it.url);
  it.blob = result.blob; it.edit = result.edit; it.url = URL.createObjectURL(result.blob);
  renderExtrasReview();
}

function cancelExtras() {
  const p = pendingExtras;
  pendingExtras = null;
  p?.items.forEach((it) => URL.revokeObjectURL(it.url));
  closeOverlay();
  if (p?.returnTo) openDay(p.returnTo);
}

async function addExtras() {
  const p = pendingExtras;
  if (!p || state.adding) return;
  pendingExtras = null;
  closeOverlay();
  const { day, items } = p;
  state.adding = true;
  render();
  let done = 0;
  try {
    for (const it of items) {
      toast(items.length > 1 ? `Adding ${done + 1} of ${items.length}…` : "Adding photo…", 60000);
      const keep = state.editEnabled && it.edit && it.blob !== it.original;
      const extra = await api.uploadExtra({ day, blob: it.blob, audio: it.audio,
        original: keep ? it.original : null, edit: setBlur(keep ? it.edit : null, canBlur() && p.blur) });
      imageUrls.set(extra.path, it.url);
      state.extras.push(extra);
      done++;
    }
    toast(done > 1 ? `Added ${done} photos 💗` : "Photo added 💗");
  } catch (e) {
    toast(`${done ? `Added ${done}, then failed: ` : "Couldn't add: "}${friendlyError(e)}`, 6000);
  } finally {
    state.adding = false;
    render();
    if (p.returnTo) openDay(p.returnTo);
  }
}

// ---------- actions ----------

async function post() {
  if (!draft || state.posting) return;
  const caption = document.getElementById("caption")?.value.trim() || "";
  const blob = draft.blob;
  const day = draft.day || today();
  state.posting = true;
  closeOverlay();
  render();
  toast("Sharing…", 60000);
  try {
    const previous = entries(day).mine;
    const keep = state.editEnabled && draft.edit && draft.blob !== draft.original;
    const photo = await api.uploadPhoto({ day, caption, blob, previous, audio: draft.audio, keepPrevious: state.extrasEnabled,
      ...(state.mods ? { mood: draft.mood, place: draft.place } : {}),
      original: keep ? draft.original : null, edit: setBlur(withMusic(keep ? draft.edit : null, canPickMusic() ? draft.music : null), canBlur() && draft.blur) });
    imageUrls.set(photo.path, URL.createObjectURL(blob));
    state.photos = state.photos.filter((p) => !(p.user_id === photo.user_id && p.day === photo.day));
    state.photos.unshift(photo);
    if (previous && state.extrasEnabled) {
      state.extras = (await api.listExtras().catch(() => null)) || state.extras;
      toast("Shared 💗 Your earlier photo moved to your extras.", 3500);
    } else toast("Shared 💗");
  } catch (e) {
    toast(`Couldn't share: ${friendlyError(e)}`, 5000);
  } finally {
    state.posting = false;
    draft = null;
    render();
    if (day !== today()) openDay(day);
  }
}

async function saveBlob(blob, name, type = "image/jpeg") {
  const file = new File([blob], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return "shared"; }
    catch (err) { return err?.name === "NotAllowedError" ? "blocked" : "cancelled"; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return "downloaded";
}

// ---------- save a day, week or month to the phone's Photos ----------
// A "set" is "day:2026-12-08", "week:<key>" or "month:<key>".
const SAVE_BATCH = 25; // a month can be big: save it in handfuls so the phone copes
const SET_WORD = { day: "this day", week: "this week", month: "this month" };
const setKind = (id) => id.slice(0, id.indexOf(":"));
const setKey = (id) => id.slice(id.indexOf(":") + 1);

function setItems(id) {
  const kind = setKind(id), key = setKey(id);
  return kind === "day" ? dayItems(key) : periodDays(kind, key).flatMap((d) => dayItems(d)); // only what you can see
}

function saveSetButton(id, inList = false) {
  const items = setItems(id);
  if (!items.length) return "";
  const fresh = items.filter((i) => !isSaved(mediaPath(i))).length;
  const done = items.length - fresh;
  const waiting = daySave?.id === id;
  const label = waiting ? `📲 Tap to save ${daySave.files.length} to Photos`
    : !fresh ? `✓ All ${items.length > 1 ? `${items.length} ` : ""}saved to Photos`
    : fresh > SAVE_BATCH ? `📲 Save ${SAVE_BATCH} to Photos · ${fresh} to go`
    : done ? `📲 Save ${fresh} new to Photos · ${done} already saved`
    : `📲 Save ${SET_WORD[setKind(id)]} to Photos${items.length > 1 ? ` · ${items.length}` : ""}`;
  return `<button class="btn ${inList ? "small in-list" : ""} save-day-btn ${!fresh && !waiting ? "all-saved" : ""}" data-action="${waiting ? "save-set-now" : "save-set"}" data-set="${esc(id)}">${label}</button>`;
}
const saveDayButton = (day, inList = false) => saveSetButton(`day:${day}`, inList);

/** iPhone: share sheet ("Save N Items" puts them in Photos). Elsewhere: download each file. */
async function giveFiles(files) {
  if (isIOS && navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return "shared"; }
    catch (err) { return err?.name === "NotAllowedError" ? "needs-tap" : "cancelled"; }
  }
  for (const f of files) {
    const url = URL.createObjectURL(f);
    const a = Object.assign(document.createElement("a"), { href: url, download: f.name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    await new Promise((r) => setTimeout(r, 350)); // one at a time, so the browser keeps them all
  }
  return "downloaded";
}

async function saveSet(id, btn) {
  const all = setItems(id);
  let todo = all.filter((i) => !isSaved(mediaPath(i))); // skip what this phone already saved
  if (!todo.length) {
    if (!all.length || !confirm(`You've already saved all of these to Photos from this phone. Save them all again?${all.length > SAVE_BATCH ? ` They'll come ${SAVE_BATCH} at a time.` : ""}`)) return;
    forgetSaved(all.map(mediaPath));
    todo = all;
  }
  const items = todo.slice(0, SAVE_BATCH);
  btn.disabled = true;
  btn.textContent = `Getting ${items.length === 1 ? "it" : `${items.length} ready`}…`;
  const files = [], paths = [];
  let failed = 0;
  for (const it of items) {
    const path = mediaPath(it);
    try {
      const blob = await api.fetchFile(path);
      const ext = it.video_path ? (path.match(/\.([a-z0-9]{2,4})$/i)?.[1] || "mp4").toLowerCase() : "jpg";
      const type = it.video_path ? videoType(ext, blob) : "image/jpeg";
      const n = dayItems(it.day).findIndex((x) => x.id === it.id) + 1;
      files.push(new File([blob], `daily-us-${it.day}-${n || 1}.${ext}`, { type }));
      paths.push(path);
    } catch { failed += 1; }
  }
  btn.disabled = false;
  if (!files.length) { toast("Couldn't get those photos. Check your connection and try again."); refreshSaveButtons(); return; }
  daySave = { id, files, paths, skipped: all.length - todo.length, left: todo.length - items.length };
  const how = await giveFiles(files);
  if (how === "needs-tap") { refreshSaveButtons(); return; } // took too long for the phone: one more tap
  setSaved(how, failed);
}

function setSaved(how, failed = 0) {
  const { files, paths, skipped, left } = daySave || { files: [], paths: [], skipped: 0, left: 0 };
  const n = files.length;
  if (how !== "cancelled") markSaved(paths);
  daySave = null;
  refreshSaveButtons();
  if (how === "cancelled") return;
  const more = left > 0 ? ` Tap again for the next ${Math.min(SAVE_BATCH, left)} (${left} to go).` : "";
  if (how === "downloaded") toast(`Saved ${n} 💗 They're in your Downloads and Gallery.${more}`, 4500);
  else if (more) toast(`Saved ${n} 💗${more}`, 4500);
  else if (skipped) toast(`Saved ${n} new 💗 Skipped ${skipped} you'd already saved.`, 4000);
  if (failed) toast(`${failed} couldn't be downloaded. Try again later.`, 4000);
}

/** Every save button on screen: the day page, the recap page, and the ones in Memories. */
function refreshSaveButtons() {
  document.querySelectorAll(".save-day-btn[data-set]").forEach((btn) => {
    btn.outerHTML = saveSetButton(btn.dataset.set, btn.classList.contains("in-list"));
  });
}

const videoType = (ext, blob) => blob?.type?.startsWith("video/") ? blob.type
  : ext === "mov" ? "video/quicktime" : ext === "webm" ? "video/webm" : "video/mp4";

async function savePhoto(path, day, btn) {
  if (isSaved(path) && !confirm("You already saved this to Photos from this phone. Save it again?")) return;
  const ext = (path.match(/\.([a-z0-9]{2,4})$/i)?.[1] || "jpg").toLowerCase();
  const blob = await api.loadImage(path);
  const how = await saveBlob(blob, `daily-us-${day}.${ext}`, ext === "jpg" || ext === "jpeg" ? "image/jpeg" : videoType(ext, blob));
  if (how === "blocked") { toast("It's ready. Tap Save again 💗", 3500); return; }
  if (how === "cancelled") return;
  markSaved([path]);
  if (btn?.isConnected) btn.textContent = "✓ Saved to Photos";
  refreshSaveButtons();
}

document.addEventListener("click", async (ev) => {
  const el = ev.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  switch (action) {
    case "tab":
      stopPreview();
      if (state.tab === "chat" && el.dataset.tab !== "chat") vanishReadMessages();
      if (el.dataset.tab === "chat" && state.tab !== "chat") enterChat();
      state.tab = el.dataset.tab; render(); window.scrollTo(0, state.tab === "chat" ? document.body.scrollHeight : 0); break;
    case "toggle-auth":
      state.authMode = state.authMode === "signin" ? "signup" : "signin"; render(); break;
    case "open-day":
      openDay(el.dataset.day, el.dataset.back || null); break;
    case "open-new": {
      const items = newItems();
      if (items.length) openViewer(items, Math.min(Number(el.dataset.index) || 0, items.length - 1));
      break;
    }
    case "seen-all":
      markSeen(newItems().map((i) => i.id)); toast("All caught up 💗"); break;
    case "day-back": {
      const [kind, key] = [state.dayBack.back.slice(0, state.dayBack.back.indexOf(":")), state.dayBack.back.slice(state.dayBack.back.indexOf(":") + 1)];
      state.dayBack = null;
      openRecap(kind, key);
      break;
    }
    case "day-note-edit": {
      const card = document.getElementById("day-note");
      if (card) { card.outerHTML = dayNoteCard(el.dataset.day, true); const ta = document.getElementById("day-note-text"); ta?.focus(); ta?.setSelectionRange(ta.value.length, ta.value.length); }
      break;
    }
    case "day-note-cancel": {
      const card = document.getElementById("day-note");
      if (card) card.outerHTML = dayNoteCard(el.dataset.day);
      break;
    }
    case "day-note-save":
      saveDayNote(el.dataset.day, el); break;
    case "mem-view":
      state.memView = el.dataset.view; render(); break;
    case "open-recap":
      openRecap(el.dataset.kind, el.dataset.key); break;
    case "period-go": {
      const scroller = document.querySelector("#overlay .sheet-scroll");
      openRecap(el.dataset.kind, el.dataset.key);
      if (scroller) document.querySelector("#overlay .sheet-scroll")?.scrollTo(0, 0);
      break;
    }
    case "compose-back": {
      const d = draft?.day;
      if (draft) URL.revokeObjectURL(draft.url);
      draft = null;
      if (d) openDay(d); else closeOverlay();
      break;
    }
    case "save-recap":
      saveRecap(el.dataset.kind, el.dataset.key, el); break;
    case "open-recap-photo":
      openViewer(state.recapItems || [], Number(el.dataset.index)); break;
    case "open-viewer": {
      const items = itemsOf(el.dataset.day, el.dataset.user).filter((i) => !isHidden(i));
      openViewer(items, Math.max(0, items.findIndex((i) => i.id === el.dataset.id)));
      break;
    }
    case "viewer-close":
      closeViewer(); break;
    case "viewer-prev":
      viewer.index--; renderViewer(); break;
    case "viewer-next":
      viewer.index++; renderViewer(); break;
    case "delete-extra": {
      const extra = state.extras.find((x) => x.id === el.dataset.id);
      if (!extra || !confirm("Delete this photo?")) return;
      try {
        await api.deleteExtra(extra);
        state.extras = state.extras.filter((x) => x.id !== extra.id);
        if (viewer) {
          viewer.items = viewer.items.filter((i) => i.id !== extra.id);
          viewer.index = Math.min(viewer.index, viewer.items.length - 1);
          if (!viewer.items.length) closeViewer(); else renderViewer();
        }
        render();
        if (state.openDayKey) openDay(state.openDayKey);
        toast("Deleted");
      } catch (e) { toast(friendlyError(e)); }
      break;
    }
    case "close-overlay":
      if (pendingExtras) cancelExtras(); else if (editing) cancelEdit(); else if (clipSheet) finishClipSheet(false); else closeOverlay();
      break;
    case "post":
      post(); break;
    case "decorate":
      decorate(); break;
    case "record-voice":
      if (draft) recordFor(draft, refreshComposeVoice);
      break;
    case "extras-voice": {
      const it = pendingExtras?.items[Number(el.dataset.i)];
      if (it) recordFor(it, renderExtrasReview);
      break;
    }
    case "edit-item": {
      const list = el.dataset.kind === "main" ? state.photos : state.extras;
      const found = list.find((x) => x.id === el.dataset.id);
      if (found) openEditItem({ ...found, kind: el.dataset.kind });
      break;
    }
    case "react":
      toggleReaction(el.dataset.id, el.dataset.kind, el.dataset.emoji); break;
    case "react-voice":
      voiceReaction(el.dataset.id, el.dataset.kind); break;
    case "unreact":
      removeReaction(el.dataset.rid); break;
    case "write-note":
      writeNote(); break;
    case "open-note": {
      // opened from a day page in Memories: show it opened there too
      const onDay = el.closest("#overlay") && state.openDayKey;
      const isText = !isDrawing(state.notes.find((x) => x.id === el.dataset.id)?.drawing);
      Promise.resolve(openNote(el.dataset.id)).then(() => { if (onDay && isText && state.openDayKey === onDay) openDay(onDay); });
      break;
    }
    case "draw-note":
      drawNote(); break;
    case "view-drawing": {
      const n = state.notes.find((x) => x.id === el.dataset.id);
      if (n && isDrawing(n.drawing)) { closeOverlay(); watchDrawing(n); }
      break;
    }
    case "unblur":
      revealed.add(el.dataset.id); renderViewer(); break;
    case "toggle-blur":
      toggleBlur(el.dataset.id); break;
    case "star-note":
      starNote(el.dataset.id); break;
    case "notes-reorder":
      allNotes(notesView.show, !notesView.reorder); break;
    case "arrange-day":
      arrangeDay(el.dataset.day); break;
    case "open-day-again":
      openDay(el.dataset.day); break;
    case "make-main":
      if (confirm("Make this your main photo for the day? Your current main photo moves into the extras.")) makeMain(el.dataset.id, el.dataset.day);
      break;
    case "note-sheet":
      noteSheet(el.dataset.id, el.dataset.fromDay || null); break;
    case "all-notes":
      // tabs inside the list keep "Reorder" on; the buttons on Today always open it fresh
      allNotes(el.dataset.show || "all", notesView.reorder && !!el.dataset.show && !el.closest(".notes-card")); break;
    case "manage-countdowns":
      manageCountdowns(); break;
    case "delete-countdown": {
      const c = state.countdowns.find((x) => x.id === el.dataset.id);
      if (!c || !confirm(`Delete "${c.title}"?`)) return;
      state.countdowns = state.countdowns.filter((x) => x.id !== c.id);
      try { await api.remove("countdowns", c); } catch (e) { toast(friendlyError(e)); }
      manageCountdowns(); render();
      break;
    }
    case "set-mood": {
      const t = metaTarget();
      if (t) { t.mood = t.mood === el.dataset.v ? null : el.dataset.v; refreshMetaBox(); }
      break;
    }
    case "clear-place": {
      const t = metaTarget();
      if (t) { t.place = null; refreshMetaBox(); }
      break;
    }
    case "locate":
      locate(el); break;
    case "theme":
      localStorage.setItem(THEME_KEY, el.dataset.v); pauseHoliday(); applyTheme(); render(); break;
    case "holiday-skip":
      toggleHolidaySkip(el.dataset.v); applyTheme(); render(); break;
    case "new-trip":
      tripForm(); break;
    case "open-trip":
      openTrip(el.dataset.id); break;
    case "edit-trip":
      tripForm(state.trips.find((x) => x.id === el.dataset.id)); break;
    case "delete-trip": {
      const tr = state.trips.find((x) => x.id === el.dataset.id);
      if (!tr || !confirm(`Delete the trip "${tr.name}"? Your photos stay.`)) return;
      state.trips = state.trips.filter((x) => x.id !== tr.id);
      try { await api.remove("trips", tr); } catch (e) { toast(friendlyError(e)); }
      closeOverlay(); render();
      break;
    }
    case "play-trip": {
      const tr = state.trips.find((x) => x.id === el.dataset.id);
      if (tr) playSlideshow(tripItemsOf(tr), `${tr.emoji} ${tr.name}`);
      break;
    }
    case "edit-decorate":
      editDecorate(); break;
    case "edit-voice":
      editVoice(); break;
    case "edit-save":
      saveEdit(); break;
    case "edit-cancel":
      cancelEdit(); break;
    case "play-voice":
      toggleVoiceNote(el.dataset.path, el); break;
    case "extras-decorate":
      decorateExtra(Number(el.dataset.i)); break;
    case "extras-remove":
      pendingExtras?.items.splice(Number(el.dataset.i), 1); renderExtrasReview(); break;
    case "extras-add":
      addExtras(); break;
    case "extras-cancel":
      cancelExtras(); break;
    case "play-day":
      playSlideshow(dayItems(el.dataset.day), dayTitle(el.dataset.day)); break;
    case "play-recap":
      playSlideshow(state.recapItems || [], el.dataset.title); break;
    case "take-choice":
      openTakeChoice(el.dataset.day); break;
    case "clear-places":
      clearPlaces(); break;
    case "clip-music":
      pickClipMusic(el.dataset.v); break;
    case "photo-music":
      { const target = el.dataset.for === "edit" ? editing : draft; if (target) pickPhotoMusic(el.dataset.v, target); }
      break;
    case "photo-play":
      togglePhotoMusic(el); break;
    case "clip-save":
      finishClipSheet(true); break;
    case "clip-cancel":
      finishClipSheet(false); break;
    case "clip-play":
      playClipWithMusic(); break;
    case "clip-change-music":
      changeClipMusic(el.dataset.id); break;
    case "preview-sound":
      togglePreview(); break;
    case "slide-delay":
      setSlidePrefs({ delay: Number(el.dataset.v) }); render(); break;
    case "slide-music":
      setSlidePrefs({ music: el.dataset.v }); render(); break;
    case "save-set":
      saveSet(el.dataset.set, el); break;
    case "save-set-now": {
      if (daySave?.id !== el.dataset.set) { saveSet(el.dataset.set, el); break; }
      const how = await giveFiles(daySave.files);
      if (how !== "needs-tap") setSaved(how);
      break;
    }
    case "save-photo":
      savePhoto(el.dataset.path, el.dataset.day, el); break;
    case "delete-photo": {
      const photo = state.photos.find((p) => p.id === el.dataset.id);
      if (!photo || !confirm("Delete this photo?")) return;
      try {
        await api.deletePhoto(photo);
        state.photos = state.photos.filter((p) => p.id !== photo.id);
        closeOverlay(); render(); toast("Deleted");
      } catch (e) { toast(friendlyError(e)); }
      break;
    }
    case "push-on":
      enablePush(); break;
    case "push-off":
      disablePush(); break;
    case "push-nudge-dismiss":
      localStorage.setItem("daily-us-push-nudge-dismissed", "1"); render(); break;
    case "push-test":
      try {
        const r = await api.sendTestPush();
        toast(r?.sent ? "Test sent. It should arrive in a moment." : "No phone is registered yet. Try turning notifications off and on.", 5000);
      } catch (e) { toast(`Test failed: ${friendlyError(e)}`, 5000); }
      break;
    case "retry":
      await refresh({ quiet: false }); break;
    case "refresh":
      await refresh({ quiet: false }); toast("Up to date"); break;
    case "signout":
      await signOutNow(); break;
    case "export-start":
      exportJob = { files: exportEntries(), i: 0, saved: 0, failed: 0, part: 1, zip: new Zip(), lines: [], from: null, to: null, ready: null, carry: null, carryBlob: null };
      runExport(); break;
    case "export-save": {
      const j = exportJob;
      if (!j?.ready) break;
      const how = await saveZip(j.ready.blob, j.ready.name);
      if (how === "cancelled" || exportJob !== j) break;
      j.ready = null;
      runExport(); break;
    }
    case "export-cancel":
      closeOverlay(); break;
    case "lock-on":
      if (await setupLock()) { render(); toast("App lock is on 🔒"); } break;
    case "lock-change":
      if (await changeLock()) { render(); toast("Passcode changed 🔒"); } break;
    case "lock-off":
      if (await disableLock()) { render(); toast("App lock is off"); } break;
    case "mode":
      setMode(el.dataset.v); render(); break;
    case "lock-art":
      setLockArt(el.dataset.v); render(); break;
    case "lock-preview":
      previewLock(); break;
    case "reset-demo":
      await api.resetDemo(); location.reload(); break;
    case "install":
      state.installPrompt?.prompt(); state.installPrompt = null; render(); break;
  }
});

document.addEventListener("change", async (ev) => {
  if (ev.target.matches("[data-blur-for]")) {
    const on = ev.target.checked, t = ev.target.dataset.blurFor;
    if (t === "draft" && draft) draft.blur = on;
    if (t === "edit" && editing) editing.blur = on;
    if (t === "extras" && pendingExtras) pendingExtras.blur = on;
    return;
  }
  if (ev.target.matches("[data-holiday-auto]")) {
    setHolidayAuto(ev.target.checked); applyTheme(); render();
    const h = activeHoliday();
    toast(ev.target.checked ? (h ? `${THEMES.find((t) => t.id === h.id)?.label || "Holiday"} theme on 🎉` : "On, it'll switch for the next holiday") : "Holiday switching off");
    return;
  }
  if (ev.target.matches("[data-slide-music]")) {
    stopPreview();
    setSlidePrefs({ music: ev.target.value });
    render();
    if (ev.target.value !== "off") togglePreview(); // let them hear it right away
    return;
  }
  const pref = ev.target.closest("[data-pref]");
  if (pref) {
    const key = pref.dataset.pref;
    const value = key === "notify_partner" ? pref.checked : pref.value === "" ? null : Number(pref.value);
    try { await savePrefs({ [key]: value }); toast("Saved"); }
    catch (e) { toast(friendlyError(e)); await refresh(); }
    return;
  }
  const input = ev.target;
  if (input.matches("[data-clip-sound]")) {
    setClipSound(input.checked);
    return;
  }
  if (input.matches("[data-pick-extra]") && input.files?.length) {
    const files = [...input.files];
    input.value = "";
    if (input.closest(".take-choice")) closeOverlay();
    pickedExtras(files, input.dataset.day);
    return;
  }
  if (!input.matches("[data-pick]") || !input.files?.[0]) return;
  const file = input.files[0];
  input.value = "";
  try { openCompose(await preparePhoto(file), input.dataset.day || null); }
  catch (e) { toast(friendlyError(e)); }
});

document.addEventListener("input", (ev) => {
  if (ev.target.id === "chat-input") state.chatDraft = ev.target.value;
});
window.addEventListener("pagehide", () => { if (state.tab === "chat") vanishReadMessages(); });

document.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = ev.target;
  const data = Object.fromEntries(new FormData(form));
  const button = form.querySelector("button[type=submit]");
  if (!button) return;
  button.disabled = true;
  try {
    if (form.matches("[data-chat-form]")) {
      const text = (data.m || "").trim();
      if (text) await sendChat(text);
      return;
    }
    if (form.matches("[data-comment-form]")) {
      const text = (data.c || "").trim();
      if (text) { await addComment(form.dataset.id, form.dataset.kind, text); }
      return;
    }
    if (form.matches("[data-place-form]")) {
      const name = (data.p || "").trim();
      const t = metaTarget();
      if (name && t) { t.place = { name }; refreshMetaBox(); }
      return;
    }
    if (form.matches("[data-note-form]")) {
      const body = (data.body || "").trim();
      if (!body || !partner()) return;
      const note = await api.insert("notes", { to_user: partner().user_id, day: today(), body });
      state.notes.push(note);
      closeOverlay(); render(); toast("Love note sent 💌");
      return;
    }
    if (form.matches("[data-countdown-form]")) {
      const c = await api.insert("countdowns", { title: data.title.trim(), day: data.day, emoji: data.emoji || "📅" });
      state.countdowns.push(c);
      manageCountdowns(); render(); toast("Countdown added ⏳");
      return;
    }
    if (form.matches("[data-trip-form]")) {
      const row = { name: data.name.trim(), start_day: data.start_day, end_day: data.end_day, emoji: data.emoji || "✈️" };
      if (row.end_day < row.start_day) { toast("The last day can't be before the first day."); return; }
      if (form.dataset.id) {
        const updated = await api.update("trips", form.dataset.id, row);
        state.trips = state.trips.map((x) => (x.id === updated.id ? updated : x));
        openTrip(updated.id);
      } else {
        const trip = await api.insert("trips", row);
        state.trips.push(trip);
        openTrip(trip.id);
      }
      render(); toast("Trip saved ✈️");
      return;
    }
    if (form.id === "auth-form") {
      if (state.authMode === "signup") {
        const { needsConfirmation } = await api.signUp(data.email.trim(), data.password, data.name.trim());
        if (needsConfirmation) {
          state.authMode = "signin"; render();
          toast("Check your email to confirm your account, then sign in here.", 8000);
        }
      } else {
        await api.signIn(data.email.trim(), data.password);
      }
    } else if (form.id === "name-form") {
      const name = data.name.trim();
      if (!name) return;
      if ("nick" in data) {
        const nick = data.nick.trim().slice(0, 40);
        if (nick && nick !== partnerOwnName()) localStorage.setItem(nickKey(), nick); else localStorage.removeItem(nickKey());
      }
      if (name !== me()?.display_name) { await api.updateName(name); await loadAll(); }
      render(); toast("Saved");
    }
  } catch (e) {
    toast(friendlyError(e), 5000);
  } finally {
    button.disabled = false;
  }
});

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  state.installPrompt = e;
  if (state.userId) render();
});

navigator.serviceWorker?.addEventListener("message", (e) => {
  if (e.data?.type === "refresh") { clearNotifications(); if (state.userId) refresh(); }
});

// Once the app is on screen, the notifications have done their job: clear them
// from the notification list and remove the number/dot on the app icon.
async function clearNotifications() {
  if (document.visibilityState !== "visible") return;
  try { await navigator.clearAppBadge?.(); } catch {}
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    (await reg?.getNotifications?.())?.forEach((n) => n.close());
  } catch {}
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") {
    if (state.tab === "chat") vanishReadMessages();
    if (viewer && revealed.size) { revealed.clear(); renderViewer(); } // blurred photos hide again
    return;
  }
  if (state.tab === "chat") readThisVisit.clear();
  if (document.documentElement.dataset.theme !== shownTheme()) applyTheme(); // a holiday started or ended
  clearNotifications();
  if (state.userId) refresh();
});
window.addEventListener("focus", clearNotifications);

// ---------- startup ----------

async function onSignedIn() {
  state.userId = await api.getUserId();
  state.email = await api.getEmail();
  try {
    await loadAll();
  } catch (e) {
    toast(friendlyError(e), 5000);
  }
  render();
  celebrateMilestones();
  showNewDrawings();
  api.subscribe(() => refresh(), [...(state.chatEnabled ? ["messages"] : []), ...(state.dayNotesEnabled ? ["day_notes"] : [])]);
  checkPush().then(render);
}

let signingIn = null; // avoid running the sign-in load twice at startup
const ensureSignedIn = () => (signingIn ||= onSignedIn());

api.onAuthChange(async (event) => {
  if (event === "SIGNED_IN" && !state.userId) await ensureSignedIn();
  if (event === "SIGNED_OUT") {
    signingIn = null;
    Object.assign(state, { userId: null, members: [], photos: [], extras: [], reactions: [], notes: [], countdowns: [], trips: [], messages: [], chatDraft: "", tab: "today", loadError: null });
    imageUrls.forEach((u) => URL.revokeObjectURL(u)); imageUrls.clear();
    if (api.mode !== "demo") await clearLocalMedia(); // nothing private left on the phone
    closeViewer(); closeOverlay(); render();
  }
});

applyTheme();

(async function start() {
  // the lock waits while a download is going, and comes on when its screen is closed
  startLock({ onForgot: () => signOutNow(), hold: () => !!exportJob && !!document.getElementById("export-sheet") });
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
      .then((reg) => {
        // Check for a new version whenever the app comes back on screen.
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg?.update().catch(() => {}); });
      })
      .catch(() => {});
    // When a new version takes over, reload once so it shows straight away.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || reloaded || document.querySelector(".editor, .slideshow") || draft || pendingExtras || exportJob) return;
      reloaded = true;
      location.reload();
    });
  }
  clearNotifications();
  // Guest (demo) mode skips sign-in: straight into the sample app.
  if (api.mode === "demo" && !(await api.getUserId())) await api.signUp("guest@example.com", "", "Guest");
  if (await api.getUserId()) await ensureSignedIn();
  else render();
})();
