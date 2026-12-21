// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — the drawing pad: pens, brushes, stickers, shapes and words, drawn as a love note.
// The drawing format and painting it are in draw.js; the tool panels in draw-pad-tools.js;
// drawing with a finger, dragging and pinching in draw-pad-canvas.js.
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

    // Everything the pad's parts share.
    const p = {
      d, root,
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
    };
    const tools = () => syncTools(p);
    const select = (st) => {
      p.sel = st;
      if (st?.k === "tx") p.textBox.value = st.t;
      paint(p);
      tools();
    };
    // a colour picked while something is chosen changes that one too
    const recolour = () => { if (p.sel && p.sel.k !== "st") { p.sel.c = p.color; paint(p); } };
    // stickers, shapes and words go in the middle, then get dragged, pinched and turned
    const place = (item) => {
      if (full(p)) return;
      item.p = [500, Math.round(500 * ASPECT), tick(p)];
      d.s.push(item);
      select(item);
      if (!p.hinted) { p.hinted = true; toastIn(root, "Drag to move · pinch to resize or turn"); }
    };
    const removeSel = () => {
      d.s.splice(d.s.indexOf(p.sel), 1);
      if (p.sel.k === "tx") p.textBox.value = "";
      p.sel = null;
    };

    // the colour pickers
    const pickBg = () => {
      if (!HEX.test(p.picker.value)) return;
      d.bg = p.picker.value.toLowerCase();
      keepPaper(d.bg);
      paint(p);
      tools();
    };
    p.picker.addEventListener("input", pickBg);
    p.picker.addEventListener("change", pickBg);
    root.querySelectorAll("[data-dp-ink]").forEach((ink) => {
      const pickInk = () => { if (HEX.test(ink.value)) { p.color = ink.value.toLowerCase(); recolour(); tools(); } };
      ink.addEventListener("input", pickInk);
      ink.addEventListener("change", pickInk);
      // tapping it again after choosing re-selects that colour (the picker opens too)
      ink.addEventListener("click", () => { if (HEX.test(ink.value) && ink.parentNode.classList.contains("picked")) pickInk(); });
    });

    // typing changes the chosen words as you go; emptying them takes them away
    p.textBox.addEventListener("input", () => {
      if (p.sel?.k !== "tx") return;
      p.sel.t = p.textBox.value.slice(0, TEXT_MAX);
      if (!p.sel.t.trim()) { d.s.splice(d.s.indexOf(p.sel), 1); p.sel = null; }
      paint(p);
      tools();
    });
    p.textBox.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); p.textBox.blur(); } });

    tools();
    layout(p);
    document.fonts?.load(`40px ${TEXT_FONT}`).then(() => paint(p)).catch(() => {}); // the font didn't load: it was drawn with the fallback
    // keep the page fitted when the space changes (a tool panel, the bar, the phone turned)
    const ro = new ResizeObserver(() => layout(p));
    ro.observe(p.stage);
    watchFingers(p, { select, syncTools });

    function close(result) {
      ro.disconnect();
      p.tilt.stop();
      const { up, down } = p.tilt.held;
      if (result) {
        if (down >= 10 && down > up * 3) result = turnAround(result);
        result.held = { up, down, angle: screenAngle() }; // how the phone was held
      }
      root.remove();
      if (!document.querySelector(".editor")) document.body.classList.remove("no-scroll");
      resolve(result);
    }

    // The buttons. Each returns true when it has done everything itself (no tool refresh after).
    const resize = (k) => { p.sel.z = Math.round(clamp(itemSize(p.sel) * k, 20, 800, 150)); paint(p); };
    const ACTIONS = {
      "add-text": () => {
        const t = p.textBox.value.trim().slice(0, TEXT_MAX);
        if (p.sel?.k === "tx" || !t) { select(null); p.textBox.value = ""; p.textBox.focus(); return true; } // "New": start fresh words
        place({ k: "tx", t, c: p.color, z: 90, r: 0 });
        return true;
      },
      smaller: () => { if (p.sel) resize(1 / 1.2); },
      bigger: () => { if (p.sel) resize(1.2); },
      turn: () => { if (p.sel) { p.sel.r = ((+p.sel.r || 0) + 15) % 360; paint(p); } },
      remove: () => { if (p.sel) { removeSel(); p.total--; paint(p); } },
      undo: () => {
        const st = d.s.pop();
        p.total -= st ? st.p.length / 3 : 0;
        p.warned = false;
        if (st === p.sel) { p.sel = null; p.textBox.value = ""; }
        paint(p);
      },
      clear: () => {
        if (d.s.length && !confirm("Clear the whole drawing?")) return true;
        d.s = []; p.total = 0; p.warned = false; p.sel = null; p.textBox.value = "";
        paint(p);
      },
      cancel: () => {
        if (d.s.length && !confirm("Throw away this drawing?")) return true;
        close(null);
        return true;
      },
      send: () => { if (d.s.length) { p.sel = null; close(d); } return true; },
    };

    root.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      const ds = b.dataset;
      if (ds.dpTab) { p.tab = ds.dpTab; if (p.tab === "brush" || p.tab === "paper") p.sel = null; paint(p); }
      else if (ds.dpBrush) p.brush = ds.dpBrush;
      else if (ds.dpColor) { p.color = ds.dpColor; recolour(); }
      else if (ds.dpPen) { p.pen = +ds.dpPen; if (p.sel?.k === "sh") { p.sel.w = p.pen; paint(p); } }
      else if (ds.dpFill) { p.filled = !!+ds.dpFill; if (p.sel?.k === "sh") { p.sel.f = p.filled ? 1 : 0; paint(p); } }
      else if (ds.dpBg) { d.bg = ds.dpBg; keepPaper(d.bg); paint(p); }
      else if (ds.dpSticker) { place({ k: "st", e: ds.dpSticker, z: 160, r: 0 }); return; }
      else if (ds.dpShape) { place({ k: "sh", h: ds.dpShape, f: p.filled ? 1 : 0, c: p.color, w: p.pen, z: 200, r: 0 }); return; }
      else if (ACTIONS[ds.dp]?.()) return;
      tools();
    });
  });
}
