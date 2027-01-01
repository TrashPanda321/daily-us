// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The Android app updates itself: new versions sit in the database's private "app" storage (only the two of you
// can read it). This page, signed in, fetches the signed version note and hands it to the app; only if the app
// says the signature is good and it's newer does it fetch the APK and pass it over in pieces. The app checks it
// all again before Android installs it. In a browser, or on an iPhone, this does nothing.
import { appHas, appVersion, appVersionReady, inApp, inIosApp, toApp } from "./native.js";
import { api } from "./state.js";
import { logFailure } from "./errors.js";
import { whenUnlocked } from "../features/lock.js";

const PIECE = 512 * 1024;
let checked = false, running = false, installingAt = 0;
/** True for 2 minutes after the new app is handed to Android: the lock (and its fingerprint box) stays down,
 *  so it can't cover Android's install screen when she comes back from it. */
export const appUpdating = () => Date.now() - installingAt < 120000;

async function base64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Once a session on its own (after the first load), and again on Sync now (`again`). Says what happened:
 *  none, busy, current, installing or failed (failed and, on Sync now, "none" also land in the Problem log). */
export async function checkAppUpdate(again = false) {
  if (inApp) await appVersionReady(); // what the app is decides it (v360 audit: the Play version must be known first)
  if (!inApp || inIosApp || appHas("storeUpdates") || location.pathname.endsWith("widget.html") || (checked && !again) || !api.appUpdate) return "none";
  if (running) return "busy";
  checked = true; running = true;
  const fail = (why) => { logFailure("app update")(new Error(why)); return "failed"; };
  try {
    const note = await api.appUpdate(); // null: nothing published, or not set up yet
    if (!note) return again ? fail("no version note found in storage (version.json and version.sig)") : "none";
    let name = "?";
    try { name = String(JSON.parse(note.version).versionName); } catch { /* unreadable: the app refuses it, said below */ }
    if (!(await whenUnlocked(600000))) return "none"; // only once she's in: never under the lock or its fingerprint box
    const offer = await toApp("update-offer", note, 10000);
    if (!offer?.want) {
      const here = appVersion() || "?";
      return parseFloat(name) > parseFloat(here) ? fail(`app ${here} turned down version ${name}: its signature didn't check out`) : "current";
    }
    const apk = await api.appUpdateFile();
    for (let at = 0; at < apk.size; at += PIECE) {
      if (!(await toApp("update-part", { data: await base64(apk.slice(at, at + PIECE)) }, 20000))?.ok) return fail(`version ${name}: the app file was bigger than its note says`);
    }
    installingAt = Date.now();
    if ((await toApp("update-end", {}, 60000))?.ok) return "installing";
    installingAt = 0;
    return fail(`version ${name}: the app file didn't match its signed fingerprint, or Android refused it`);
  } catch (e) { logFailure("app update")(e); return "failed"; }
  finally { running = false; }
}
