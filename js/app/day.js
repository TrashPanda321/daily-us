// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// A day's page in Memories, with its "What we did" note.
import { questionFor, questionOf } from "../features/daily.js";
import { api, state } from "./state.js";
import { dayLocked, dayTitle, entries, esc, extrasOf, friendlyError, partner, partnerName, toast, today } from "./helpers.js";
import { openOverlay } from "./compose.js";
import { extraAccept, libraryLink, pickSeveral, straightToCamera } from "./media.js";
import { placeLine } from "./mood-place.js";
import { dayLoveNotes } from "./notes.js";
import { reactionSummary } from "./reactions.js";
import { isSaved, saveDayButton } from "./save-photos.js";
import { dayItems, slideshowButton } from "./slideshow.js";
import { thumb, tile, timeOf } from "./views.js";
import { emojiArt, icon } from "../features/look.js";
import { drawingThumb, isDrawing, showDrawing, upright } from "../features/draw.js";
import { openDrawPad } from "../features/draw-pad.js";
import { arrangeDay, arrangeLink, holdAttr, makeMain } from "./arrange.js";
import { openRecap } from "./collage.js";
import { html } from "../features/html.js";
import { addRow, keepRows, setScreen } from "./store.js";
import { replaceHTML } from "./patch.js";
import { moodOf } from "./checkin.js";

/** The question that was asked on a day: the one saved on either photo, or worked out from the date. */
export function dayQuestion(day) {
  const { mine, theirs } = entries(day);
  return questionOf(mine) || questionOf(theirs) || questionFor(day);
}
/** True when you each answered a different question that day (the question can change with the time from v346): then
 * each photo shows its own in Memories (his ask: "make it stay with the photo in memories"). */
export function twoQuestions(day) {
  const { mine, theirs } = entries(day);
  return !!(mine && theirs && questionOf(mine) !== questionOf(theirs));
}
/** "You: … · Babe: …" when you answered different ones, else the day's one question. */
export function dayQuestionLine(day) {
  if (!twoQuestions(day)) return dayQuestion(day);
  const { mine, theirs } = entries(day);
  return `You: ${questionOf(mine)} · ${partnerName()}: ${questionOf(theirs)}`;
}

// ---------- "What we did": one shared note per day ----------
export const dayNote = (day) => state.dayNotes.find((n) => n.day === day) || null;

// While writing: the drawing you've added or taken off (undefined: the note's own), kept across opening the drawing pad.
let draft = { day: null, drawing: undefined };
const draftDrawing = (day) => (draft.day === day && draft.drawing !== undefined ? draft.drawing : dayNote(day)?.drawing || null);
const drawingBox = (day, editing) => html`<button class="day-note-drawing"
    data-action="day-note-view-drawing" data-day="${day}"
    aria-label="Open the drawing"><span data-dnthumb="${day}"
    data-editing="${editing ? 1 : ""}"></span></button>`;

export function dayNoteCard(day, editing = false) {
  if (day > today()) return "";
  const n = dayNote(day);
  if (editing) {
    const d = draftDrawing(day);
    return html`<div class="card day-note editing" id="day-note" data-day="${day}">
      <div class="day-note-head"><b>${icon("memo", "📝")} What we did</b></div>
      <textarea id="day-note-text" rows="5" maxlength="2000" placeholder="Dinner at our spot, a walk, a movie…">${esc(draft.day === day && draft.text !== undefined
        ? draft.text
        : n?.body || "")}</textarea>
      ${isDrawing(d)
        ? html`<div class="day-note-drawing-row">${drawingBox(day, true)}<button
          class="link small" data-action="day-note-undraw" data-day="${day}">${icon("close", "✕")} Take the drawing off</button></div>`
        : ""}
      <div class="row-btns">
        <button class="btn small" data-action="day-note-draw" data-day="${day}">${icon("pencil", "✏️")} ${isDrawing(d) ? "Redraw" : "Draw"}</button>
        <span class="row-gap"></span>
        <button class="btn small" data-action="day-note-cancel" data-day="${day}">Cancel</button>
        <button class="btn small primary" data-action="day-note-save" data-day="${day}">Save</button>
      </div></div>`;
  }
  if (!n) {
    return html`<div class="card day-note" id="day-note" data-day="${day}">
      <button class="day-note-add" data-action="day-note-edit"
          data-day="${day}">${icon("memo", "📝")} <span>Write or draw what we did this day</span></button></div>`;
  }
  const by = n.updated_by === state.userId ? "You" : partnerName();
  const when = new Date(n.updated_at || n.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return html`<div class="card day-note" id="day-note" data-day="${day}">
    <div class="day-note-head"><b>${icon("memo", "📝")} What we did</b><button
        class="link small" data-action="day-note-edit" data-day="${day}">${icon("pencil", "✏️")} Edit</button></div>
    ${n.body ? html`<p class="day-note-body">${esc(n.body)}</p>` : ""}
    ${isDrawing(n.drawing) ? drawingBox(day, false) : ""}
    <div class="muted small-text">${esc(by)} · ${esc(when)}</div></div>`;
}

// the drawing's little picture, wherever the card is put on screen
new MutationObserver(() => document.querySelectorAll("[data-dnthumb]:empty").forEach((el) => {
  const day = el.dataset.dnthumb, d = el.dataset.editing ? draftDrawing(day) : dayNote(day)?.drawing;
  if (isDrawing(d)) el.appendChild(drawingThumb(upright(d), 120));
})).observe(document.body, { childList: true, subtree: true });

function redrawEditing(day) {
  const el = document.getElementById("day-note");
  if (el) replaceHTML(el, dayNoteCard(day, true));
}
/** Opens the drawing pad for the day's note; what's typed stays. */
export async function drawDayNote(day) {
  draft = { day, drawing: draftDrawing(day), text: document.getElementById("day-note-text")?.value };
  const d = await openDrawPad({ done: "Done" });
  if (d && isDrawing(d)) draft.drawing = d;
  redrawEditing(day);
}
export function undrawDayNote(day) {
  draft = { day, drawing: null, text: document.getElementById("day-note-text")?.value };
  redrawEditing(day);
}
export function viewDayNoteDrawing(day, editing) {
  const d = editing ? draftDrawing(day) : dayNote(day)?.drawing;
  if (isDrawing(d)) showDrawing(upright(d), { title: "What we did" });
}
/** Leaving the note without saving forgets the drawing you added. */
export const forgetDayNoteDraft = () => { draft = { day: null, drawing: undefined }; };
// The note as it was when you started writing (its last save), so a save of the other's in the meantime isn't written over.
let editBase = { day: null, at: null };
const baseFor = (day) => (editBase.day === day ? editBase.at : dayNote(day)?.updated_at || null);

/** Show the other person's change to the open day's note, unless you're in the middle of writing one. */
export function refreshDayNote() {
  const el = document.getElementById("day-note");
  if (!el || el.classList.contains("editing")) return;
  replaceHTML(el, dayNoteCard(el.dataset.day));
}

export async function saveDayNote(day, btn) {
  const text = document.getElementById("day-note-text")?.value || "";
  btn.disabled = true; btn.textContent = "Saving…";
  try {
    const row = await api.saveDayNote(day, text, draft.day === day ? draft.drawing : undefined, baseFor(day));
    forgetDayNoteDraft();
    editBase = { day: null, at: null };
    keepRows("dayNotes", (n) => n.day !== day);
    if (row) addRow("dayNotes", row);
    const el = document.getElementById("day-note");
    if (el) replaceHTML(el, dayNoteCard(day));
    toast(row ? "Saved 💗" : "Note cleared");
  } catch (e) {
    btn.disabled = false; btn.textContent = "Save";
    if (!e?.changedBy) { toast(`Couldn't save: ${friendlyError(e)}`, 5000); return; }
    // the other one saved this day's note while you were writing: keep both, theirs first, and let you tidy it up
    const theirs = e.changedBy;
    keepRows("dayNotes", (n) => n.day !== day);
    addRow("dayNotes", theirs);
    editBase = { day, at: theirs.updated_at };
    const box = document.getElementById("day-note-text");
    if (box && theirs.body && !box.value.includes(theirs.body)) box.value = `${theirs.body}\n\n${box.value}`.slice(0, 2000);
    toast(`${partnerName()} changed this note while you were writing. Both are in the box now: fix it up and Save.`, 7000);
  }
}

/** back: "month:<key>" / "week:<key>" when opened from that sheet; scroll: where that sheet was, to land back on the same spot. */
export function openDay(day, back, scroll = 0) {
  if (back !== undefined) setScreen({ dayBack: back ? { day, back, scroll } : null });
  const backTo = state.dayBack?.day === day ? state.dayBack.back : null;
  setScreen({ openDayKey: day });
  const { mine, theirs } = entries(day);
  const locked = dayLocked(day);
  const part = (photo, name, userId, isMine) => {
    const hidden = !isMine && locked;
    const ex = userId ? extrasOf(day, userId) : [];
    return html`
    <section class="detail">
      <div class="detail-head"><b>${esc(name)}</b>${photo && !hidden ? html`<span class="muted">${esc(timeOf(photo))}</span>` : ""}</div>
      ${isMine && !photo && day < today()
        ? html`<label class="tile empty tile-add ${state.posting ? "disabled" : ""}"><span
            class="empty-inner"><span class="empty-icon">${icon("camera", "📷")}</span><b>Add your photo for this day</b><span
            class="muted">Tap to pick one from your library</span></span>
            <input class="file" type="file" accept="image/*" data-pick data-day="${day}"></label>`
        : photo
        ? html`<button class="tile-btn" ${hidden
          ? "disabled"
          : html`data-action="open-viewer" data-day="${day}" data-user="${userId}" data-id="${photo.id}"`}>${tile(photo, { locked: hidden, big: true })}</button>`
        : tile(null, { empty: ex.length ? "No main photo" : "No photo this day", big: true })}
      ${photo && !hidden && twoQuestions(day) ? html`<p class="day-question muted">${emojiArt("💭")} ${esc(questionOf(photo))}</p>` : ""}
      ${photo && !hidden && photo.caption ? html`<p>${esc(photo.caption)}</p>` : ""}
      ${photo && !hidden
        ? html`<div class="detail-meta">${moodOf(userId, day) ? html`<span>${emojiArt(moodOf(userId, day))}</span>` : ""}${placeLine(photo)}${reactionSummary(photo)}</div>`
        : ""}
      ${photo && !hidden ? html`<div class="detail-actions">
          <button class="btn small" data-action="save-photo" data-path="${esc(photo.path)}" data-day="${day}">${isSaved(photo.path)
            ? html`${icon("check", "✓")} Saved to Photos`
            : html`${icon("phone", "📲")} Save to Photos`}</button>
          ${isMine ? html`<button class="btn small" data-action="edit-item" data-id="${photo.id}" data-kind="main">${icon("pencil", "✏️")} Edit</button>` : ""}
          ${isMine ? html`<button class="btn small danger" data-action="delete-photo" data-id="${photo.id}">Delete</button>` : ""}
        </div>` : ""}
      ${ex.length ? (hidden
        ? html`<p class="muted">+${ex.length} more photo${ex.length === 1 ? "" : "s"} ${icon("lock", "🔒")}</p>`
        : html`<div class="extras-head muted">${ex.length} more photo${ex.length === 1 ? "" : "s"}${isMine
          ? html` ${arrangeLink(day)}`
          : ""}</div>
           <div class="extras-grid">${ex.map((e) => thumb(e, html`data-action="open-viewer" data-day="${day}"
             data-user="${userId}" data-id="${e.id}"${isMine ? holdAttr(day) : ""}`)).joinHtml("")}</div>`) : ""}
    </section>`;
  };
  // "Add photos or videos to this day" shows on every day, also before your own photo for it (v345, his pick "Both buttons":
  // the main-photo box takes one photo only, so before this there was no way to add several or a video to that day)
  openOverlay(html`
    <div class="sheet-head">${backTo
      ? html`<button class="link" data-action="day-back">${icon("back", "‹")} Back</button>`
      : html`<span></span>`}<b>${esc(dayTitle(day))}</b><button
        class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll">${html`<label class="btn small add-more day-add ${state.adding ? "disabled" : ""}">${icon("plus",
      "➕")} Add photos or videos to this day<input class="file" type="file" accept="${extraAccept()}"
        ${straightToCamera() || (pickSeveral() ? "multiple" : "")} data-pick-extra data-day="${day}"></label>${
          libraryLink(html`data-pick-extra data-day="${day}"`, extraAccept(), pickSeveral())}`}${
      twoQuestions(day) ? "" : html`<p class="day-question muted">${emojiArt("💭")} ${esc(dayQuestion(day))}</p>`}${
      slideshowButton(dayItems(day).length, html`data-action="play-day" data-day="${day}"`)}${
      dayItems(day).length ? saveDayButton(day) : ""}${
      dayNoteCard(day)}${
      dayLoveNotes(day)}${
      part(mine, "You", state.userId, true)}${
      part(theirs, partnerName(), partner()?.user_id, false)}</div>`);
}

/** Scroll a rebuilt sheet back to where it was. Its pictures load after it's drawn, so at first it can be too short to
 *  reach the spot (a slow phone lands short of it): keep trying for a moment as it grows, unless a finger takes over. */
function backToSpot(box, scroll) {
  if (!box || !scroll) return;
  // The sheet comes back short and fills in as its parts and pictures load (on a busy phone that can take seconds),
  // so the spot isn't reachable at first. Keep going back to it each time the sheet grows, until it's reached,
  // you touch or scroll it yourself, or 10 seconds pass.
  const until = performance.now() + 10000;
  let stop = false, grow = null;
  const quit = () => { stop = true; grow?.disconnect(); };
  for (const ev of ["touchstart", "wheel", "keydown"]) box.addEventListener(ev, quit, { once: true, passive: true });
  const go = () => {
    if (stop || !box.isConnected || performance.now() > until) { quit(); return; }
    box.scrollTop = scroll;
    if (Math.abs(box.scrollTop - scroll) <= 2) quit();
  };
  if (typeof ResizeObserver === "function") { grow = new ResizeObserver(go); for (const c of box.children) grow.observe(c); }
  go();
}

// ---------- taps (data-action) ----------
export const actions = {
  "open-day": (el) => {
    const from = el.dataset.back ? el.closest("#overlay")?.querySelector(".sheet-scroll") : null;
    openDay(el.dataset.day, el.dataset.back || null, from?.scrollTop || 0);
  },
  "open-day-again": (el) => { openDay(el.dataset.day); },
  "day-back": () => {
    const { back, scroll } = state.dayBack;
    const [kind, key] = [back.slice(0, back.indexOf(":")), back.slice(back.indexOf(":") + 1)];
    setScreen({ dayBack: null });
    openRecap(kind, key);
    backToSpot(document.querySelector("#overlay .sheet-scroll"), scroll); // back on the spot the day was tapped from, not the top
  },
  "day-note-draw": (el) => { drawDayNote(el.dataset.day); },
  "day-note-undraw": (el) => { undrawDayNote(el.dataset.day); },
  "day-note-view-drawing": (el) => { viewDayNoteDrawing(el.dataset.day, !!el.closest(".day-note.editing")); },
  "day-note-edit": (el) => {
    forgetDayNoteDraft();
    editBase = { day: el.dataset.day, at: dayNote(el.dataset.day)?.updated_at || null };
    const card = document.getElementById("day-note");
    if (card) { replaceHTML(card, dayNoteCard(el.dataset.day, true));
      const ta = document.getElementById("day-note-text"); ta?.focus(); ta?.setSelectionRange(ta.value.length, ta.value.length); }
  },
  "day-note-cancel": (el) => {
    forgetDayNoteDraft();
    const card = document.getElementById("day-note");
    if (card) replaceHTML(card, dayNoteCard(el.dataset.day));
  },
  "day-note-save": (el) => { saveDayNote(el.dataset.day, el); },
  "arrange-day": (el) => { arrangeDay(el.dataset.day); },
  "make-main": (el) => {
    if (confirm("Make this your main photo for the day? Your current main photo moves into the extras.")) makeMain(el.dataset.id, el.dataset.day);
  },
};
