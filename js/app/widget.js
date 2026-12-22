// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Home-screen widgets (the Android app only). The pictures are drawn here, with the app's own colors,
// font, painted emoji, covers and holiday frames, and handed to the phone, which just shows them.
// One widget, "Us today": both of today's photos, and the line about your weather.
// Your partner's photo stays covered exactly as on Today: hidden until you've posted, and blurred or
// puzzle-locked ones under their cover. With the app lock on, both stay covered.
// Christmas lights can go round the edge; they twinkle (a few pictures the widget flips between).
import { inApp, toApp } from "./native.js";
import { api, state } from "./state.js";
import { isHidden, itemsOf, partner, partnerName, today } from "./helpers.js";
import { blurOn, keyFor, lockArt, steamFor } from "./blur.js";
import { puzzleLocked } from "./puzzles.js";
import { partnerWeather, weatherWords } from "./weather.js";
import { FRAMES, drawFrameUnder, frameEmoji } from "../features/frames.js";
import { holidayOn } from "../features/daily.js";
import { emojiArt, emojiArtReady, emojiImage, icon, weatherArt } from "../features/look.js";
import { esc, html } from "../features/html.js";
import { render } from "./views.js";
import { lockEnabled } from "../features/lock.js";
import { saveLocal } from "../features/storage.js";

// ---------- settings (Settings → Widget, just for this phone) ----------
export const WIDGET_KEY = "daily-us-widget";
const DEFAULTS = { frame: "auto", lights: "auto", twinkle: true, weather: true };
export function widgetPrefs() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(WIDGET_KEY) || "{}") }; } catch { return { ...DEFAULTS }; }
}
export function setWidgetPrefs(patch) {
  saveLocal(WIDGET_KEY, JSON.stringify({ ...widgetPrefs(), ...patch }));
  updateWidgets(0, true);
}

// The holiday frame "Auto" picks: the same frames as the photo editor's holidays.
const HOLIDAY_FRAME = { christmas: "christmas", hanukkah: "stars", newyear: "newyear", valentine: "valentine", stpatrick: "flowers",
  easter: "spring", july4: "july4", halloween: "halloween", thanksgiving: "fall" };
export const WIDGET_FRAMES = FRAMES.filter((f) => f.kind === "deco" || f.grad || f.stripes);
export function widgetFrame(p = widgetPrefs(), date = new Date()) {
  if (p.frame === "none") return null;
  const id = p.frame === "auto" ? HOLIDAY_FRAME[holidayOn(date, [])?.id] : p.frame;
  return WIDGET_FRAMES.find((f) => f.id === id) || null;
}
/** Christmas lights: "auto" puts them up from Dec 1 to Jan 6. */
export function lightsOn(p = widgetPrefs(), date = new Date()) {
  if (p.lights === "on") return true;
  if (p.lights !== "auto") return false;
  const m = date.getMonth(), d = date.getDate();
  return m === 11 || (m === 0 && d <= 6);
}

// ---------- drawing ----------
const W = 960, H = 480; // in pixels
const FONT = '"Great Vibes", cursive';
// Bulbs in the app's own colors (its accent, blush, warm gold, warm white), glossy like its painted icons.
const bulbColors = (c, look) => look === "satin" ? [c.accent, "#f2c46d", "#fff4e2", "#8e0f24", "#e0a64a"] // red satin: deep red, gold, pearl
  : [c.accent, "#ffb3c7", "#f6c56b", "#fff1d6", "#e8829b"];
const lookBg = () => document.documentElement.dataset.lookBg || ""; // "pink" | "satin" | "" (plain), as the app's background

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
function colors() {
  return { bg: css("--bg") || "#fff7f8", card: css("--card") || "#fff", text: css("--text") || "#2b1f24",
    muted: css("--muted") || "#8a7a80", accent: css("--accent") || "#f4577e", empty: css("--empty") || "#f5eaed" };
}

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
}

/** Draws an image to fill the box (cropping what doesn't fit), clipped to rounded corners. */
function cover(ctx, img, x, y, w, h, r, blur = 0) {
  ctx.save();
  rounded(ctx, x, y, w, h, r); ctx.clip();
  const iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
  const k = Math.max(w / iw, h / ih), dw = iw * k, dh = ih * k;
  if (blur) { ctx.filter = `blur(${blur}px)`; }
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function drawEmoji(ctx, e, x, y, size, weather = false) {
  const art = emojiImage(e, weather);
  if (art) ctx.drawImage(art.img, art.sx, art.sy, art.sw, art.sh, x, y - size / 2, size, size);
  else { ctx.save(); ctx.font = `${size * 0.85}px sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(e, x, y); ctx.restore(); }
  return size;
}

/** Text that fits in maxW: made smaller first, then shortened with "…". */
function fitText(ctx, text, maxW, size, min = size * 0.7) {
  let s = size;
  ctx.font = `${s}px ${FONT}`;
  while (ctx.measureText(text).width > maxW && s > min) { s -= 1; ctx.font = `${s}px ${FONT}`; }
  let t = text;
  while (t.length > 1 && ctx.measureText(t).width > maxW) t = t.slice(0, -2) + "…";
  return t;
}

const loadArt = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
async function loadPhoto(path) {
  try { return await createImageBitmap(await api.loadImage(path)); } catch { return null; }
}

/** What one person's tile shows today. */
async function tileFor(uid) {
  const item = itemsOf(today(), uid)[0];
  if (!item) { const look = document.documentElement.dataset.lookEmpty; return { kind: "empty", img: look ? await loadArt(`art/empty-${look}.webp`) : null }; }
  const theirs = uid !== state.userId;
  const hidden = theirs && isHidden(item);
  const covered = hidden || blurOn(item) || puzzleLocked(item) || lockEnabled();
  if (!covered) return { kind: "photo", img: await loadPhoto(item.path) };
  const art = lockArt(uid);
  if (art) return { kind: "cover", img: await loadArt(art === "art-key" ? keyFor(item.path) : steamFor(item.path)), hidden };
  return { kind: "blur", img: hidden ? null : await loadPhoto(item.path), hidden }; // no cover art yet: the photo, blurred
}

function drawTile(ctx, t, x, y, w, h, c) {
  const r = Math.round(Math.min(w, h) * 0.1);
  ctx.save();
  rounded(ctx, x, y, w, h, r); ctx.fillStyle = c.empty; ctx.fill();
  if (t.img) cover(ctx, t.img, x, y, w, h, r, t.kind === "blur" ? 26 : 0);
  if (t.kind === "empty") {
    const s = Math.min(w, h) * 0.26;
    if (t.img) cover(ctx, t.img, x, y, w, h, r); // the look's empty-spot picture, as on Today
    drawEmoji(ctx, "📷", x + w / 2 - s / 2, y + h / 2 - s * 0.4, s);
    ctx.fillStyle = t.img ? "#fff" : c.muted; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, "Not yet", w * 0.8, s * 0.55), x + w / 2, y + h / 2 + s * 0.6);
  }
  if (t.hidden) { // the same words as Today: post yours to see theirs
    ctx.fillStyle = "rgba(0,0,0,.28)"; rounded(ctx, x, y, w, h, r); ctx.fill();
    const s = Math.min(w, h) * 0.2;
    drawEmoji(ctx, "🔒", x + w / 2 - s / 2, y + h / 2 - s * 0.3, s);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, "Post yours to see", w * 0.86, s * 0.62), x + w / 2, y + h / 2 + s * 0.6);
  }
  ctx.restore();
}

/** The card behind everything: the app's background, with the holiday frame (if any) round it. Returns the inside box. */
function drawCard(ctx, w, h, frame, c, lights = false, bgArt = null) {
  ctx.clearRect(0, 0, w, h);
  const R = Math.round(Math.min(w, h) * 0.09);
  ctx.save(); rounded(ctx, 0, 0, w, h, R); ctx.clip();
  let inset = 0;
  if (frame && !lights) { // a holiday frame round the edge (the lights take its place in December)
    inset = Math.round(Math.min(w, h) * 0.075);
    drawFrameUnder(ctx, { W: w, H: h, x: inset, y: inset, spec: frame });
    rounded(ctx, inset, inset, w - 2 * inset, h - 2 * inset, Math.max(8, R - inset * 0.6)); ctx.clip();
  }
  // the app's own background, as on Today: its picture (pink hearts or red satin) under the same pale wash
  ctx.fillStyle = c.bg; ctx.fillRect(0, 0, w, h);
  if (bgArt) { cover(ctx, bgArt, 0, 0, w, h, 0); ctx.globalAlpha = 0.8; ctx.fillStyle = c.bg; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }
  ctx.restore();
  return inset;
}

/** One picture of the lights round the edge; `phase` changes which bulbs are bright, so flipping between them twinkles. */
export function drawLights(w, h, phase, c = colors(), look = lookBg()) {
  const cv = Object.assign(document.createElement("canvas"), { width: w, height: h }), ctx = cv.getContext("2d");
  const m = Math.round(Math.min(w, h) * 0.035), sag = m * 0.55, step = Math.min(w, h) * 0.085;
  const pts = []; // along the edge, clockwise
  const edge = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / step));
    for (let i = 0; i < n; i++) pts.push({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n, dx: (x1 - x0) / len, dy: (y1 - y0) / len });
  };
  edge(m, m, w - m, m); edge(w - m, m, w - m, h - m); edge(w - m, h - m, m, h - m); edge(m, h - m, m, m);
  // the wire: a little dip between each pair of bulbs
  ctx.strokeStyle = "#c99a86"; ctx.lineWidth = Math.max(2, m * 0.14); ctx.lineCap = "round"; // a thin rose-gold wire
  ctx.beginPath();
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], nx = -p.dy, ny = p.dx; // inward
    if (i === 0) ctx.moveTo(p.x, p.y);
    ctx.quadraticCurveTo((p.x + q.x) / 2 + nx * sag, (p.y + q.y) / 2 + ny * sag, q.x, q.y);
  });
  ctx.stroke();
  // the bulbs, hanging inward from the wire
  const bw = m * 0.7, bh = m * 1.2;
  const bulb = () => { // a C9 bulb: round shoulders, a soft point at the tip
    ctx.beginPath(); ctx.moveTo(0, bh * 0.08);
    ctx.bezierCurveTo(bw * 0.62, bh * 0.12, bw * 0.55, bh * 0.78, 0, bh * 1.02);
    ctx.bezierCurveTo(-bw * 0.55, bh * 0.78, -bw * 0.62, bh * 0.12, 0, bh * 0.08); ctx.closePath();
  };
  pts.forEach((p, i) => {
    const cols = bulbColors(c, look), col = cols[i % cols.length];
    const lit = (i * 7 + phase * 3) % 5 !== 0; // most on; a different few dim in each picture
    const nx = -p.dy, ny = p.dx, ang = Math.atan2(ny, nx) - Math.PI / 2;
    ctx.save(); ctx.translate(p.x + nx * m * 0.2, p.y + ny * m * 0.2); ctx.rotate(ang);
    if (lit) { // the glow around it
      const halo = ctx.createRadialGradient(0, bh * 0.55, 0, 0, bh * 0.55, bh * 1.3);
      halo.addColorStop(0, col); halo.addColorStop(1, "rgba(255,255,255,0)");
      ctx.globalAlpha = 0.45; ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, bh * 0.55, bh * 1.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = lit ? 1 : 0.5;
    const gl = ctx.createRadialGradient(-bw * 0.18, bh * 0.35, bw * 0.04, 0, bh * 0.55, bh * 0.62); // glass, lit from the top left
    gl.addColorStop(0, "#fff"); gl.addColorStop(0.3, col); gl.addColorStop(1, col);
    ctx.fillStyle = gl; bulb(); ctx.fill();
    const rim = ctx.createRadialGradient(-bw * 0.1, bh * 0.45, bh * 0.2, 0, bh * 0.55, bh * 0.6); // rounder: a little shade at the edge
    rim.addColorStop(0, "rgba(0,0,0,0)"); rim.addColorStop(1, "rgba(80,30,40,.28)");
    ctx.fillStyle = rim; bulb(); ctx.fill();
    ctx.globalAlpha = lit ? 0.85 : 0.35; ctx.fillStyle = "#fff"; // the shine
    ctx.beginPath(); ctx.ellipse(-bw * 0.17, bh * 0.36, bw * 0.09, bh * 0.16, -0.35, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    const cap = ctx.createLinearGradient(-bw * 0.3, 0, bw * 0.3, 0); // a rose-gold cap
    cap.addColorStop(0, "#c99a86"); cap.addColorStop(0.45, "#f3dcd0"); cap.addColorStop(1, "#b9846f");
    ctx.fillStyle = cap; rounded(ctx, -bw * 0.28, -bh * 0.14, bw * 0.56, bh * 0.26, bw * 0.1); ctx.fill();
    ctx.restore();
  });
  return cv;
}

/** The widget picture, plus the lights over it (or none). Exported for the tests. */
export async function drawWidgets(p = widgetPrefs()) {
  await document.fonts?.load?.(`40px ${FONT}`).catch(() => {}); // no font yet: the phone uses its own for now
  const c = colors(), frame = widgetFrame(p), lights = lightsOn(p);
  const mine = state.weather?.[state.userId], theirs = partnerWeather();
  const words = p.weather && state.weatherEnabled && partner() ? weatherWords(mine, theirs) : null;
  await Promise.all([emojiArtReady(["📷", "🔒", ...frameEmoji(frame?.id)]), words ? emojiArtReady([words.emoji], true) : null]);
  const other = partner()?.user_id;
  const [me, them] = await Promise.all([tileFor(state.userId), other ? tileFor(other) : { kind: "empty" }]);
  const theirName = partner() ? partnerName() : "…";

  // wide: date, both photos, the weather line
  const wide = Object.assign(document.createElement("canvas"), { width: W, height: H }), w = wide.getContext("2d");
  const look = lookBg(), bgArt = look ? await loadArt(`art/bg-${look}.webp`) : null;
  const inW = drawCard(w, W, H, frame, c, lights, bgArt) + (lights ? H * 0.11 : H * 0.05);
  const top = inW, headH = H * 0.11, lineH = words ? H * 0.08 : 0, nameH = H * 0.1, gap = H * 0.03;
  w.textBaseline = "middle"; w.textAlign = "left";
  w.fillStyle = c.text; w.font = `${headH * 0.9}px ${FONT}`; w.fillText("Daily Us", inW, top + headH / 2); // the app's name, in its title script
  w.fillStyle = c.muted; w.textAlign = "right"; w.font = `${headH * 0.5}px ${FONT}`;
  w.fillText(new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }), W - inW, top + headH / 2);
  if (words) { // the line about your weather, in the accent color, as on Today
    const y = top + headH + lineH / 2, size = lineH * 0.8;
    w.fillStyle = c.accent; w.textAlign = "left";
    const t = fitText(w, words.text, W - 2 * inW - size * 1.4, lineH * 0.8), tw = w.measureText(t).width;
    if (words.lead) { drawEmoji(w, words.emoji, inW, y, size, true); w.fillText(t, inW + size * 1.2, y); }
    else { w.fillText(t, inW, y); drawEmoji(w, words.emoji, inW + tw + size * 0.3, y, size, true); }
  }
  const tileY = top + headH + lineH + gap * 0.5, tileH = H - tileY - inW - nameH, tileW = (W - 2 * inW - gap) / 2;
  drawTile(w, me, inW, tileY, tileW, tileH, c);
  drawTile(w, them, inW + tileW + gap, tileY, tileW, tileH, c);
  w.fillStyle = c.text; w.textAlign = "left"; // the names under the photos
  for (const [x, name] of [[inW, "You"], [inW + tileW + gap, theirName]]) w.fillText(fitText(w, name, tileW * 0.9, nameH * 0.62), x + nameH * 0.1, tileY + tileH + nameH * 0.5);

  const phases = lights ? (p.twinkle ? [0, 1, 2] : [0]) : [];
  return { wide, wideLights: phases.map((k) => drawLights(W, H, k, c, look)),
    tiles: { me: me.kind, them: them.kind, hidden: !!them.hidden }, frame: frame?.id || null };
}

const png = (cv) => cv.toDataURL("image/png").split(",")[1];

/** Everything a widget picture depends on: when none of it has changed, there's nothing to redraw. */
function widgetSignature() {
  const day = today(), ids = [state.userId, partner()?.user_id];
  const items = ids.map((u) => { const it = u && itemsOf(day, u)[0]; return it ? [it.path, blurOn(it), puzzleLocked(it), isHidden(it)] : null; });
  return JSON.stringify([day, items, state.covers, state.weather, state.weatherEnabled, partnerName(), widgetPrefs(), lockEnabled(),
    document.documentElement.dataset.theme, document.documentElement.className, localStorage.getItem("daily-us-look")]);
}

let timer = null, running = null, sent = "";
/** Redraws the widgets and hands them to the phone (only inside the Android app). Calls close together make one.
 * Skipped when nothing they show has changed since last time, unless `force`. */
export function updateWidgets(wait = 1500, force = false) {
  if (!inApp || !state.userId) return Promise.resolve(false);
  if (!force && widgetSignature() === sent) return Promise.resolve(true);
  clearTimeout(timer);
  return new Promise((done) => {
    timer = setTimeout(async () => {
      await running;
      running = (async () => {
        try {
          const sig = widgetSignature(), d = await drawWidgets();
          const r = await toApp("widgets", { wide: png(d.wide), wideLights: d.wideLights.map(png) }, 30000);
          if (r?.ok) sent = sig;
          return !!r?.ok;
        } catch { return false; }
      })();
      done(await running);
    }, wait);
  });
}

// ---------- Settings → Widget (only in the Android app) ----------
const LIGHTS = [["auto", "Dec 1 – Jan 6"], ["on", "Always"], ["off", "Off"]];
export function widgetCard() {
  if (!inApp) return "";
  const p = widgetPrefs(), frame = widgetFrame(p);
  return html`<div class="card notif group-card widget-card"><h2>${icon("star", "⭐")} Widget</h2>
    <div class="card"><h2>${icon("eye", "👀")} Preview</h2>
      <img id="widget-preview" class="widget-preview" alt="How the widget looks right now">
      <p class="muted small">Long-press the home screen, tap Widgets and find Daily Us to add it.</p></div>
    <div class="card"><h2>${emojiArt("🖼️")} Frame</h2>
      <label class="switch-row"><span><b>Holiday frame</b><span class="muted small">${p.frame === "auto"
        ? (frame ? html`${esc(frame.label)} right now` : "Plain until the next holiday")
        : "The same one all year"}</span></span>
        <select data-widget="frame">
          <option value="auto" ${p.frame === "auto" ? "selected" : ""}>Holidays</option>
          <option value="none" ${p.frame === "none" ? "selected" : ""}>None</option>
          ${WIDGET_FRAMES.map((f) => html`<option value="${f.id}" ${p.frame === f.id ? "selected" : ""}>${esc(f.label)}</option>`).joinHtml("")}
        </select></label></div>
    <div class="card"><h2>${emojiArt("🎄")} Christmas lights</h2>
      <div class="segmented" role="radiogroup" aria-label="Christmas lights">${LIGHTS.map(([id, label]) => html`<button
        class="${p.lights === id ? "on" : ""}" role="radio" aria-checked="${p.lights === id}" data-action="widget-lights"
        data-v="${id}">${label}</button>`).joinHtml("")}</div>
      <label class="switch-row"><span><b>Twinkle</b><span class="muted small">The bulbs blink on and off.</span></span>
        <input type="checkbox" class="switch" data-widget="twinkle" ${p.twinkle ? "checked" : ""}></label></div>
    <div class="card"><h2>${weatherArt("⛅")} Weather</h2>
      <label class="switch-row"><span><b>Our weather line</b><span class="muted small">The line under your photos, like on Today.</span></span>
        <input type="checkbox" class="switch" data-widget="weather" ${p.weather ? "checked" : ""}></label></div>
    <p class="muted small group-note">${lockEnabled()
      ? "Your app lock is on, so both photos stay covered on the widget."
      : `${esc(partnerName())}'s photo stays covered on the widget just like on Today.`}</p></div>`;
}

/** A switch or list in the Widget settings changed. */
export function widgetChange(el) {
  const key = el.dataset.widget;
  if (!(key in DEFAULTS)) return;
  setWidgetPrefs({ [key]: el.type === "checkbox" ? el.checked : el.value });
}
export const actions = {
  "widget-lights": (el) => { if (LIGHTS.some(([id]) => id === el.dataset.v)) { setWidgetPrefs({ lights: el.dataset.v }); render({ quiet: true }); } },
};

let previewUrl = null;
/** Fills the preview in Settings with the wide widget as it looks now. */
export async function showWidgetPreview(root) {
  const img = root.querySelector("#widget-preview");
  if (!img || img.closest(".folded")) return;
  const d = await drawWidgets();
  const cv = document.createElement("canvas");
  cv.width = d.wide.width; cv.height = d.wide.height;
  const ctx = cv.getContext("2d");
  ctx.drawImage(d.wide, 0, 0);
  if (d.wideLights[0]) ctx.drawImage(d.wideLights[0], 0, 0);
  const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
  if (!blob || !img.isConnected) return;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  img.src = previewUrl = URL.createObjectURL(blob);
}
