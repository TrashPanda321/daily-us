// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — the photo decorator's panel under the photo: banners (or editing the chosen words),
// stickers, holidays, filters, and frames with animations.
// The decorator itself is editor.js; `e` is its state (see there).
import { FRAMES, holidaysInOrder } from "./frames.js";
import { EFFECTS, HOLIDAY_EFFECTS, effectLabel } from "./effects.js";
import { FILTERS, filtered } from "./filters.js";
import { emojiArt, icon } from "./look.js";
import { esc, html } from "./html.js";
import { BANNER_STYLES, STICKERS } from "./edit-render.js";

/** Small previews of each filter, made once per photo. */
function filterThumbs(e) {
  if (e.thumbs) return e.thumbs;
  const { img } = e, size = 140, k2 = size / Math.max(img.width, img.height);
  const small = document.createElement("canvas");
  small.width = Math.round(img.width * k2);
  small.height = Math.round(img.height * k2);
  small.getContext("2d").drawImage(img, 0, 0, small.width, small.height);
  e.thumbs = {};
  for (const fl of FILTERS) {
    const out = filtered(small, fl.id);
    e.thumbs[fl.id] = (out.toDataURL ? out : small).toDataURL("image/jpeg", 0.7);
  }
  return e.thumbs;
}

const bannersPanel = (e, L, editing) => {
  const current = editing ? L.style : e.style;
  return html`
    <div class="ed-chips">${BANNER_STYLES.map((s) => html`<button
        class="ed-chip ${s.id === current ? "on" : ""}" data-ed-style="${s.id}">${s.label}</button>`).joinHtml("")}</div>
    <form class="ed-own" data-ed-form>
      <input name="t" maxlength="40" autocomplete="off"
          placeholder="${editing ? "Edit text" : "Type your own words…"}"
          value="${editing ? esc(L.text) : ""}">
      <button class="btn small" type="submit">${editing ? "Done" : "Add"}</button>
    </form>
    ${editing
      ? ""
      : html`<div class="phrases">${e.phrases.map((p) => html`<button
        class="phrase" data-ed-phrase="${esc(p)}">${esc(p)}</button>`).joinHtml("")}</div>`}`;
};

const stickersPanel = () => html`
  <button class="phrase stamp-btn" data-ed="stamp">${icon("calendar", "📅")} Date stamp</button>
  <div class="stickers">${STICKERS.map((s) => html`<button data-ed-sticker="${s}">${emojiArt(s)}</button>`).joinHtml("")}</div>`;

const filtersPanel = (e) => {
  const thumbs = filterThumbs(e);
  return html`<div class="filter-grid">${FILTERS.map((fl) => html`
    <button class="filter-btn ${fl.id === (e.edit.filter || "none") ? "on" : ""}" data-ed-filter="${fl.id}">
      <img src="${thumbs[fl.id]}" alt=""><span>${fl.label}</span></button>`).joinHtml("")}</div>`;
};

const holidaysPanel = (e) => holidaysInOrder().map((h) => html`
  <section class="holiday">
    <div class="holiday-head"><b>${esc(h.name)}</b>
      <span class="holiday-frames">${[h.frame, h.alt].filter(Boolean).map((id) => {
        const fr = FRAMES.find((x) => x.id === id);
        return html`<button class="ed-chip ${id === e.edit.frame ? "on" : ""}" data-ed-frame="${id}">🖼 ${esc(fr.label)}</button>`;
      }).joinHtml("")}${(HOLIDAY_EFFECTS[h.id] || []).map((id) => html`<button
          class="ed-chip ${id === e.edit.effect ? "on" : ""}"
          data-ed-effect="${id}">${effectLabel(id)}</button>`).joinHtml("")}</span></div>
    <div class="phrases">${h.phrases.map((p) => html`<button
        class="phrase" data-ed-phrase="${esc(p)}" data-ed-pstyle="${h.style}">${esc(p)}</button>`).joinHtml("")}</div>
    <div class="stickers small">${h.stickers.map((st) => html`<button data-ed-sticker="${st}">${st}</button>`).joinHtml("")}</div>
  </section>`).joinHtml("");

const framesPanel = (e) => html`<div class="ed-sub">✨ Animated</div>
  <div class="frame-grid">${EFFECTS.map((fx) => html`<button
      class="ed-chip ${fx.id === e.edit.effect ? "on" : ""}"
      data-ed-effect="${fx.id}">${fx.label}</button>`).joinHtml("")}</div>
  <div class="ed-sub">Frames</div>
  <div class="frame-grid">${FRAMES.filter((fr) => !fr.holiday).map((fr) => html`<button
      class="ed-chip ${fr.id === e.edit.frame ? "on" : ""}"
      data-ed-frame="${fr.id}">${fr.label}</button>`).joinHtml("")}</div>
  <p class="muted small">Tap one again to take it off. Animations play in the app and work with any frame. More in Holidays.</p>`;

/** Shows the open tab's panel; chosen words (not a date stamp) show the box to edit them. */
export function syncPanel(e) {
  const { root, panel, tab } = e;
  const L = e.edit.layers[e.selected];
  const editing = L && L.kind === "text" && L.style !== "stamp" && (tab === "banners" || e.tapSelected);
  const lit = editing ? "banners" : tab;
  root.querySelectorAll("[data-ed-tab]").forEach((b) => b.classList.toggle("on", b.dataset.edTab === lit));
  const keepScroll = panel.dataset.tab === (editing ? "edit" : tab) ? panel.scrollTop : 0;
  panel.dataset.tab = editing ? "edit" : tab;
  requestAnimationFrame(() => { panel.scrollTop = keepScroll; });
  panel.innerHTML = tab === "banners" || editing ? bannersPanel(e, L, editing)
    : tab === "stickers" ? stickersPanel()
    : tab === "filters" ? filtersPanel(e)
    : tab === "holidays" ? holidaysPanel(e)
    : framesPanel(e);
}
