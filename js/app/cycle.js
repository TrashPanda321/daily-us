// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Her cycle on the month calendar (supabase/done/cycle.sql): she logs the day each period starts,
// and the app estimates the fertile days and ovulation from her usual cycle length.
// You can both see it (if you've turned it on in Settings); only she can change it.
import { api, state } from "./state.js";
import { esc, friendlyError, parseDay, partner, partnerName, toast, today } from "./helpers.js";
import { dayKey } from "../data/backend.js";
import { emojiArt, icon } from "../features/look.js";
import { html } from "../features/html.js";
import { keepRows, setRows } from "./store.js";

export const CYCLE_KEY = "daily-us-cycle-show"; // "1": show it on the month (kept on the account too: prefs.js)
const PERIOD_DAYS = 5, LUTEAL = 14, DEFAULT_CYCLE = 28;

export const cycleShown = () => { try { return localStorage.getItem(CYCLE_KEY) === "1"; } catch { return false; } };
export function setCycleShown(on) {
  try { if (on) localStorage.setItem(CYCLE_KEY, "1"); else localStorage.removeItem(CYCLE_KEY); } catch { /* private mode */ }
}

/** Who keeps the cycle: whoever logged it. Null when nobody has yet. */
const keeper = () => state.cycle[0]?.user_id || null;
const mine = () => keeper() === state.userId;
/** Whether you can log or change it: it's yours, or nobody has started one. */
export const canLogCycle = () => !keeper() || mine();

const addDays = (day, n) => { const d = parseDay(day); d.setDate(d.getDate() + n); return dayKey(d); };
const between = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);
const starts = () => [...new Set(state.cycle.map((r) => r.day))].sort();

/** Her usual cycle length: the average of the gaps between logged periods (ones that look missed are left out). */
export function usualCycle() {
  const s = starts(), gaps = [];
  for (let i = 1; i < s.length; i++) { const g = between(s[i - 1], s[i]); if (g >= 20 && g <= 45) gaps.push(g); }
  return gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : DEFAULT_CYCLE;
}

/** day -> "period" | "fertile" | "ovulation", for logged cycles and the next few guessed ones. */
export function cycleDays() {
  const s = starts();
  if (!s.length) return {};
  const len = usualCycle(), out = {};
  const all = [...s];
  for (let k = 1; k <= 6; k++) all.push(addDays(s[s.length - 1], len * k)); // the next six, guessed
  for (let i = 0; i < all.length - 1; i++) {
    const start = all[i], next = all[i + 1], ov = addDays(next, -LUTEAL);
    for (let d = -5; d <= 1; d++) out[addDays(ov, d)] = "fertile";
    out[ov] = "ovulation";
    for (let d = 0; d < PERIOD_DAYS && d < between(start, next); d++) out[addDays(start, d)] = "period";
  }
  return out;
}

/** Furthest month the month pages can go forward to: three ahead while the cycle shows. */
export const cycleMonthsAhead = () => (cycleShown() && state.cycle.length ? 3 : 0);

// ---------- the month page ----------
/** day -> "period" | "fertile" | "ovulation" for the photo month calendar, while it's switched on. */
export const cycleMarks = () => (cycleShown() ? cycleDays() : {});
/** The days a period started (they get a bigger dot). */
export const cycleStarts = () => new Set(starts());

/** What the marks on the month mean, under the month when any show. */
export const cycleKey = () => html`<div class="cy-key muted"><span>${icon("flower", "🌸")} Period</span><span><i
    class="cy-swatch"></i> Fertile</span><span>${emojiArt("💗")} Ovulation</span></div>`;

// ---------- Settings ----------
export function cycleSettingsCard() {
  const shown = cycleShown(), s = starts();
  const theirs = keeper() && !mine();
  return html`<div class="card notif cycle-settings"><h2>${icon("flower", "🌸")} Cycle</h2>
    <label class="switch-row holiday-auto"><span><b>Show on the month calendar</b><span
        class="muted small">Period, fertile days and ovulation on each month in Memories. Only changes it for you.</span></span>
      <input type="checkbox" class="switch" data-cycle-show ${shown ? "checked" : ""}></label>
    ${theirs
      ? html`<p class="muted small">${esc(partnerName())} logs it${s.length ? `: usually about ${usualCycle()} days` : ""}.</p>`
      : html`<p class="muted small">Log the day a period starts. The app works out the rest from your
        usual cycle${s.length > 1 ? ` (about ${usualCycle()} days)` : ""}. Only you can change it; ${partner() ? esc(partnerName()) : "your partner"}
        can see it.</p>
        <div class="cy-log"><input type="date" data-cycle-date
            max="${today()}" value="${today()}"><button class="btn small primary"
            data-action="cycle-add">Log period</button></div>
        ${s.length
          ? html`<div class="cy-starts">${s.slice(-6).reverse().map((d) => html`<span
            class="cy-chip">${esc(parseDay(d).toLocaleDateString(undefined, { month: "short", day: "numeric" }))}<button
            class="link" data-action="cycle-remove" data-day="${d}"
            aria-label="Remove">${icon("close", "✕")}</button></span>`).joinHtml("")}</div>`
          : ""}`}
  </div>`;
}

// ---------- logging ----------
export async function logCycleStart(day, render) {
  if (!day || day > today() || !canLogCycle()) return;
  if (!state.cycle.length && !confirm("Start logging your cycle? Only you will be able to change it.")) return;
  try {
    await api.addCycleStart(day);
    if (!state.cycle.some((r) => r.day === day)) setRows("cycle", [...state.cycle, { user_id: state.userId, day }].sort((a, b) => a.day.localeCompare(b.day)));
    toast("Logged 🌸");
  } catch (e) { toast(`Couldn't log it: ${friendlyError(e)}`, 6000); }
  render();
}

export async function removeCycleStart(day, render) {
  if (!mine()) return;
  try {
    await api.removeCycleStart(day);
    keepRows("cycle", (r) => r.day !== day);
  } catch (e) { toast(`Couldn't remove it: ${friendlyError(e)}`, 6000); }
  render();
}

/** Tapping a day on the month: mark a period start there, or take it off. */
