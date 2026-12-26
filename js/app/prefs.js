// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Your settings kept on your account (supabase/done/prefs.sql) as well as on this phone, so a new phone
// or a reinstall has them. The app keeps reading and writing them on the phone as before; this
// sends up what changed and brings down what changed on another phone.
// A setting changed here that hasn't gone up yet wins over the account's.
import { api } from "./state.js";
import { THEME_KEY, applyTheme } from "../features/daily.js";
import { applyLook } from "../features/look.js";
import { MODE_KEY } from "./settings.js";
import { SLIDE_PREFS_KEY } from "../features/slideshow.js";
import { CELEBRATED_KEY, MS_KEY } from "./cards.js";
import { SAVED_KEY, reloadSaved } from "./save-photos.js";
import { PAPER_KEY } from "../features/draw.js";
import { CYCLE_KEY } from "./cycle.js";
import { saveLocal } from "../features/storage.js";
import { TZ_PICK_KEY, keepTimeZone } from "./push.js";
import { logFailure } from "./errors.js";

const KEYS = [THEME_KEY, "daily-us-holiday-auto", "daily-us-holiday-skip", "daily-us-holiday-paused", MODE_KEY, "daily-us-look",
  "daily-us-lock-art", "daily-us-lock", "daily-us-arrange", SLIDE_PREFS_KEY, MS_KEY, CELEBRATED_KEY, SAVED_KEY, PAPER_KEY, CYCLE_KEY,
  "daily-us-games-order", "daily-us-games-fav", "daily-us-naughty", TZ_PICK_KEY];
const NICK = "daily-us-partner-nick-"; // + your partner's id
const SNAP_KEY = "daily-us-prefs-synced"; // each setting as it last was on the account
const synced = (k) => KEYS.includes(k) || k.startsWith(NICK);
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
let on = false, sending = false;

function here() {
  const out = {};
  for (const k of KEYS) out[k] = get(k);
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i);
    if (k?.startsWith(NICK)) out[k] = get(k); } } catch {} // storage off: nothing to send
  return out;
}
const snap = () => { try { return JSON.parse(localStorage.getItem(SNAP_KEY)) || {}; } catch { return {}; } };
const saveSnap = (s) => { saveLocal(SNAP_KEY, JSON.stringify(s)); };
/** What changed on this phone since it last matched the account. */
function changedHere() {
  const now = here(), was = snap(), diff = {};
  for (const k of new Set([...Object.keys(now), ...Object.keys(was)])) if (synced(k) && (now[k] ?? null) !== (was[k] ?? null)) diff[k] = now[k] ?? null;
  return diff;
}

/** remote: the settings on your account. True when any changed here. */
export function applyPrefs(remote) {
  on = !!remote;
  if (!remote) return false;
  const mine = changedHere(), was = snap();
  let changed = false;
  for (const [k, v] of Object.entries(remote)) {
    if (!synced(k) || k in mine) continue; // changed here and not sent yet: this phone's wins
    if (get(k) !== v) {
      try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} // storage full or off: kept for this visit
      changed = true;
    }
    was[k] = v;
  }
  saveSnap(was);
  if (changed) { applyTheme(); applyLook(); window.dailyUsApplyMode?.(); reloadSaved(); keepTimeZone(); } // a time zone picked on another phone
  sendPrefs();
  return changed;
}
/** Sends up what changed on this phone. Called after taps and when the app is put away; a failed send goes next time. */
export async function sendPrefs() {
  if (!on || sending) return;
  const diff = changedHere();
  if (!Object.keys(diff).length) return;
  sending = true;
  try {
    await api.mergePrefs(diff);
    const s = snap();
    Object.assign(s, diff);
    saveSnap(s);
  } catch (e) { logFailure("settings: send")(e); } finally { sending = false; } // goes again next time
}
/** Signing out: stop sending, and count what signing out removed (`keys`) as matching the account, not as a change
 *  of yours. Otherwise the removal would go up and wipe it from the account, and signing back in wouldn't bring it back. */
export function stopPrefs(keys = []) {
  on = false; clearTimeout(timer);
  const s = snap();
  for (const k of keys) if (synced(k)) s[k] = get(k);
  saveSnap(s);
}
let timer = 0;
const soon = () => { clearTimeout(timer); timer = setTimeout(sendPrefs, 1500); };
document.addEventListener("click", soon, true);
document.addEventListener("change", soon, true);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") sendPrefs(); });
setInterval(sendPrefs, 20000); // e.g. a passcode, which is saved a moment after the last tap
