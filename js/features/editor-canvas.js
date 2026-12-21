// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — the photo decorator's canvas: fitting it, drawing the photo with the chosen one's box
// and handles, and moving, pinching and turning with fingers.
// The decorator itself is editor.js; `e` is its state (see there).
import { frameBox } from "./frames.js";
import { emojiImage } from "./look.js";
import { SANS, drawScene, measure } from "./edit-render.js";

/** Fits the canvas to the space it has (and the frame), then draws. */
export function layout(e) {
  e.f = frameBox(e.edit.frame, e.img.width, e.img.height);
  const { stage, canvas, f } = e;
  const cs = getComputedStyle(stage);
  const aw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const ah = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const fit = Math.min(aw / f.W, ah / f.H);
  const cw = Math.max(1, Math.floor(f.W * fit)), ch = Math.max(1, Math.floor(f.H * fit));
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.style.width = cw + "px";
  canvas.style.height = ch + "px";
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  e.k = canvas.width / f.W; // canvas px per output px
  draw(e);
}

/** Draws on the next frame (several changes in one frame draw once). */
export function draw(e) {
  if (e.raf) return;
  e.raf = requestAnimationFrame(() => {
    e.raf = 0;
    const { ctx, canvas } = e;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(e.k, 0, 0, e.k, 0, 0);
    drawScene(ctx, e.img, e.edit);
    if (e.selected >= 0) drawSelection(e, e.edit.layers[e.selected]);
  });
}

const handleR = (e) => (18 * (e.canvas.width / e.canvas.clientWidth)) / e.k; // 18 css px in output units

/** The chosen one's size and where its two handles are (✕ top left, ↻ bottom right). */
function corners(e, layer) {
  const { w, h } = measure(e.ctx, layer, e.f.W);
  const pad = handleR(e) * 0.4;
  const cx = layer.x * e.f.W, cy = layer.y * e.f.H, c = Math.cos(layer.r), s = Math.sin(layer.r);
  const at = (lx, ly) => ({ x: cx + lx * c - ly * s, y: cy + lx * s + ly * c });
  return { w, h, pad, cx, cy, del: at(-w / 2 - pad, -h / 2 - pad), rot: at(w / 2 + pad, h / 2 + pad) };
}

function drawSelection(e, layer) {
  const { ctx, f } = e;
  const { w, h, pad, del, rot } = corners(e, layer);
  const u = 1 / (e.k / (window.devicePixelRatio || 1)); // 1 css px
  ctx.save();
  ctx.translate(layer.x * f.W, layer.y * f.H);
  ctx.rotate(layer.r);
  ctx.setLineDash([6 * u, 5 * u]);
  ctx.lineWidth = 2 * u;
  ctx.strokeStyle = "#fff";
  ctx.shadowColor = "rgba(0,0,0,.5)";
  ctx.shadowBlur = 4 * u;
  ctx.strokeRect(-w / 2 - pad, -h / 2 - pad, w + 2 * pad, h + 2 * pad);
  ctx.restore();
  const R = handleR(e);
  for (const [p, color, glyph] of [[del, "#e5484d", "✕"], [rot, "#f4577e", "↻"]]) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, R, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2 * u;
    ctx.setLineDash([]);
    ctx.strokeStyle = "#fff";
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `700 ${R * 1.1}px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const art = emojiImage(glyph); // the Look's picture of it, when there is one
    if (art) ctx.drawImage(art.img, art.sx, art.sy, art.sw, art.sh, p.x - R * 0.8, p.y - R * 0.8, R * 1.6, R * 1.6);
    else ctx.fillText(glyph, p.x, p.y + R * 0.05);
  }
}

/** What's under a finger: the chosen one's ✕ or ↻, a layer (top first), or nothing. */
function hit(e, p) {
  const { edit, f } = e;
  if (e.selected >= 0) {
    const c = corners(e, edit.layers[e.selected]), R = handleR(e) * 1.3;
    if (Math.hypot(p.x - c.del.x, p.y - c.del.y) <= R) return { type: "delete" };
    if (Math.hypot(p.x - c.rot.x, p.y - c.rot.y) <= R) return { type: "rotate" };
  }
  for (let i = edit.layers.length - 1; i >= 0; i--) {
    const L = edit.layers[i], { w, h } = measure(e.ctx, L, f.W);
    const dx = p.x - L.x * f.W, dy = p.y - L.y * f.H;
    const lx = dx * Math.cos(-L.r) - dy * Math.sin(-L.r), ly = dx * Math.sin(-L.r) + dy * Math.cos(-L.r);
    const slack = handleR(e) * 0.5;
    if (Math.abs(lx) <= w / 2 + slack && Math.abs(ly) <= h / 2 + slack) return { type: "layer", index: i };
  }
  return null;
}

const clampS = (L, s) => Math.min(L.kind === "emoji" ? 0.9 : 0.3, Math.max(0.025, s));
// turning snaps to straight when it's close
const snap = (r) => {
  const n = Math.round(r / (Math.PI / 2)) * (Math.PI / 2);
  return Math.abs(r - n) < 0.06 ? n : r;
};
const keepIn = (v) => Math.min(1, Math.max(0, v));

/** Tap to choose, drag to move, ✕ to remove, ↻ or two fingers to resize and turn. */
export function watchGestures(e, { syncPanel }) {
  const { canvas, edit } = e;
  const pointers = new Map();
  let gesture = null;
  const toOut = (ev) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) / r.width) * e.f.W, y: ((ev.clientY - r.top) / r.height) * e.f.H };
  };
  const dragFrom = (p, L) => ({ type: "drag", ox: p.x - L.x * e.f.W, oy: p.y - L.y * e.f.H });
  const startPinch = () => {
    const L = edit.layers[e.selected];
    const [a, b] = [...pointers.values()];
    gesture = {
      type: "pinch", s0: L.s, r0: L.r, x0: L.x, y0: L.y,
      d0: Math.hypot(b.x - a.x, b.y - a.y) || 1, a0: Math.atan2(b.y - a.y, b.x - a.x),
      m0: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  };

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const p = toOut(ev);
    pointers.set(ev.pointerId, p);
    if (pointers.size === 2 && e.selected >= 0) { startPinch(); return; }
    if (pointers.size > 1) return;
    const h = hit(e, p);
    if (!h) { e.selected = -1; gesture = null; syncPanel(e); draw(e); return; }
    if (h.type === "delete") {
      edit.layers.splice(e.selected, 1);
      e.selected = -1;
      gesture = null;
      syncPanel(e);
      draw(e);
      return;
    }
    if (h.type === "rotate") {
      const L = edit.layers[e.selected], cx = L.x * e.f.W, cy = L.y * e.f.H;
      gesture = { type: "rotate", s0: L.s, r0: L.r, d0: Math.hypot(p.x - cx, p.y - cy) || 1, a0: Math.atan2(p.y - cy, p.x - cx) };
      return;
    }
    // bring the tapped one to the front and drag it
    const [L] = edit.layers.splice(h.index, 1);
    edit.layers.push(L);
    const changed = e.selected !== edit.layers.length - 1 || !e.tapSelected;
    e.selected = edit.layers.length - 1;
    e.tapSelected = true;
    gesture = dragFrom(p, L);
    if (changed) syncPanel(e);
    draw(e);
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (!pointers.has(ev.pointerId)) return;
    const p = toOut(ev);
    pointers.set(ev.pointerId, p);
    if (!gesture || e.selected < 0) return;
    const L = edit.layers[e.selected], { f } = e;
    if (gesture.type === "drag") {
      L.x = keepIn((p.x - gesture.ox) / f.W);
      L.y = keepIn((p.y - gesture.oy) / f.H);
    } else if (gesture.type === "rotate") {
      const cx = L.x * f.W, cy = L.y * f.H;
      L.s = clampS(L, gesture.s0 * (Math.hypot(p.x - cx, p.y - cy) / gesture.d0));
      L.r = snap(gesture.r0 + Math.atan2(p.y - cy, p.x - cx) - gesture.a0);
    } else if (gesture.type === "pinch" && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      L.s = clampS(L, gesture.s0 * (d / gesture.d0));
      L.r = snap(gesture.r0 + ang - gesture.a0);
      L.x = keepIn(gesture.x0 + (m.x - gesture.m0.x) / f.W);
      L.y = keepIn(gesture.y0 + (m.y - gesture.m0.y) / f.H);
    }
    draw(e);
  });

  const end = (ev) => {
    pointers.delete(ev.pointerId);
    // one finger left after a pinch: carry on dragging from here
    if (pointers.size === 1 && gesture?.type === "pinch" && e.selected >= 0) gesture = dragFrom([...pointers.values()][0], edit.layers[e.selected]);
    else if (!pointers.size) gesture = null;
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
}
