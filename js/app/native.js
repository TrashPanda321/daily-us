// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The Android app: the same pages, opened inside a small app that adds home-screen widgets.
// The app talks to these pages through one channel, `DailyUsApp`, which it only gives to this site's
// own pages (WebViewCompat.addWebMessageListener with this origin), so no other page can use it.
// In a browser there is no channel and everything here does nothing.

const channel = typeof window !== "undefined" ? window.DailyUsApp : null;
/** True inside the Android app, or the iPhone app (v360: the same channel; it says platform "ios"). */
export const inApp = !!(channel && typeof channel.postMessage === "function");
/** Which app: "android", "ios", or null in a browser. The iPhone app keeps the service worker and its offline copy
 *  (App-Bound Domains); her Android app checks every file itself instead. */
export const appPlatform = inApp ? (channel.platform === "ios" ? "ios" : "android") : null;
export const inIosApp = appPlatform === "ios";
/** What the app is called in Settings and the Problem log. */
export const appLabel = () => (inIosApp ? "iPhone app" : "Android app");

const waiting = new Map(); // request id → resolve
let nextId = 1;
if (inApp) {
  channel.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    const done = waiting.get(msg?.id);
    if (done) { waiting.delete(msg.id); done(msg); }
  };
}

/** Sends one message to the app; resolves with its answer (or null after a while, or outside the app). */
export function toApp(type, data = {}, wait = 20000) {
  if (!inApp) return Promise.resolve(null);
  const id = nextId++;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    setTimeout(() => { if (waiting.delete(id)) resolve(null); }, wait);
    channel.postMessage(JSON.stringify({ id, type, ...data }));
  });
}

// ---------- what went wrong inside the Android app since last time (files the code lock refused, crashes) ----------
if (inApp && !location.pathname.endsWith("widget.html")) {
  toApp("app-log", {}, 5000).then(async (r) => {
    if (!r?.ok || !Array.isArray(r.list) || !r.list.length) return;
    const { reportError } = await import("./errors.js");
    for (const e of r.list.slice(0, 30)) {
      const when = new Date(Number(e?.at) || 0).toLocaleString();
      // app 2.9's offline lines (started from the checked copy…) are offline mode's, not errors
      const kind = e?.kind === "offline" ? "offline" : "shown";
      const who = inIosApp ? "iphone" : "android";
      reportError(kind, `${who} ${String(e?.kind).slice(0, 20)}: ${String(e?.what).slice(0, 300)} (${when})`, `${who} app ${String(e?.app).slice(0, 10)}`);
    }
  });
}

// ---------- the Android app's own version (shown at the bottom of Settings) ----------
// Asked on every page, the unseen widget page too: without it the background redraw thought the app was old and left
// out the forecast flip and the live clock (the weather tap then opened the app instead of flipping).
let appVer = null, appFeatures = null;
export const appVersion = () => appVer;
const asked = inApp ? toApp("app-version", {}, 5000).then((r) => {
  appVer = r?.ok && typeof r.version === "string" && /^[\w.-]{1,20}$/.test(r.version) ? String(r.version) : "1.7 or older";
  appFeatures = Array.isArray(r?.features) ? r.features.filter((f) => typeof f === "string").slice(0, 50) : null; // app 2.8 on says itself
  const el = document.getElementById("app-version");
  if (el) el.textContent = appVer;
  return appVer;
}) : Promise.resolve(null);
/** The app's version once it has answered (at most 5 s); null outside the app. Decide nothing by version before this. */
export const appVersionReady = () => asked;

/** What each Android app has, from the version it came in (for apps before 2.8, which don't list what they have).
 *  The one place versions are compared: elsewhere ask appHas. */
export const APP_FEATURES = { twinkle: "1.9", fingerprint: "2.1", flip: "2.3", liveClock: "2.4", timeOnly: "2.6", multiPick: "2.7", photoChooser: "2.8",
  storeUpdates: "99", applePush: "99" }; // only said by the Google Play build (storeUpdates: Play updates it) and the paid-account iPhone
// build (applePush: Apple notifications; the sideloaded one has none), v360; no version has them by number
const numbers = (v) => String(v).split(".").map((n) => (/^\d+$/.test(n) ? Number(n) : NaN));
/** v is at least min, number by number ("2.10" is after "2.9"); false for an unreadable version. */
export function versionAtLeast(v, min) {
  const a = numbers(v), b = numbers(min);
  if (a.some(Number.isNaN) || b.some(Number.isNaN)) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return true;
}
/** Inside the Android app, and that app has this feature. An unknown feature name is a mistake: it throws. */
export function appHas(feature) {
  if (!(feature in APP_FEATURES)) throw new Error(`appHas: no feature "${feature}"`);
  return inApp && !!appVer && (appFeatures ? appFeatures.includes(feature) : versionAtLeast(appVer, APP_FEATURES[feature]));
}

// ---------- saving files: the app's pages can't download or share files themselves ----------
const CHUNK = 512 * 1024; // sent in pieces so a big zip doesn't have to fit in one message

async function base64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Saves a file into the phone (photos and videos to Pictures/Daily Us, anything else to Downloads). */
export async function saveToPhone(blob, name, type = blob.type || "application/octet-stream") {
  const start = await toApp("file-start", { name: String(name).replace(/[\\/:*?"<>|]+/g, "-").slice(0, 120), mime: type });
  if (!start?.ok) return false;
  for (let at = 0; at < blob.size; at += CHUNK) {
    const r = await toApp("file-part", { file: start.file, data: await base64(blob.slice(at, at + CHUNK)) });
    if (!r?.ok) { toApp("file-cancel", { file: start.file }); return false; }
  }
  return !!(await toApp("file-end", { file: start.file }, 60000))?.ok;
}

// Inside the app, "share" and downloads both save straight into the phone.
if (inApp) {
  navigator.canShare = (d) => !!d?.files?.length;
  navigator.share = async (d) => {
    for (const f of d?.files || []) if (!(await saveToPhone(f, f.name, f.type))) throw new DOMException("Couldn't save", "AbortError");
  };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download && this.href.startsWith("blob:")) {
      fetch(this.href).then((r) => r.blob()).then((b) => saveToPhone(b, this.download)).catch(() => {}); // the file was already gone: nothing to save
      return;
    }
    return click.call(this);
  };
}
