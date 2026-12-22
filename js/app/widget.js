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
const bulbColors = (c) => [c.accent, "#ffb3c7", "#f6c56b", "#fff1d6", "#e8829b"];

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
  if (!item) return { kind: "empty" };
  const theirs = uid !== state.userId;
  const hidden = theirs && isHidden(item);
  const covered = hidden || blurOn(item) || puzzleLocked(item) || lockEnabled();
  if (!covered) return { kind: "photo", img: await loadPhoto(item.path) };
  const art = lockArt(uid);
  if (art) return { kind: "cover", img: await loadArt(art === "art-key" ? keyFor(item.path) : steamFor(item.path)), hidden };
  return { kind: "blur", img: hidden ? null : await loadPhoto(item.path), hidden }; // no cover art yet: the photo, blurred
}

function drawTile(ctx, t, x, y, w, h, label, c) {
  const r = Math.round(Math.min(w, h) * 0.1);
  ctx.save();
  rounded(ctx, x, y, w, h, r); ctx.fillStyle = c.empty; ctx.fill();
  if (t.img) cover(ctx, t.img, x, y, w, h, r, t.kind === "blur" ? 26 : 0);
  if (t.kind === "empty") {
    const s = Math.min(w, h) * 0.26;
    drawEmoji(ctx, "📷", x + w / 2 - s / 2, y + h / 2 - s * 0.4, s);
    ctx.fillStyle = c.muted; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, "Not yet", w * 0.8, s * 0.55), x + w / 2, y + h / 2 + s * 0.6);
  }
  if (t.hidden) { // the same words as Today: post yours to see theirs
    ctx.fillStyle = "rgba(0,0,0,.28)"; rounded(ctx, x, y, w, h, r); ctx.fill();
    const s = Math.min(w, h) * 0.2;
    drawEmoji(ctx, "🔒", x + w / 2 - s / 2, y + h / 2 - s * 0.3, s);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(fitText(ctx, "Post yours to see", w * 0.86, s * 0.62), x + w / 2, y + h / 2 + s * 0.6);
  }
  // the name, on a soft label in the corner
  const fs = Math.round(h * 0.095);
  ctx.font = `${fs}px ${FONT}`;
  const name = fitText(ctx, label, w * 0.7, fs), nw = ctx.measureText(name).width;
  ctx.fillStyle = "rgba(0,0,0,.38)"; rounded(ctx, x + fs * 0.4, y + h - fs * 1.75, nw + fs * 0.9, fs * 1.35, fs * 0.67); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText(name, x + fs * 0.85, y + h - fs * 1.05);
  ctx.restore();
}

/** The card behind everything: the holiday frame (if any) round the theme's color. Returns the inside box. */
function drawCard(ctx, w, h, frame, c, lights = false) {
  ctx.clearRect(0, 0, w, h);
  const R = Math.round(Math.min(w, h) * 0.09);
  ctx.save(); rounded(ctx, 0, 0, w, h, R); ctx.clip();
  let inset = 0;
  if (frame) {
    inset = Math.round(Math.min(w, h) * 0.075);
    if (lights) { // under the lights: a soft band in the app's colors, like its cards
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, c.empty); g.addColorStop(1, c.card);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    } else drawFrameUnder(ctx, { W: w, H: h, x: inset, y: inset, spec: frame });
  }
  ctx.fillStyle = c.bg; rounded(ctx, inset, inset, w - 2 * inset, h - 2 * inset, Math.max(8, R - inset * 0.6)); ctx.fill();
  ctx.restore();
  return inset;
}

/** One picture of the lights round the edge; `phase` changes which bulbs are bright, so flipping between them twinkles. */
export function drawLights(w, h, phase, c = colors()) {
  const cv = Object.assign(document.createElement("canvas"), { width: w, height: h }), ctx = cv.getContext("2d");
  const m = Math.round(Math.min(w, h) * 0.035), sag = m * 0.55, step = Math.min(w, h) * 0.085;
  const pts = []; // along the edge, clockwise
  const edge = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / step));
    for (let i = 0; i < n; i++) pts.push({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n, dx: (x1 - x0) / len, dy: (y1 - y0) / len });
  };
  edge(m, m, w - m, m); edge(w - m, m, w - m, h - m); edge(w - m, h - m, m, h - m); edge(m, h - m, m, m);
  // the wire: a little dip between each pair of bulbs
  ctx.strokeStyle = "#c99a86"; ctx.lineWidth = Math.max(2, m * 0.14); // a thin rose-gold wire ctx.lineCap = "round";
  ctx.beginPath();
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], nx = -p.dy, ny = p.dx; // inward
    if (i === 0) ctx.moveTo(p.x, p.y);
    ctx.quadraticCurveTo((p.x + q.x) / 2 + nx * sag, (p.y + q.y) / 2 + ny * sag, q.x, q.y);
  });
  ctx.stroke();
  // the bulbs, hanging inward from the wire
  const bw = m * 0.62, bh = m * 1.05;
  pts.forEach((p, i) => {
    const cols = bulbColors(c), col = cols[i % cols.length];
    const lit = (i * 7 + phase * 3) % 5 !== 0; // most on; a different few dim in each picture
    const nx = -p.dy, ny = p.dx, ang = Math.atan2(ny, nx) - Math.PI / 2;
    ctx.save(); ctx.translate(p.x + nx * m * 0.2, p.y + ny * m * 0.2); ctx.rotate(ang);
    ctx.fillStyle = "#d9b8a8"; rounded(ctx, -bw * 0.32, -bh * 0.12, bw * 0.64, bh * 0.3, bw * 0.12); ctx.fill(); // a rose-gold cap
    if (lit) { ctx.shadowColor = col; ctx.shadowBlur = m * 1.1; }
    ctx.globalAlpha = lit ? 1 : 0.45;
    const gl = ctx.createRadialGradient(-bw * 0.15, bh * 0.38, bw * 0.05, 0, bh * 0.55, bh * 0.6); // glossy, lit from the top left
    gl.addColorStop(0, "#fff"); gl.addColorStop(0.35, col); gl.addColorStop(1, col);
    ctx.fillStyle = gl;
    ctx.beginPath(); ctx.ellipse(0, bh * 0.55, bw / 2, bh * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0; ctx.globalAlpha = lit ? 0.75 : 0.25; ctx.fillStyle = "#fff"; // a shine
    ctx.beginPath(); ctx.ellipse(-bw * 0.15, bh * 0.4, bw * 0.12, bh * 0.18, -0.4, 0, Math.PI * 2); ctx.fill();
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
  const inW = drawCard(w, W, H, frame, c, lights) + (lights ? H * 0.05 : H * 0.035);
  const top = inW + H * 0.02, headH = H * 0.11, lineH = words ? H * 0.12 : 0;
  w.fillStyle = c.accent; w.textBaseline = "middle"; w.textAlign = "left"; w.font = `${headH * 0.85}px ${FONT}`;
  w.fillText("Daily Us", inW + H * 0.02, top + headH / 2);
  w.fillStyle = c.muted; w.textAlign = "right"; w.font = `${headH * 0.7}px ${FONT}`;
  w.fillText(new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }), W - inW - H * 0.02, top + headH / 2);
  const gap = H * 0.035, tileY = top + headH + gap * 0.5, tileH = H - tileY - inW - lineH - (words ? gap * 0.6 : 0);
  const tileW = (W - 2 * inW - gap) / 2;
  drawTile(w, me, inW, tileY, tileW, tileH, "You", c);
  drawTile(w, them, inW + tileW + gap, tileY, tileW, tileH, theirName, c);
  if (words) {
    const y = H - inW - lineH / 2, size = lineH * 0.72;
    w.fillStyle = c.accent; w.textAlign = "left"; // pink, like the line on Today
    const t = fitText(w, words.text, W - 2 * inW - size * 1.6, lineH * 0.7), tw = w.measureText(t).width;
    const x0 = (W - tw - size * 1.2) / 2;
    if (words.lead) { drawEmoji(w, words.emoji, x0, y, size, true); w.fillText(t, x0 + size * 1.2, y); }
    else { w.fillText(t, x0, y); drawEmoji(w, words.emoji, x0 + tw + size * 0.2, y, size, true); }
  }

  const phases = lights ? (p.twinkle ? [0, 1, 2] : [0]) : [];
  return { wide, wideLights: phases.map((k) => drawLights(W, H, k, c)),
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
