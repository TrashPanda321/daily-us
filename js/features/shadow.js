// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Shadow messages: a love note under a cover of smoke that the reader rubs away with a finger.
// The cover reshapes to whatever size the note is (and again if the screen turns), keeping what's rubbed.
const ART = "art/shadow.webp";
const BRUSH = 24; // finger size, in screen pixels
const ENOUGH = 0.5; // once this much is cleared, the rest fades away

let art = null;
const artReady = () => art || (art = new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = ART; }));

function cover(wrap, onReveal) {
  wrap.dataset.ready = "1";
  const canvas = document.createElement("canvas");
  canvas.className = "shadow-cover";
  const hint = document.createElement("span");
  hint.className = "shadow-hint";
  hint.textContent = "🌫️ Rub to reveal";
  wrap.append(canvas, hint);
  const ctx = canvas.getContext("2d");
  const rubs = []; // where it's been rubbed, as fractions of the size, so a reshape keeps them
  let img = null, w = 0, h = 0, moves = 0, done = false;

  const rubAt = (fx, fy) => {
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath(); ctx.arc(fx * w, fy * h, BRUSH, 0, Math.PI * 2); ctx.fill();
  };
  const paint = () => {
    const r = wrap.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    if (img) {
      // cover the box like a photo: fill it, crop the overflow, keep the heart near the middle
      const s = Math.max(w / img.width, h / img.height);
      ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
    } else {
      ctx.fillStyle = "#3a1020"; ctx.fillRect(0, 0, w, h);
    }
    rubs.forEach(([x, y]) => rubAt(x, y));
  };
  const cleared = () => {
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let open = 0, all = 0;
    for (let i = 3; i < data.length; i += 4 * 12) { all++; if (data[i] < 40) open++; }
    return all ? open / all : 1;
  };
  const reveal = () => {
    if (done) return;
    done = true;
    canvas.classList.add("gone"); hint.remove();
    setTimeout(() => { canvas.remove(); wrap.classList.remove("shadowed"); }, 500);
    onReveal(wrap.dataset.shadow);
  };
  const rub = (e) => {
    const r = canvas.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    rubs.push([fx, fy]); rubAt(fx, fy);
    hint.classList.add("faded");
    if (++moves % 8 === 0 && cleared() >= ENOUGH) reveal();
  };

  let down = false;
  canvas.addEventListener("pointerdown", (e) => { down = true; canvas.setPointerCapture?.(e.pointerId); rub(e); e.preventDefault(); });
  canvas.addEventListener("pointermove", (e) => { if (down) { rub(e); e.preventDefault(); } });
  const up = () => { if (down && cleared() >= ENOUGH) reveal(); down = false; };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  // rubbing isn't a tap: the note underneath doesn't open
  canvas.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); });
  hint.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); });

  paint();
  artReady().then((i) => { img = i; paint(); });
  new ResizeObserver(() => { if (!done) paint(); }).observe(wrap);
}

/** Puts the smoke over every shadow message that shows up on screen. */
export function watchShadows(onReveal) {
  const fill = () => document.querySelectorAll(".shadowed[data-shadow]:not([data-ready])").forEach((el) => cover(el, onReveal));
  let queued = false;
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; fill(); }); } })
    .observe(document.body, { childList: true, subtree: true });
  fill();
}
