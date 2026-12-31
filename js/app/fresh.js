// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Staying on the newest version. On the iPhone the service worker does it (main.js). Her Android app has no service
// worker and Android keeps the page open for days, so until v339 it kept old code: a round or dare from the other phone
// on cards it didn't have showed blank (v337's new cards, Dec 31). Inside the app the code lock hands a running page
// the copies it already checked (release.json too), so the page can't see a new version; only reloading the page
// fetches the new signed list and the new files (CodeLock.java). So the app reloads when it comes back after a while,
// and at once when it meets cards it doesn't have. Never in the middle of something, and never twice in 10 minutes.
import { APP_VERSION } from "./state.js";
import { logged, reportError } from "./errors.js";
import { inApp } from "./native.js";

const TRIED = "daily-us-reloaded-at"; // when this session last reloaded for a newer version
const GAP = 10 * 60e3;
let busy = () => false;
/** main.js says what counts as in the middle of something (an edit, a download, a photo being sent). */
export const setBusyCheck = (fn) => { busy = fn; };

function reloadNow(why) {
  let last = 0;
  try { last = Number(sessionStorage.getItem(TRIED)) || 0; } catch { /* storage off: busy() and the 10 minutes below still apply per page */ }
  if (Date.now() - last < GAP || busy()) return false;
  try { sessionStorage.setItem(TRIED, String(Date.now())); } catch { /* storage off: reload anyway, once for this page */ }
  reportError("ok", `reloading v${APP_VERSION} for the newest version (${why})`, "app update");
  location.reload();
  return true;
}

/** The newest version on the site, if newer than this page (outside the app; the app can't tell, see above). */
async function newerVersion() {
  const r = await fetch(`./release.json?t=${Date.now()}`, { cache: "no-store" });
  if (!r.ok) return null;
  const v = Number((await r.json())?.version);
  return Number.isFinite(v) && v > APP_VERSION ? v : null;
}

/** Get the newest version: in the app, reload; elsewhere, reload only if release.json says there's a newer one. */
export async function updateIfNewer(why) {
  if (inApp) return reloadNow(why);
  const v = await newerVersion().catch(logged("update check: release.json"));
  return v ? reloadNow(`${why}, v${v} is out`) : false;
}

// In the app: reload when it comes back on screen after being away a while, once the page is a while old
// (a page just opened already has the newest files).
const AWAY = 5 * 60e3, OLD = 30 * 60e3, loadedAt = Date.now();
let hiddenAt = 0;
export function watchForNewVersion() {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt >= AWAY && Date.now() - loadedAt >= OLD) reloadNow("back after a while");
  });
}

/** Cards this phone doesn't have (a newer phone's): get the newest version now. Shown in their place meanwhile. */
export const NEWER_CARDS = "Getting the newest version of the app for this card…";
let asked = false;
export function needNewerCards(what) {
  if (asked) return;
  asked = true;
  updateIfNewer(`cards this phone doesn't have: ${String(what).slice(0, 40)}`).catch(logged("update check: cards"));
}
