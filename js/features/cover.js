// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The covers over a hidden photo (the viewer and Today's tiles):
//   steam and the other wiped ones (scratch-off, frost, lipstick, petals): wipe it off with your finger;
//   key:   drag the key into the heart keyhole (then the unlock clip, made with ElevenLabs, plays);
//   curtains, gift, letter: two halves that part; polaroid: rub or shake it to develop.
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const arts = {}; // the steam pictures, loaded once each
const artFor = (src) => { if (!arts[src]) { arts[src] = new Image(); arts[src].src = src; } return arts[src]; };
let clip = null; // the unlock clip, fetched once
const clipUrl = () => (clip ||= fetch("art/key-turn.mp4").then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => URL.createObjectURL(b)).catch(() => (clip = null)));

/** el: the .v-cover; kind: how it opens ("key", "wipe", "curtains", "letter", "gift", "egg" or "polaroid", from
 * cover-kinds.js openOf); open(): called once it's uncovered. Returns a cleanup. */
export function mountCover(el, kind, open) {
  if (kind === "key") return keyCover(el, open);
  if (["curtains", "letter", "gift", "egg"].includes(kind)) return splitCover(el, kind, open);
  if (kind === "polaroid") return polaroidCover(el, open);
  return steamCover(el, open);
}
const photoOf = (el) => el.querySelector(":scope > img") || el.parentElement.querySelector(":scope > img");

// Curtains (swipe sideways), the gift (pull the ribbon down), the letter (tap the seal) and the egg (tap it): two halves
// that follow the finger, then part. Let go too soon and they close again.
function splitCover(el, kind, open) {
  const pad = el.querySelector(".cv-pad"), photo = photoOf(el);
  let start = null, done = false, timer = 0;
  photo?.classList.remove("blurred"); // the halves hide it
  const set = (p) => el.style.setProperty("--p", String(Math.max(0, Math.min(1, p))));
  const finish = () => {
    if (done) return; done = true; navigator.vibrate?.(14);
    el.classList.remove("held"); el.classList.add("open"); set(1);
    timer = setTimeout(open, calm() ? 150 : 650);
  };
  const progress = (e) => {
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (kind === "curtains") return Math.abs(dx) / (el.clientWidth * 0.35);
    if (kind === "gift") return dy / (el.clientHeight * 0.3);
    return 0;
  };
  pad.addEventListener("pointerdown", (e) => { if (done) return; pad.setPointerCapture?.(e.pointerId); start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    el.classList.add("held"); });
  pad.addEventListener("pointermove", (e) => {
    if (!start || start.id !== e.pointerId || done) return;
    const p = progress(e); set(p * 0.6);
    if (p >= 1) finish();
  });
  const up = (e) => {
    if (!start || start.id !== e.pointerId || done) return;
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    start = null; el.classList.remove("held");
    if ((kind === "letter" || kind === "egg") && moved < 12) { finish(); return; } // a tap on the seal or the egg
    set(0); el.classList.add("nudge"); setTimeout(() => el.classList.remove("nudge"), 500); // not far enough: closes, and shows which way
  };
  pad.addEventListener("pointerup", up); pad.addEventListener("pointercancel", up);
  pad.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); finish(); } });
  return () => clearTimeout(timer);
}

// The polaroid develops as you rub it (or shake the phone): the painted polaroid fades and the photo comes through.
function polaroidCover(el, open) {
  const pad = el.querySelector(".cv-pad"), photo = photoOf(el);
  let p = 0, last = null, done = false, timer = 0, asked = false;
  photo?.classList.remove("blurred"); // the film hides it
  const add = (n) => {
    if (done) return;
    p = Math.min(1, p + n); el.style.setProperty("--p", p.toFixed(3));
    if (p >= 1) { done = true; navigator.vibrate?.(14); el.classList.add("open"); timer = setTimeout(open, calm() ? 150 : 700); }
  };
  const shake = (e) => { if (!el.isConnected) { removeEventListener("devicemotion", shake); return; }
    const a = e.accelerationIncludingGravity || e.acceleration; if (!a) return;
    const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0); if (m > 18) add(0.06); };
  addEventListener("devicemotion", shake);
  pad.addEventListener("pointerdown", (e) => {
    const ask = globalThis.DeviceMotionEvent?.requestPermission;
    if (!asked && typeof ask === "function") { asked = true; ask.call(DeviceMotionEvent).catch(() => {}); } // iPhone asks once; rubbing works either way
    pad.setPointerCapture?.(e.pointerId); last = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  pad.addEventListener("pointermove", (e) => {
    if (!last || last.id !== e.pointerId) return;
    add(Math.hypot(e.clientX - last.x, e.clientY - last.y) / (Math.max(el.clientWidth, 120) * 3)); last = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  const up = () => { last = null; };
  pad.addEventListener("pointerup", up); pad.addEventListener("pointercancel", up);
  pad.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); add(1); } });
  return () => { clearTimeout(timer); removeEventListener("devicemotion", shake); };
}

function steamCover(el, open) {
  const steamArt = artFor(el.dataset.art || "art/lock-steam.webp"), at30 = el.dataset.art ? 0.5 : 0.3;
  const canvas = el.querySelector(".steam-glass"), photo = photoOf(el); // on a Today tile the photo sits next to the cover
  const ctx = canvas.getContext("2d");
  const cols = 14, seen = new Set(), strokes = new Map();
  let W = 0, H = 0, dpr = 1, rows = 1, done = false, timer = 0;
  let brush = 34;
  const paint = () => {
    const r = canvas.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(2, devicePixelRatio || 1);
    brush = Math.min(34, Math.max(12, H * 0.6)); // a finger on a photo, smaller on a one-line comment
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); rows = Math.max(1, Math.round(cols * H / W)); seen.clear();
    ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = "#e9a8a4"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (steamArt.naturalWidth) {
      const s = Math.max(canvas.width / steamArt.naturalWidth, canvas.height / steamArt.naturalHeight), w = steamArt.naturalWidth * s, h = steamArt.naturalHeight * s;
      ctx.drawImage(steamArt, (canvas.width - w) * at30, (canvas.height - h) / 2, w, h);
    }
    el.classList.add("ready"); photo?.classList.remove("blurred"); // the glass hides it now
  };
  (steamArt.complete ? Promise.resolve() : steamArt.decode()).catch(() => {}).then(() => { if (!done && el.isConnected) paint(); }); // drawn either way
  const dab = (x, y) => {
    const r = brush * dpr, px = x * dpr, py = y * dpr, g = ctx.createRadialGradient(px, py, r * 0.35, px, py, r);
    g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalCompositeOperation = "destination-out"; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    const cw = W / cols, ch = H / rows;
    for (let i = Math.max(0, Math.floor((x - brush) / cw)); i <= Math.min(cols - 1, Math.floor((x + brush) / cw)); i++)
      for (let j = Math.max(0, Math.floor((y - brush) / ch)); j <= Math.min(rows - 1, Math.floor((y + brush) / ch)); j++)
        if (Math.hypot((i + 0.5) * cw - x, (j + 0.5) * ch - y) < brush) seen.add(i * 1000 + j);
  };
  const at = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const wipe = (id, p) => {
    const last = strokes.get(id);
    if (last) { const n = Math.ceil(Math.hypot(p.x - last.x, p.y - last.y) / (brush / 3));
      for (let i = 1; i <= n; i++) dab(last.x + (p.x - last.x) * i / n, last.y + (p.y - last.y) * i / n); }
    else dab(p.x, p.y);
    strokes.set(id, p);
    if (!done && seen.size >= cols * rows * 0.45) finish();
  };
  const finish = () => { done = true; el.classList.add("open"); timer = setTimeout(open, calm() ? 150 : 500); };
  const pad = el.closest(".comment") || canvas; // a comment wipes from anywhere on its row, not just the words
  pad.addEventListener("pointerdown", (e) => { const btn = e.target.closest("button:not(.steam-glass)");
    if (done || (btn && pad.contains(btn))) return; pad.setPointerCapture?.(e.pointerId); wipe(e.pointerId, at(e)); });
  pad.addEventListener("pointermove", (e) => { if (!done && strokes.has(e.pointerId)) wipe(e.pointerId, at(e)); });
  const up = (e) => strokes.delete(e.pointerId);
  pad.addEventListener("pointerup", up); pad.addEventListener("pointercancel", up);
  canvas.addEventListener("keydown", (e) => { if (!done && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); finish(); } });
  return () => clearTimeout(timer);
}

function keyCover(el, open) {
  const key = el.querySelector(".cover-key"), video = el.querySelector(".key-turn"), photo = photoOf(el);
  const timers = [];
  let geo = null, pos = null, grab = null, done = false;
  // where the heart keyhole is: the art is 960x540, drawn center / cover; its slot ends at (480, 292)
  const layout = () => {
    const W = el.clientWidth, H = el.clientHeight, s = Math.max(W / 960, H / 540);
    const kh = 160 * s, kw = kh * 153 / 420;
    geo = { W, H, kw, kh, tx: W / 2, ty: H / 2 + 22 * s, tipX: 0.654 * kw, tipY: 0.017 * kh };
    key.style.width = `${kw}px`; key.style.height = `${kh}px`;
    el.style.setProperty("--kx", `${geo.tx}px`); el.style.setProperty("--ky", `${H / 2 - 38 * s}px`);
    pos = home(); place();
  };
  const home = () => ({ x: geo.tx - geo.tipX, y: Math.min(geo.H - geo.kh - 16, geo.ty + geo.kh * 0.9) });
  const place = () => { key.style.transform = `translate(${pos.x}px, ${pos.y}px)`; };
  layout();
  clipUrl()?.then?.((u) => { if (u && video && !video.src) { video.src = u; video.load(); } });
  const unlock = () => {
    if (done) return; done = true;
    key.classList.remove("held"); key.classList.add("docked");
    pos = { x: geo.tx - geo.tipX, y: geo.ty - geo.tipY }; place();
    navigator.vibrate?.(18);
    const after = (ms, fn) => timers.push(setTimeout(fn, ms));
    const reveal = () => { el.classList.add("open"); photo?.classList.remove("blurred"); after(calm() ? 150 : 650, open); };
    if (!calm() && video?.src && video.readyState >= 2) {
      after(160, () => {
        video.currentTime = 0;
        video.play().then(() => { el.classList.add("playing"); }).catch(reveal);
        video.onended = reveal;
        after(Math.max(1500, (video.duration || 5) * 1000 - 300), () => { if (!el.classList.contains("open")) reveal(); });
      });
    } else { el.classList.add("turn"); after(calm() ? 0 : 520, reveal); }
  };
  key.addEventListener("pointerdown", (e) => {
    if (done) return;
    key.setPointerCapture?.(e.pointerId); key.classList.add("held");
    grab = { id: e.pointerId, x: e.clientX - pos.x, y: e.clientY - pos.y };
  });
  key.addEventListener("pointermove", (e) => {
    if (!grab || grab.id !== e.pointerId || done) return;
    pos = { x: e.clientX - grab.x, y: e.clientY - grab.y }; place();
    if (Math.hypot(pos.x + geo.tipX - geo.tx, pos.y + geo.tipY - geo.ty) < Math.max(34, geo.kh * 0.22)) { grab = null; unlock(); }
  });
  const drop = () => { if (!grab || done) return; grab = null; key.classList.remove("held"); pos = home(); place(); };
  key.addEventListener("pointerup", drop); key.addEventListener("pointercancel", drop);
  key.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); unlock(); } });
  const onResize = () => { if (!done) layout(); };
  addEventListener("resize", onResize);
  return () => { timers.forEach(clearTimeout); removeEventListener("resize", onResize); video?.pause(); };
}
