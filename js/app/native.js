// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The Android app: the same pages, opened inside a small app that adds home-screen widgets.
// The app talks to these pages through one channel, `DailyUsApp`, which it only gives to this site's
// own pages (WebViewCompat.addWebMessageListener with this origin), so no other page can use it.
// In a browser there is no channel and everything here does nothing.

const channel = typeof window !== "undefined" ? window.DailyUsApp : null;
/** True inside the Android app. */
export const inApp = !!(channel && typeof channel.postMessage === "function");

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

// ---------- the phone's own bars: the app draws the page edge to edge, under the status and button bars ----------
if (inApp && !location.pathname.endsWith("widget.html")) {
  const px = (n) => `${Math.max(0, Math.min(200, Math.round(Number(n) || 0)))}px`; // only a plain size, whatever comes back
  const fit = async () => { // pad the page by the bars, so nothing sits under the clock or the buttons
    const r = await toApp("insets", {}, 3000);
    if (!r?.ok) return;
    document.documentElement.style.setProperty("--safe-top", px(r.top));
    document.documentElement.style.setProperty("--safe-bottom", px(r.bottom));
    if (!fit.logged) { // once a session, to the Problem log: what Android says about its bars, to check the bar fix from the other phone
      fit.logged = true;
      const { reportError } = await import("./errors.js");
      reportError("shown", `bars: top ${px(r.top)} bottom ${px(r.bottom)} · page ${innerWidth}x${innerHeight} · screen ${screen.width}x${screen.height}`, "android bars check");
    }
  };
  fit(); setTimeout(fit, 1500); // again once the app has measured the bars
  // what went wrong inside the app since last time (files the code lock refused, crashes): into the Problem log
  toApp("app-log", {}, 5000).then(async (r) => {
    if (!r?.ok || !Array.isArray(r.list) || !r.list.length) return;
    const { reportError } = await import("./errors.js");
    for (const e of r.list.slice(0, 30)) {
      const when = new Date(Number(e?.at) || 0).toLocaleString();
      reportError("shown", `android ${String(e?.kind).slice(0, 20)}: ${String(e?.what).slice(0, 300)} (${when})`, `android app ${String(e?.app).slice(0, 10)}`);
    }
  });
  addEventListener("resize", fit);
  let dark = null;
  const icons = () => { // light bar icons over a dark page (dark mode, the lock screen)
    const now = document.documentElement.classList.contains("dark") || !!document.getElementById("lock");
    if (now !== dark) { dark = now; toApp("bars", { dark: now }, 3000); }
  };
  icons();
  const watch = new MutationObserver(icons);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  if (document.body) watch.observe(document.body, { childList: true });
  else addEventListener("DOMContentLoaded", () => { watch.observe(document.body, { childList: true }); icons(); });
}

// ---------- the Android app's own version (shown at the bottom of Settings) ----------
let appVer = null;
export const appVersion = () => appVer;
if (inApp && !location.pathname.endsWith("widget.html")) {
  toApp("app-version", {}, 5000).then((r) => {
    appVer = r?.ok && typeof r.version === "string" && /^[\w.-]{1,20}$/.test(r.version) ? String(r.version) : "1.7 or older";
    const el = document.getElementById("app-version");
    if (el) el.textContent = appVer;
  });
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
