// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Love notes and drawings: sending, reading, favorites and the full list.
import { blurCover } from "./blur.js";
import { drawingThumb, isDrawing, showDrawing, upright } from "../features/draw.js";
import { openDrawPad } from "../features/draw-pad.js";
import { $overlay, afterUpdateCheck, api, isReloading, state } from "./state.js";
import { dayLocked, entries, esc, fmtDay, friendlyError, partner, partnerName, toast, today } from "./helpers.js";
import { makeSortable } from "./arrange.js";
import { scrollBox } from "./cards.js";
import { closeOverlay, openOverlay } from "./compose.js";
import { reactionSummary, reactionsFor, reactionsPanel } from "./reactions.js";
import { render } from "./views.js";
import { emojiArt, icon } from "../features/look.js";
import { markItemSeen, noteHeart } from "./new-hearts.js";
import { lettersMenuItem } from "./letters.js";
import { openDay } from "./day.js";
import { html } from "../features/html.js";
import { logFailure } from "./errors.js";
import { addRow, updateRow } from "./store.js";
import { setHTML } from "./patch.js";

// ---------- love notes ----------
// ---------- shadow messages ----------
// A note sent as a shadow message is blurred like a blurred photo until it's tapped,
// and blurs again when the app is left.
const shadowsOpen = new Set();
export function revealShadow(id) {
  shadowsOpen.add(id);
  document.querySelectorAll(`[data-shadow="${CSS.escape(id)}"]`).forEach((el) => {
    el.classList.remove("shadowed"); el.removeAttribute("data-action");
    el.querySelector(".blur-cover")?.remove();
  });
}
export const hideShadows = () => { const had = shadowsOpen.size; shadowsOpen.clear(); return had > 0; };

function noteText(n, tag = "span") {
  const covered = n.shadow && n.to_user === state.userId && !shadowsOpen.has(n.id);
  return covered
    ? html`<${tag} class="note-text shadowed" data-action="reveal-shadow" data-shadow="${esc(n.id)}"><span
        class="shadow-words">${esc(n.body)}</span>${blurCover()}</${tag}>`
    : html`<${tag} class="note-text">${n.shadow && n.from_user === state.userId ? html`<span class="shadow-tag">🌫️</span> ` : ""}${esc(n.body)}</${tag}>`;
}

export function notesCard() {
  if (!partner()) return "";
  const t = today();
  // All waiting notes, unopened first, then the newest; past two they scroll inside their box so the page stays short.
  const waiting = state.notes.filter((n) => n.to_user === state.userId && (n.day === t || !n.opened_at));
  const incoming = waiting
    .sort((a, b) => (!a.opened_at === !b.opened_at ? 0 : a.opened_at ? 1 : -1) || b.created_at.localeCompare(a.created_at));
  const sent = state.notes.filter((n) => n.from_user === state.userId && n.day === t);
  const notes = incoming.map((n) => {
    if (isDrawing(n.drawing)) return drawingNote(n);
    if (dayLocked(n.day)) return html`<div class="note locked">${icon("letter", "💌")} <b>${esc(partnerName())} left you a love note.</b><span
        class="muted">Post today's photo to open it ${icon("lock", "🔒")}</span></div>`;
    if (!n.opened_at) return html`<button class="note sealed"
        data-action="open-note" data-id="${n.id}"><span class="seal">💌</span> <b>A love note from ${esc(partnerName())}</b><span>Tap to open</span></button>`;
    return html`<button class="note open tappable" data-action="note-sheet" data-id="${n.id}">
      <span class="note-from">${icon("letter", "💌")} From ${esc(partnerName())}${n.starred
        ? html` <span class="note-fav" aria-label="Favorite">⭐</span>`
        : ""}</span>${noteText(n)}${noteReactLine(n)}</button>`;
  }).joinHtml("");
  const sentText = sentStatus(sent);
  if (!incoming.length && !sent.length) return "";
  return html`<section class="card notes-card">${incoming.length ? scrollBox(notes, incoming.length, "notes") : ""}
    ${sent.length ? html`<p class="muted small">${sentText}</p>` : ""}
  </section>`;
}

/** The Love notes tile on Today (one of three, beside Bucket list and Games): its menu drops down under the row. */
export function notesTile() {
  if (!partner()) return "";
  const sent = state.notes.filter((n) => n.from_user === state.userId && n.day === today());
  const moreInHistory = noteHistory().length > 0;
  return html`<details class="card add-menu notes-menu today-tile">
      <summary>${icon("letter", "💌")}<b>Love notes</b></summary>
      <div class="add-list">
        <button class="add-item" data-action="write-note">${icon("letter", "💌")} ${sent.length ? "Write another love note" : "Leave a love note"}</button>
        <button class="add-item" data-action="draw-note">${icon("pencil", "✏️")} Draw</button>
        ${lettersMenuItem()}
        ${moreInHistory ? html`<button class="add-item" data-action="all-notes"
            data-show="all">${icon("letter", "💌")} All your love notes</button>
        <button class="add-item" data-action="all-notes" data-show="favorites">${icon("star", "⭐")} Favorites</button>` : ""}
      </div>
    </details>`;
}

/** "1 note waiting for Sam · Sam opened your drawing 💕" — only unopened ones count as waiting. */
export function sentStatus(sent) {
  const name = esc(partnerName());
  const waiting = sent.filter((n) => !n.opened_at), opened = sent.filter((n) => n.opened_at);
  const words = (list) => {
    const d = list.filter((n) => isDrawing(n.drawing)).length, w = list.length - d;
    return [w && (w === 1 ? "1 note" : `${w} notes`), d && (d === 1 ? "1 drawing" : `${d} drawings`)].filter(Boolean).joinHtml(" and ");
  };
  const parts = [];
  if (waiting.length) {
    // written notes stay locked until they've posted today's photo; drawings don't
    const lockedNote = waiting.some((n) => !isDrawing(n.drawing)) && !entries(today()).theirs;
    parts.push(html`${words(waiting)} waiting for ${name}${lockedNote ? " (they can open notes after they post)" : ""}.`);
  }
  if (opened.length) {
    parts.push(opened.length === 1
      ? html`${name} opened your ${isDrawing(opened[0].drawing) ? "drawing" : "note"} ${icon("hearts", "💕")}`
      : html`${name} opened ${words(opened)} ${icon("hearts", "💕")}`);
  }
  return parts.joinHtml(" ");
}

// ---------- drawings (kept with the love notes) ----------
export function drawingNote(n) {
  const from = n.from_user === state.userId ? "You" : partnerName();
  if (!n.opened_at && n.to_user === state.userId) {
    return html`<button class="note sealed" data-action="open-note"
        data-id="${n.id}"><span class="seal">✏️</span> <b>${esc(from)} drew you something</b><span>Tap to watch</span></button>`;
  }
  return html`<button class="note open drawing-note" data-action="view-drawing" data-id="${n.id}">
    <span class="dthumb" data-dthumb="${n.id}"></span>
    <span><span class="note-from">${icon("pencil", "✏️")} From ${esc(from)}</span><span
        class="muted small">Tap to watch it again</span>${noteReactLine(n)}</span>${noteHeart(n)}
  </button>`;
}

/** Reactions on a note, in a line: "❤️😂 · 💬 2", or a hint to react. */
export function noteReactLine(n) {
  const rs = reactionsFor(n.id);
  if (!rs.length) return n.to_user === state.userId ? html`<span class="muted small note-react-hint">Tap to react ${emojiArt("💞")}</span>` : "";
  return html`<span class="note-react-line">${reactionSummary(n)}</span>`;
}

export function hydrateDrawings(root) {
  root.querySelectorAll("[data-dthumb]").forEach((el) => {
    if (el.firstChild) return;
    const n = state.notes.find((x) => x.id === el.dataset.dthumb);
    if (n && isDrawing(n.drawing)) el.appendChild(drawingThumb(upright(n.drawing), Number(el.dataset.w) || 54));
  });
}

/** Every note and drawing you can look back at: ones you sent, and ones sent to you that you've opened. */
// Sort key: your own order if you've moved it, otherwise newest first.
export const noteKey = (n) => n.position ?? -Date.parse(n.created_at) / 1000;
export function noteHistory() {
  return state.notes.filter((n) => n.from_user === state.userId || (n.to_user === state.userId && n.opened_at))
    .sort((a, b) => (b.starred === true) - (a.starred === true) || noteKey(a) - noteKey(b));
}

export let notesView = { show: "all", reorder: false };
export function allNotes(show = notesView.show, reorder = false) {
  notesView = { show, reorder };
  const all = noteHistory();
  const hasDrawings = all.some((n) => isDrawing(n.drawing)), hasNotes = all.some((n) => !isDrawing(n.drawing));
  const list = all.filter((n) => show === "all" || (show === "favorites" ? n.starred : (show === "drawings") === isDrawing(n.drawing)));
  const tabs = [["all", "All"], ...(hasDrawings && hasNotes
    ? [["notes", html`${icon("letter", "💌")} Notes`], ["drawings", html`${icon("pencil", "✏️")} Drawings`]]
    : []), ["favorites", html`${icon("star", "⭐")} Favorites`]];
  const empty = show === "favorites" ? html`No favorites yet. Tap ${emojiArt("☆")} on a love note or drawing to add it here.` : "Nothing here yet.";
  const date = (n) => esc(new Date(n.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: new Date(n.created_at).getFullYear() === new Date().getFullYear()
    ? undefined
    : "numeric" }));
  const who = (n) => (n.from_user === state.userId ? html`To ${esc(partnerName())}` : html`From ${esc(partnerName())}`);
  const status = (n) => (n.from_user === state.userId ? (n.opened_at ? " · opened 💕" : " · not opened yet") : "");
  const item = (n) => isDrawing(n.drawing)
    ? html`<button class="note open drawing-note" data-action="view-drawing" data-id="${n.id}">
        <span class="dthumb" data-dthumb="${n.id}"></span>
        <span><span class="note-from">${icon("pencil", "✏️")} ${who(n)}</span><span
            class="muted small">${date(n)}${status(n)} · tap to watch</span>${noteReactLine(n)}</span>${noteHeart(n)}
      </button>`
    : html`<button class="note open tappable" data-action="note-sheet" data-id="${n.id}">
        <span class="note-from">${icon("letter", "💌")} ${who(n)} <span
            class="muted small">· ${date(n)}${status(n)}</span></span>${noteText(n)}${noteReactLine(n)}${noteHeart(n)}</button>`;
  const row = (n) => html`<div class="hist-row ${n.starred ? "starred" : ""}" data-id="${n.id}">
      ${item(n)}
      <div class="hist-side">
        ${notesView.reorder ? html`<span class="drag-handle" aria-label="Drag to move">${icon("grip", "⠿")}</span>`
          : starBtn(n)}
      </div></div>`;
  const editBtn = list.length > 1
    ? html`<button class="link" data-action="notes-reorder">${notesView.reorder ? "Finish" : html`${icon("grip", "↕")} Reorder`}</button>` : html`<span></span>`;
  openOverlay(html`
    <div class="sheet-head">${editBtn}<b>Love notes</b><button class="link strong" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll">
      ${tabs.length > 1 ? html`<div class="segmented mini-seg notes-filter">${tabs.map(([v, l]) =>
        html`<button class="${show === v ? "on" : ""}" data-action="all-notes" data-show="${v}">${l}</button>`).joinHtml("")}</div>` : ""}
      ${notesView.reorder ? html`<p class="muted small reorder-hint">Drag ${icon("grip", "⠿")} to move. Starred ones stay at the top.</p>` : ""}
      <div class="notes-history ${notesView.reorder ? "reordering" : ""}">${list.map(row).joinHtml("") || html`<p class="muted small">${empty}</p>`}</div>
    </div>`);
  if (notesView.reorder) {
    makeSortable($overlay.querySelector(".notes-history"), ".hist-row", ".drag-handle", (ids, movedId) => moveNote(ids, movedId));
  }
}

/** ☆/⭐ to keep a note or drawing in the favorites (at the top of "All your love notes"). */
export const canStar = (n) => n.from_user === state.userId || (n.to_user === state.userId && n.opened_at);
export const starBtn = (n, cls = "") => html`<button class="note-star ${cls} ${n.starred ? "on" : ""}"
    data-action="star-note" data-id="${n.id}" data-star-for="${n.id}"
  aria-pressed="${!!n.starred}" aria-label="${n.starred ? "Remove from favorites" : "Add to favorites"}">${emojiArt(n.starred ? "⭐" : "☆")}</button>`;
export function showStar(n) {
  document.querySelectorAll(`[data-star-for="${n.id}"]`).forEach((b) => {
    b.classList.toggle("on", !!n.starred); setHTML(b, String(emojiArt(n.starred ? "⭐" : "☆"))); // a picture made here, or the plain star
    b.setAttribute("aria-pressed", String(!!n.starred)); b.setAttribute("aria-label", n.starred ? "Remove from favorites" : "Add to favorites");
  });
  if ($overlay.querySelector(".notes-history")) allNotes(notesView.show, notesView.reorder); // re-sort the list
}
export async function starNote(id) {
  const n = state.notes.find((x) => x.id === id);
  if (!n) return;
  updateRow(n, { starred: !n.starred });
  showStar(n);
  if (n.starred && !$overlay.querySelector(".notes-history")) toast("Saved to Favorites ⭐");
  try { await api.update("notes", id, { starred: n.starred }); }
  catch (e) { updateRow(n, { starred: !n.starred }); showStar(n); toast(friendlyError(e)); }
}

/** A note was dragged to a new place: give it a key between its new neighbours (in its own group). */
export async function moveNote(ids, movedId) {
  const n = state.notes.find((x) => x.id === movedId);
  if (!n) return;
  const same = ids.map((id) => state.notes.find((x) => x.id === id)).filter((x) => x && !!x.starred === !!n.starred);
  const i = same.findIndex((x) => x.id === movedId);
  const prev = same[i - 1], next = same[i + 1];
  const position = prev && next ? (noteKey(prev) + noteKey(next)) / 2 : prev ? noteKey(prev) + 1 : next ? noteKey(next) - 1 : 0;
  const before = n.position;
  updateRow(n, { position });
  allNotes(notesView.show, true);
  try { await api.update("notes", movedId, { position }); }
  catch (e) { updateRow(n, { position: before }); allNotes(notesView.show, true); toast(friendlyError(e)); }
}

export let drawingShowing = false;
export const drawingsSeen = new Set();
/** Pops up (and plays) any new drawing from your partner when you open the app. */
export async function showNewDrawings() {
  if (drawingShowing || !state.userId || document.visibilityState !== "visible" || document.querySelector("#xmas")) return; // a gift first: this runs again after it
  drawingShowing = true;
  try { await afterUpdateCheck(); } finally { drawingShowing = false; } // a newer version reloads first
  if (isReloading() || document.visibilityState !== "visible") return;
  if (document.querySelector(".editor") || $overlay.classList.contains("open")) return; // don't interrupt; next time
  const n = state.notes.find((x) => x.to_user === state.userId && !x.opened_at && isDrawing(x.drawing) && !drawingsSeen.has(x.id));
  if (!n) { import("./earlier-new.js").then((m) => m.showEarlierNew()); return; } // then anything added to earlier days
  drawingShowing = true;
  drawingsSeen.add(n.id);
  try {
    await watchDrawing(n);
  } finally {
    drawingShowing = false;
  }
  showNewDrawings();
}

export async function watchDrawing(n) {
  markItemSeen(n.id);
  if (!n.opened_at && n.to_user === state.userId) {
    updateRow(n, { opened_at: new Date().toISOString() });
    api.update("notes", n.id, { opened_at: n.opened_at }).catch(logFailure("notes: mark a drawing opened"));
  }
  const from = n.from_user === state.userId ? "You" : partnerName();
  const below = document.createElement("div");
  below.className = "draw-reactions";
  below.dataset.noteReact = n.id;
  below.dataset.voice = "no"; // the voice recorder would open behind the full-screen viewer
  setHTML(below, reactionsPanel({ ...n, kind: "note" }, { voice: false }));
  let side = null;
  if (canStar(n)) { side = document.createElement("span"); side.className = "dv-side"; side.innerHTML = starBtn(n, "head-star"); }
  const done = showDrawing(upright(n.drawing), { title: `✏️ From ${from}`, below, side });
  render();
  await done;
}

export async function drawNote() {
  if (!partner()) return;
  closeOverlay();
  const d = await openDrawPad({ to: partnerName() });
  if (!d) return;
  try {
    const note = await api.insert("notes", { to_user: partner().user_id, day: today(), body: "✏️ Drawing", drawing: d });
    addRow("notes", note);
    render(); toast("Drawing sent ✏️");
  } catch (e) {
    toast(friendlyError(e), 5000);
  }
}

export function writeNote() {
  openOverlay(html`
    <div class="sheet-head"><button class="link" data-action="close-overlay">Cancel</button><b>Love note</b><span></span></div>
    <form class="form note-form" data-note-form>
      <textarea name="body" rows="6" maxlength="1000" placeholder="Write something sweet… ${esc(partnerName())} can open it after posting today's photo."
          required></textarea>
      <label class="switch-row blur-row"><span><b>🌫️ Shadow message</b><span
          class="muted small">Stays blurred until ${esc(partnerName())} taps it, like a blurred photo.</span></span>
        <input type="checkbox" class="switch" name="shadow"></label>
      <button class="btn primary" type="submit">${icon("letter", "💌")} Send note</button>
      <button class="btn" type="button" data-action="draw-note">${icon("pencil", "✏️")} Draw something instead</button>
    </form>`);
  setTimeout(() => $overlay.querySelector("textarea")?.focus(), 300);
}

export async function openNote(id) {
  const n = state.notes.find((x) => x.id === id);
  if (!n) return;
  if (isDrawing(n.drawing)) { drawingsSeen.add(n.id); return watchDrawing(n); }
  updateRow(n, { opened_at: new Date().toISOString() });
  render();
  await api.update("notes", id, { opened_at: n.opened_at }).catch(logFailure("notes: mark opened"));
}

/** A written love note on its own, with reactions under it. */
export function noteSheet(id, fromDay = null) {
  const n = state.notes.find((x) => x.id === id);
  if (!n) return;
  if (isDrawing(n.drawing)) { closeOverlay(); watchDrawing(n); return; }
  markItemSeen(n.id);
  const who = n.from_user === state.userId ? html`To ${esc(partnerName())}` : html`From ${esc(partnerName())}`;
  openOverlay(html`
    <div class="sheet-head">${fromDay
      ? html`<button class="link" data-action="open-day-again"
        data-day="${fromDay}">${icon("back", "‹")} Back</button>`
      : html`<button class="link" data-action="close-overlay">Close</button>`}<b>Love note</b>${canStar(n) ? starBtn(n, "head-star") : html`<span></span>`}</div>
    <div class="sheet-scroll">
      <div class="note open"><div class="note-from">${icon("letter", "💌")} ${who} <span
          class="muted small">· ${esc(fmtDay(n.day))}</span></div>${noteText(n, "p")}</div>
      <div data-note-react="${n.id}">${reactionsPanel({ ...n, kind: "note" })}</div>
    </div>`);
}

// ---------- love notes kept in Memories: each day's page shows the notes and drawings sent that day ----------
export const notesOnDay = (day) => state.notes.filter((n) => n.day === day).sort((a, b) => a.created_at.localeCompare(b.created_at));

export function dayLoveNotes(day) {
  const list = notesOnDay(day);
  if (!list.length) return "";
  const item = (n) => {
    if (isDrawing(n.drawing)) return drawingNote(n);
    if (n.to_user === state.userId) {
      if (dayLocked(day)) return html`<div class="note locked">${icon("letter", "💌")} <b>${esc(partnerName())} left you a love note.</b><span
          class="muted">Post today's photo to open it ${icon("lock", "🔒")}</span></div>`;
      if (!n.opened_at) return html`<button class="note sealed"
          data-action="open-note" data-id="${n.id}"><span class="seal">💌</span> <b>A love note from ${esc(partnerName())}</b><span>Tap
            to open</span></button>`;
      return html`<button class="note open tappable" data-action="note-sheet" data-id="${n.id}" data-from-day="${day}">
        <span class="note-from">${icon("letter", "💌")} From ${esc(partnerName())}</span>${noteText(n)}${noteReactLine(n)}</button>`;
    }
    return html`<button class="note open mine tappable" data-action="note-sheet" data-id="${n.id}" data-from-day="${day}">
      <span class="note-from">${icon("letter", "💌")} To ${esc(partnerName())} <span
          class="muted small">· ${n.opened_at ? "opened 💕" : "not opened yet"}</span></span>
      ${noteText(n)}${noteReactLine(n)}${noteHeart(n)}</button>`;
  };
  return html`<section class="card day-love-notes"><div class="day-note-head"><b>${icon("letter", "💌")} Love notes</b><span
      class="muted small-text">${list.length}</span></div>
    ${scrollBox(list.map(item).joinHtml(""), list.length, "notes")}</section>`;
}

// ---------- taps (data-action) ----------
export const actions = {
  "write-note": () => { writeNote(); },
  "open-note": (el) => {
    // opened from a day page in Memories: show it opened there too
    const onDay = el.closest("#overlay") && state.openDayKey;
    const isText = !isDrawing(state.notes.find((x) => x.id === el.dataset.id)?.drawing);
    Promise.resolve(openNote(el.dataset.id)).then(() => { if (onDay && isText && state.openDayKey === onDay) openDay(onDay); });
  },
  "draw-note": () => { drawNote(); },
  "view-drawing": (el) => {
    const n = state.notes.find((x) => x.id === el.dataset.id);
    if (n && isDrawing(n.drawing)) { closeOverlay(); watchDrawing(n); }
  },
  "star-note": (el) => { starNote(el.dataset.id); },
  "notes-reorder": () => { allNotes(notesView.show, !notesView.reorder); },
  "note-sheet": (el) => { noteSheet(el.dataset.id, el.dataset.fromDay || null); },
  "all-notes": (el) => {
    // tabs inside the list keep "Reorder" on; the buttons on Today always open it fresh
    allNotes(el.dataset.show || "all", notesView.reorder && !!el.dataset.show && !el.closest(".notes-card"));
  },
  "reveal-shadow": (el) => { revealShadow(el.dataset.shadow); },
};
