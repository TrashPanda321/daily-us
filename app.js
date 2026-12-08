import { createBackend, dayKey } from "./backend.js";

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

function days() {
  return [...new Set(state.photos.map((p) => p.day))].sort().reverse();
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
    const [members, photos] = await Promise.all([api.listMembers(), api.listPhotos()]);
    state.members = members;
    state.photos = photos;
    state.loadError = null;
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

function tile(photo, { locked = false, empty = "Nothing yet", big = false } = {}) {
  if (!photo) {
    return `<div class="tile empty"><div class="empty-inner"><span class="empty-icon">⏳</span><span>${esc(empty)}</span></div></div>`;
  }
  const src = imageUrls.get(photo.path) || "";
  return `<div class="tile ${locked ? "locked" : ""} ${big ? "big" : ""}">
      <img alt="" data-path="${esc(photo.path)}" ${src ? `src="${src}"` : ""}>
      ${locked ? `<div class="lock"><span>🔒</span><b>Post yours to see</b></div>` : ""}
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
      </figure>
      <figure>
        ${tile(theirs, { locked: !mine, empty: `Waiting for ${partnerName()}…` })}
        <figcaption><b>${esc(partnerName())}</b>${mine && theirs?.caption ? `<span>${esc(theirs.caption)}</span>` : ""}</figcaption>
      </figure>
    </section>
    ${!partner() ? `<div class="card hint"><span>👋 Send ${api.mode === "demo" ? "" : "this app's link to "}your partner so they can create their account. You'll see their photos here once they post.</span></div>` : ""}
    <section class="actions">
      <label class="btn ${mine ? "" : "primary"} ${state.posting ? "disabled" : ""}">
        📷 ${mine ? "Retake" : "Take today's photo"}
        <input class="file" type="file" accept="image/*" capture="environment" data-pick>
      </label>
      <label class="btn ${state.posting ? "disabled" : ""}">
        🖼️ Choose from library
        <input class="file" type="file" accept="image/*" data-pick>
      </label>
    </section>
    ${pushNudge()}
    ${installHint()}`;
}

function viewMemories() {
  const ds = days();
  if (!ds.length) {
    return `<header class="top"><h1>Memories</h1></header>
      <div class="empty-state"><div class="big-emoji">📸</div><p>Every day you post shows up here.</p></div>`;
  }
  return `<header class="top"><div><div class="eyebrow">${ds.length} day${ds.length === 1 ? "" : "s"} together</div><h1>Memories</h1></div></header>
    <section class="days">
      ${ds.map((d) => {
        const { mine, theirs } = entries(d);
        const locked = d === today() && !mine;
        return `<button class="day-row" data-action="open-day" data-day="${d}">
          <div class="day-title">${esc(dayTitle(d))}</div>
          <div class="pair small">
            ${tile(mine, { empty: "You skipped" })}
            ${tile(theirs, { locked, empty: `${partnerName()} skipped` })}
          </div>
        </button>`;
      }).join("")}
    </section>`;
}

function viewSettings() {
  return `<header class="top"><h1>Settings</h1></header>
    <form id="name-form" class="card form">
      <label>Your name<input name="name" maxlength="40" value="${esc(me()?.display_name || "")}"></label>
      <button class="btn" type="submit">Save name</button>
    </form>
    ${notificationsCard()}
    <div class="card list">
      <div class="row"><span>Signed in as</span><span class="muted">${esc(state.email)}</span></div>
      <div class="row"><span>Partner</span><span class="muted">${partner() ? esc(partnerName()) : "Not joined yet"}</span></div>
      <div class="row"><span>Photos</span><span class="muted">${state.photos.length}</span></div>
    </div>
    ${installHint(true)}
    <div class="card list">
      <button class="row btn-row" data-action="refresh">↻ Sync now</button>
      <button class="row btn-row danger" data-action="signout">Sign out</button>
      ${api.mode === "demo" ? `<button class="row btn-row danger" data-action="reset-demo">Reset demo</button>` : ""}
    </div>
    <p class="footnote muted">Daily Us · your photos are private to the two of you.</p>`;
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
  $overlay.classList.remove("open");
  $overlay.innerHTML = "";
  document.body.classList.remove("no-scroll");
}

let draft = null; // { blob, url }

function openCompose(blob) {
  if (draft) URL.revokeObjectURL(draft.url);
  draft = { blob, url: URL.createObjectURL(blob) };
  openOverlay(`
    <div class="sheet-head">
      <button class="link" data-action="close-overlay">Cancel</button>
      <b>Today's photo</b>
      <button class="link strong" data-action="post">Share</button>
    </div>
    <img class="preview" src="${draft.url}" alt="Preview">
    <textarea id="caption" rows="2" maxlength="500" placeholder="Add a caption (optional)"></textarea>`);
}

function openDay(day) {
  const { mine, theirs } = entries(day);
  const locked = day === today() && !mine;
  const part = (photo, name, isMine) => `
    <section class="detail">
      <div class="detail-head"><b>${esc(name)}</b>${photo && !locked ? `<span class="muted">${esc(timeOf(photo))}</span>` : ""}</div>
      ${tile(photo, { locked: !isMine && locked, empty: "No photo this day", big: true })}
      ${photo && !(locked && !isMine) && photo.caption ? `<p>${esc(photo.caption)}</p>` : ""}
      ${photo && !(locked && !isMine) ? `<div class="detail-actions">
          <button class="btn small" data-action="save-photo" data-path="${esc(photo.path)}" data-day="${day}">⬇︎ Save</button>
          ${isMine ? `<button class="btn small danger" data-action="delete-photo" data-id="${photo.id}">Delete</button>` : ""}
        </div>` : ""}
    </section>`;
  openOverlay(`
    <div class="sheet-head"><span></span><b>${esc(dayTitle(day))}</b><button class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll">${part(mine, "You", true)}${part(theirs, partnerName(), false)}</div>`);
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
    const photo = await api.uploadPhoto({ day, caption, blob, previous });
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

async function savePhoto(path, day) {
  const url = imageUrls.get(path) || URL.createObjectURL(await api.loadImage(path));
  const blob = await (await fetch(url)).blob();
  const file = new File([blob], `daily-us-${day}.jpg`, { type: "image/jpeg" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch {}
    return;
  }
  const a = document.createElement("a");
  a.href = url; a.download = file.name; a.click();
}

document.addEventListener("click", async (ev) => {
  const el = ev.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;
  switch (action) {
    case "tab":
      state.tab = el.dataset.tab; render(); window.scrollTo(0, 0); break;
    case "toggle-auth":
      state.authMode = state.authMode === "signin" ? "signup" : "signin"; render(); break;
    case "open-day":
      openDay(el.dataset.day); break;
    case "close-overlay":
      closeOverlay(); break;
    case "post":
      post(); break;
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
  const pref = ev.target.closest("[data-pref]");
  if (pref) {
    const key = pref.dataset.pref;
    const value = key === "notify_partner" ? pref.checked : pref.value === "" ? null : Number(pref.value);
    try { await savePrefs({ [key]: value }); toast("Saved"); }
    catch (e) { toast(friendlyError(e)); await refresh(); }
    return;
  }
  const input = ev.target;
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
  if (e.data?.type === "refresh" && state.userId) refresh();
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.userId) refresh();
});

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
    Object.assign(state, { userId: null, members: [], photos: [], tab: "today", loadError: null });
    imageUrls.forEach((u) => URL.revokeObjectURL(u)); imageUrls.clear();
    closeOverlay(); render();
  }
});

(async function start() {
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  if (await api.getUserId()) await ensureSignedIn();
  else render();
})();
