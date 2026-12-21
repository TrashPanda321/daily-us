// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — the drawing pad: pens, brushes, stickers, shapes and words, drawn as a love note.
// The drawing format and painting it are in draw.js; the tool panels in draw-pad-tools.js;
// drawing with a finger, dragging and pinching in draw-pad-canvas.js.
// Every part shares one state object, `p` (made in openDrawPad).
import { ASPECT, DRAW_COLORS, HEX, PENS, TEXT_FONT, TEXT_MAX, clamp, itemSize, keepPaper, lastPaper, turnAround } from "./draw.js";
import { padMarkup, syncTools } from "./draw-pad-tools.js";
import { full, layout, paint, screenAngle, tick, toastIn, watchFingers, watchTilt } from "./draw-pad-canvas.js";

/**
 * Full-screen drawing pad. Resolves with the drawing, or null if cancelled.
 */
export function openDrawPad({ to = "", done = "Send" } = {}) {
  return new Promise((resolve) => {
    const d = { v: 2, bg: lastPaper(), s: [] };
    const root = document.createElement("div");
    root.className = "editor draw-pad";
    root.innerHTML = padMarkup({ bg: d.bg, done, to });
    root.querySelector(".dp-to").textContent = to;
    document.body.appendChild(root);
    document.body.classList.add("no-scroll");
    const p = {
      d, root, resolve,
      stage: root.querySelector(".editor-stage"),
      canvas: root.querySelector("canvas"),
      textBox: root.querySelector(".dp-text"),
      picker: root.querySelector("[data-dp-picker]"),
      color: DRAW_COLORS[1], pen: PENS[1], brush: "pen", tab: "brush", filled: true, // what's picked
      sel: null,      // the sticker, shape or words being moved
      cur: null,      // the stroke being drawn
      hinted: false,  // the "drag to move" tip has shown
      total: 0, warned: false, last: 0, lastX: 0, lastY: 0, // points so far, for the size limit and playback
      tilt: watchTilt(),
      resized: new ResizeObserver(() => layout(p)), // keeps the page fitted (a tool panel, the bar, the phone turned)
    };
    watchPickers(p);
    watchWords(p);
    watchFingers(p, { select: (st) => select(p, st), syncTools });
    root.addEventListener("click", (e) => onTap(p, e));
    syncTools(p);
    layout(p);
    document.fonts?.load(`40px ${TEXT_FONT}`).then(() => paint(p)).catch(() => {}); // the font didn't load: it was drawn with the fallback
    p.resized.observe(p.stage);
  });
}

function close(p, result) {
  p.resized.disconnect();
  p.tilt.stop();
  const { up, down } = p.tilt.held;
  if (result) {
    if (down >= 10 && down > up * 3) result = turnAround(result);
    result.held = { up, down, angle: screenAngle() }; // how the phone was held
  }
  p.root.remove();
  if (!document.querySelector(".editor")) document.body.classList.remove("no-scroll");
  p.resolve(result);
}

// ---------- choosing and placing ----------
function select(p, st) {
  p.sel = st;
  if (st?.k === "tx") p.textBox.value = st.t;
  paint(p);
  syncTools(p);
}

/** Stickers, shapes and words go in the middle, then get dragged, pinched and turned. */
function place(p, item) {
  if (full(p)) return;
  item.p = [500, Math.round(500 * ASPECT), tick(p)];
  p.d.s.push(item);
  select(p, item);
  if (!p.hinted) { p.hinted = true; toastIn(p.root, "Drag to move · pinch to resize or turn"); }
}

/** A colour picked while something is chosen changes that one too (not stickers). */
function recolour(p) {
  if (p.sel && p.sel.k !== "st") { p.sel.c = p.color; paint(p); }
}

// ---------- the colour pickers and the words box ----------
function watchPickers(p) {
  const pickBg = () => {
    if (!HEX.test(p.picker.value)) return;
    p.d.bg = p.picker.value.toLowerCase();
    keepPaper(p.d.bg);
    paint(p);
    syncTools(p);
  };
  p.picker.addEventListener("input", pickBg);
  p.picker.addEventListener("change", pickBg);
  p.root.querySelectorAll("[data-dp-ink]").forEach((ink) => {
    const pickInk = () => { if (HEX.test(ink.value)) { p.color = ink.value.toLowerCase(); recolour(p); syncTools(p); } };
    ink.addEventListener("input", pickInk);
    ink.addEventListener("change", pickInk);
    // tapping it again after choosing re-selects that colour (the picker opens too)
    ink.addEventListener("click", () => { if (HEX.test(ink.value) && ink.parentNode.classList.contains("picked")) pickInk(); });
  });
}

/** Typing changes the chosen words as you go; emptying them takes them away. */
function watchWords(p) {
  p.textBox.addEventListener("input", () => {
    if (p.sel?.k !== "tx") return;
    p.sel.t = p.textBox.value.slice(0, TEXT_MAX);
    if (!p.sel.t.trim()) { p.d.s.splice(p.d.s.indexOf(p.sel), 1); p.sel = null; }
    paint(p);
    syncTools(p);
  });
  p.textBox.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); p.textBox.blur(); } });
}

// ---------- the buttons ----------
const resize = (p, k) => { p.sel.z = Math.round(clamp(itemSize(p.sel) * k, 20, 800, 150)); paint(p); };

/** data-dp="…" buttons. Each returns true when it has done everything itself (no tool refresh after). */
const ACTIONS = {
  "add-text": (p) => {
    const t = p.textBox.value.trim().slice(0, TEXT_MAX);
    if (p.sel?.k === "tx" || !t) { select(p, null); p.textBox.value = ""; p.textBox.focus(); return true; } // "New": start fresh words
    place(p, { k: "tx", t, c: p.color, z: 90, r: 0 });
    return true;
  },
  smaller: (p) => { if (p.sel) resize(p, 1 / 1.2); },
  bigger: (p) => { if (p.sel) resize(p, 1.2); },
  turn: (p) => { if (p.sel) { p.sel.r = ((+p.sel.r || 0) + 15) % 360; paint(p); } },
  remove: (p) => {
    if (!p.sel) return;
    p.d.s.splice(p.d.s.indexOf(p.sel), 1);
    p.total--;
    if (p.sel.k === "tx") p.textBox.value = "";
    p.sel = null;
    paint(p);
  },
  undo: (p) => {
    const st = p.d.s.pop();
    p.total -= st ? st.p.length / 3 : 0;
    p.warned = false;
    if (st === p.sel) { p.sel = null; p.textBox.value = ""; }
    paint(p);
  },
  clear: (p) => {
    if (p.d.s.length && !confirm("Clear the whole drawing?")) return true;
    p.d.s = []; p.total = 0; p.warned = false; p.sel = null; p.textBox.value = "";
    paint(p);
  },
  cancel: (p) => {
    if (p.d.s.length && !confirm("Throw away this drawing?")) return true;
    close(p, null);
    return true;
  },
  send: (p) => { if (p.d.s.length) { p.sel = null; close(p, p.d); } return true; },
};

function onTap(p, e) {
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  const ds = b.dataset;
  if (ds.dpTab) { p.tab = ds.dpTab; if (p.tab === "brush" || p.tab === "paper") p.sel = null; paint(p); }
  else if (ds.dpBrush) p.brush = ds.dpBrush;
  else if (ds.dpColor) { p.color = ds.dpColor; recolour(p); }
  else if (ds.dpPen) { p.pen = +ds.dpPen; if (p.sel?.k === "sh") { p.sel.w = p.pen; paint(p); } }
  else if (ds.dpFill) { p.filled = !!+ds.dpFill; if (p.sel?.k === "sh") { p.sel.f = p.filled ? 1 : 0; paint(p); } }
  else if (ds.dpBg) { p.d.bg = ds.dpBg; keepPaper(p.d.bg); paint(p); }
  else if (ds.dpSticker) { place(p, { k: "st", e: ds.dpSticker, z: 160, r: 0 }); return; }
  else if (ds.dpShape) { place(p, { k: "sh", h: ds.dpShape, f: p.filled ? 1 : 0, c: p.color, w: p.pen, z: 200, r: 0 }); return; }
  else if (ACTIONS[ds.dp]?.(p)) return;
  syncTools(p);
}
