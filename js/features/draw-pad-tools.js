// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — the drawing pad's tools: the tabs and panels (brush, stickers, shapes, words, paper),
// and keeping their buttons in step with what's picked. The pad itself is draw-pad.js.
import { STICKERS } from "./edit-render.js";
import { emojiArt, icon } from "./look.js";
import { html } from "./html.js";
import { BRUSHES, DRAW_COLORS, DRAW_PAPERS, HEX, PENS, SHAPES, TEXT_MAX, itemPaint } from "./draw.js";

const TABS = [
  ["brush", "Brush", ["pencil", "✏️"]],
  ["sticker", "Stickers", ["hearts", "🧸"]],
  ["shape", "Shapes", ["star", "⭐"]],
  ["text", "Words", ["memo", "📝"]],
  ["paper", "Paper", ["scroll", "📜"]],
];
const ic = (pair) => (pair[0] ? icon(pair[0], pair[1]) : pair[1]);

const colours = () => html`<div class="dp-row">${DRAW_COLORS.map((c) => html`<button
    class="dp-color" data-dp-color="${c}" style="background:${c}"
    aria-label="Colour"></button>`).joinHtml("")}
      <label class="dp-color dp-ink-custom" aria-label="Pick any colour"><input type="color" data-dp-ink value="#ff69b4"></label></div>`;

const sizes = () => html`${PENS.map((w, i) => html`<button class="dp-pen"
    data-dp-pen="${w}" aria-label="${["Thin", "Medium", "Thick", "Extra thick"][i]}"><i
    style="width:${5 + i * 5}px;height:${5 + i * 5}px"></i></button>`).joinHtml("")}`;

/** The whole pad: head, page, the bar for what's chosen, and the tool panels. */
export function padMarkup({ bg, done, to }) {
  return html`
    <div class="editor-head">
      <button class="link" data-dp="cancel">Cancel</button>
      <b>Draw${to ? " for " : ""}<span class="dp-to"></span></b>
      <button class="link strong" data-dp="send">${done}</button>
    </div>
    <div class="editor-stage"><canvas></canvas></div>
    <div class="dp-bar">
      <span class="dp-sel">
        <button class="dp-mini" data-dp="smaller" aria-label="Smaller">−</button>
        <button class="dp-mini" data-dp="bigger" aria-label="Bigger">+</button>
        <button class="dp-mini" data-dp="turn" aria-label="Turn">↻</button>
        <button class="dp-mini" data-dp="remove" aria-label="Remove">${icon("trash", "🗑️")}</button>
      </span>
      <span class="dp-gap"></span>
      <button class="dp-mini wide" data-dp="undo">↶ Undo</button>
      <button class="dp-mini wide" data-dp="clear">Clear</button>
    </div>
    <div class="draw-tools">
      <div class="dp-tabs">${TABS.map(([id, label, i]) => html`<button
          class="dp-tab" data-dp-tab="${id}">${ic(i)}<span>${label}</span></button>`).joinHtml("")}</div>
      <div class="dp-panel" data-panel="brush">
        <div class="dp-grid">${BRUSHES.map((x) => html`<button
            class="dp-pick" data-dp-brush="${x.id}">${ic(x.ic)}<span>${x.label}</span></button>`).joinHtml("")}</div>
        ${colours()}
        <div class="dp-row">${sizes()}</div>
      </div>
      <div class="dp-panel" data-panel="sticker"><div class="dp-stickers">${STICKERS.map((e) => html`<button
          data-dp-sticker="${e}">${emojiArt(e)}</button>`).joinHtml("")}</div></div>
      <div class="dp-panel" data-panel="shape">
        <div class="dp-row">${SHAPES.map((h) => html`<button
            class="dp-shape" data-dp-shape="${h}" aria-label="${h}"><canvas
            width="64" height="64"></canvas></button>`).joinHtml("")}</div>
        ${colours()}
        <div class="dp-row"><button class="ed-chip" data-dp-fill="1">Filled</button><button
            class="ed-chip" data-dp-fill="0">Outline</button><span
            class="dp-gap"></span>${sizes()}</div>
      </div>
      <div class="dp-panel" data-panel="text">
        <div class="dp-row"><input class="dp-text" maxlength="${TEXT_MAX}"
            placeholder="Write something sweet…" enterkeyhint="done"><button
            class="btn small primary" data-dp="add-text">Add</button></div>
        ${colours()}
      </div>
      <div class="dp-panel" data-panel="paper">
        <div class="dp-grid four">${DRAW_PAPERS.map((p) => html`<button
            class="dp-pick" data-dp-bg="${p.id}"><i class="dp-swatch"
            style="background:${p.color}"></i><span>${p.label}</span></button>`).joinHtml("")}
          <label class="dp-pick dp-custom" aria-label="Pick any background colour"><i
              class="dp-swatch dp-swatch-pick"></i><span>Custom</span><input
              type="color" data-dp-picker value="${HEX.test(bg) ? bg : "#cde7ff"}"></label>
        </div>
      </div>
    </div>`;
}

/** The shape buttons, drawn in the colour and fill that's picked. */
function shapeThumbs(p) {
  p.root.querySelectorAll("[data-dp-shape] canvas").forEach((c) => {
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 64, 64);
    itemPaint(ctx, { k: "sh", h: c.parentNode.dataset.dpShape, f: p.filled ? 1 : 0, c: p.color, w: 40, z: 44, p: [32, 32, 0] }, 1);
  });
}

/** Lights up what's picked, shows the open panel, and turns buttons on or off. */
export function syncTools(p) {
  const { root, d } = p;
  const all = (sel, fn) => root.querySelectorAll(sel).forEach(fn);
  all("[data-dp-tab]", (b) => b.classList.toggle("on", b.dataset.dpTab === p.tab));
  all("[data-panel]", (el) => { el.hidden = el.dataset.panel !== p.tab; });
  all("[data-dp-brush]", (b) => b.classList.toggle("on", b.dataset.dpBrush === p.brush));
  all("[data-dp-color]", (b) => b.classList.toggle("on", b.dataset.dpColor === p.color));
  const inkCustom = !DRAW_COLORS.includes(p.color);
  all(".dp-ink-custom", (inkBtn) => {
    inkBtn.classList.toggle("on", inkCustom);
    inkBtn.classList.toggle("picked", inkCustom);
    inkBtn.style.background = inkCustom ? p.color : "";
  });
  all("[data-dp-pen]", (b) => b.classList.toggle("on", +b.dataset.dpPen === p.pen));
  all("[data-dp-fill]", (b) => b.classList.toggle("on", !!+b.dataset.dpFill === p.filled));
  all("[data-dp-bg]", (b) => b.classList.toggle("on", b.dataset.dpBg === d.bg));
  const custom = HEX.test(d.bg);
  root.querySelector(".dp-custom").classList.toggle("on", custom);
  root.querySelector(".dp-swatch-pick").style.background = custom ? d.bg : p.picker.value;
  root.querySelector(".dp-sel").hidden = !p.sel;
  root.querySelector("[data-dp=add-text]").textContent = p.sel?.k === "tx" ? "New" : "Add";
  for (const id of ["send", "undo", "clear"]) root.querySelector(`[data-dp=${id}]`).disabled = !d.s.length;
  shapeThumbs(p);
}
