import { createBackend, dayKey } from "./backend.js";
import { openEditor } from "./editor.js";
import { openRecorder, canRecord, fmt as fmtTime } from "./recorder.js";
import { startSlideshow, slidePrefs, setSlidePrefs, MUSIC_STYLES, createMusic } from "./slideshow.js";
import { periods, periodDays, periodTitle, periodLabel, periodStats, monthGrid, weekdayLetters, drawCollage } from "./recaps.js";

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
  if (/Failed to fetch|NetworkError|network/i.test(m)) return "No connection. Try again when you're online.";
  return m;
}

const me = () => state.members.find((m) => m.user_id === state.userId);
const partner = () => state.members.find((m) => m.user_id !== state.userId);
const partnerName = () => partner()?.display_name || "Your partner";
const isMember = () => !!me();

function entries(day) {
  const ps = state.photos.filter((p) => p.day === day);
  return { mine: ps.find((p) => p.user_id === state.userId), theirs: ps.find((p) => p.user_id !== state.userId) };
}

/** Your partner's photos for today stay hidden until you've posted yours. */
function isHidden(item) {
  return item.user_id !== state.userId && item.day === today() && !entries(today()).mine;
}

function extrasOf(day, userId) {
  return state.extras.filter((e) => e.day === day && e.user_id === userId);
}

/** Everything one person shared on a day: main photo first, then extras. */
function itemsOf(day, userId) {
  const main = state.photos.find((p) => p.day === day && p.user_id === userId);
  return [...(main ? [{ ...main, kind: "main" }] : []), ...extrasOf(day, userId).map((e) => ({ ...e, kind: "extra" }))];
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

// Resize to max 1600px and re-encode as JPEG (~200–400 KB).
async function preparePhoto(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => createImageBitmap(file));
  const max = 1600;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read that photo."))), "image/jpeg", 0.82));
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

function tile(photo, { locked = false, empty = "Nothing yet", big = false, more = 0 } = {}) {
  if (!photo) {
    return `<div class="tile empty"><div class="empty-inner"><span class="empty-icon">⏳</span><span>${esc(empty)}</span></div>
      ${more && !locked ? `<span class="more-badge">+${more}</span>` : ""}</div>`;
  }
  const src = imageUrls.get(photo.path) || "";
  return `<div class="tile ${locked ? "locked" : ""} ${big ? "big" : ""}">
      <img alt="" data-path="${esc(photo.path)}" ${src ? `src="${src}"` : ""}>
      ${locked ? `<div class="lock"><span>🔒</span><b>Post yours to see</b></div>` : ""}
      ${photo.audio_path && !locked ? `<span class="voice-badge" title="Has a voice note">🎙️</span>` : ""}
      ${more && !locked ? `<span class="more-badge">+${more}</span>` : ""}
    </div>`;
}

function thumb(item, attrs = "") {
  const src = imageUrls.get(item.path) || "";
  return `<button class="thumb" ${attrs}><img alt="" data-path="${esc(item.path)}" ${src ? `src="${src}"` : ""}>${item.audio_path ? `<span class="voice-badge small">🎙️</span>` : ""}</button>`;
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
    <section class="pair">
      <figure>
        ${tile(mine, { empty: "Your photo goes here" })}
        <figcaption><b>You</b>${mine?.caption ? `<span>${esc(mine.caption)}</span>` : ""}</figcaption>
        ${extrasStrip(t, state.userId, false)}
      </figure>
      <figure>
        ${tile(theirs, { locked: !mine, empty: `Waiting for ${partnerName()}…` })}
        <figcaption><b>${esc(partnerName())}</b>${mine && theirs?.caption ? `<span>${esc(theirs.caption)}</span>` : ""}</figcaption>
        ${partner() ? extrasStrip(t, partner().user_id, !mine) : ""}
      </figure>
    </section>
    ${!partner() ? `<div class="card hint"><span>👋 Send ${api.mode === "demo" ? "" : "this app's link to "}your partner so they can create their account. You'll see their photos here once they post.</span></div>` : ""}
    ${mine && state.extrasEnabled ? `
    <section class="actions">
      <label class="btn primary ${state.adding ? "disabled" : ""}">
        ➕ Add more photos
        <input class="file" type="file" accept="image/*" multiple data-pick-extra data-day="${t}">
      </label>
      <label class="btn ${state.adding ? "disabled" : ""}">
        📷 Take another
        <input class="file" type="file" accept="image/*" capture="environment" data-pick-extra data-day="${t}">
      </label>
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
    ${pushNudge()}
    ${installHint()}`;
}

function memoriesSwitcher() {
  const opts = [["days", "Days"], ["weeks", "Weeks"], ["months", "Months"]];
  return `<div class="segmented" role="tablist">${opts.map(([id, label]) =>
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
  return `<div class="mini"><img alt="" data-path="${esc(photo.path)}" ${src ? `src="${src}"` : ""}></div>`;
}

function weekGrid(key) {
  const ds = periodDays("week", key);
  const letters = weekdayLetters();
  const pairs = ds.map(dayPair);
  return `<div class="week-grid">
    ${letters.map((l) => `<div class="wk-letter">${esc(l)}</div>`).join("")}
    ${pairs.map((p) => miniTile(p.mine)).join("")}
    ${pairs.map((p) => miniTile(p.theirs, p.lockedTheirs)).join("")}
  </div>`;
}

function monthCalendar(key) {
  const cells = monthGrid(key);
  const t = today();
  return `<div class="month-grid">
    ${weekdayLetters().map((l) => `<div class="wk-letter">${esc(l)}</div>`).join("")}
    ${cells.map((d) => {
      if (!d) return `<div></div>`;
      const p = dayPair(d);
      const imgs = [p.mine, p.theirs].filter(Boolean);
      return `<div class="cal-cell ${d > t ? "future" : ""} ${imgs.length === 2 ? "two" : ""}">
        ${imgs.map((ph) => `<img alt="" data-path="${esc(ph.path)}" ${imageUrls.get(ph.path) ? `src="${imageUrls.get(ph.path)}"` : ""}>`).join("")}
        <span class="cal-num ${imgs.length ? "on-photo" : ""}">${Number(d.slice(8))}</span>
      </div>`;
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
  if (state.memView === "weeks" || state.memView === "months") {
    const kind = state.memView === "weeks" ? "week" : "month";
    body = `<section class="recaps">${periods(kind, state.photos, state.extras).map((key) => {
      const st = periodStats(periodDays(kind, key), state.photos, state.extras, state.userId);
      return `<button class="recap-card card" data-action="open-recap" data-kind="${kind}" data-key="${key}">
        <div class="recap-head"><b>${esc(periodTitle(kind, key))}</b><span class="chev">›</span></div>
        <div class="muted recap-stats">${esc(statsLine(st))}</div>
        ${kind === "week" ? weekGrid(key) : monthCalendar(key)}
      </button>`;
    }).join("")}</section>`;
  } else {
    body = `<section class="days">
      ${ds.map((d) => {
        const { mine, theirs } = entries(d);
        const locked = d === today() && !mine;
        const p = partner()?.user_id;
        return `<button class="day-row" data-action="open-day" data-day="${d}">
          <div class="day-title">${esc(dayTitle(d))}</div>
          <div class="pair small">
            ${tile(mine, { empty: "You skipped", more: extrasOf(d, state.userId).length })}
            ${tile(theirs, { locked, empty: `${partnerName()} skipped`, more: p ? extrasOf(d, p).length : 0 })}
          </div>
        </button>`;
      }).join("")}
    </section>`;
  }
  return `<header class="top"><div><div class="eyebrow">${together} day${together === 1 ? "" : "s"} of photos</div><h1>Memories</h1></div></header>
    ${memoriesSwitcher()}
    ${body}`;
}

function viewSettings() {
  return `<header class="top"><h1>Settings</h1></header>
    <form id="name-form" class="card form">
      <label>Your name<input name="name" maxlength="40" value="${esc(me()?.display_name || "")}"></label>
      <button class="btn" type="submit">Save name</button>
    </form>
    ${notificationsCard()}
    ${slideshowCard()}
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
    <p class="footnote muted">Daily Us · your photos are private to the two of you.<br>© 2026 The Daily Us Authors. All rights reserved.</p>`;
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
  const tabs = [["today", "📷", "Today"], ["memories", "💞", "Memories"], ["settings", "⚙️", "Settings"]];
  return `<nav class="tabbar">${tabs.map(([id, icon, label]) =>
    `<button data-action="tab" data-tab="${id}" class="${state.tab === id ? "active" : ""}" aria-label="${label}">
      <span class="tab-icon">${icon}</span><span>${label}</span></button>`).join("")}</nav>`;
}

function render() {
  if (!state.userId) {
    $app.innerHTML = viewAuth();
  } else if (state.loadError) {
    $app.innerHTML = viewLoadError();
  } else if (!isMember()) {
    $app.innerHTML = viewNotMember();
  } else {
    const body = state.tab === "memories" ? viewMemories() : state.tab === "settings" ? viewSettings() : viewToday();
    $app.innerHTML = `${api.mode === "demo" ? `<div class="demo-banner">Demo mode: photos stay on this device</div>` : ""}
      <main class="screen">${body}</main>${tabBar()}`;
  }
  hydrateImages($app);
}

// ---------- overlays ----------

function openOverlay(html) {
  $overlay.innerHTML = `<div class="sheet-backdrop" data-action="close-overlay"></div><div class="sheet">${html}</div>`;
  $overlay.classList.add("open");
  document.body.classList.add("no-scroll");
  hydrateImages($overlay);
}

function closeOverlay() {
  state.openDayKey = null;
  $overlay.classList.remove("open");
  $overlay.innerHTML = "";
  document.body.classList.remove("no-scroll");
}

let draft = null; // { original, blob, url, edit }

function openCompose(blob) {
  if (draft) URL.revokeObjectURL(draft.url);
  draft = { original: blob, blob, url: URL.createObjectURL(blob), edit: null };
  openOverlay(`
    <div class="sheet-head">
      <button class="link" data-action="close-overlay">Cancel</button>
      <b>Today's photo</b>
      <button class="link strong" data-action="post">Share</button>
    </div>
    <img class="preview" id="compose-preview" src="${draft.url}" alt="Preview">
    <div class="compose-tools">
      <button class="btn decorate-btn" data-action="decorate">✨ Decorate</button>
      ${voiceButton(draft.audio, `data-action="record-voice"`)}
    </div>
    <textarea id="caption" rows="2" maxlength="500" placeholder="Add a caption (optional)"></textarea>`);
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
      original: original || current, edit: original ? item.edit : null,
      blob: null, url: URL.createObjectURL(current), audio: undefined, existingAudio, returnTo,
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
    ${e.kind === "main" ? `<textarea id="edit-caption" rows="2" maxlength="500" placeholder="Add a caption (optional)">${esc(caption)}</textarea>` : ""}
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
  if (e.blob) { changes.blob = e.blob; changes.edit = e.edit; changes.keepOriginal = state.editEnabled; }
  if (e.audio !== undefined) changes.audio = e.audio;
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
  startSlideshow({
    title,
    items: items.map((it) => ({
      path: it.path,
      audio: it.audio_path || null,
      caption: it.caption,
      who: it.user_id === state.userId ? "You" : partnerName(),
      when: `${dayTitle(it.day)} · ${timeOf(it)}`,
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
  return [...itemsOf(day, state.userId), ...(p ? itemsOf(day, p.user_id) : [])]
    .filter((i) => !isHidden(i))
    .sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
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
    <p class="muted small">Days and recaps with more than 5 photos get a ▶ Play button.</p>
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

function openDay(day) {
  state.openDayKey = day;
  const { mine, theirs } = entries(day);
  const locked = day === today() && !mine;
  const part = (photo, name, userId, isMine) => {
    const hidden = !isMine && locked;
    const ex = userId ? extrasOf(day, userId) : [];
    return `
    <section class="detail">
      <div class="detail-head"><b>${esc(name)}</b>${photo && !hidden ? `<span class="muted">${esc(timeOf(photo))}</span>` : ""}</div>
      ${photo
        ? `<button class="tile-btn" ${hidden ? "disabled" : `data-action="open-viewer" data-day="${day}" data-user="${userId}" data-id="${photo.id}"`}>${tile(photo, { locked: hidden, big: true })}</button>`
        : tile(null, { empty: ex.length ? "No main photo" : "No photo this day", big: true })}
      ${photo && !hidden && photo.caption ? `<p>${esc(photo.caption)}</p>` : ""}
      ${photo && !hidden ? `<div class="detail-actions">
          <button class="btn small" data-action="save-photo" data-path="${esc(photo.path)}" data-day="${day}">⬇︎ Save</button>
          ${isMine ? `<button class="btn small" data-action="edit-item" data-id="${photo.id}" data-kind="main">✏️ Edit</button>` : ""}
          ${isMine ? `<button class="btn small danger" data-action="delete-photo" data-id="${photo.id}">Delete</button>` : ""}
        </div>` : ""}
      ${ex.length ? (hidden
        ? `<p class="muted">+${ex.length} more photo${ex.length === 1 ? "" : "s"} 🔒</p>`
        : `<div class="extras-head muted">${ex.length} more photo${ex.length === 1 ? "" : "s"}</div>
           <div class="extras-grid">${ex.map((e) => thumb(e, `data-action="open-viewer" data-day="${day}" data-user="${userId}" data-id="${e.id}"`)).join("")}</div>`) : ""}
      ${isMine && state.extrasEnabled ? `<label class="btn small add-more ${state.adding ? "disabled" : ""}">➕ Add photos to this day
          <input class="file" type="file" accept="image/*" multiple data-pick-extra data-day="${day}"></label>` : ""}
    </section>`;
  };
  openOverlay(`
    <div class="sheet-head"><span></span><b>${esc(dayTitle(day))}</b><button class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll">${slideshowButton(dayItems(day).length, `data-action="play-day" data-day="${day}"`)}${part(mine, "You", state.userId, true)}${part(theirs, partnerName(), partner()?.user_id, false)}</div>`);
}

// ---------- photo viewer ----------

let viewer = null; // { items, index }
const $viewer = document.createElement("div");
$viewer.id = "viewer";
document.body.appendChild($viewer);

function openViewer(items, index) {
  viewer = { items, index };
  renderViewer();
}

function renderViewer() {
  stopVoiceNote();
  if (!viewer) { $viewer.className = ""; $viewer.innerHTML = ""; return; }
  const item = viewer.items[viewer.index];
  const who = item.user_id === state.userId ? "You" : partnerName();
  const mineItem = item.user_id === state.userId;
  $viewer.className = "open";
  $viewer.innerHTML = `
    <div class="v-top">
      <button class="v-btn" data-action="viewer-close" aria-label="Close">✕</button>
      <span>${viewer.index + 1} / ${viewer.items.length}</span>
      <span class="v-spacer"></span>
    </div>
    <div class="v-stage">
      ${viewer.index > 0 ? `<button class="v-nav prev" data-action="viewer-prev" aria-label="Previous">‹</button>` : ""}
      <img alt="" data-path="${esc(item.path)}" ${imageUrls.get(item.path) ? `src="${imageUrls.get(item.path)}"` : ""}>
      ${viewer.index < viewer.items.length - 1 ? `<button class="v-nav next" data-action="viewer-next" aria-label="Next">›</button>` : ""}
    </div>
    <div class="v-bottom">
      <div><b>${esc(who)}</b> · ${esc(dayTitle(item.day))} · ${esc(timeOf(item))}${item.kind === "main" ? " · main photo" : ""}</div>
      ${item.caption ? `<p>${esc(item.caption)}</p>` : ""}
      <div class="v-actions">
        ${item.audio_path ? `<button class="btn small voice-play" data-action="play-voice" data-path="${esc(item.audio_path)}">▶ 🎙️ Voice note</button>` : ""}
        <button class="btn small" data-action="save-photo" data-path="${esc(item.path)}" data-day="${item.day}">⬇︎ Save</button>
        ${mineItem ? `<button class="btn small" data-action="edit-item" data-id="${item.id}" data-kind="${item.kind}">✏️ Edit</button>` : ""}
        ${mineItem && item.kind === "extra" ? `<button class="btn small danger" data-action="delete-extra" data-id="${item.id}">Delete</button>` : ""}
      </div>
    </div>`;
  hydrateImages($viewer);
}

function closeViewer() { viewer = null; renderViewer(); }

let touchX = null;
$viewer.addEventListener("touchstart", (e) => { touchX = e.touches[0].clientX; }, { passive: true });
$viewer.addEventListener("touchend", (e) => {
  if (touchX === null || !viewer) return;
  const dx = e.changedTouches[0].clientX - touchX;
  touchX = null;
  if (Math.abs(dx) < 50) return;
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
      <div class="stat-tiles">
        <div class="stat"><b>${st.together}</b><span>day${st.together === 1 ? "" : "s"} together</span></div>
        <div class="stat"><b>${st.photoCount}</b><span>photo${st.photoCount === 1 ? "" : "s"}</span></div>
        <div class="stat"><b>${st.best}</b><span>best streak</span></div>
        <div class="stat"><b>${st.mineDays} · ${st.theirDays}</b><span>you · ${esc(partnerName())}</span></div>
      </div>
      <div class="card">${kind === "week" ? weekGrid(key) : monthCalendar(key)}</div>
      ${slideshowButton(all.length, `data-action="play-recap" data-title="${esc(periodTitle(kind, key))}"`)}
      <button class="btn ${all.length >= SLIDESHOW_MIN ? "" : "primary"}" data-action="save-recap" data-kind="${kind}" data-key="${key}">🖼️ Save recap image</button>
      ${all.length ? `<div class="extras-head muted">All ${all.length} photo${all.length === 1 ? "" : "s"}</div>
        <div class="extras-grid">${all.map((it, i) => thumb(it, `data-action="open-recap-photo" data-index="${i}"`)).join("")}</div>` : ""}
    </div>`);
}

async function saveRecap(kind, key, button) {
  button.disabled = true;
  const label = button.textContent;
  button.textContent = "Making your recap…";
  try {
    const ds = periodDays(kind, key);
    const st = periodStats(ds, state.photos, state.extras, state.userId);
    const cells = (kind === "week" ? ds : monthGrid(key)).map((d) => {
      if (!d) return null;
      const pr = dayPair(d);
      return { day: d, mine: pr.mine?.path || null, theirs: pr.theirs?.path || null };
    });
    const blob = await drawCollage({
      kind,
      title: kind === "week" ? "Our week" : "Our month",
      subtitle: periodLabel(kind, key),
      stats: st,
      cells,
      myName: me()?.display_name || "You",
      partnerName: partnerName(),
      loadBlob: (path) => api.loadImage(path),
    });
    await saveBlob(blob, `daily-us-${kind}-${key}.jpg`);
  } catch (e) {
    toast(`Couldn't make the recap: ${friendlyError(e)}`, 5000);
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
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
        original: keep ? it.original : null, edit: keep ? it.edit : null });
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
  state.posting = true;
  closeOverlay();
  render();
  toast("Sharing…", 60000);
  try {
    const day = today();
    const previous = entries(day).mine;
    const keep = state.editEnabled && draft.edit && draft.blob !== draft.original;
    const photo = await api.uploadPhoto({ day, caption, blob, previous, audio: draft.audio,
      original: keep ? draft.original : null, edit: keep ? draft.edit : null });
    imageUrls.set(photo.path, URL.createObjectURL(blob));
    state.photos = state.photos.filter((p) => !(p.user_id === photo.user_id && p.day === photo.day));
    state.photos.unshift(photo);
    toast("Shared 💗");
  } catch (e) {
    toast(`Couldn't share: ${friendlyError(e)}`, 5000);
  } finally {
    state.posting = false;
    draft = null;
    render();
  }
}

async function saveBlob(blob, name) {
  const file = new File([blob], name, { type: "image/jpeg" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch {}
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function savePhoto(path, day) {
  await saveBlob(await api.loadImage(path), `daily-us-${day}.jpg`);
}

document.addEventListener("click", async (ev) => {
  const el = ev.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  switch (action) {
    case "tab":
      stopPreview();
      state.tab = el.dataset.tab; render(); window.scrollTo(0, 0); break;
    case "toggle-auth":
      state.authMode = state.authMode === "signin" ? "signup" : "signin"; render(); break;
    case "open-day":
      openDay(el.dataset.day); break;
    case "mem-view":
      state.memView = el.dataset.view; render(); break;
    case "open-recap":
      openRecap(el.dataset.kind, el.dataset.key); break;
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
      if (pendingExtras) cancelExtras(); else if (editing) cancelEdit(); else closeOverlay();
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
    case "preview-sound":
      togglePreview(); break;
    case "slide-delay":
      setSlidePrefs({ delay: Number(el.dataset.v) }); render(); break;
    case "slide-music":
      setSlidePrefs({ music: el.dataset.v }); render(); break;
    case "save-photo":
      savePhoto(el.dataset.path, el.dataset.day); break;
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
      try {
        const sub = await (await swRegistration()).pushManager.getSubscription();
        if (sub) { await api.removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
      } catch {}
      await api.signOut(); break;
    case "reset-demo":
      await api.resetDemo(); location.reload(); break;
    case "install":
      state.installPrompt?.prompt(); state.installPrompt = null; render(); break;
  }
});

document.addEventListener("change", async (ev) => {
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
  if (input.matches("[data-pick-extra]") && input.files?.length) {
    const files = [...input.files];
    input.value = "";
    reviewExtras(files, input.dataset.day);
    return;
  }
  if (!input.matches("[data-pick]") || !input.files?.[0]) return;
  const file = input.files[0];
  input.value = "";
  try { openCompose(await preparePhoto(file)); }
  catch (e) { toast(friendlyError(e)); }
});

document.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = ev.target;
  const data = Object.fromEntries(new FormData(form));
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  try {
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
      await api.updateName(name);
      await loadAll(); render(); toast("Saved");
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
  if (document.visibilityState !== "visible") return;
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
  api.subscribe(() => refresh());
  checkPush().then(render);
}

let signingIn = null; // avoid running the sign-in load twice at startup
const ensureSignedIn = () => (signingIn ||= onSignedIn());

api.onAuthChange(async (event) => {
  if (event === "SIGNED_IN" && !state.userId) await ensureSignedIn();
  if (event === "SIGNED_OUT") {
    signingIn = null;
    Object.assign(state, { userId: null, members: [], photos: [], extras: [], tab: "today", loadError: null });
    imageUrls.forEach((u) => URL.revokeObjectURL(u)); imageUrls.clear();
    closeOverlay(); render();
  }
});

(async function start() {
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
      .then((reg) => {
        // Check for a new version whenever the app comes back on screen.
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
      })
      .catch(() => {});
    // When a new version takes over, reload once so it shows straight away.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || reloaded || document.querySelector(".editor, .slideshow") || draft || pendingExtras) return;
      reloaded = true;
      location.reload();
    });
  }
  clearNotifications();
  if (await api.getUserId()) await ensureSignedIn();
  else render();
})();
