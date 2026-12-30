// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Home-screen widgets (the Android app only). The pictures are drawn here, with the app's own colors,
// font, painted emoji, covers and holiday frames, and handed to the phone, which just shows them.
// One widget, "Us today": both of today's photos, and the line about your weather.
// Your partner's photo stays covered exactly as on Today: hidden until you've posted, and blurred or
// puzzle-locked ones under their cover. With the app lock on, both stay covered.
// Christmas lights can go round the edge; they twinkle (a few pictures the widget flips between).
import { moodOf } from "./checkin.js";
import { appHas, appVersion, appVersionReady, inApp, toApp } from "./native.js";
import { logged, reportError } from "./errors.js";
import { PAINTED, drawGlow, paintedSrc } from "./widget-art.js";
import { api, state } from "./state.js";
import { isHidden, itemsOf, partner, partnerName, streak, today } from "./helpers.js";
import { blurOn } from "./blur.js";
import { coverKind, coverPicture } from "./cover-kinds.js";
import { puzzleLocked } from "./puzzles.js";
import { lockEnabled } from "../features/lock.js";
import { partnerWeather, weatherWords } from "./weather.js";
import { tileLine } from "./daily-lines.js";
import { forecastFor, skyEmoji } from "../features/weather.js";
import { BOARD_GAMES, boardTurn, latestRound } from "./boards.js";
import { FRAMES, drawFrameUnder, frameEmoji } from "../features/frames.js";
import { daysUntil, holidayOn, onThisDay, questionFor } from "../features/daily.js";
import { emojiArtReady, emojiImage } from "../features/look.js";
import { saveLocal } from "../features/storage.js";

/** The widget's time: always 12-hour ("9:05 PM"), even on a phone set to 24-hour. */
export const clockText = (d, timeZone, locales = []) => d.toLocaleTimeString(locales, { hour: "numeric", minute: "2-digit", hour12: true, timeZone });

// ---------- settings (Settings → Widget, just for this phone) ----------

export const WIDGET_KEY = "daily-us-widget";
export const DEFAULTS = { frame: "auto", lights: "auto", twinkle: true, weather: true, left: "weather", right: "games", title: "them", time: true, note: true, date: true };
/** What each side of the widget can show (she picks in Settings → Look → Widget). */
export const SLOTS = [["weather", "Their weather"], ["games", "Game of the day"], ["theirs", "Their photo today"], ["mine", "My photo today"],
  ["note", "Love note"], ["question", "Question of the day"], ["memory", "On this day"], ["bucket", "Bucket list"], ["mood", "Our moods"],
  ["streak", "Our streak"], ["countdown", "Next countdown"], ["none", "Nothing"]];
/** What the top left shows. */
export const TITLES = [["them", "Their name"], ["us", "Both our names"], ["app", "Daily Us"], ["none", "Nothing"]];
export function widgetPrefs() {
  // no Lights choice any more (Twinkle is the one switch): an old saved "off" or "on" no longer applies
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(WIDGET_KEY) || "{}"), lights: "auto" }; } catch { return { ...DEFAULTS }; }
}
export function setWidgetPrefs(patch) {
  saveLocal(WIDGET_KEY, JSON.stringify({ ...widgetPrefs(), ...patch }));
  updateWidgets(0, true);
}

// The holiday frame "Auto" picks: every holiday has its own painting.
const HOLIDAY_FRAME = { christmas: "christmas", hanukkah: "hanukkah", newyear: "newyear", valentine: "valentine", stpatrick: "stpatrick",
  easter: "easter", july4: "july4", halloween: "halloween", thanksgiving: "thanksgiving" };
export const WIDGET_FRAMES = Object.entries(PAINTED).map(([id, f]) => ({ id, label: f.label }));
const drawnFrame = (id) => FRAMES.find((f) => f.id === id && (f.kind === "deco" || f.grad || f.stripes)) || null; // if a painting can't load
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

// ---------- what the widget shows ----------
/** The widget's games side: the board game waiting on her, else the one going, else an invitation. */
export function boardStatus() {
  const turn = BOARD_GAMES.find(([k]) => boardTurn(k));
  if (turn) return { kind: turn[0], name: turn[1], status: "Your move", turn: true };
  const going = BOARD_GAMES.find(([k]) => { const r = latestRound(k); return r && !r.finished_at; });
  if (going) return { kind: going[0], name: going[1], status: `Waiting for ${partnerName()}`, turn: false };
  return { kind: null, name: "Games", status: "", turn: false }; // nothing going: just the name
}
/** Today's love note to you, if there is one. */
export function noteToday() { const d = today(); return (state.notes || []).find((n) => n.to_user === state.userId && n.day === d) || null; }
/** A love note to you for today, still sealed because you haven't posted. Only that it's there: never its words. */
export function noteWaiting() {
  const d = today();
  if (itemsOf(d, state.userId).length) return false;
  return (state.notes || []).some((n) => n.to_user === state.userId && n.day === d);
}
const validTz = (tz) => { try { return typeof tz === "string" && tz.length < 64 && !!new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { return false; } };

// ---------- drawing ----------
const W = 960, H = 480; // in pixels
const FONT = '"Great Vibes", cursive';
const SIZE_ADJUST = 1.35; // the font's size-adjust (css/01-base.css): the phone's own text is drawn this much bigger to match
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
  const kind = coverKind(uid);
  if (kind) return { kind: "cover", img: await loadArt(coverPicture(kind)), hidden };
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
    ctx.fillText(fitText(ctx, tileLine("locked", partner() ? partnerName() : ""), w * 0.86, s * 0.62), x + w / 2, y + h / 2 + s * 0.6);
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

export const GLOW_MS = 120;
const GLOW_STEPS = 16; // a full twinkle about every 2 seconds
/** The painted frame across the whole card, over the app's own background (as on Today). Returns the inside margin. */
function drawPainted(ctx, w, h, art, inset, c, bgArt) {
  ctx.clearRect(0, 0, w, h);
  ctx.save(); rounded(ctx, 0, 0, w, h, Math.round(Math.min(w, h) * 0.09)); ctx.clip();
  ctx.fillStyle = c.bg; ctx.fillRect(0, 0, w, h);
  if (bgArt) { cover(ctx, bgArt, 0, 0, w, h, 0); ctx.globalAlpha = 0.8; ctx.fillStyle = c.bg; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }
  ctx.drawImage(art, 0, 0, w, h); ctx.restore();
  return Math.round(h * inset);
}
const paintedCache = new Map();
/** A painted frame with its plain cream middle (and corners) made see-through, so her background shows inside. */
async function loadPainted(src) {
  if (paintedCache.has(src)) return paintedCache.get(src);
  const img = await loadArt(src);
  if (!img) return null;
  const cv = Object.assign(document.createElement("canvas"), { width: img.naturalWidth, height: img.naturalHeight }), ctx = cv.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, cv.width, cv.height), px = d.data;
  const CW = cv.width, CH = cv.height, mid = ((CH >> 1) * CW + (CW >> 1)) * 4, [cr, cg, cb] = [px[mid], px[mid + 1], px[mid + 2]]; // the plain middle's colour
  const far = (i) => Math.max(Math.abs(px[i] - cr), Math.abs(px[i + 1] - cg), Math.abs(px[i + 2] - cb));
  // only the plain middle goes see-through: spread out from the centre over pixels close to its colour, so white
  // highlights inside the painting itself stay
  const seen = new Uint8Array(CW * CH), stack = [(CH >> 1) * CW + (CW >> 1), 0, CW - 1, (CH - 1) * CW, CH * CW - 1].filter((n, k) => !k || far(n * 4) < 32); // the middle, and any plain corners
  stack.forEach((n) => { seen[n] = 1; });
  while (stack.length) {
    const n = stack.pop(), i = n * 4, f = far(i);
    px[i + 3] = Math.round(px[i + 3] * Math.min(1, Math.max(0, (f - 10) / 22)));
    if (f >= 32) continue; // the painting's edge: fade it a little, go no further
    const x = n % CW;
    for (const m of [x > 0 ? n - 1 : -1, x < CW - 1 ? n + 1 : -1, n - CW, n + CW]) if (m >= 0 && m < CW * CH && !seen[m]) { seen[m] = 1; stack.push(m); }
  }
  ctx.putImageData(d, 0, 0); paintedCache.set(src, cv);
  return cv;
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
/** The widget's card: her background picture and the frame (painted, drawn, or none). Returns where the inside starts. */
async function backdrop(w, p, c, frame, lights) {
  const look = lookBg(), bgArt = look ? await loadArt(`art/bg-${look}.webp`) : null;
  // the painted frame (11labs): on Holidays, the Christmas garland while the lights are up; a frame she picked always shows
  const pid = lights && p.frame === "auto" ? "christmas" : frame?.id, painted = pid ? PAINTED[pid] : null, paintedArt = painted ? await loadPainted(paintedSrc(pid)) : null;
  const inW = paintedArt ? drawPainted(w, W, H, paintedArt, painted.inset, c, bgArt) // no painting (offline): the drawn frame, if there is one
    : Math.max(drawCard(w, W, H, drawnFrame(pid), c, lights, bgArt) + H * 0.05, H * 0.11); // the same spacing with or without lights, so the live clock lines up
  return { inW, bgArt, pid, painted, paintedArt, look };
}

/** The flip side of the widget (app 2.3): their forecast, the next hours and the coming days, in place of the photos
 *  side. Null when there's no forecast to draw (no weather shared, or NOAA didn't answer). */
async function drawForecast(p, c, frame, lights, why) {
  const wx = state.weatherEnabled ? partnerWeather() : null;
  if (!wx?.fc || !wx?.hr) {
    why.push(`no forecast: ${!state.weatherEnabled ? "weather is off on this phone" : !wx ? "no weather shared from them" : "their weather has no forecast links"}`);
    return null;
  }
  const f = await forecastFor(wx.fc, wx.hr).catch(logged("widget: forecast"));
  if (!f?.hours?.length) { why.push(`no forecast: NOAA ${f ? "sent no hours" : "didn't answer"}`); return null; }
  const tz = validTz(wx.tz) ? wx.tz : undefined, hours = f.hours.slice(0, 6), days = f.days.slice(0, 6); // six and six, so each day sits under an hour
  await emojiArtReady([...hours, ...days].map((x) => skyEmoji(x.sky, x.day)), true);
  const cv = Object.assign(document.createElement("canvas"), { width: W, height: H }), w = cv.getContext("2d");
  const { inW } = await backdrop(w, p, c, frame, lights);
  const headH = H * 0.11, top = inW, x0 = inW, x1 = W - inW, span = x1 - x0;
  w.textBaseline = "middle"; w.textAlign = "left"; w.fillStyle = c.text; w.font = `${headH * 0.9}px ${FONT}`;
  w.fillText(fitText(w, `Weather where ${partnerName()} is`, span * 0.6, headH * 0.9), x0, top + headH / 2);
  if (wx.town) { w.textAlign = "right"; w.fillStyle = c.muted; w.font = `${headH * 0.5}px ${FONT}`; w.fillText(fitText(w, String(wx.town), span * 0.38, headH * 0.5), x1, top + headH / 2); }
  const row = (list, y, h, label, value) => list.forEach((x, i) => { // one column each: the label, the painted sky, the temperature
    const cx = x0 + span * (i + 0.5) / list.length, ic = h * 0.42, colW = span / list.length * 0.92; // text shrinks to fit its column (100° 99°, -2° -10°)
    w.textAlign = "center"; w.fillStyle = c.muted; w.fillText(fitText(w, label(x, i), colW, h * 0.2, h * 0.12), cx, y + h * 0.12);
    drawEmoji(w, skyEmoji(x.sky, x.day), cx - ic / 2, y + h * 0.46, ic, true);
    w.fillStyle = c.text; w.fillText(fitText(w, value(x), colW, h * 0.24, h * 0.14), cx, y + h * 0.85);
  });
  const deg = (n) => (n == null ? "" : `${Math.round(Number(n))}°`);
  const hourOf = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", hour12: true, timeZone: tz });
  // the hours on top, the days dropped to the bottom with room and a faint line between, each centered in its half
  const y0 = top + headH + H * 0.015, restH = H - inW - y0, gapH = restH * 0.17, rowH = (restH - gapH) / 2;
  row(hours, y0, rowH, (x, i) => (i ? hourOf(x.t) : "Now"), (x) => deg(x.temp));
  w.save(); w.globalAlpha = 0.35; w.strokeStyle = c.muted; w.lineWidth = 2; w.beginPath();
  w.moveTo(x0 + span * 0.04, y0 + rowH + gapH * 0.3); w.lineTo(x1 - span * 0.04, y0 + rowH + gapH * 0.3); w.stroke(); w.restore();
  row(days, y0 + rowH + gapH, rowH, (x) => (/^(Today|This|Tonight)\b/.test(String(x.name)) ? "Today" : String(x.name).slice(0, 3)), (x) => [deg(x.hi), deg(x.lo)].filter(Boolean).join(" "));
  return cv;
}

export async function drawWidgets(p = widgetPrefs()) {
  if (inApp) await appVersionReady(); // what the phone can show depends on its app: never decide before it has answered
  const why = []; // what this picture leaves out, and why: to the Problem log
  if (inApp && !appHas("twinkle")) why.push(`app version ${appVersion() || "unknown"}: drawn for an old app`);
  await document.fonts?.load?.(`40px ${FONT}`).catch(() => {}); // no font yet: the phone uses its own for now
  const c = colors(), frame = widgetFrame(p), lights = lightsOn(p);
  const mine = state.weather?.[state.userId], theirs = partnerWeather();
  const words = p.weather && state.weatherEnabled && partner() ? weatherWords(mine, theirs) : null;
  await Promise.all([emojiArtReady([
    "🧩", "💕", "💌", "🔥", "⏳", ...(state.countdowns || []).map((cd) => cd.emoji).filter(Boolean), ...frameEmoji(frame?.id)]), words ? emojiArtReady([words.emoji], true) : null,
    theirs ? emojiArtReady([skyEmoji(String(theirs.sky || ""), theirs.day !== false)], true) : null]);
  const theirName = partner() ? partnerName() : "…";

  // wide: date, both photos, the weather line
  const wide = Object.assign(document.createElement("canvas"), { width: W, height: H }), w = wide.getContext("2d");
  const { inW, bgArt, painted, paintedArt, look } = await backdrop(w, p, c, frame, lights);
  const top = inW, headH = H * 0.12, gap = H * 0.035; // the top line: a little taller so the clock reads easily
  w.textBaseline = "middle"; w.textAlign = "left";
  // top left: your partner, by the name you gave them, and the time where they are. On the phone (app 2.4+) Android draws
  // this part itself so the time stays live; the picture leaves it empty (the Settings preview and older apps fill it in).
  // their time zone: the one their account goes by (their phone's, or picked in their Settings), else their weather's
  const wx0 = state.weatherEnabled ? theirs : null, pm = state.members?.find((m) => m.user_id !== state.userId);
  const tz = validTz(pm?.tz) && pm.tz !== "UTC" ? pm.tz : validTz(wx0?.tz) ? wx0.tz : null;
  const myName = state.members?.find((m) => m.user_id === state.userId)?.display_name || "Me";
  const title = { them: theirName, us: `${myName} & ${theirName}`, app: "Daily Us", none: "" }[p.title] ?? theirName;
  const head = { name: String(title).slice(0, 60), tz: p.time ? tz : null, text: c.text, muted: c.muted, note: p.note && noteWaiting(), date: p.date };
  { // the name and time (laid out here even when the phone draws them)
    // name – time on one line, the same brightness, the time's numbers a little bigger; a long name shrinks (then shortens)
    // so the time always fits
    // App 2.4 and newer draw the name and time themselves, over the picture, so the clock stays live while the picture
    // waits for its next redraw (Android can hold that back for hours). The picture leaves that spot empty and says where
    // it is; the room is kept for the widest time ("12:58 PM"). The Settings preview and older apps: drawn in, as before.
    // App 2.6 and newer: only the time is the phone's; the name is drawn in here, in the app's script (phones draw a widget's
    // text in their own fonts, never the app's), and the phone draws the ticking time in its own script font.
    const live = !!head.tz && (p.liveClock ?? appHas("liveClock")) && !p.clockInPicture; // liveClock: the checks
    const timeOnly = live && (p.liveTimeOnly ?? appHas("timeOnly"));
    if (inApp && p.time && !live && !p.clockInPicture) why.push(`time drawn into the picture: ${!head.tz ? "their time zone isn't known" : `app ${appVersion()} has no live clock`}`);
    const clockAt = live ? new Date(2000, 0, 1, 12, 58) : new Date();
    const time = head.tz ? `${head.name ? " – " : ""}${clockText(clockAt, live ? undefined : head.tz)}` : "";
    w.font = `${headH * 0.5}px ${FONT}`; // what's to its right: the date, and a sealed note between (sizes as drawn below)
    const dateW = p.date ? w.measureText(new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })).width : 0;
    const noteW = head.note ? (H - top - headH - gap - inW) * 0.24 * 1.15 : 0;
    const room = W - 2 * inW - dateW - noteW - headH * 0.25;
    let size = headH * 0.9, name = head.name;
    const BIG = 1.25; // the time, next to the name
    const widths = () => { w.font = `${size}px ${FONT}`; const n = w.measureText(name).width; w.font = `${size * BIG}px ${FONT}`; return [n, w.measureText(time).width]; };
    const fit = () => { const [n, tw] = widths(); return n + tw <= room; };
    while (!fit() && size > headH * 0.6) size -= 1;
    while (!fit() && name.length > 1) name = name.slice(0, -2) + "…";
    const [nameW, timeW] = widths();
    w.fillStyle = c.text;
    if (timeOnly) { // the name (and the dash) in the picture; the spot after it, and the room to the date, for the phone's time
      const sep = head.name ? " – " : "";
      w.font = `${size}px ${FONT}`; w.fillText(name, inW, top + headH / 2);
      w.font = `${size * BIG}px ${FONT}`; w.fillText(sep, inW + nameW, top + headH / 2);
      const sepW = w.measureText(sep).width;
      head.clock = { timeOnly: true, tz: head.tz, x: inW + nameW + sepW, room: Math.max(0, room - nameW - sepW), top, h: headH, size: size * BIG, color: w.fillStyle };
    } else if (live) head.clock = { name, sep: head.name ? " – " : "", tz: head.tz, x: inW, top, h: headH, size: size * SIZE_ADJUST, big: BIG, color: w.fillStyle };
    else {
      w.font = `${size}px ${FONT}`; w.fillText(name, inW, top + headH / 2);
      w.font = `${size * BIG}px ${FONT}`; w.fillText(time, inW + nameW, top + headH / 2);
    }
    const end = inW + nameW + timeW;
    head.end = end; // where the time ends; the note goes halfway between it and the date
  }
  w.fillStyle = c.muted; w.textAlign = "right"; w.font = `${headH * 0.5}px ${FONT}`;
  const dateText = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  if (p.date) w.fillText(dateText, W - inW, top + headH / 2);
  if (head.note) { // a sealed love note, a little smaller than the other icons, centered between the time and the date (never its words)
    const ns = (H - top - headH - gap - inW) * 0.24, dateStart = p.date ? W - inW - w.measureText(dateText).width : W - inW;
    drawEmoji(w, "💌", (head.end + dateStart) / 2 - ns / 2, top + headH / 2, ns);
  }
  // No photos on the home screen (they'd get round the lock): games on the left, your partner's weather on the right.
  const py = top + headH + gap, ph = H - py - inW, pw = (W - 2 * inW - gap) / 2;
  const card = (x) => { // the app's background choice (pink hearts or red satin) shows through, under a lighter wash than the edge
    w.save(); rounded(w, x, py, pw, ph, ph * 0.12); w.clip();
    if (bgArt) { cover(w, bgArt, x, py, pw, ph, 0); w.globalAlpha = 0.55; }
    else w.globalAlpha = 0.92;
    w.fillStyle = bgArt ? c.bg : c.card; w.fillRect(x, py, pw, ph); w.restore();
  };
  if (p.left !== "none") card(inW);
  if (p.right !== "none") card(inW + pw + gap);
  // the two sides: whatever she picked in Settings (their weather and the game of the day to start with)
  const other = partner()?.user_id, need = [p.left, p.right];
  const tiles = {
    mine: need.includes("mine") ? await tileFor(state.userId) : null,
    theirs: need.includes("theirs") ? (other ? await tileFor(other) : { kind: "empty" }) : null };
  const moods = [moodOf(state.userId, today()), moodOf(other, today())].filter(Boolean);
  await emojiArtReady(["📷", "🔒", "💭", "📅", "🪣", ...moods, ...(state.bucket || []).map((b) => b.emoji).filter(Boolean)]);
  const sub = bgArt ? c.text : c.muted; // grey is hard to read on the background picture
  const slot = (kind, x) => {
    const mid = x + pw / 2, line = (text, y, size, color) => { w.textAlign = "center"; w.fillStyle = color; w.font = `${size}px ${FONT}`; w.fillText(fitText(w, text, pw * 0.86, size), mid, y); };
    const big = (emoji, text, weather = false) => { // a painted icon beside big text, centered together
      const ic = ph * 0.34; w.font = `${ph * 0.32}px ${FONT}`; const tw = w.measureText(text).width, x0 = x + (pw - ic - tw - ic * 0.2) / 2;
      drawEmoji(w, emoji, x0, py + ph * 0.4, ic, weather); w.textAlign = "left"; w.fillStyle = c.text; w.fillText(text, x0 + ic * 1.2, py + ph * 0.42);
    };
    if (kind === "weather") {
      if (!wx0) return line("No weather yet", py + ph * 0.55, ph * 0.13, sub);
      big(skyEmoji(String(wx0.sky || ""), wx0.day !== false), `${Math.round(Number(wx0.temp))}°`, true);
      return line(String(wx0.sky || ""), py + ph * 0.72, ph * 0.13, c.text);
    }
    if (kind === "games") { // Tic-tac-toe and Four in a row (played on the widget's game screen), with a heart when it's her move
      const g = boardStatus(), gs = ph * 0.3;
      drawEmoji(w, "🧩", mid - gs / 2, py + ph * 0.27, gs);
      if (!g.status) return line(g.name, py + ph * 0.68, ph * 0.15, c.text); // nothing going: the name alone, lower
      line(g.name, py + ph * 0.6, ph * 0.15, c.text);
      w.font = `${ph * 0.12}px ${FONT}`; const sw = w.measureText(g.status).width, hs = g.turn ? ph * 0.13 : 0;
      w.textAlign = "center"; w.fillStyle = g.turn ? c.accent : sub; w.fillText(g.status, mid + hs * 0.6, py + ph * 0.82);
      if (hs) drawEmoji(w, "💕", mid - sw / 2 - hs * 0.6, py + ph * 0.82, hs);
      return;
    }
    const lines = (text, y, size, color, max = 3) => { // wrapped, at most `max` lines, centered round y
      w.font = `${size}px ${FONT}`; const out = [];
      for (const word of String(text).split(/\s+/)) {
        const tryLine = out.length ? `${out[out.length - 1]} ${word}` : word;
        if (out.length && w.measureText(tryLine).width <= pw * 0.84) out[out.length - 1] = tryLine; else out.push(word);
      }
      if (out.length > max) { out.length = max; out[max - 1] = `${out[max - 1].replace(/\s*\S*$/, "")}…`; }
      out.forEach((l, i) => line(l, y + (i - (out.length - 1) / 2) * size * 1.15, size, color));
    };
    if (kind === "mine" || kind === "theirs") return drawTile(w, kind === "mine" ? tiles.mine : tiles.theirs, x, py, pw, ph, c); // the same covers as Today
    if (kind === "note") {
      const n = noteToday();
      const es = ph * 0.26; drawEmoji(w, "💌", mid - es / 2, py + ph * 0.25, es);
      if (!n) return line("No love note today", py + ph * 0.62, ph * 0.13, sub);
      if (noteWaiting()) { line(`From ${theirName}`, py + ph * 0.55, ph * 0.14, c.text); return line("Post today's photo to open it", py + ph * 0.75, ph * 0.11, sub); }
      if (!n.opened_at || n.shadow || n.drawing || lockEnabled()) { // not opened yet, a shadow message, a drawing, or the app lock is on
        line(`From ${theirName}`, py + ph * 0.55, ph * 0.14, c.text); return line("Open the app to read it", py + ph * 0.75, ph * 0.11, sub);
      }
      return lines(n.body, py + ph * 0.66, ph * 0.12, c.text, 3); // opened already (not a shadow message, no app lock): its words
    }
    if (kind === "question") { const qs = ph * 0.22; drawEmoji(w, "💭", mid - qs / 2, py + ph * 0.2, qs); return lines(questionFor(today()), py + ph * 0.62, ph * 0.12, c.text, 3); }
    if (kind === "memory") {
      const m = onThisDay(today(), (d) => itemsOf(d, state.userId).length + itemsOf(d, partner()?.user_id).length > 0)[0];
      const ms = ph * 0.26; drawEmoji(w, "📅", mid - ms / 2, py + ph * 0.25, ms);
      if (!m) return line("Nothing from this day yet", py + ph * 0.62, ph * 0.12, sub);
      line(`${m.label} today`, py + ph * 0.58, ph * 0.14, c.text); return line("Open the app to see it", py + ph * 0.77, ph * 0.11, sub);
    }
    if (kind === "bucket") {
      const todo = (state.bucket || []).filter((b) => !b.done_on), pick = todo.length ? todo[Math.abs(Number(today().replace(/-/g, ""))) % todo.length] : null;
      const bs = ph * 0.26; drawEmoji(w, pick?.emoji || "🪣", mid - bs / 2, py + ph * 0.25, bs);
      if (!pick) return line("Bucket list is empty", py + ph * 0.62, ph * 0.12, sub);
      lines(pick.title, py + ph * 0.6, ph * 0.13, c.text, 2); return line("On our bucket list", py + ph * 0.84, ph * 0.1, sub);
    }
    if (kind === "mood") {
      const theirMood = !lockEnabled() ? moodOf(partner()?.user_id, today()) : null, ms = ph * 0.3;
      [[myName, moodOf(state.userId, today())], [theirName, theirMood]].forEach(([name, mood], i) => {
        const cx = x + pw * (i ? 0.72 : 0.28);
        if (mood) drawEmoji(w, mood, cx - ms / 2, py + ph * 0.42, ms);
        else { w.textAlign = "center"; w.fillStyle = sub; w.font = `${ph * 0.2}px ${FONT}`; w.fillText("–", cx, py + ph * 0.42); }
        w.textAlign = "center"; w.fillStyle = c.text; w.font = `${ph * 0.12}px ${FONT}`; w.fillText(fitText(w, name, pw * 0.4, ph * 0.12), cx, py + ph * 0.76);
      });
      return;
    }
    if (kind === "streak") {
      const n = streak();
      big("🔥", `${n}`);
      return line(n === 1 ? "day in a row" : "days in a row", py + ph * 0.72, ph * 0.13, c.text);
    }
    if (kind === "countdown") {
      const t = today(), next = (state.countdowns || []).map((cd) => ({ cd, n: daysUntil(cd.day, t) })).filter((e) => e.n >= 0).sort((a, b) => a.n - b.n)[0];
      if (!next) return line("No countdowns yet", py + ph * 0.55, ph * 0.13, sub);
      big(next.cd.emoji || "⏳", next.n === 0 ? "Today!" : `${next.n}`);
      return line(next.n === 0 ? next.cd.title : `${next.n === 1 ? "day" : "days"} to ${next.cd.title}`, py + ph * 0.72, ph * 0.13, c.text);
    }
  };
  slot(p.left, inW); slot(p.right, inW + pw + gap);

  const phases = lights ? (p.twinkle ? [0, 1, 2] : [0]) : [];
  // the painted bulbs: 16 pictures flipped quickly for a smooth twinkle; app 1.8 and older can hold only 3
  const n = !p.twinkle ? 1 : inApp && !appHas("twinkle") ? 3 : GLOW_STEPS;
  // app 1.8 and older take full-size pictures only; 1.9 takes the 16 at half size, so they fit in the widget's memory
  const wideLights = paintedArt && p.lights !== "off" ? Array.from({ length: n }, (_, k) => drawGlow(W, H, n === 1 ? 4 : k, n === 1 ? 16 : n, painted.bulbs, n === GLOW_STEPS ? 0.5 : 1))
    : phases.map((k) => drawLights(W, H, k, c, look));
  // app 2.3: the forecast picture for the weather side's flip, and what each side is, so the phone knows what a tap does
  const flipWanted = [p.left, p.right].includes("weather");
  if (inApp && flipWanted && !appHas("flip")) why.push(`no forecast: app ${appVersion()} can't flip`);
  const flip = inApp && flipWanted && appHas("flip") ? await drawForecast(p, c, frame, lights, why) : null;
  if (inApp) noteLeftOut(why);
  return { wide, wideLights, forecast: flip, sides: [p.left, p.right],
    frame: frame?.id || null, head, game: boardStatus(), note: noteWaiting(),
    tiles: { me: tiles.mine?.kind || null, them: tiles.theirs?.kind || null, hidden: !!tiles.theirs?.hidden } };
}

const png = (cv) => cv.toDataURL("image/png").split(",")[1];

const NOTED_KEY = "daily-us-widget-noted"; // what was already put in the Problem log today, so a redraw every half hour doesn't fill it
/** Each thing the widget picture had to leave out goes into the Problem log once a day, with where it was drawn. */
function noteLeftOut(why) {
  const day = today(), seen = readNoted(day), where = location.pathname.endsWith("widget.html") ? "background redraw" : "open app";
  const fresh = why.filter((w) => !seen.includes(w));
  if (!fresh.length) return;
  saveLocal(NOTED_KEY, JSON.stringify({ day, seen: [...seen, ...fresh].slice(-20) }));
  for (const w of fresh) reportError("shown", `widget: ${w} (${where}, android app ${appVersion() || "?"})`, "widget draw");
}
function readNoted(day) {
  try { const n = JSON.parse(localStorage.getItem(NOTED_KEY)); return n?.day === day && Array.isArray(n.seen) ? n.seen : []; } catch { return []; }
}
/** What goes to the phone: the pictures, and (app 2.3) the forecast flip side and what each side is. */
export const widgetMessage = (d) => ({ wide: png(d.wide), wideLights: d.wideLights.map(png), head: d.head,
  ...(d.forecast ? { forecast: png(d.forecast) } : {}), left: d.sides[0], right: d.sides[1] });

/** Everything a widget picture depends on: when none of it has changed, there's nothing to redraw. */
function widgetSignature() {
  const day = today(), ids = [state.userId, partner()?.user_id];
  const items = ids.map((u) => { const it = u && itemsOf(day, u)[0]; return it ? [it.path, it.mood, blurOn(it), puzzleLocked(it), isHidden(it)] : null; });
  const n = noteToday();
  return JSON.stringify([day, items, ids.map((u) => moodOf(u, day)), state.covers, state.coverPicks, lockEnabled(), n && [n.id, !!n.opened_at], (state.bucket || []).length,
    state.weather, state.weatherEnabled, partnerName(), partner()?.tz, widgetPrefs(), streak(), state.countdowns,
    document.documentElement.dataset.theme, document.documentElement.className, localStorage.getItem("daily-us-look"), boardStatus(), noteWaiting()]);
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
          const r = await toApp("widgets", widgetMessage(d), 30000);
          if (r?.ok) sent = sig;
          return !!r?.ok;
        } catch { return false; }
      })();
      done(await running);
    }, wait);
  });
}
