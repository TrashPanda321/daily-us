// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The baby journal: hidden until each of you switches it on (Settings → Baby journal), then a Baby tab
// in Memories. A due date with the week and the baby's size, a bump photo each week, milestones & notes.
import { api, state } from "./state.js";
import { esc, friendlyError, parseDay, partnerName, toast, today } from "./helpers.js";
import { closeOverlay, openOverlay } from "./compose.js";
import { preparePhoto } from "./media.js";
import { icon } from "../features/look.js";

export const BABY_KEY = "daily-us-baby-show"; // "1": show the journal (kept on the account too: prefs.js)
export const babyShown = () => { try { return localStorage.getItem(BABY_KEY) === "1"; } catch { return false; } };
export function setBabyShown(on) {
  try { if (on) localStorage.setItem(BABY_KEY, "1"); else localStorage.removeItem(BABY_KEY); } catch { /* private mode */ }
}
export const babyTab = () => state.babyEnabled && babyShown();

// How big the baby is, week by week.
const SIZES = {
  4: ["poppy seed", "🌱"], 5: ["sesame seed", "🌱"], 6: ["lentil", "🫘"], 7: ["blueberry", "🫐"], 8: ["raspberry", "🍓"],
  9: ["cherry", "🍒"], 10: ["strawberry", "🍓"], 11: ["fig", "🟣"], 12: ["lime", "🍋"], 13: ["lemon", "🍋"], 14: ["peach", "🍑"],
  15: ["apple", "🍎"], 16: ["avocado", "🥑"], 17: ["pear", "🍐"], 18: ["bell pepper", "🫑"], 19: ["mango", "🥭"], 20: ["banana", "🍌"],
  21: ["carrot", "🥕"], 22: ["papaya", "🥭"], 23: ["grapefruit", "🍊"], 24: ["ear of corn", "🌽"], 25: ["cauliflower", "🥦"],
  26: ["head of lettuce", "🥬"], 27: ["head of broccoli", "🥦"], 28: ["eggplant", "🍆"], 29: ["butternut squash", "🎃"], 30: ["cabbage", "🥬"],
  31: ["coconut", "🥥"], 32: ["pineapple", "🍍"], 33: ["pineapple", "🍍"], 34: ["cantaloupe", "🍈"], 35: ["honeydew melon", "🍈"],
  36: ["head of romaine", "🥬"], 37: ["bunch of chard", "🥬"], 38: ["leek", "🥬"], 39: ["small watermelon", "🍉"], 40: ["small pumpkin", "🎃"],
};
const IDEAS = ["First scan", "Heartbeat", "First kick", "Names we like", "Gender reveal", "Nursery"];

const DAY = 86400000;
const addDays = (d, n) => { const x = parseDay(d); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
const between = (a, b) => Math.round((parseDay(b) - parseDay(a)) / DAY);
const nice = (d) => parseDay(d).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
/** The week of pregnancy on a day (counted from 40 weeks before the due date), or null. */
export const weekOn = (day) => (state.baby.due ? Math.floor(between(addDays(state.baby.due, -280), day) / 7) : null);
const clampWeek = (w) => Math.min(42, Math.max(1, w || 1));
const cycleGuess = () => { const s = [...state.cycle].map((r) => r.day).sort(); return s.length ? addDays(s[s.length - 1], 280) : null; };
const pic = (path) => `<img alt="" data-path="${esc(path)}">`;

/** Settings: each of you switches the journal on for yourself. */
export function babySettingsCard() {
  if (!state.babyEnabled) return "";
  return `<div class="card notif baby-settings"><h2>👶 Baby journal</h2>
    <label class="switch-row holiday-auto"><span><b>Show the baby journal</b><span class="muted small">Adds a Baby tab in Memories. Only changes it for you.</span></span>
      <input type="checkbox" class="switch" data-baby-show ${babyShown() ? "checked" : ""}></label></div>`;
}

/** The Baby tab in Memories. */
export function viewBaby() {
  const { due, entries } = state.baby;
  const t = today(), w = weekOn(t);
  const size = w != null ? SIZES[Math.min(40, w)] : null;
  const bumps = entries.filter((e) => e.kind === "bump" && e.path).sort((a, b) => a.week - b.week || a.day.localeCompare(b.day));
  const notes = entries.filter((e) => e.kind === "note").sort((a, b) => b.day.localeCompare(a.day) || (b.created_at || "").localeCompare(a.created_at || ""));
  const left = due ? between(t, due) : null;
  const guess = cycleGuess();
  return `<section class="card baby-head">
      ${due ? `<div class="bb-week">Week ${Math.max(0, w)}</div>
        ${size && w >= 4 ? `<div class="bb-size"><span class="bb-fruit">${size[1]}</span> Baby is the size of ${/^[aeiou]/.test(size[0]) ? "an" : "a"} ${esc(size[0])}</div>` : ""}
        <div class="bb-due">Due ${esc(nice(due))}${left > 0 ? ` · ${left} day${left === 1 ? "" : "s"} to go` : left === 0 ? " · today!" : ""}</div>`
        : `<h2>👶 Baby journal</h2><p class="muted">Set the due date to see the week and how big the baby is.</p>`}
      <div class="bb-due-set"><input type="date" data-baby-due value="${esc(due || "")}"><button class="btn small" data-action="baby-due">${due ? "Change" : "Set due date"}</button>
        ${!due && guess ? `<button class="btn small" data-action="baby-due-cycle" data-v="${guess}">From the cycle: ${esc(nice(guess))}</button>` : ""}</div>
    </section>
    ${bumps.length >= 2 ? `<section class="card bb-compare"><h2>Then &amp; now</h2>
      <div class="bb-pair">${[bumps[0], bumps[bumps.length - 1]].map((b) => `<figure>${pic(b.path)}<figcaption>Week ${b.week}</figcaption></figure>`).join("")}</div></section>` : ""}
    <section class="card bb-bumps"><h2>${icon("camera", "📸")} Bump photos</h2>
      ${bumps.length ? `<div class="bb-grid">${bumps.map((b) => `<button class="bb-bump" data-action="baby-open" data-id="${b.id}">${pic(b.path)}<span>Week ${b.week}</span></button>`).join("")}</div>` : `<p class="muted">One photo a week, and you'll see the bump grow.</p>`}
      <div class="bb-add"><label>Week <select data-baby-week>${Array.from({ length: 42 }, (_, i) => i + 1).map((n) => `<option ${n === clampWeek(w) ? "selected" : ""}>${n}</option>`).join("")}</select></label>
        <label class="btn primary">${icon("camera", "📸")} Add bump photo<input type="file" accept="image/*" data-baby-bump hidden></label></div>
    </section>
    <section class="card bb-notes"><h2>${icon("star", "⭐")} Milestones &amp; notes</h2>
      ${notes.length ? notes.map((n) => `<article class="bb-note">
        <div class="bb-note-head"><b>${esc(n.title || "Note")}</b><span class="muted small">${esc(nice(n.day))}${weekOn(n.day) > 0 ? ` · week ${weekOn(n.day)}` : ""}</span></div>
        ${n.body ? `<p>${esc(n.body)}</p>` : ""}${n.path ? `<button class="bb-note-pic" data-action="baby-open" data-id="${n.id}">${pic(n.path)}</button>` : ""}
        <div class="bb-by muted small">${n.user_id === state.userId ? "You" : esc(partnerName())}${n.user_id === state.userId ? ` · <button class="link small" data-action="baby-delete" data-id="${n.id}">Delete</button>` : ""}</div></article>`).join("")
        : `<p class="muted">First scan, the heartbeat, the first kick, names you like…</p>`}
      <button class="btn primary bb-new" data-action="baby-note">${icon("pencil", "✏️")} Add a milestone or note</button>
    </section>`;
}

export async function setDue(due, render) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due || "")) { toast("Pick the due date"); return; }
  try {
    await api.setDueDate(due);
    state.baby.due = due;
    render();
  } catch (e) { toast(friendlyError(e)); }
}

export async function addBump(file, week, render) {
  if (!file) return;
  toast("Adding your bump photo…", 60000);
  try {
    const path = await api.uploadBabyPhoto(await preparePhoto(file));
    const row = { id: crypto.randomUUID(), kind: "bump", week: clampWeek(week), day: today(), path };
    await api.addBabyEntry(row);
    state.baby.entries.push({ ...row, user_id: state.userId, created_at: new Date().toISOString() });
    toast(`Week ${row.week} added 👶`);
    render();
  } catch (e) { toast(friendlyError(e), 6000); }
}

/** A photo, big, with Delete for your own. */
export function openBabyEntry(id) {
  const e = state.baby.entries.find((x) => x.id === id);
  if (!e?.path) return;
  openOverlay(`<div class="sheet-head"><span></span><b>${e.kind === "bump" ? `Week ${e.week}` : esc(e.title || "Note")}</b><button class="link strong" data-action="close-overlay">Done</button></div>
    <div class="bb-big">${pic(e.path)}<p class="muted small">${esc(nice(e.day))} · ${e.user_id === state.userId ? "You" : esc(partnerName())}</p>
      ${e.user_id === state.userId ? `<button class="link" data-action="baby-delete" data-id="${e.id}">Delete</button>` : ""}</div>`);
}

export async function deleteBabyEntry(id, render) {
  if (!confirm("Delete this from the journal?")) return;
  try {
    await api.deleteBabyEntry(id);
    state.baby.entries = state.baby.entries.filter((x) => x.id !== id);
    closeOverlay();
    render();
  } catch (e) { toast(friendlyError(e)); }
}

/** Add a milestone or note. */
export function noteForm() {
  openOverlay(`<div class="sheet-head"><span></span><b>Milestone or note</b><button class="link strong" data-action="close-overlay">Cancel</button></div>
    <div class="bb-form">
      <div class="lt-ideas">${IDEAS.map((t) => `<button class="lt-chip" data-action="baby-idea" data-v="${esc(t)}">${esc(t)}</button>`).join("")}</div>
      <input data-baby-title maxlength="80" placeholder="Title">
      <input type="date" data-baby-day value="${today()}" max="${today()}">
      <textarea data-baby-body rows="5" maxlength="2000" placeholder="What happened, how it felt…"></textarea>
      <label class="btn">${icon("camera", "📸")} <span data-baby-pic-label>Add a photo</span><input type="file" accept="image/*" data-baby-pic hidden></label>
      <button class="btn primary" data-action="baby-save">Save</button>
    </div>`);
}
export function pickBabyIdea(v) { const i = document.querySelector("[data-baby-title]"); if (i) i.value = v; }

export async function saveNote(btn, render) {
  const box = document.querySelector(".bb-form");
  const title = box.querySelector("[data-baby-title]").value.trim();
  const body = box.querySelector("[data-baby-body]").value.trim();
  const day = box.querySelector("[data-baby-day]").value || today();
  const file = box.querySelector("[data-baby-pic]").files?.[0];
  if (!title && !body && !file) { toast("Write something or add a photo"); return; }
  btn.disabled = true;
  try {
    const path = file ? await api.uploadBabyPhoto(await preparePhoto(file)) : null;
    const row = { id: crypto.randomUUID(), kind: "note", day, title: title || null, body: body || null, path };
    await api.addBabyEntry(row);
    state.baby.entries.push({ ...row, user_id: state.userId, created_at: new Date().toISOString() });
    closeOverlay();
    toast("Saved 👶");
    render();
  } catch (e) {
    btn.disabled = false; // what you wrote stays in the form
    toast(friendlyError(e), 6000);
  }
}
