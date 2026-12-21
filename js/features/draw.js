// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — drawings sent as love notes. The pen strokes are saved (not a picture),
// so the drawing can play back stroke by stroke for the person it's for.
//
// Saved as notes.drawing = { v: 2, bg, s: [ … ] }, in the order they were made:
//   a pen stroke  { c: colour, w: pen, b: brush, p: [x, y, ms, x, y, ms, …] }  (b: mark, neon, glit, erase; none = pen)
//   a sticker     { k: "st", e: emoji, z: size, r: turn°, p: [x, y, ms] }
//   a shape       { k: "sh", h: shape, f: 1 filled / 0 outline, c, w, z, r, p: [x, y, ms] }
//   words         { k: "tx", t: text, c, z, r, p: [x, y, ms] }
// x and y are 0–1000 across and down the page; ms is the time since the previous point.
// Stickers, shapes and words are one point each, centred on x, y, so they play back in turn.
import { STICKERS } from "./edit-render.js";
import { emojiArtReady, emojiImage } from "./look.js";
import { html } from "./html.js";

emojiArtReady(STICKERS); // so drawings show their stickers as art straight away

export const DRAW_COLORS = ["#1d1d1f", "#e23d69", "#ff8a3d", "#f6c443", "#3bb273", "#3b82f6", "#8b5cf6", "#ffffff"];
export const DRAW_PAPERS = [
  { id: "paper", label: "Paper", color: "#fffaf3" },
  { id: "blush", label: "Blush", color: "#ffe4ec" },
  { id: "night", label: "Night", color: "#1b1b2b" },
];
export const PENS = [6, 12, 24, 40]; // in 1000ths of the page width
export const BRUSHES = [
  { id: "pen", label: "Pen", ic: ["pencil", "✏️"] },
  { id: "mark", label: "Marker", ic: ["marker", "🖍️"] },
  { id: "neon", label: "Neon", ic: ["bulb", "💡"] },
  { id: "glit", label: "Glitter", ic: ["sparkles", "✨"] },
  { id: "erase", label: "Eraser", ic: ["eraser", "🧽"] },
];
export const SHAPES = ["heart", "star", "circle", "square", "sparkle", "flower"];
export const TEXT_MAX = 60;
export const PAPER_KEY = "daily-us-draw-paper"; // the paper you used last (kept on the account too: app/prefs.js)
export const lastPaper = () => { try { const v = localStorage.getItem(PAPER_KEY); return v && (HEX.test(v) || DRAW_PAPERS.some((p) => p.id === v))
  ? v
  : "paper"; } catch { return "paper"; } };
export const keepPaper = (v) => { try { localStorage.setItem(PAPER_KEY, v); } catch { /* private mode */ } };
export const MAX_POINTS = 12000; // keeps a drawing small enough to send quickly
export const ASPECT = 4 / 3; // height / width

export const HEX = /^#[0-9a-f]{6}$/i;
// bg is one of the papers above, or any colour picked with the colour picker ("#rrggbb")
const paperColor = (id) => (HEX.test(id) ? id : (DRAW_PAPERS.find((p) => p.id === id) || DRAW_PAPERS[0]).color);
const safeColor = (c) => (HEX.test(c) ? c : "#1d1d1f");
const safePen = (w) => (PENS.includes(w) ? w : PENS[1]);
export const clamp = (v, lo, hi, def) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : def);

/** True if this looks like a drawing we can play (partner data is checked, never trusted). */
export function isDrawing(d) {
  return !!d && typeof d === "object" && Array.isArray(d.s) && d.s.every((st) => st && Array.isArray(st.p));
}

/** The same drawing turned 180° (for one drawn with the phone held upside down). */
export function turnAround(d) {
  const h = Math.round(1000 * ASPECT);
  const rest = { ...d };
  delete rest.held; // that described the phone, not the turned drawing
  return { ...rest, s: d.s.map((st) => ({
    ...st,
    ...(st.k ? { r: ((+st.r || 0) + 180) % 360 } : {}),
    p: st.p.map((v, i) => (i % 3 === 0 ? 1000 - v : i % 3 === 1 ? h - v : v))
  })) };
}

/**
 * Was this drawn upside down? Handwriting and doodles are drawn top to bottom and left to right:
 * most pen strokes start near their own top and left, and each stroke tends to come after the
 * ones above it. Upside down, all of that is reversed. Only a clear answer counts.
 */
function looksUpsideDown(d) {
  let up = 0, down = 0;
  const starts = [];
  for (const st of d.s) {
    const p = st.p, n = p.length / 3;
    if (n < 4) continue;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) { const x = p[i * 3], y = p[i * 3 + 1];
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const sx = p[0], sy = p[1];
    if (y1 - y0 > 25) { const f = (sy - y0) / (y1 - y0); if (f < 0.3) up++; else if (f > 0.7) down++; }
    if (x1 - x0 > 25) { const f = (sx - x0) / (x1 - x0); if (f < 0.3) up++; else if (f > 0.7) down++; }
    starts.push((y0 + y1) / 2);
  }
  // later strokes lower down (upright) or higher up (upside down)
  let later = 0, earlier = 0;
  for (let i = 1; i < starts.length; i++) { const dy = starts[i] - starts[i - 1]; if (dy > 60) later++; else if (dy < -60) earlier++; }
  up += later; down += earlier;
  return down >= 6 && down >= up * 2;
}

const uprightCache = new WeakMap();
/**
 * The drawing the right way up for showing. New drawings say how the phone was held (held),
 * and were already turned on send if needed; older ones, or ones from a phone that couldn't
 * tell, are judged by how the strokes were drawn.
 */
export function upright(d) {
  if (!isDrawing(d)) return d;
  if (uprightCache.has(d)) return uprightCache.get(d);
  const known = d.held && d.held.up + d.held.down >= 10;
  const out = !known && looksUpsideDown(d) ? turnAround(d) : d;
  uprightCache.set(d, out);
  return out;
}

function pointCount(d) {
  return d.s.reduce((n, st) => n + st.p.length / 3, 0);
}

/** Draws part of a stroke: points [0, upto) of it. */
function strokePath(ctx, st, upto, scale, bg) {
  const p = st.p, n = Math.min(upto, p.length / 3);
  if (n < 1) return;
  const brush = st.b, color = brush === "erase" ? paperColor(bg) : safeColor(st.c);
  const w = safePen(st.w) * scale;
  const X = (i) => p[i * 3] * scale, Y = (i) => p[i * 3 + 1] * scale;
  const line = (width) => {
    ctx.lineWidth = width;
    if (n === 1) { ctx.beginPath(); ctx.arc(X(0), Y(0), width / 2, 0, Math.PI * 2); ctx.fill(); return; }
    // smooth curve through the midpoints
    ctx.beginPath(); ctx.moveTo(X(0), Y(0));
    for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
    ctx.lineTo(X(n - 1), Y(n - 1));
    ctx.stroke();
  };
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = color;
  if (brush === "mark") { ctx.globalAlpha = 0.4; ctx.lineCap = "square"; line(w * 2.2); }
  else if (brush === "neon") {
    ctx.shadowColor = color; ctx.shadowBlur = w * 1.6; line(w);
    ctx.shadowBlur = 0; ctx.strokeStyle = ctx.fillStyle = "rgba(255,255,255,.75)"; line(Math.max(1, w * 0.35));
  } else if (brush === "glit") {
    ctx.globalAlpha = 0.55; line(w * 0.6); ctx.globalAlpha = 1;
    // sparkles along the line, about one every pen-width, the same every time it's drawn
    let seed = (p[0] * 73856093) ^ (p[1] * 19349663) ^ n;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const dot = (x, y) => {
      const a = rnd() * Math.PI * 2, r = rnd() * w * 0.8, sz = w * (0.1 + rnd() * 0.22);
      const cx = x + Math.cos(a) * r, cy = y + Math.sin(a) * r;
      ctx.fillStyle = rnd() < 0.35 ? "#fff6c8" : color;
      if (rnd() < 0.25) { // a little twinkle
        ctx.beginPath();
        for (let k = 0; k < 8; k++) { const b = (Math.PI / 4) * k, rr = k % 2 ? sz * 0.35 : sz * 1.8;
          ctx.lineTo(cx + Math.cos(b) * rr, cy + Math.sin(b) * rr); }
        ctx.closePath(); ctx.fill();
      } else { ctx.beginPath(); ctx.arc(cx, cy, sz, 0, Math.PI * 2); ctx.fill(); }
    };
    dot(X(0), Y(0));
    for (let i = 1; i < n; i++) {
      const dx = X(i) - X(i - 1), dy = Y(i) - Y(i - 1), steps = Math.max(1, Math.round(Math.hypot(dx, dy) / (w * 0.5)));
      for (let k = 1; k <= steps; k++) { dot(X(i - 1) + (dx * k) / steps, Y(i - 1) + (dy * k) / steps);
        dot(X(i - 1) + (dx * k) / steps, Y(i - 1) + (dy * k) / steps); }
    }
  } else line(w);
  ctx.restore();
}

/** A shape in a 1 x 1 box centred on 0, 0. */
function shapePath(h) {
  const path = new Path2D();
  if (h === "heart") {
    path.moveTo(0, 0.42);
    path.bezierCurveTo(-0.5, 0.08, -0.5, -0.42, 0, -0.18);
    path.bezierCurveTo(0.5, -0.42, 0.5, 0.08, 0, 0.42);
  } else if (h === "star" || h === "sparkle") {
    const pts = h === "star" ? 5 : 4, inner = h === "star" ? 0.2 : 0.12;
    for (let i = 0; i < pts * 2; i++) {
      const a = (Math.PI / pts) * i - Math.PI / 2, r = i % 2 ? inner : 0.5;
      if (i) path.lineTo(Math.cos(a) * r, Math.sin(a) * r); else path.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  } else if (h === "circle") path.arc(0, 0, 0.45, 0, Math.PI * 2);
  else if (h === "square") path.roundRect(-0.42, -0.42, 0.84, 0.84, 0.1);
  else if (h === "flower") {
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 / 5) * i - Math.PI / 2;
      path.moveTo(Math.cos(a) * 0.27 + 0.2, Math.sin(a) * 0.27);
      path.arc(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.2, 0, Math.PI * 2);
    }
  }
  path.closePath();
  return path;
}

const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
export const TEXT_FONT = '"Great Vibes", cursive';

/** Size (z) of an item in 1000ths of the page: a sticker or shape's width, or the words' height. */
export const itemSize = (st) => clamp(st.z, 20, 800, 150);

/** Draws a sticker, shape or words. */
export function itemPaint(ctx, st, scale) {
  const z = itemSize(st) * scale;
  ctx.save();
  ctx.translate(st.p[0] * scale, st.p[1] * scale);
  ctx.rotate((clamp(st.r, -720, 720, 0) * Math.PI) / 180);
  if (st.k === "st") {
    const art = emojiImage(st.e); // the Look's picture of it, when there is one
    if (art) ctx.drawImage(art.img, art.sx, art.sy, art.sw, art.sh, -z * 0.45, -z * 0.45, z * 0.9, z * 0.9);
    else {
      ctx.font = `${z * 0.85}px ${EMOJI_FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(st.e || "").slice(0, 16), 0, z * 0.05);
    }
  } else if (st.k === "sh") {
    if (SHAPES.includes(st.h)) {
      const path = shapePath(st.h);
      ctx.scale(z, z);
      ctx.fillStyle = ctx.strokeStyle = safeColor(st.c);
      if (st.f) ctx.fill(path);
      else { ctx.lineWidth = (safePen(st.w) * scale) / z; ctx.lineJoin = "round"; ctx.stroke(path); }
    }
  } else if (st.k === "tx") {
    ctx.font = `${z}px ${TEXT_FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = safeColor(st.c);
    ctx.fillText(String(st.t || "").slice(0, TEXT_MAX), 0, 0);
  }
  ctx.restore();
}

/** Half the width and height of an item, in page units (for picking it up and its outline). */
export function itemBox(ctx, st, scale) {
  const z = itemSize(st);
  if (st.k !== "tx") return [z / 2, z / 2];
  ctx.save(); ctx.font = `${z * scale}px ${TEXT_FONT}`;
  const w = ctx.measureText(String(st.t || "")).width / scale;
  ctx.restore();
  return [Math.max(w, z) / 2 + 10, z * 0.6];
}

function prepare(ctx, w, h, bg) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; ctx.shadowColor = "transparent";
  ctx.fillStyle = paperColor(bg); ctx.fillRect(0, 0, w, h);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
}

/** Draws the whole drawing (or its first `upto` points) onto a canvas. */
export function paintDrawing(canvas, d, upto = Infinity) {
  const ctx = canvas.getContext("2d");
  const scale = canvas.width / 1000;
  prepare(ctx, canvas.width, canvas.height, d.bg);
  let left = upto;
  for (const st of d.s) {
    if (left <= 0) break;
    if (st.k) itemPaint(ctx, st, scale); else strokePath(ctx, st, left, scale, d.bg);
    left -= st.p.length / 3;
  }
}

/** Sizes a canvas to fit `box` (CSS px) at the page's 3:4 shape, sharp on retina. */
export function fitCanvas(canvas, maxW, maxH) {
  const w = Math.max(1, Math.min(maxW, maxH / ASPECT));
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.style.width = `${Math.round(w)}px`;
  canvas.style.height = `${Math.round(w * ASPECT)}px`;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(w * ASPECT * dpr);
}

/** A small still picture of a drawing, for the notes list. */
export function drawingThumb(d, cssWidth = 120) {
  const c = document.createElement("canvas");
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  c.width = Math.round(cssWidth * dpr); c.height = Math.round(cssWidth * ASPECT * dpr);
  c.style.width = `${cssWidth}px`; c.style.height = `${Math.round(cssWidth * ASPECT)}px`;
  if (isDrawing(d)) paintDrawing(c, d);
  return c;
}

/**
 * Plays a drawing back stroke by stroke on a canvas, at the speed it was drawn
 * (long pauses shortened, and sped up so it never takes more than about 10 seconds).
 * Returns { done: Promise, skip(), stop() }.
 */
export function playDrawing(canvas, d) {
  const times = []; // when each point appears, in ms from the start
  let t = 0;
  for (const st of d.s) {
    st.p.forEach((_, i) => {
      if (i % 3 !== 2) return;
      const first = i === 2;
      t += first ? Math.min(Math.max(+st.p[i] || 0, 120), 400) : Math.min(Math.max(+st.p[i] || 0, 0), 120);
      times.push(t);
    });
  }
  const speed = Math.max(1, t / 10000);
  const total = times.length;
  let raf = 0, start = 0, stopped = false, resolve;
  const done = new Promise((r) => (resolve = r));
  const frame = (now) => {
    if (stopped) return;
    if (!start) start = now;
    const elapsed = (now - start) * speed;
    let lo = 0, hi = total; // points shown = how many times are <= elapsed
    while (lo < hi) { const mid = (lo + hi) >> 1; if (times[mid] <= elapsed) lo = mid + 1; else hi = mid; }
    paintDrawing(canvas, d, lo);
    if (lo >= total) { stopped = true; resolve(); return; }
    raf = requestAnimationFrame(frame);
  };
  paintDrawing(canvas, d, 0);
  raf = requestAnimationFrame(frame);
  const finish = () => { if (stopped) return; stopped = true; cancelAnimationFrame(raf); paintDrawing(canvas, d); resolve(); };
  return { done, skip: finish, stop: () => { stopped = true; cancelAnimationFrame(raf); resolve(); } };
}

/**
 * Full-screen viewer that plays a drawing. `title` is plain text.
 * Resolves when closed.
 */
export function showDrawing(d, { title = "", replay = true, below = null, side = null } = {}) {
  return new Promise((resolve) => {
    const root = document.createElement("div");
    root.className = "editor draw-view";
    root.innerHTML = html`
      <div class="editor-head"><span></span><b></b><button class="link strong" data-dv="close">Close</button></div>
      <div class="editor-stage"><canvas></canvas></div>
      <div class="draw-view-actions"><button class="btn" data-dv="replay">↺ Watch again</button></div>`;
    root.querySelector(".editor-head b").textContent = title;
    if (below) root.appendChild(below); // e.g. reactions, added by the app
    if (side) root.querySelector(".editor-head > span").replaceWith(side); // e.g. a star, top left
    document.body.appendChild(root);
    document.body.classList.add("no-scroll");
    const stage = root.querySelector(".editor-stage"), canvas = root.querySelector("canvas");
    const cs = getComputedStyle(stage);
    fitCanvas(canvas, stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
      stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
    let player = null, playing = false;
    const play = () => {
      player?.stop(); playing = true;
      player = playDrawing(canvas, d);
      const me = player; me.done.then(() => { if (player === me) playing = false; });
    };
    // keep the drawing fitted when the space changes (e.g. reactions or comments added below)
    const ro = new ResizeObserver(() => {
      const st = getComputedStyle(stage);
      fitCanvas(canvas, stage.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight),
        stage.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom));
      if (!playing) paintDrawing(canvas, d); // while playing, the next frame repaints at the new size
    });
    ro.observe(stage);
    if (replay) play(); else paintDrawing(canvas, d);
    document.fonts?.load(`40px ${TEXT_FONT}`).then(() => { if (!playing) paintDrawing(canvas, d); }).catch(() => {}); // the font didn't load: it was drawn with the fallback
    canvas.addEventListener("click", () => player?.skip());
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-dv]");
      if (!b) return;
      if (b.dataset.dv === "replay") play();
      if (b.dataset.dv === "close") {
        player?.stop();
        ro.disconnect();
        root.remove();
        if (!document.querySelector(".editor")) document.body.classList.remove("no-scroll");
        resolve();
      }
    });
  });
}

export { pointCount }; // for the checks
