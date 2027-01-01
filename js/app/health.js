// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Her app's health line: once after each update (web or app), one "Working" line in the Problem log saying the
// versions running, whether fingerprint unlock is ready, and how the lock last opened (for the passcode: touches on
// the keypad vs keys that counted). So a release can be confirmed from either phone without asking. Never content.
import { APP_VERSION } from "./state.js";
import { appHas, appVersion, appVersionReady, inApp, inIosApp } from "./native.js";
import { logged, reportError } from "./errors.js";
import { bioOn, bioReady, lastUnlock, lockEnabled, whenUnlocked } from "../features/lock.js";
import { readJSON, saveLocal } from "../features/storage.js";

const SENT_KEY = "daily-us-health"; // the "web|app" versions this phone has reported

/** The line itself, from what this phone knows now. */
export async function healthLine() {
  const app = appVersion() || "?";
  const bio = inIosApp ? "not in the iPhone app (passcode)" : appHas("fingerprint") ? (await bioReady() ? (bioOn() ? "on" : "ready, off") : "no fingerprint set up") : "needs app 2.1";
  const u = lastUnlock();
  const lock = !lockEnabled() ? "lock off" : !u ? "not opened yet"
    : u.how === "fingerprint" ? "opened by fingerprint" : `opened by passcode, ${u.keys} of ${u.touches} keypad touches counted`;
  return `${inIosApp ? "iphone" : "android"} app ${app} · web v${APP_VERSION} · fingerprint: ${bio} · lock: ${lock}`;
}

if (inApp && !location.pathname.endsWith("widget.html")) {
  (async () => {
    if (!(await whenUnlocked(600000))) return; // after the lock, so it can say how it opened
    await appVersionReady();
    const key = `${APP_VERSION}|${appVersion() || "?"}`;
    if (readJSON(SENT_KEY, "") === key) return;
    reportError("ok", await healthLine(), "health check");
    saveLocal(SENT_KEY, JSON.stringify(key));
  })().catch(() => {}); // a health line that can't be written is simply missing next time
}

// Each release's own note (release.json, written with the release): what changed, and how the last release's checks
// went. Once per version on each phone, so the Problem log shows the code side too, and which phones got it.
const NOTE_KEY = "daily-us-release-noted";
/** The whole note, then as much of "last release" as still fits the log's 500 (errors.js): it was cut at 300 and lost
 *  its end ("Waiting to sen", v358; his ask: "Problem log", v360). A check keeps "changed" short enough. */
export function releaseLine(r) {
  const line = `release v${r.version}: ${String(r.changed)}`, room = 500 - line.length - " · last release: ".length;
  return room >= 20 ? `${line} · last release: ${String(r.lastRelease).slice(0, room)}` : line.slice(0, 500);
}
if (!location.pathname.endsWith("widget.html") && readJSON(NOTE_KEY, 0) !== APP_VERSION) {
  setTimeout(async () => {
    const r = await fetch(`./release.json?v=${APP_VERSION}`, { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(logged("release note: read"));
    if (r?.version !== APP_VERSION) return; // not this version's note (or offline): next time
    reportError("ok", releaseLine(r), "release note");
    saveLocal(NOTE_KEY, JSON.stringify(APP_VERSION));
  }, 6000);
}
