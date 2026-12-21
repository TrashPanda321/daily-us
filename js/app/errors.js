// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The problem log: what went wrong on this phone (the error, where, the app version, the phone type;
// never photos, messages or notes), sent to the account so it can be looked at later
// (Settings → Problem log). Kept on the phone until it gets through; nothing is lost while
// offline or before the database has the table (supabase/errors.sql).
import { APP_VERSION, api, state } from "./state.js";

const QUEUE_KEY = "daily-us-errors";
const MAX_QUEUE = 20, MAX_A_SESSION = 20;
const seen = new Set(); // the same problem once a session is enough
let sentThisSession = 0, tableMissing = false, flushTimer = null;

const readQueue = () => { try { const q = JSON.parse(localStorage.getItem(QUEUE_KEY)); return Array.isArray(q) ? q : []; } catch { return []; } };
const writeQueue = (q) => { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-MAX_QUEUE))); } catch {} };

/** "iPhone · iOS 18.2 · Safari" style, nothing more. */
function device() {
  const ua = navigator.userAgent;
  const ios = ua.match(/OS (\d+)_(\d+)/), android = ua.match(/Android (\d+(?:\.\d+)?)/);
  const os = /iPhone|iPad/.test(ua) && ios ? `iOS ${ios[1]}.${ios[2]}` : android ? `Android ${android[1]}` : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Other";
  const kind = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : "Computer";
  const app = matchMedia?.("(display-mode: standalone)").matches || navigator.standalone ? "app" : "browser";
  return `${kind} · ${os} · ${app}`.slice(0, 120);
}

/** Where in the code: the first line of the stack that's ours, without the web address. */
function where(err) {
  const line = String(err?.stack || "").split("\n").find((l) => /\/js\/|\.js:\d+/.test(l)) || "";
  return line.replace(/https?:\/\/[^/]+/g, "").replace(/^\s*at\s+/, "").trim().slice(0, 300) || null;
}

const ignore = (m) => !m || /^Script error\.?$/i.test(m) || /ResizeObserver loop/i.test(m) || /AbortError|The operation was aborted|play\(\) request was interrupted/i.test(m)
  || /Failed to fetch|NetworkError|Load failed|network connection was lost|ERR_INTERNET_DISCONNECTED|offline/i.test(m); // no signal isn't a bug

/** Log a problem. kind: "crash" (nothing caught it), "promise" (an async step failed), "shown" (we showed an error). */
export function reportError(kind, err, place) {
  const message = String(err?.message || err?.reason?.message || err || "").slice(0, 500);
  if (ignore(message)) return;
  const key = `${kind}|${message}`;
  if (seen.has(key) || seen.size >= MAX_A_SESSION) return;
  seen.add(key);
  writeQueue([...readQueue(), { id: crypto.randomUUID(), at: new Date().toISOString(), version: APP_VERSION, kind, message, place: (place || where(err))?.slice(0, 300) || null, device: device() }]);
  flushSoon();
}

function flushSoon() {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flushErrors, 2000);
}

/** Send what's waiting. Called after sign-in/load too. */
export async function flushErrors() {
  if (!state.userId || tableMissing || !api.logErrors || sentThisSession >= MAX_A_SESSION) return;
  const q = readQueue();
  if (!q.length) return;
  try {
    const ok = await api.logErrors(q);
    if (ok === null) { tableMissing = true; return; } // supabase/errors.sql not run yet: they wait on the phone
    sentThisSession += q.length;
    const sent = new Set(q.map((r) => r.id));
    writeQueue(readQueue().filter((r) => !sent.has(r.id)));
  } catch {} // try again next time
}

addEventListener("error", (e) => reportError("crash", e.error || e.message, e.filename ? `${String(e.filename).replace(/https?:\/\/[^/]+/, "")}:${e.lineno}` : null));
addEventListener("unhandledrejection", (e) => reportError("promise", e.reason));

// ---------- the Problem log sheet (Settings) ----------
export async function showProblemLog() {
  const { openOverlay } = await import("./compose.js");
  const { esc, partnerName, friendlyError } = await import("./helpers.js");
  const head = `<div class="sheet-head"><span></span><b>Problem log</b><button class="link strong" data-action="close-overlay">Done</button></div>`;
  openOverlay(`${head}<p class="muted pl-empty">Loading…</p>`);
  await flushErrors();
  let rows;
  try { rows = await api.listErrors(); } catch (e) { openOverlay(`${head}<p class="muted pl-empty">Couldn't load it: ${esc(friendlyError(e))}</p>`); return; }
  const waiting = readQueue().length;
  const when = (t) => new Date(t).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const KIND = { crash: "Crash", promise: "Something failed", shown: "Error shown" };
  openOverlay(`${head}
    <div class="sheet-scroll problem-log">
      ${rows === null ? `<p class="muted">The problem log needs a quick database update. Until then, problems are kept on this phone${waiting ? ` (${waiting} waiting)` : ""}.</p>` : ""}
      ${rows && !rows.length ? `<p class="muted pl-empty">Nothing has gone wrong in the last 30 days 💗</p>` : ""}
      ${(rows || []).map((r) => `<div class="pl-row">
        <div class="pl-top"><b>${r.user_id === state.userId ? "You" : esc(partnerName())}</b><span class="muted">${esc(when(r.at))} · v${esc(String(r.version ?? "?"))}</span></div>
        <div class="pl-msg"><span class="pl-kind">${esc(KIND[r.kind] || r.kind)}</span> ${esc(r.message)}</div>
        <small class="muted">${esc(r.place || "")}${r.place && r.device ? " · " : ""}${esc(r.device || "")}</small>
      </div>`).join("")}
      ${rows && waiting ? `<p class="muted small">${waiting} more on this phone, still to send.</p>` : ""}
    </div>`);
}
