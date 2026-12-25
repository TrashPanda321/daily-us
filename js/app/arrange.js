// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Arranging a day's photos: reordering extras and picking the main photo.
import { $overlay, api, imageUrls, state } from "./state.js";
import { esc, extrasOf, friendlyError, toast } from "./helpers.js";
import { openOverlay } from "./compose.js";
import { loadAll } from "./data.js";
import { render } from "./views.js";
import { icon } from "../features/look.js";
import { html } from "../features/html.js";
import { saveLocal } from "../features/storage.js";

// ---------- how arranging starts (Settings → Look → Arranging photos) ----------
// "icon": a small ⠿ by your name; "hold": no button, press and hold one of your small photos. Each of you picks your own (synced, prefs.js).
export const ARRANGE_KEY = "daily-us-arrange";
export const arrangeMode = () => (localStorage.getItem(ARRANGE_KEY) === "hold" ? "hold" : "icon");
export function setArrangeMode(v) { saveLocal(ARRANGE_KEY, v === "hold" ? "hold" : "icon"); }
/** Settings → Look: how arranging starts. */
export function arrangeCard() {
  const mode = arrangeMode();
  return html`<div class="card"><h2>${icon("grip", "⠿")} Arranging photos</h2>
    <div class="segmented" role="radiogroup" aria-label="Arranging photos">${[["icon", "⠿ button"], ["hold", "Hold a photo"]].map(([v, label]) =>
      html`<button class="${mode === v ? "on" : ""}" role="radio" aria-checked="${mode === v}" data-action="arrange-mode" data-v="${v}">${label}</button>`)
      .joinHtml("")}</div>
    <p class="muted small">${mode === "icon"
      ? "Tap the ⠿ by your name to put the day's photos in order."
      : "Press and hold one of your small photos to put the day's photos in order."}</p></div>`;
}

/** The ⠿ that opens Arrange for a day (nothing when it's set to hold a photo). */
export function arrangeLink(day) {
  return arrangeMode() === "icon"
    ? html`<button class="link small arrange-link" data-action="arrange-day" data-day="${day}" aria-label="Arrange"
      title="Arrange">${icon("grip", "⠿")}</button>`
    : "";
}
/** Put on your own small photos: pressing and holding one opens Arrange (when it's set to hold). */
export const holdAttr = (day) => (arrangeMode() === "hold" ? html` data-hold-day="${day}"` : "");

/** Press and hold (half a second, finger still) on a small photo with data-hold-day: Arrange opens, and the tap that
 *  ends the press doesn't also open the photo. */
export function watchArrangeHold() {
  let timer = 0, start = null, fired = false;
  const stop = () => { clearTimeout(timer); timer = 0; start = null; };
  document.addEventListener("pointerdown", (e) => {
    const el = e.target.closest?.("[data-hold-day]");
    if (!el) return;
    fired = false; start = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => { fired = true; stop(); navigator.vibrate?.(15); arrangeDay(el.dataset.holdDay); }, 500);
  }, true);
  document.addEventListener("pointermove", (e) => { if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) stop(); }, true);
  for (const t of ["pointerup", "pointercancel"]) document.addEventListener(t, stop, true);
  document.addEventListener("click", (e) => { if (fired && e.target.closest?.("[data-hold-day]")) { fired = false; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener("contextmenu", (e) => { if (e.target.closest?.("[data-hold-day]")) e.preventDefault(); }, true); // no photo menu while holding
}

// ---------- arrange a day's photos ----------
export function arrangeDay(day) {
  const main = state.photos.find((p) => p.day === day && p.user_id === state.userId);
  const ex = extrasOf(day, state.userId);
  const pic = (item) => {
    const src = imageUrls.get(item.path) || "";
    return html`<span class="arr-thumb"><img alt="" data-path="${esc(item.path)}"
        ${src ? html`src="${src}"` : ""}>${item.video_path
      ? html`<span class="play-badge">${icon("play", "▶")}</span>`
      : ""}</span>`;
  };
  const label = (item) => esc(item.caption || (item.video_path ? "Video" : "Photo"));
  openOverlay(html`
    <div class="sheet-head"><button class="link" data-action="open-day-again"
        data-day="${day}">${icon("back", "‹")} Back</button><b>Arrange</b><span></span></div>
    <div class="sheet-scroll">
      <p class="muted small">Drag ${icon("grip", "⠿")} to change the order. “Make main” swaps a photo with your main one. Reactions stay with their photo.</p>
      ${main
        ? html`<div class="arr-row arr-main">${pic(main)}<span
          class="arr-label"><b>${icon("star", "⭐")} Main photo</b><span
          class="muted small">${label(main)}</span></span></div>`
        : ""}
      <div class="arr-list">${ex.map((e) => html`<div class="arr-row" data-id="${e.id}">${pic(e)}
        <span class="arr-label">${label(e)}</span>
        ${main && !e.video_path ? html`<button class="btn small" data-action="make-main" data-id="${e.id}" data-day="${day}">Make main</button>` : ""}
        <span class="drag-handle" aria-label="Drag to move">${icon("grip", "⠿")}</span></div>`).joinHtml("")}</div>
    </div>`);
  makeSortable($overlay.querySelector(".arr-list"), ".arr-row", ".drag-handle", (ids) => saveExtrasOrder(day, ids));
}

export async function saveExtrasOrder(day, ids) {
  const changed = [];
  ids.forEach((id, i) => {
    const e = state.extras.find((x) => x.id === id);
    if (e && e.position !== i) { changed.push({ e, before: e.position }); e.position = i; }
  });
  render();
  try { await Promise.all(changed.map(({ e }) => api.update("extras", e.id, { position: e.position }))); }
  catch (err) { changed.forEach(({ e, before }) => (e.position = before)); toast(friendlyError(err)); arrangeDay(day); }
}

export async function makeMain(id, day) {
  const e = state.extras.find((x) => x.id === id);
  if (!e) return;
  try {
    await api.makeMain(e);
    await loadAll();
    render();
    arrangeDay(day);
    toast("Main photo changed ⭐");
  } catch (err) { toast(friendlyError(err), 5000); }
}

/**
 * Drag-to-reorder for a list (works with fingers and a mouse). Only the handle starts a drag.
 * onDrop(ids, movedId) gets the new order of row ids.
 */
export function makeSortable(list, rowSel, handleSel, onDrop) {
  if (!list) return;
  let drag = null;
  list.addEventListener("pointerdown", (e) => {
    const handle = e.target.closest(handleSel);
    if (!handle) return;
    const row = handle.closest(rowSel);
    if (!row) return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    drag = { row, handle, id: e.pointerId, startY: e.clientY, start: [...list.querySelectorAll(rowSel)].map((r) => r.dataset.id).join() };
    row.classList.add("dragging");
  });
  list.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const rows = [...list.querySelectorAll(rowSel)].filter((r) => r !== drag.row);
    const after = rows.find((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
    if (after) { if (after.previousElementSibling !== drag.row) list.insertBefore(drag.row, after); }
    else if (list.lastElementChild !== drag.row) list.appendChild(drag.row);
    // keep the dragged row under the finger near the screen edges
    const sc = list.closest(".sheet-scroll");
    if (sc) { const b = sc.getBoundingClientRect(); if (e.clientY < b.top + 40) sc.scrollTop -= 8; else if (e.clientY > b.bottom - 40) sc.scrollTop += 8; }
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.row.classList.remove("dragging");
    const ids = [...list.querySelectorAll(rowSel)].map((r) => r.dataset.id);
    const moved = drag.row.dataset.id, changed = ids.join() !== drag.start;
    drag = null;
    if (changed) onDrop(ids, moved);
  };
  list.addEventListener("pointerup", end);
  list.addEventListener("pointercancel", end);
}
