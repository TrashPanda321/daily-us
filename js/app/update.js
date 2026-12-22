// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The Android app updates itself: new versions sit in the database's private "app" storage (only the two of you
// can read it). This page, signed in, fetches the signed version note and hands it to the app; only if the app
// says the signature is good and it's newer does it fetch the APK and pass it over in pieces. The app checks it
// all again before Android installs it. In a browser, or on an iPhone, this does nothing.
import { inApp, toApp } from "./native.js";
import { api } from "./state.js";
import { logFailure } from "./errors.js";

const PIECE = 512 * 1024;
let checked = false, running = false;

async function base64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Once a session on its own (after the first load), and again on Sync now (`again`). */
export async function checkAppUpdate(again = false) {
  if (!inApp || location.pathname.endsWith("widget.html") || running || (checked && !again) || !api.appUpdate) return "none";
  checked = true; running = true;
  try {
    const note = await api.appUpdate(); // null: nothing published, or not set up yet
    if (!note) return "none";
    const offer = await toApp("update-offer", note, 10000);
    if (!offer?.want) return "current";
    const apk = await api.appUpdateFile();
    for (let at = 0; at < apk.size; at += PIECE) {
      if (!(await toApp("update-part", { data: await base64(apk.slice(at, at + PIECE)) }, 20000))?.ok) return "failed";
    }
    return (await toApp("update-end", {}, 60000))?.ok ? "installing" : "failed";
  } catch (e) { logFailure("app update")(e); return "failed"; }
  finally { running = false; }
}
