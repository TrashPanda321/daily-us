// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// A 12-piece jigsaw made from a photo: real jigsaw shapes, dragged into place on the board.
import { icon } from "./look.js";
import { html } from "./html.js";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let finish = null; // the pieces' linen-satin finish (made with ElevenLabs), loaded once
const finishArt = () => (finish ||= Object.assign(new Image(), { src: "art/puzzle-finish.webp" }));

/** Traces one jigsaw edge from a to b (on a canvas or a Path2D). s: 1 bump out, -1 slot in, 0 flat. k: the bump's size. */
function edge(ctx, ax, ay, bx, by, s, k) {
  const L = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / L, dy = (by - ay) / L, nx = dy, ny = -dx; // outward, going clockwise
  const p = (u, v) => [ax + dx * u * L + nx * v * k * s, ay + dy * u * L + ny * v * k * s];
  if (!s) { ctx.lineTo(bx, by); return; }
  const c = (...uv) => ctx.bezierCurveTo(...p(uv[0], uv[1]), ...p(uv[2], uv[3]), ...p(uv[4], uv[5]));
  ctx.lineTo(...p(0.36, 0));
  c(0.41, 0, 0.43, 0.08, 0.40, 0.15);
  c(0.36, 0.26, 0.42, 0.34, 0.50, 0.34);
  c(0.58, 0.34, 0.64, 0.26, 0.60, 0.15);
  c(0.57, 0.08, 0.59, 0, 0.64, 0);
  ctx.lineTo(bx, by);
}

/** Opens the puzzle over everything. src: the photo. onSolved(): once every piece is in. Returns a close(). */
export function openPuzzle(src, { onSolved = () => {}, title = "Puzzle" } = {}) {
  const img = new Image();
  const ov = document.createElement("div");
  ov.className = "puzzle-ov";
  ov.innerHTML = html`<div class="pz-top"><button class="v-btn pz-close"
      aria-label="Close">${icon("close", "✕")}</button><b>${icon("puzzle", "🧩")} ${title}</b><span
      class="pz-count">0 / 12</span></div>
    <div class="pz-area"><div class="pz-board"></div></div>`;
  document.body.appendChild(ov);
  const area = ov.querySelector(".pz-area"), board = ov.querySelector(".pz-board"), count = ov.querySelector(".pz-count");
  let closed = false;
  const close = () => { if (closed) return; closed = true; ov.remove(); };
  ov.querySelector(".pz-close").addEventListener("click", close);
  img.onerror = () => { count.textContent = "Couldn't load the photo"; };
  const tex = finishArt();
  img.onload = () => (tex.complete ? Promise.resolve() : tex.decode()).catch(() => {}).then(() => { if (!closed) build(); }); // built either way
  img.src = src;

  function build() {
    const land = img.naturalWidth >= img.naturalHeight, cols = land ? 4 : 3, rows = land ? 3 : 4;
    const A = area.getBoundingClientRect();
    const k0 = 0.34; // bump height, of the smaller side of a piece
    // The board takes about 58% of the height, so the loose pieces have room below it.
    let W = A.width - 24, H = W * img.naturalHeight / img.naturalWidth;
    if (H > A.height * 0.58) { H = A.height * 0.58; W = H * img.naturalWidth / img.naturalHeight; }
    const w = W / cols, h = H / rows, k = Math.min(w, h), pad = Math.ceil(k * k0) + 2;
    const bx = (A.width - W) / 2, by = 12;
    Object.assign(board.style, { left: `${bx}px`, top: `${by}px`, width: `${W}px`, height: `${H}px`, "--cols": cols, "--rows": rows });
    // Which way each inside edge bumps: right[r][c] between c and c+1, down[r][c] between r and r+1.
    const flip = () => (Math.random() < 0.5 ? 1 : -1);
    const right = [...Array(rows)].map(() => [...Array(cols - 1)].map(flip));
    const down = [...Array(rows - 1)].map(() => [...Array(cols)].map(flip));
    const dpr = Math.min(2, devicePixelRatio || 1);
    const pattern = tex.naturalWidth ? area.ownerDocument.createElement("canvas").getContext("2d").createPattern(tex, "repeat") : null;
    const pieces = [];
    let placed = 0, top = 10;
    const trayTop = by + H + 14, trayH = A.height - trayTop - 8;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const cv = document.createElement("canvas");
      const cw = w + pad * 2, ch = h + pad * 2;
      cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
      cv.style.width = `${cw}px`; cv.style.height = `${ch}px`;
      cv.className = "pz-piece";
      const ctx = cv.getContext("2d");
      ctx.scale(dpr, dpr); ctx.translate(pad, pad);
      const T = r ? -down[r - 1][c] : 0, R = c < cols - 1 ? right[r][c] : 0, B = r < rows - 1 ? down[r][c] : 0, Lf = c ? -right[r][c - 1] : 0;
      const path = new Path2D(); path.moveTo(0, 0);
      edge(path, 0, 0, w, 0, T, k); edge(path, w, 0, w, h, R, k); edge(path, w, h, 0, h, B, k); edge(path, 0, h, 0, 0, Lf, k);
      path.closePath();
      ctx.save(); ctx.clip(path); ctx.drawImage(img, -c * w, -r * h, W, H);
      if (pattern) { ctx.globalCompositeOperation = "overlay";
        ctx.globalAlpha = 0.55; ctx.fillStyle = pattern; ctx.fill(path); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; }
      // A pressed edge: light along the top left, shade along the bottom right, like a real piece.
      ctx.lineWidth = 3;
      ctx.translate(1.2, 1.2); ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.stroke(path);
      ctx.translate(-2.4, -2.4); ctx.strokeStyle = "rgba(255,240,245,.45)"; ctx.stroke(path);
      ctx.restore();
      ctx.lineWidth = 1; ctx.strokeStyle = "rgba(60,10,25,.6)"; ctx.stroke(path);
      const home = { x: bx + c * w - pad, y: by + r * h - pad };
      // Scattered under the board (or anywhere, on a short screen), never already in place.
      const x = Math.random() * Math.max(1, A.width - cw);
      const y = trayH > ch * 0.8 ? trayTop + Math.random() * Math.max(1, trayH - ch) : Math.random() * Math.max(1, A.height - ch);
      cv.dataset.home = `${home.x},${home.y}`;
      const p = { cv, ctx, path, home, x, y, z: ++top, done: false };
      place(p, x, y);
      cv.style.zIndex = p.z;
      area.appendChild(cv);
      pieces.push(p);
    }
    function place(p, x, y) { p.x = x; p.y = y; p.cv.style.transform = `translate(${x}px, ${y}px)`; }
    // Grabbing goes by the piece's shape, so the see-through corners never pick up the wrong one.
    let held = null, sx = 0, sy = 0;
    area.addEventListener("pointerdown", (e) => {
      const a = area.getBoundingClientRect(), x = e.clientX - a.left, y = e.clientY - a.top;
      held = pieces.filter((p) => !p.done).sort((m, n) => n.z - m.z)
        .find((p) => p.ctx.isPointInPath(p.path, (x - p.x) * dpr, (y - p.y) * dpr)) || null;
      if (!held) return;
      area.setPointerCapture(e.pointerId);
      sx = x - held.x; sy = y - held.y;
      held.cv.style.zIndex = held.z = ++top; held.cv.classList.add("lift");
      e.preventDefault();
    });
    area.addEventListener("pointermove", (e) => {
      if (!held) return;
      const a = area.getBoundingClientRect(), cw = held.cv.offsetWidth, ch = held.cv.offsetHeight;
      place(held, Math.min(A.width - cw / 2, Math.max(-cw / 2, e.clientX - a.left - sx)), Math.min(A.height - ch / 2, Math.max(-ch / 2, e.clientY - a.top - sy)));
    });
    const up = () => {
      const p = held;
      if (!p) return;
      held = null; p.cv.classList.remove("lift");
      if (Math.hypot(p.x - p.home.x, p.y - p.home.y) < k * 0.3) {
        p.done = true; place(p, p.home.x, p.home.y);
        p.cv.classList.add("in"); p.cv.style.zIndex = 1;
        navigator.vibrate?.(12);
        count.textContent = `${++placed} / 12`;
        if (placed === pieces.length) solved();
      }
    };
    area.addEventListener("pointerup", up);
    area.addEventListener("pointercancel", up);
    function solved() {
      board.classList.add("solved");
      ov.classList.add(calm() ? "done calm" : "done");
      count.textContent = "Solved 💗";
      const done = document.createElement("button");
      done.className = "btn primary pz-done"; done.textContent = "Done 💗";
      done.addEventListener("click", close);
      ov.appendChild(done);
      onSolved();
    }
  }
  return close;
}
