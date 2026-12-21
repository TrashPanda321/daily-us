// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — photo decorator: banners, stickers, frames, filters and animations.
// Everything is drawn on a canvas (edit-render.js), so the preview is exactly what gets shared.
// The canvas and fingers are in editor-canvas.js; the panel under the photo in editor-panel.js.
// Every part shares one state object, `e` (made in openEditor).
import { FRAMES, frameBox } from "./frames.js";
import { overlayEffect } from "./effects.js";
import { emojiArtReady } from "./look.js";
import { html } from "./html.js";
import { STICKERS, emojiOf, renderEdit } from "./edit-render.js";
import { draw, layout, watchGestures } from "./editor-canvas.js";
import { syncPanel } from "./editor-panel.js";

const MARKUP = html`
  <div class="editor-head">
    <button class="link" data-ed="cancel">Cancel</button>
    <b>Decorate</b>
    <button class="link strong" data-ed="done">Done</button>
  </div>
  <div class="editor-stage"><canvas></canvas></div>
  <div class="editor-hint">Tap to add · drag to move · pinch or use ↻ to resize & turn</div>
  <div class="editor-tabs segmented">
    <button data-ed-tab="banners">Banners</button>
    <button data-ed-tab="stickers">Stickers</button>
    <button data-ed-tab="holidays">Holidays</button>
    <button data-ed-tab="frame">Frames</button>
    <button data-ed-tab="filters">Filters</button>
  </div>
  <div class="editor-panel"></div>`;

/**
 * Opens the full-screen decorator.
 * @returns Promise<{blob, edit} | null>  null when cancelled
 */
export function openEditor(source, { edit: initial, phrases = [] } = {}) {
  return new Promise(async (resolve) => {
    await emojiArtReady(["✕", "↻", ...STICKERS, ...emojiOf(initial), ...FRAMES.flatMap((f) => f.emoji || [])]); // so frames show their pictures straight away
    const img = await createImageBitmap(source);
    const edit = initial ? structuredClone(initial) : { frame: "none", layers: [] };
    const root = document.createElement("div");
    root.className = "editor";
    root.innerHTML = MARKUP;
    document.body.appendChild(root);
    document.body.classList.add("no-scroll");
    const canvas = root.querySelector("canvas");
    const e = {
      source, img, edit, phrases, root, canvas, resolve,
      stage: root.querySelector(".editor-stage"),
      panel: root.querySelector(".editor-panel"),
      ctx: canvas.getContext("2d"),
      f: frameBox(edit.frame, img.width, img.height), // the whole picture, frame included, and where the photo sits in it
      k: 1,               // canvas px per output px
      raf: 0,             // a draw is waiting for the next frame
      selected: -1,       // the chosen layer
      tapSelected: false, // chosen by tapping it on the photo (vs. just added)
      tab: "banners",
      style: "ribbon",    // the banner style for new words
      thumbs: null,       // filter previews
      removeEffect: () => {}, // takes the animation preview off
      onResize: () => layout(e),
    };
    watchGestures(e, { syncPanel });
    root.addEventListener("input", (ev) => onType(e, ev));
    root.addEventListener("submit", (ev) => onWordsDone(e, ev));
    root.addEventListener("click", (ev) => onTap(e, ev));
    window.addEventListener("resize", e.onResize);
    syncPanel(e);
    requestAnimationFrame(() => { layout(e); showEffect(e); });
  });
}

function close(e, result) {
  e.removeEffect();
  window.removeEventListener("resize", e.onResize);
  e.root.remove();
  document.body.classList.remove("no-scroll");
  e.img.close?.();
  e.resolve(result);
}

const redraw = (e) => { syncPanel(e); draw(e); };

/** The live preview of the animation over the photo. */
function showEffect(e) {
  e.removeEffect();
  e.removeEffect = e.edit.effect ? overlayEffect(e.canvas, e.edit.effect) : () => {};
}

// ---------- adding things ----------
function add(e, layer) {
  e.edit.layers.push({ x: 0.5, y: 0.5, r: 0, ...layer });
  e.tapSelected = false;
  e.selected = e.edit.layers.length - 1;
  redraw(e);
}

/** Words go at the bottom, then the top, then the middle (on a polaroid, the first ones go in its strip). */
function addBanner(e, text, useStyle = e.style) {
  const n = e.edit.layers.filter((l) => l.kind === "text").length;
  const polaroid = e.edit.frame === "polaroid", { f, img } = e;
  add(e, {
    kind: "text", text, style: useStyle,
    s: e.style === "bold" ? 0.075 : 0.06,
    y: polaroid && n === 0 ? 1 - (f.H - f.y - img.height) / 2 / f.H : [0.82, 0.14, 0.5][n % 3],
  });
}

/** An old-camera date in the photo's bottom right corner. */
function stamp(e) {
  const d = new Date(), { f, img } = e;
  const t = `${String(d.getMonth() + 1).padStart(2, " ")} ${String(d.getDate()).padStart(2, "0")} '${String(d.getFullYear()).slice(2)}`;
  const ph = img.height / f.H, pw = img.width / f.W;
  add(e, { kind: "text", style: "stamp", text: t, s: 0.045, x: f.x / f.W + pw * 0.8, y: f.y / f.H + ph * 0.93 });
}

/** A new frame keeps every layer in the same spot on the photo; the one that's on taps off. */
function setFrame(e, id) {
  const { edit, img } = e, old = e.f;
  edit.frame = id === edit.frame ? "none" : id;
  const nf = frameBox(edit.frame, img.width, img.height);
  for (const L of edit.layers) {
    L.x = (L.x * old.W - old.x + nf.x) / nf.W;
    L.y = (L.y * old.H - old.y + nf.y) / nf.H;
    L.s = (L.s * old.W) / nf.W;
  }
  layout(e);
  syncPanel(e);
}

// ---------- the words box ----------
/** The chosen layer if it's words you can edit (not a date stamp). */
const chosenWords = (e) => { const L = e.edit.layers[e.selected]; return L?.kind === "text" && L.style !== "stamp" ? L : null; };

function onType(e, ev) {
  const L = e.edit.layers[e.selected];
  if (ev.target.name === "t" && L?.kind === "text") { L.text = ev.target.value; draw(e); }
}

/** Enter or the button: adds new words, or finishes editing the chosen ones (emptied ones go). */
function onWordsDone(e, ev) {
  ev.preventDefault();
  const input = ev.target.querySelector("input");
  const L = chosenWords(e);
  if (L) {
    if (!L.text.trim()) e.edit.layers.splice(e.selected, 1);
    e.selected = -1;
    input.blur();
    redraw(e);
    return;
  }
  const t = input.value.trim();
  if (!t) return;
  input.blur();
  addBanner(e, t);
}

// ---------- buttons ----------
async function finish(e, btn) {
  const { edit } = e;
  btn.disabled = true;
  e.selected = -1;
  try {
    const changed = edit.layers.length || edit.frame !== "none" || (edit.filter && edit.filter !== "none") || edit.effect;
    close(e, { blob: changed ? await renderEdit(e.source, edit) : e.source, edit });
  } catch (err) { btn.disabled = false; alert(err.message); }
}

function onTap(e, ev) {
  const el = ev.target.closest("button");
  if (!el) return;
  const ds = el.dataset, { edit } = e;
  if (ds.edTab) { e.tab = ds.edTab; e.selected = -1; redraw(e); }
  else if (ds.edStyle) {
    e.style = ds.edStyle;
    const L = chosenWords(e);
    if (L) L.style = e.style;
    redraw(e);
  }
  else if (ds.edPhrase) addBanner(e, ds.edPhrase, ds.edPstyle || e.style);
  else if (ds.edSticker) add(e, { kind: "emoji", text: ds.edSticker, s: 0.2, x: 0.3 + Math.random() * 0.4, y: 0.3 + Math.random() * 0.4 });
  else if (ds.edFilter) { edit.filter = ds.edFilter; redraw(e); }
  else if (ds.edEffect) {
    edit.effect = ds.edEffect === edit.effect ? null : ds.edEffect;
    if (!edit.effect) delete edit.effect;
    showEffect(e);
    syncPanel(e);
  }
  else if (ds.edFrame) setFrame(e, ds.edFrame);
  else if (ds.ed === "stamp") stamp(e);
  else if (ds.ed === "cancel") close(e, null);
  else if (ds.ed === "done") finish(e, el);
}
