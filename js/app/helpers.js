// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Small helpers used everywhere: names, dates, toasts, which photos belong to which day.
import { dayKey, isNetworkError } from "../data/backend.js";
import { $toast, state } from "./state.js";
import { icon, paintText } from "../features/look.js";
import { reactionsPanel } from "./reactions.js";
import { renderViewer, viewer } from "./viewer.js";
import { render } from "./views.js";
import { reportError } from "./errors.js";
import { setHTML } from "./patch.js";
export { esc } from "../features/html.js"; // text shown as text (see features/html.js)

// ---------- helpers ----------

export const today = () => dayKey(new Date());

export function parseDay(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function dayTitle(key) {
  const t = today();
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (key === t) return "Today";
  if (key === dayKey(y)) return "Yesterday";
  return parseDay(key).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

export function toast(msg, ms = 2800) {
  // a ✓ and every emoji with a picture show painted; the rest stays plain text
  $toast.innerHTML = String(msg).split("✓").map((part) => String(paintText(part))).join(String(icon("check", "✓"))); // each part escaped by paintText
  $toast.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $toast.classList.remove("show"), ms);
}

export function friendlyError(err) {
  const m = err?.message || String(err);
  if (/Invalid login/i.test(m)) return "Wrong email or password.";
  if (/Email not confirmed/i.test(m)) return "Please confirm your email first (check your inbox).";
  if (err?.needsService) return "Needs service. Try again when you're back online."; // offline mode (v358): said plainly, never hangs
  if (isNetworkError(err) || /network/i.test(m)) return "Couldn't reach the server. Check your connection and try again.";
  reportError("shown", err); // an error we're about to show: worth a line in the problem log
  return m;
}

export const me = () => state.members.find((m) => m.user_id === state.userId);
export const partner = () => state.members.find((m) => m.user_id !== state.userId);
// What you call your partner on this phone; empty means the name they picked for themselves.
// Kept per partner, so a different account signing in on this phone doesn't inherit it.
export const nickKey = () => `daily-us-partner-nick-${partner()?.user_id || ""}`;
export const partnerNick = () => { try { return partner() ? (localStorage.getItem(nickKey()) || "").trim() : ""; } catch { return ""; } };
export const partnerOwnName = () => partner()?.display_name || "Your partner";
export const partnerName = () => (partner() && partnerNick()) || partnerOwnName();
export const isMember = () => !!me();
/** Card text naming one of you: {me} is `about` (the one answering, or whose answer is being guessed), {them} the other.
 *  Each phone shows your names, so "Me / You" is never read the wrong way round (v337). */
export function whoText(text, about = state.userId) {
  const name = (id) => (id === state.userId ? me()?.display_name || "Me" : partnerName());
  const other = about === state.userId ? partner()?.user_id : state.userId;
  return String(text).replaceAll("{me}", name(about)).replaceAll("{them}", name(other));
}
/** Two answers that are the two of you the other way round ({me} where the other has {them}, and back): on those the same
 *  answer is the opposite button. */
export function namesBoth(a, b) {
  const who = (t) => [...String(t).matchAll(/\{(me|them)\}/g)].map((m) => m[1]);
  const x = who(a), y = who(b);
  return x.length > 0 && x.length === y.length && x.every((w, i) => (w === "me" ? "them" : "me") === y[i]);
}

export function entries(day) {
  const ps = state.photos.filter((p) => p.day === day);
  return { mine: ps.find((p) => p.user_id === state.userId), theirs: ps.find((p) => p.user_id !== state.userId) };
}

/** Closes the daily reminder notification (on Android it keeps the dot on the app icon until today's photo is in). */
export async function closeReminders() {
  try { (await (await navigator.serviceWorker?.getRegistration())?.getNotifications?.({ tag: "reminder" }))?.forEach((n) => n.close()); } catch {} // no notifications on this phone
}

/** Your partner's photos for today stay hidden until you've posted yours. */
/** A day whose partner side stays shut for you: it's today or later where you are, and you haven't posted for it.
 * "Or later": in different time zones your partner can already be on tomorrow (theirs opens once it's that day for you too). */
export const dayLocked = (day) => day >= today() && !entries(day).mine;
export function isHidden(item) {
  return item.user_id !== state.userId && dayLocked(item.day);
}

export const POS_LAST = 1e15;
export function extrasOf(day, userId) {
  return state.extras.filter((e) => e.day === day && e.user_id === userId)
    .sort((a, b) => (a.position ?? POS_LAST) - (b.position ?? POS_LAST) || (a.created_at || "").localeCompare(b.created_at || ""));
}

/** Everything one person shared on a day: main photo first, then extras. */
export function itemsOf(day, userId) {
  const main = state.photos.find((p) => p.day === day && p.user_id === userId);
  return [...(main ? [{ ...main, kind: "main" }] : []), ...extrasOf(day, userId).map((e) => ({ ...e, kind: "extra" }))];
}

export function days() {
  return [...new Set([...state.photos, ...state.extras].map((p) => p.day))].sort().reverse();
}

export function streak() {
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

// ---------- names and lookups used by reactions, notes and memories ----------

export const nameOf = (uid) => (uid === state.userId ? "You" : partnerName());
export const kindOf = (item) => item.kind || (state.photos.some((p) => p.id === item.id) ? "main" : "extra");
export const fmtDay = (day) => parseDay(day).toLocaleDateString(undefined, { month: "short", day: "numeric" });
export function findItem(id, kind) {
  const it = kind === "main" ? state.photos.find((x) => x.id === id) : kind === "note" ? state.notes.find((x) => x.id === id)
    : state.extras.find((x) => x.id === id) || state.eventPhotos.find((x) => x.id === id); // an event photo too
  return it ? { ...it, kind } : null;
}
export function refreshOpenViews() {
  // Redrawing the reactions would empty a comment you're halfway through typing: keep it, and your place in it.
  const typed = [...document.querySelectorAll("form[data-comment-form]")].map((f) => {
    const input = f.querySelector("input[name=c]");
    return { id: f.dataset.id, value: input?.value || "", focused: document.activeElement === input,
             start: input?.selectionStart, end: input?.selectionEnd };
  }).filter((t) => t.value || t.focused);
  render();
  if (viewer) renderViewer();
  // reactions shown on an open love note or drawing
  document.querySelectorAll("[data-note-react]").forEach((host) => {
    const n = state.notes.find((x) => x.id === host.dataset.noteReact);
    if (n) setHTML(host, reactionsPanel({ ...n, kind: "note" }, { voice: host.dataset.voice !== "no" }));
  });
  for (const t of typed) {
    const input = document.querySelector(`form[data-comment-form][data-id="${CSS.escape(t.id)}"] input[name=c]`);
    if (!input) continue;
    input.value = t.value;
    if (t.focused) { input.focus({ preventScroll: true });
      try { input.setSelectionRange(t.start ?? t.value.length, t.end ?? t.value.length); } catch {} } // this kind of box has no cursor
  }
}
