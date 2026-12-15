// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The covers over a blurred photo in the viewer:
//   steam: wipe the steamy glass off with your finger;
//   key:   drag the key into the heart keyhole (then the unlock clip, made with ElevenLabs, plays).
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const steamArt = new Image();
let clip = null; // the unlock clip, fetched once
const clipUrl = () => (clip ||= fetch("art/key-turn.mp4").then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => URL.createObjectURL(b)).catch(() => (clip = null)));

/** el: the .v-cover; open(): called once it's uncovered. Returns a cleanup. */
export function mountCover(el, kind, open) {
  return kind === "key" ? keyCover(el, open) : steamCover(el, open);
}

function steamCover(el, open) {
  const canvas = el.querySelector(".steam-glass"), photo = el.querySelector(":scope > img");
  // A hidden comment: its blurred copy (.c-fog) shows only where the canvas is still painted, so wiping clears the blur.
  const fog = el.querySelector(".c-fog");
  let frame = 0;
  const clear = el.querySelector(".c-clear"), inv = fog && document.createElement("canvas");
  const loaded = (c) => { const i = new Image(); i.src = c.toDataURL(); return i.decode().then(() => `url(${i.src})`, () => null); };
  const mask = async () => { // the blur where it's not wiped yet, the words where it is
    inv.width = canvas.width; inv.height = canvas.height;
    const x = inv.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, inv.width, inv.height);
    x.globalCompositeOperation = "destination-out"; x.drawImage(canvas, 0, 0);
    const [f, c] = await Promise.all([loaded(canvas), loaded(inv)]); // both ready first, so the words never flash
    frame = 0;
    if (!f || !c || done) return;
    fog.style.webkitMaskImage = fog.style.maskImage = f; clear.style.webkitMaskImage = clear.style.maskImage = c;
    el.classList.add("wiping");
  };
  const ctx = canvas.getContext("2d");
  const cols = 14, seen = new Set(), strokes = new Map();
  let W = 0, H = 0, dpr = 1, rows = 1, done = false, timer = 0;
  let brush = 34;
  const paint = () => {
    const r = canvas.getBoundingClientRect(); W = r.width; H = r.height; dpr = Math.min(2, devicePixelRatio || 1);
    brush = Math.min(34, Math.max(12, H * 0.6)); // a finger on a photo, smaller on a one-line comment
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); rows = Math.max(1, Math.round(cols * H / W)); seen.clear();
    ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = "#e9a8a4"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (fog) { el.classList.add("ready"); return; } // fully blurred until the first wipe
    if (steamArt.naturalWidth) {
      const s = Math.max(canvas.width / steamArt.naturalWidth, canvas.height / steamArt.naturalHeight), w = steamArt.naturalWidth * s, h = steamArt.naturalHeight * s;
      ctx.drawImage(steamArt, (canvas.width - w) * 0.3, (canvas.height - h) / 2, w, h);
    }
    el.classList.add("ready"); photo?.classList.remove("blurred"); // the glass hides it now
  };
  if (!steamArt.src) steamArt.src = "art/lock-steam.webp";
  (steamArt.complete ? Promise.resolve() : steamArt.decode()).catch(() => {}).then(() => { if (!done && el.isConnected) paint(); });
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
    if (last) { const n = Math.ceil(Math.hypot(p.x - last.x, p.y - last.y) / (brush / 3)); for (let i = 1; i <= n; i++) dab(last.x + (p.x - last.x) * i / n, last.y + (p.y - last.y) * i / n); }
    else dab(p.x, p.y);
    strokes.set(id, p);
    if (fog && !frame) frame = requestAnimationFrame(() => { mask(); });
    if (!done && seen.size >= cols * rows * 0.45) finish();
  };
  const finish = () => { done = true; el.classList.add("open"); timer = setTimeout(open, calm() ? 150 : 500); };
  canvas.addEventListener("pointerdown", (e) => { if (done) return; canvas.setPointerCapture?.(e.pointerId); wipe(e.pointerId, at(e)); });
  canvas.addEventListener("pointermove", (e) => { if (!done && strokes.has(e.pointerId)) wipe(e.pointerId, at(e)); });
  const up = (e) => strokes.delete(e.pointerId);
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("keydown", (e) => { if (!done && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); finish(); } });
  return () => { clearTimeout(timer); cancelAnimationFrame(frame); };
}

function keyCover(el, open) {
  const key = el.querySelector(".cover-key"), video = el.querySelector(".key-turn"), photo = el.querySelector(":scope > img");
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
