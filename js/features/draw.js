// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — drawings sent as love notes. The pen strokes are saved (not a picture),
// so the drawing can play back stroke by stroke for the person it's for.
//
// Saved as notes.drawing = { v: 1, bg, s: [{ c: colour, w: pen, p: [x, y, ms, x, y, ms, …] }] }
// x and y are 0–1000 across and down the page; ms is the time since the previous point.

export const DRAW_COLORS = ["#1d1d1f", "#e23d69", "#ff8a3d", "#f6c443", "#3bb273", "#3b82f6", "#8b5cf6", "#ffffff"];
export const DRAW_PAPERS = [
  { id: "paper", label: "Paper", color: "#fffaf3" },
  { id: "blush", label: "Blush", color: "#ffe4ec" },
  { id: "night", label: "Night", color: "#1b1b2b" },
];
const PENS = [6, 12, 24]; // in 1000ths of the page width
const MAX_POINTS = 12000; // keeps a drawing small enough to send quickly
const ASPECT = 4 / 3; // height / width

const HEX = /^#[0-9a-f]{6}$/i;
// bg is one of the papers above, or any colour picked with the colour picker ("#rrggbb")
const paperColor = (id) => (HEX.test(id) ? id : (DRAW_PAPERS.find((p) => p.id === id) || DRAW_PAPERS[0]).color);
const safeColor = (c) => (HEX.test(c) ? c : "#1d1d1f");
const safePen = (w) => (PENS.includes(w) ? w : PENS[1]);

/** True if this looks like a drawing we can play (partner data is checked, never trusted). */
export function isDrawing(d) {
  return !!d && typeof d === "object" && Array.isArray(d.s) && d.s.every((st) => st && Array.isArray(st.p));
}

/** The same drawing turned 180° (for one drawn with the phone held upside down). */
function turnAround(d) {
  const h = Math.round(1000 * ASPECT);
  const rest = { ...d };
  delete rest.held; // that described the phone, not the turned drawing
  return { ...rest, s: d.s.map((st) => ({ ...st, p: st.p.map((v, i) => (i % 3 === 0 ? 1000 - v : i % 3 === 1 ? h - v : v)) })) };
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
    for (let i = 0; i < n; i++) { const x = p[i * 3], y = p[i * 3 + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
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
function strokePath(ctx, st, upto, scale) {
  const p = st.p, n = Math.min(upto, p.length / 3);
  if (n < 1) return;
  ctx.strokeStyle = ctx.fillStyle = safeColor(st.c);
  ctx.lineWidth = safePen(st.w) * scale;
  const X = (i) => p[i * 3] * scale, Y = (i) => p[i * 3 + 1] * scale;
  if (n === 1) {
    ctx.beginPath(); ctx.arc(X(0), Y(0), ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill();
    return;
  }
  // smooth curve through the midpoints
  ctx.beginPath(); ctx.moveTo(X(0), Y(0));
  for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2);
  ctx.lineTo(X(n - 1), Y(n - 1));
  ctx.stroke();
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
    strokePath(ctx, st, left, scale);
    left -= st.p.length / 3;
  }
}

/** Sizes a canvas to fit `box` (CSS px) at the page's 3:4 shape, sharp on retina. */
function fitCanvas(canvas, maxW, maxH) {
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
    root.innerHTML = `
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

/**
 * Full-screen drawing pad. Resolves with the drawing, or null if cancelled.
 */
export function openDrawPad({ to = "" } = {}) {
  return new Promise((resolve) => {
    const d = { v: 1, bg: "paper", s: [] };
    let color = DRAW_COLORS[1], pen = PENS[1];
    const root = document.createElement("div");
    root.className = "editor draw-pad";
    root.innerHTML = `
      <div class="editor-head">
        <button class="link" data-dp="cancel">Cancel</button>
        <b>Draw${to ? " for " : ""}<span class="dp-to"></span></b>
        <button class="link strong" data-dp="send">Send</button>
      </div>
      <div class="editor-stage"><canvas></canvas></div>
      <div class="draw-tools">
        <div class="dp-row">${DRAW_COLORS.map((c) => `<button class="dp-color" data-dp-color="${c}" style="background:${c}" aria-label="Colour"></button>`).join("")}
          <label class="dp-color dp-ink-custom" aria-label="Pick any pen colour"><input type="color" data-dp-ink value="#ff69b4"></label>
        </div>
        <div class="dp-row">
          ${PENS.map((w, i) => `<button class="dp-pen" data-dp-pen="${w}" aria-label="${["Thin", "Medium", "Thick"][i]} pen"><i style="width:${6 + i * 6}px;height:${6 + i * 6}px"></i></button>`).join("")}
          <span class="dp-gap"></span>
          <button class="btn small" data-dp="undo">↶ Undo</button>
          <button class="btn small" data-dp="clear">Clear</button>
        </div>
        <div class="dp-row">${DRAW_PAPERS.map((p) => `<button class="ed-chip" data-dp-bg="${p.id}">${p.label}</button>`).join("")}
          <label class="ed-chip dp-custom" aria-label="Pick any background colour"><i class="dp-swatch"></i>Custom<input type="color" data-dp-picker value="#cde7ff"></label>
        </div>
      </div>`;
    root.querySelector(".dp-to").textContent = to;
    document.body.appendChild(root);
    document.body.classList.add("no-scroll");

    const stage = root.querySelector(".editor-stage"), canvas = root.querySelector("canvas");
    function layout() {
      const cs = getComputedStyle(stage);
      fitCanvas(canvas, stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
        stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
      paintDrawing(canvas, d);
    }
    function syncTools() {
      root.querySelectorAll("[data-dp-color]").forEach((b) => b.classList.toggle("on", b.dataset.dpColor === color));
      const inkCustom = !DRAW_COLORS.includes(color);
      const inkBtn = root.querySelector(".dp-ink-custom");
      inkBtn.classList.toggle("on", inkCustom);
      inkBtn.classList.toggle("picked", inkCustom);
      inkBtn.style.background = inkCustom ? color : "";
      root.querySelectorAll("[data-dp-pen]").forEach((b) => b.classList.toggle("on", +b.dataset.dpPen === pen));
      root.querySelectorAll("[data-dp-bg]").forEach((b) => b.classList.toggle("on", b.dataset.dpBg === d.bg));
      const custom = HEX.test(d.bg);
      root.querySelector(".dp-custom").classList.toggle("on", custom);
      root.querySelector(".dp-swatch").style.background = custom ? d.bg : picker.value;
      root.querySelector("[data-dp=send]").disabled = !d.s.length;
      root.querySelector("[data-dp=undo]").disabled = !d.s.length;
    }
    const picker = root.querySelector("[data-dp-picker]");
    const pickBg = () => { if (HEX.test(picker.value)) { d.bg = picker.value.toLowerCase(); paintDrawing(canvas, d); syncTools(); } };
    picker.addEventListener("input", pickBg);
    picker.addEventListener("change", pickBg);
    const ink = root.querySelector("[data-dp-ink]");
    const pickInk = () => { if (HEX.test(ink.value)) { color = ink.value.toLowerCase(); syncTools(); } };
    ink.addEventListener("input", pickInk);
    ink.addEventListener("change", pickInk);
    // tapping it again after choosing re-selects that colour (the picker opens too)
    ink.addEventListener("click", () => { if (HEX.test(ink.value) && root.querySelector(".dp-ink-custom.picked")) pickInk(); });
    layout(); syncTools();
    const onResize = () => layout();
    window.addEventListener("resize", onResize);

    // The app stays upright on the screen, so a drawing made with the phone held upside down
    // would arrive upside down. Where the phone says which way up it is without asking
    // (Android; an iPhone needs permission, which we don't ask for, so it sends nothing),
    // note which way it's held, count that for every point drawn, and turn it round on send.
    let way = 0, heldUp = 0, heldDown = 0; // way: 1 upright, -1 upside down, 0 can't tell
    const screenAngle = () => (screen.orientation?.angle ?? window.orientation ?? 0);
    const flip = () => (Math.abs(screenAngle()) === 180 ? -1 : 1); // the screen itself turned round
    const onTilt = (e) => {
      if (e.beta == null || Math.abs(e.gamma || 0) > 50) return; // sideways tells us nothing
      way = (e.beta > 25 && e.beta < 155 ? 1 : e.beta < -25 && e.beta > -155 ? -1 : 0) * flip();
    };
    const onMotion = (e) => { // a second sensor, for phones that only report movement
      const g = e.accelerationIncludingGravity;
      if (!g || g.y == null || Math.abs(g.x || 0) > 6) return;
      if (Math.abs(g.y) > 4) way = (g.y > 0 ? 1 : -1) * flip();
    };
    window.addEventListener("deviceorientation", onTilt);
    window.addEventListener("devicemotion", onMotion);
    const vote = () => { if (way > 0) heldUp++; else if (way < 0) heldDown++; };

    // ----- pen -----
    let cur = null, last = 0, lastX = 0, lastY = 0, total = 0, warned = false;
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      const x = Math.round(((e.clientX - r.left) / r.width) * 1000);
      const y = Math.round(((e.clientY - r.top) / r.width) * 1000);
      return [Math.max(0, Math.min(1000, x)), Math.max(0, Math.min(Math.round(1000 * ASPECT), y))];
    };
    const add = (e, force) => {
      if (total >= MAX_POINTS) {
        if (!warned) { warned = true; toastIn(root, "That's as much as fits in one drawing 💕"); }
        return;
      }
      const [x, y] = pos(e);
      if (!force && Math.hypot(x - lastX, y - lastY) < 3) return;
      const now = performance.now();
      cur.p.push(x, y, Math.min(Math.round(now - last), 5000));
      last = now; lastX = x; lastY = y; total++; vote();
    };
    canvas.addEventListener("pointerdown", (e) => {
      if (cur || total >= MAX_POINTS) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      cur = { c: color, w: pen, p: [], id: e.pointerId };
      d.s.push(cur);
      add(e, true);
      paintDrawing(canvas, d);
      syncTools();
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!cur || e.pointerId !== cur.id) return;
      for (const ev of e.getCoalescedEvents?.() || [e]) add(ev, false);
      paintDrawing(canvas, d);
    });
    const end = (e) => {
      if (!cur || e.pointerId !== cur.id) return;
      add(e, false);
      delete cur.id;
      cur = null;
      paintDrawing(canvas, d);
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);

    function close(result) {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("deviceorientation", onTilt);
      window.removeEventListener("devicemotion", onMotion);
      if (result) {
        if (heldDown >= 10 && heldDown > heldUp * 3) result = turnAround(result);
        result.held = { up: heldUp, down: heldDown, angle: screenAngle() }; // how the phone was held
      }
      root.remove();
      if (!document.querySelector(".editor")) document.body.classList.remove("no-scroll");
      resolve(result);
    }

    root.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      if (b.dataset.dpColor) color = b.dataset.dpColor;
      else if (b.dataset.dpPen) pen = +b.dataset.dpPen;
      else if (b.dataset.dpBg) { d.bg = b.dataset.dpBg; paintDrawing(canvas, d); }
      else if (b.dataset.dp === "undo") { const st = d.s.pop(); total -= st ? st.p.length / 3 : 0; warned = false; paintDrawing(canvas, d); }
      else if (b.dataset.dp === "clear") {
        if (d.s.length && !confirm("Clear the whole drawing?")) return;
        d.s = []; total = 0; warned = false; paintDrawing(canvas, d);
      }
      else if (b.dataset.dp === "cancel") {
        if (d.s.length && !confirm("Throw away this drawing?")) return;
        close(null); return;
      }
      else if (b.dataset.dp === "send") { if (d.s.length) close(d); return; }
      syncTools();
    });
  });
}

function toastIn(root, text) {
  const t = document.createElement("div");
  t.className = "dp-toast";
  t.textContent = text;
  root.appendChild(t);
  setTimeout(() => t.remove(), 2500);
}

export { pointCount };
