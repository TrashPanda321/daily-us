// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The problem log: what went wrong on this phone (the error, where, the app version, the phone type;
// never photos, messages or notes), sent to the account so it can be looked at later
// (Settings → Problem log).
// Kept on the phone until it gets through; nothing is lost while offline.
import { APP_VERSION, api, state } from "./state.js";
import { html } from "../features/html.js";
import { emojiArt } from "../features/look.js";
import { saveLocal } from "../features/storage.js";
import { setQuietLog } from "../data/shared.js";

const QUEUE_KEY = "daily-us-errors";
const MAX_QUEUE = 20, MAX_A_SESSION = 20;
// Offline mode's own lines (v358) have their own room, so a long trip's "saved for later" lines never push out a real problem.
const MAX_OFFLINE = 40;
const seen = new Set(); // the same problem once a session is enough
let sentThisSession = 0, offlineThisSession = 0, flushTimer = null;

const readQueue = () => { try { const q = JSON.parse(localStorage.getItem(QUEUE_KEY)); return Array.isArray(q) ? q : []; } catch { return []; } };
const writeQueue = (q) => {
  const off = q.filter((r) => r.kind === "offline"), rest = q.filter((r) => r.kind !== "offline");
  saveLocal(QUEUE_KEY, JSON.stringify([...rest.slice(-MAX_QUEUE), ...off.slice(-MAX_OFFLINE)].sort((a, b) => a.at.localeCompare(b.at))));
};

/** "iPhone · iOS 18.2 · Safari" style, nothing more. */
function device() {
  const ua = navigator.userAgent;
  const ios = ua.match(/OS (\d+)_(\d+)/), android = ua.match(/Android (\d+(?:\.\d+)?)/);
  const os = /iPhone|iPad/.test(ua) && ios
    ? `iOS ${ios[1]}.${ios[2]}`
    : android
    ? `Android ${android[1]}`
    : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Other";
  const kind = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : "Computer";
  const app = typeof window.DailyUsApp?.postMessage === "function" ? "Android app" // her app (it showed as "browser" before v336)
    : matchMedia?.("(display-mode: standalone)").matches || navigator.standalone ? "app" : "browser";
  return `${kind} · ${os} · ${app}`.slice(0, 120);
}

/** Where in the code: the first line of the stack that's ours, without the web address. */
function where(err) {
  const line = String(err?.stack || "").split("\n").find((l) => /\/js\/|\.js:\d+/.test(l)) || "";
  return line.replace(/https?:\/\/[^/]+/g, "").replace(/^\s*at\s+/, "").trim().slice(0, 300) || null;
}

const ignore = (m) => !m || /^Script error\.?$/i.test(m) || /ResizeObserver loop/i.test(m) || /AbortError|The operation was aborted|play\(\) request was interrupted/i.test(m)
  || /Failed to fetch|NetworkError|Load failed|network connection was lost|ERR_INTERNET_DISCONNECTED|offline|^Needs service/i.test(m); // no signal isn't a bug

/** Log a problem. kind: "crash" (nothing caught it), "promise" (an async step failed), "shown" (we showed an error),
 *  "ok" (not a problem: her app's health line after an update, app/health.js). */
export function reportError(kind, err, place) {
  let message = String(err?.message || err?.reason?.message || err || "").slice(0, 500);
  if (kind === "offline") message = message.replace(/Failed to fetch|NetworkError[^:;)]*|Load failed|The network connection was lost\.?/gi, "no service");
  else if (kind !== "ok" && ignore(message)) return; // a line written on purpose (release note, health) is never dropped for its words
  const key = `${kind}|${place}|${message}`;
  if (seen.has(key)) return;
  if (kind === "offline" ? offlineThisSession >= MAX_OFFLINE : seen.size - offlineThisSession >= MAX_A_SESSION) return;
  seen.add(key);
  if (kind === "offline") offlineThisSession++;
  writeQueue([...readQueue(), {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    version: APP_VERSION,
    kind,
    message,
    place: (place || where(err))?.slice(0, 300) || null,
    device: device()
  }]);
  flushSoon();
}

const LOGGED_KEY = "daily-us-logged"; // the places a quiet failure was logged today: once a day each
/** For a step that may fail and carry on without its result: `.catch(logged("where", fallback))` gives the fallback and
 *  puts why in the Problem log, once a day for each place (no signal isn't logged: see ignore). Used in place of
 *  `.catch(() => null)`, which hid what went wrong. */
export function logged(place, fallback = null) { // logFailure, with a fallback and once a day
  return (e) => {
    const day = new Date().toISOString().slice(0, 10);
    let seenToday = [];
    try { const s = JSON.parse(localStorage.getItem(LOGGED_KEY)); if (s?.day === day && Array.isArray(s.places)) seenToday = s.places; } catch {} // unreadable: start the day again
    const key = `${place}|${String(e?.message || e).slice(0, 60)}`; // a different failure in the same place is logged too
    if (!seenToday.includes(key)) {
      saveLocal(LOGGED_KEY, JSON.stringify({ day, places: [...seenToday, key].slice(-50) }));
      reportError("promise", e, place);
    }
    return fallback;
  };
}

function flushSoon() {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flushErrors, 2000);
}

/** Send what's waiting. Called after sign-in/load too. */
export async function flushErrors() {
  if (!state.userId || !api.logErrors || sentThisSession >= MAX_A_SESSION + MAX_OFFLINE) return;
  if (api.isDown?.()) return; // no service: kept until it's back (offline.js says when)
  const q = readQueue();
  if (!q.length) return;
  try {
    await api.logErrors(q);
    sentThisSession += q.length;
    const sent = new Set(q.map((r) => r.id));
    writeQueue(readQueue().filter((r) => !sent.has(r.id)));
  } catch {} // try again next time
}

/** For a step that may fail without stopping anything (it's retried or not needed): log it, show nothing.
 *  No signal is never logged (see ignore). Use: api.thing().catch(logFailure("what it was")). */
export const logFailure = (place) => (err) => reportError("promise", err, place);
/** A step worth seeing in the Problem log when something goes missing (picked a file, a sheet opened…). Real accounts only. */
/** Offline mode's lines (js/data/offline.js hands them here): on both phones, demo too (the checks read them). */
export const offlineNote = (place, what) => reportError("offline", new Error(String(what)), place);
export const note = (place, what) => { if (api.mode !== "demo") reportError("step", new Error(String(what)), place); };
/** A save that takes past 5 s goes in the Problem log ("slow: 12 s"), so a wait she sees says whether it was the connection
 *  (v357: her comment, Pups and Save to home "took about 30 seconds" and the log couldn't say why). */
export async function timed(place, run) {
  const at = Date.now();
  try { return await run(); } finally {
    const s = (Date.now() - at) / 1000;
    if (s > 5) note(place, `slow: ${Math.round(s)} s${navigator.onLine === false ? " · offline" : ""}`);
  }
}
setQuietLog((err, place) => reportError("promise", err, place));

addEventListener("error", (e) => reportError("crash", e.error || e.message, e.filename
  ? `${String(e.filename).replace(/https?:\/\/[^/]+/, "")}:${e.lineno}`
  : null));
addEventListener("unhandledrejection", (e) => reportError("promise", e.reason));

// ---------- the Problem log sheet (Settings) ----------
export async function showProblemLog() {
  const { openOverlay } = await import("./compose.js");
  const { esc, partnerName, friendlyError } = await import("./helpers.js");
  const head = html`<div class="sheet-head"><span></span><b>Problem log</b><button class="link strong" data-action="close-overlay">Done</button></div>`;
  openOverlay(html`${head}<p class="muted pl-empty">Loading…</p>`);
  await flushErrors();
  let rows;
  try { rows = await api.listErrors(); } catch (e) { openOverlay(html`${head}<p
      class="muted pl-empty">Couldn't load it: ${esc(friendlyError(e))}</p>`);
    return; }
  const waiting = readQueue().length;
  const when = (t) => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const KIND = { crash: "Crash", promise: "Something failed", shown: "Error shown", ok: "Working", offline: "Offline", step: "Step" };
  const TINT = { ok: "pl-ok", offline: "pl-off", step: "pl-step" }; // only real problems are red ("step" was, v360)
  openOverlay(html`${head}
    <div class="sheet-scroll problem-log">
      ${!rows.length ? html`<p class="muted pl-empty">Nothing has gone wrong in the last 30 days ${emojiArt("💗")}</p>` : ""}
      ${rows.map((r) => html`<div class="pl-row">
        <div class="pl-top"><b>${r.user_id === state.userId ? "You" : esc(partnerName())}</b><span
            class="muted">${esc(when(r.at))} · v${esc(String(r.version ?? "?"))}</span></div>
        <div class="pl-msg"><span class="pl-kind ${TINT[r.kind] || ""}">${esc(KIND[r.kind] || r.kind)}</span> ${esc(r.message)}</div>
        <small class="muted">${esc(r.place || "")}${r.place && r.device ? " · " : ""}${esc(r.device || "")}</small>
      </div>`).joinHtml("")}
      ${waiting ? html`<p class="muted small">${waiting} more on this phone, still to send.</p>` : ""}
      ${rows.length ? html`<button class="btn wide" data-action="problem-log-clear">Clear the log</button>` : ""}
    </div>`);
}

/** Empties the Problem log for both of you (after asking). */
export async function clearProblemLog() {
  if (!confirm("Clear the problem log for both of you?")) return;
  const { friendlyError, toast } = await import("./helpers.js");
  // what this phone hadn't sent yet goes too: sent a moment later it came straight back into the cleared log (the
  // settings check's repeat flake, v357: "the log can be cleared" timed out when a line landed just after clearing)
  clearTimeout(flushTimer); writeQueue([]);
  try { await api.clearErrors(); } catch (e) { toast(`Couldn't clear it: ${friendlyError(e)}`, 5000); return; }
  showProblemLog();
}
