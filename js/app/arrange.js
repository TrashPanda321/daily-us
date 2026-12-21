// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Arranging a day's photos: reordering extras and picking the main photo.
import { $overlay, api, imageUrls, state } from "./state.js";
import { esc, extrasOf, friendlyError, toast } from "./helpers.js";
import { openOverlay } from "./compose.js";
import { loadAll } from "./data.js";
import { render } from "./views.js";
import { icon } from "../features/look.js";
import { html } from "../features/html.js";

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
