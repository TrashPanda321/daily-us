// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — the drawing pad's page: painting it, drawing with a finger, and moving, pinching and
// turning stickers, shapes and words. Also notes which way up the phone is held.
// The pad itself is draw-pad.js; `p` is its state (see there).
import { ASPECT, MAX_POINTS, clamp, fitCanvas, itemBox, itemSize, paintDrawing } from "./draw.js";

/** Paints the drawing, with a dashed box round the one being moved. */
export function paint(p) {
  const { canvas, d } = p;
  paintDrawing(canvas, d);
  if (!p.sel || !d.s.includes(p.sel)) { p.sel = null; return; }
  const sel = p.sel, ctx = canvas.getContext("2d"), scale = canvas.width / 1000;
  const [hw, hh] = itemBox(ctx, sel, scale), w = (hw + 8) * scale, h = (hh + 8) * scale;
  ctx.save();
  ctx.translate(sel.p[0] * scale, sel.p[1] * scale);
  ctx.rotate(((+sel.r || 0) * Math.PI) / 180);
  ctx.setLineDash([6 * scale, 5 * scale]);
  ctx.lineWidth = 2.5 * scale;
  ctx.strokeStyle = "rgba(255,255,255,.9)";
  ctx.strokeRect(-w, -h, w * 2, h * 2);
  ctx.lineDashOffset = 6 * scale;
  ctx.strokeStyle = "rgba(226,61,105,.9)";
  ctx.strokeRect(-w, -h, w * 2, h * 2);
  ctx.restore();
}

/** Fits the page to the space it has, then paints it. */
export function layout(p) {
  const cs = getComputedStyle(p.stage);
  fitCanvas(p.canvas, p.stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
    p.stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
  paint(p);
}

/** A note that fades, inside the pad. */
export function toastIn(root, text) {
  const t = document.createElement("div");
  t.className = "dp-toast";
  t.textContent = text;
  root.appendChild(t);
  setTimeout(() => t.remove(), 2500);
}

// ---------- which way up the phone is held ----------
// The app stays upright on the screen, so a drawing made with the phone held upside down
// would arrive upside down. Where the phone says which way up it is without asking
// (Android; an iPhone needs permission, which we don't ask for, so it sends nothing),
// note which way it's held, count that for every point drawn, and turn it round on send.
export const screenAngle = () => (screen.orientation?.angle ?? window.orientation ?? 0);

export function watchTilt() {
  const held = { way: 0, up: 0, down: 0 }; // way: 1 upright, -1 upside down, 0 can't tell
  const flip = () => (Math.abs(screenAngle()) === 180 ? -1 : 1); // the screen itself turned round
  const onTilt = (e) => {
    if (e.beta == null || Math.abs(e.gamma || 0) > 50) return; // sideways tells us nothing
    held.way = (e.beta > 25 && e.beta < 155 ? 1 : e.beta < -25 && e.beta > -155 ? -1 : 0) * flip();
  };
  const onMotion = (e) => { // a second sensor, for phones that only report movement
    const g = e.accelerationIncludingGravity;
    if (!g || g.y == null || Math.abs(g.x || 0) > 6) return;
    if (Math.abs(g.y) > 4) held.way = (g.y > 0 ? 1 : -1) * flip();
  };
  window.addEventListener("deviceorientation", onTilt);
  window.addEventListener("devicemotion", onMotion);
  return {
    held,
    vote() { if (held.way > 0) held.up++; else if (held.way < 0) held.down++; },
    stop() {
      window.removeEventListener("deviceorientation", onTilt);
      window.removeEventListener("devicemotion", onMotion);
    },
  };
}

// ---------- points ----------
/** True once the drawing can't take any more (and says so, once). */
export function full(p) {
  if (p.total < MAX_POINTS) return false;
  if (!p.warned) { p.warned = true; toastIn(p.root, "That's as much as fits in one drawing 💕"); }
  return true;
}

/** Counts a point drawn now; returns the time since the last one, for playback. */
export function tick(p) {
  const now = performance.now(), gap = Math.min(Math.round(now - p.last), 5000);
  p.last = now;
  p.total++;
  p.tilt.vote();
  return gap;
}

/** Where a finger is on the page, 0–1000 across. */
function pos(p, e) {
  const r = p.canvas.getBoundingClientRect();
  const x = Math.round(((e.clientX - r.left) / r.width) * 1000);
  const y = Math.round(((e.clientY - r.top) / r.width) * 1000);
  return [Math.max(0, Math.min(1000, x)), Math.max(0, Math.min(Math.round(1000 * ASPECT), y))];
}

/** Adds a point to the stroke being drawn (skipping ones too close together, unless forced). */
function addPoint(p, e, force) {
  if (full(p)) return;
  const [x, y] = pos(p, e);
  if (!force && Math.hypot(x - p.lastX, y - p.lastY) < 3) return;
  p.cur.p.push(x, y, tick(p));
  p.lastX = x;
  p.lastY = y;
}

/** The sticker, shape or words under a finger (the top one). */
function hit(p, x, y) {
  const ctx = p.canvas.getContext("2d"), scale = p.canvas.width / 1000;
  return p.d.s.filter((st) => st.k).reverse().find((st) => {
    const [hw, hh] = itemBox(ctx, st, scale), a = (-(+st.r || 0) * Math.PI) / 180;
    const dx = x - st.p[0], dy = y - st.p[1];
    const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    return Math.abs(lx) <= hw + 16 && Math.abs(ly) <= hh + 16;
  });
}

// ---------- fingers ----------
/** Draws with one finger on the Brush and Paper tabs; elsewhere drags, pinches and turns what's chosen. */
export function watchFingers(p, { select, syncTools }) {
  const { canvas } = p;
  const touches = new Map(); // pointerId -> [x, y], while moving something
  let grab = null; // { x, y, px, py } for a drag; { dist, ang, z, r } for a pinch
  const pinchOf = () => {
    const [a, b] = [...touches.values()];
    return { dist: Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  };
  const dragFrom = (x, y) => ({ x, y, px: p.sel.p[0], py: p.sel.p[1] });

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (p.tab !== "brush" && p.tab !== "paper") {
      const [x, y] = pos(p, e);
      if (!touches.size) { const st = hit(p, x, y); if (st !== p.sel) select(st || null); }
      if (!p.sel) return;
      canvas.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, [x, y]);
      if (touches.size === 1) grab = dragFrom(x, y);
      else if (touches.size === 2) grab = { ...pinchOf(), z: itemSize(p.sel), r: +p.sel.r || 0 };
      return;
    }
    if (p.sel) select(null);
    if (p.cur || full(p)) return;
    canvas.setPointerCapture(e.pointerId);
    p.cur = { c: p.color, w: p.pen, p: [], id: e.pointerId };
    if (p.brush !== "pen") p.cur.b = p.brush;
    p.d.s.push(p.cur);
    addPoint(p, e, true);
    paint(p);
    syncTools(p);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (touches.has(e.pointerId)) {
      touches.set(e.pointerId, pos(p, e));
      const sel = p.sel;
      if (!sel || !grab) return;
      if (touches.size === 1 && "px" in grab) {
        const [x, y] = touches.get(e.pointerId);
        sel.p[0] = Math.max(0, Math.min(1000, Math.round(grab.px + x - grab.x)));
        sel.p[1] = Math.max(0, Math.min(Math.round(1000 * ASPECT), Math.round(grab.py + y - grab.y)));
      } else if (touches.size >= 2 && "dist" in grab) {
        const now = pinchOf();
        sel.z = Math.round(clamp(grab.z * (now.dist / grab.dist), 20, 800, 150));
        sel.r = Math.round(grab.r + ((now.ang - grab.ang) * 180) / Math.PI) % 360;
      }
      paint(p);
      return;
    }
    if (!p.cur || e.pointerId !== p.cur.id) return;
    for (const ev of e.getCoalescedEvents?.() || [e]) addPoint(p, ev, false);
    paint(p);
  });

  const end = (e) => {
    if (touches.delete(e.pointerId)) {
      // one finger left after a pinch: carry on dragging from here
      if (touches.size === 1 && p.sel) { const [[x, y]] = [...touches.values()]; grab = dragFrom(x, y); }
      else if (!touches.size) grab = null;
      return;
    }
    if (!p.cur || e.pointerId !== p.cur.id) return;
    addPoint(p, e, false);
    delete p.cur.id;
    p.cur = null;
    paint(p);
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
}
