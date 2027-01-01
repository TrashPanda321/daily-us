// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — the lock screen's pictures: the drawn heart with an arrow and a padlock, the falling
// chained hearts, and the painted pictures with their unlocking clips. The lock itself is lock.js.
import { html } from "./html.js";
import { logFailure } from "../app/errors.js";

// ---------- the picture: a heart with an arrow through it, chained up with a padlock ----------
function chainLinks(x1, y1, x2, y2, n) {
  const ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
  let out = "";
  for (let i = 0; i <= n; i++) {
    const x = x1 + (x2 - x1) * i / n, y = y1 + (y2 - y1) * i / n;
    out = html`${out}${i % 2
      ? html`<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}"
          rx="9" ry="2.6" transform="rotate(${ang.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})"
          class="lk-link side"/>`
      : html`<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}"
          rx="10.5" ry="6" transform="rotate(${ang.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})"
          class="lk-link"/>`}`;
  }
  return out;
}
// Two feathers at the tail of the arrow, one each side of the shaft, with a little vein down each.
function feathers() {
  const [x0, y0, x1, y1] = [34, 236, 262, 46];
  const len = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / len, dy = (y1 - y0) / len;
  const at = (t, side = 0, w = 0, back = 0) => [x0 + dx * (t - back) - dy * side * w, y0 + dy * (t - back) + dx * side * w].map((v) => v.toFixed(1)).joinHtml(" ");
  return [1, -1].map((side) => html`
    <path d="M${at(2)} L${at(2, side, 13, 8)} Q${at(18, side, 15, 8)} ${at(34, side, 12, 6)} L${at(36)} Z"
        fill="url(#lk-feather)" stroke="#fff" stroke-opacity=".6"
        stroke-width="1"/>
    <path d="M${at(6, side, 3)} L${at(30, side, 6, 2)}" stroke="#fff" stroke-opacity=".55" stroke-width="1" stroke-linecap="round"/>`).joinHtml("");
}
// The arrowhead: a small gold point at the top right end of the shaft.
function arrowhead() {
  const dx = 0.768, dy = -0.640, nx = 0.640, ny = 0.768; // along the shaft, and across it
  const tip = [262 + dx * 8, 46 + dy * 8], base = [tip[0] - dx * 26, tip[1] - dy * 26];
  const p = (pt) => pt.map((v) => v.toFixed(1)).joinHtml(" ");
  const w1 = [base[0] + nx * 10, base[1] + ny * 10], w2 = [base[0] - nx * 10, base[1] - ny * 10], notch = [base[0] + dx * 7, base[1] + dy * 7];
  return html`<path d="M${p(tip)} L${p(w1)} L${p(notch)} L${p(w2)} Z" fill="url(#lk-gold)" stroke="#8a5a12" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M${p(tip)} L${p(notch)}" stroke="#fff6d6" stroke-opacity=".8" stroke-width="1.2"/>`;
}
function chain(cls, x1, y1, x2, y2) {
  const links = chainLinks(x1, y1, x2, y2, 20);
  // dark edge underneath, steel on top, and a thin shine on each link
  return html`<g class="${cls}"><g class="lk-under">${links}</g><g>${links}</g><g class="lk-hi" transform="translate(-0.7 -0.8)">${links}</g></g>`;
}
// little four-point twinkles around the heart
const twinkle = (x, y, r, d) => html`<path class="lk-twinkle"
    style="animation-delay:${d}s" d="M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z"
    fill="#fff"/>`;
const HEART = "M150 236 C 64 178 34 126 62 84 C 88 46 134 50 150 88 C 166 50 212 46 238 84 C 266 126 236 178 150 236 Z";
const LOCK_HEART = "M150 210 C 121 193 112 178 116 165 C 120 151 140 149 150 162 C 160 149 180 151 184 165 C 188 178 179 193 150 210 Z";
export const ART = html`
<svg class="lk-art" viewBox="0 0 300 290" role="img" aria-label="A heart with an arrow through it, chained shut with a heart-shaped padlock">
  <defs>
    <radialGradient id="lk-heart-shade" cx=".6" cy=".95" r=".6"><stop
        offset="0" stop-color="#5a0626" stop-opacity=".55"/><stop
        offset="1" stop-color="#5a0626" stop-opacity="0"/></radialGradient>
    <linearGradient id="lk-shaft" x1="0" y1="1" x2="1" y2="0"><stop
        offset="0" stop-color="#c98d2c"/><stop offset=".5"
        stop-color="#ffe3a0"/><stop offset="1" stop-color="#c98d2c"/></linearGradient>
    <linearGradient id="lk-feather" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc2d6"/><stop offset="1" stop-color="#ff5f92"/></linearGradient>
    <radialGradient id="lk-glow"><stop offset="0" stop-color="#ff5c8d"
        stop-opacity=".5"/><stop offset=".6" stop-color="#ff5c8d"
        stop-opacity=".12"/><stop offset="1" stop-color="#ff5c8d"
        stop-opacity="0"/></radialGradient>
    <clipPath id="lk-heart-clip"><path d="${HEART}"/></clipPath>
    <filter id="lk-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4"/></filter>
    <filter id="lk-floor" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="6"/></filter>
  </defs>
  <circle cx="150" cy="145" r="145" fill="url(#lk-glow)" class="lk-glow"/>
  <ellipse cx="150" cy="262" rx="78" ry="9" fill="#000" opacity=".45" filter="url(#lk-floor)" class="lk-floor"/>
  <g class="lk-arrow">
    <line x1="34" y1="236" x2="262" y2="46" stroke="#7a4d10" stroke-width="6.5" stroke-linecap="round"/>
    <line x1="34" y1="236" x2="262" y2="46" stroke="url(#lk-shaft)" stroke-width="4.5" stroke-linecap="round"/>
    ${arrowhead()}
    ${feathers()}
  </g>
  <g class="lk-heart">
    <path d="${HEART}" fill="url(#lk-heart)"/>
    <path d="${HEART}" fill="url(#lk-heart-shade)"/>
    <path d="${HEART}" fill="url(#lk-heart-shine)"/>
    <path d="${HEART}" fill="none" stroke="#7d0c37" stroke-opacity=".55" stroke-width="2.5"/>
    <path d="M86 98 C 92 76 114 68 132 80" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="7" stroke-linecap="round"/>
    <circle cx="80" cy="116" r="4" fill="#fff" fill-opacity=".6"/>
  </g>
  <g class="lk-chain-shadow" clip-path="url(#lk-heart-clip)" opacity=".45">
    <g transform="translate(2 5)" filter="url(#lk-soft)" fill="none" stroke="#4a0420" stroke-width="5">
      <path d="M30 100 L270 196 M30 196 L270 100"/>
    </g>
  </g>
  <g class="lk-chain">
    ${chain("lk-chain-a", 30, 100, 270, 196)}
    ${chain("lk-chain-b", 30, 196, 270, 100)}
  </g>
  <g class="lk-sparkles">${twinkle(58, 60, 7, 0)}${twinkle(250, 150, 6, 1.1)}${twinkle(232, 228, 5, 2.2)}${twinkle(40, 160, 4.5, 1.6)}${twinkle(196, 34, 4, .6)}</g>
  <g class="lk-padlock" data-lk="open" role="button" aria-label="Unlock" tabindex="0">
    <rect x="108" y="108" width="84" height="122" fill="transparent"/>
    <g class="lk-shackle">
      <path d="M131 162 V 142 a19 19 0 0 1 38 0 V 162" fill="none" stroke="#5f5868" stroke-width="10" stroke-linecap="round"/>
      <path d="M131 162 V 142 a19 19 0 0 1 38 0 V 162" fill="none" stroke="url(#lk-steel)" stroke-width="7" stroke-linecap="round"/>
      <path d="M133 150 V 142 a17 17 0 0 1 12 -16" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.6" stroke-linecap="round"/>
    </g>
    <ellipse cx="152" cy="208" rx="26" ry="4" fill="#3a0016" opacity=".35" filter="url(#lk-soft)"/>
    <path d="${LOCK_HEART}" fill="url(#lk-gold)" stroke="#8a5a12" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M150 203 C 127 189 121 178 124 168 C 127 158 141 157 150 168 C 159 157 173 158 176 168 C 179 178 173 189 150 203 Z"
        fill="none" stroke="#fff3c4" stroke-opacity=".7" stroke-width="1.2"/>
    <path d="M124 166 C 126 158 136 156 142 161" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="3" stroke-linecap="round"/>
    <circle cx="150" cy="176" r="5.5" fill="#4a2c06"/><path d="M147.2 178 h5.6 l1.6 11 h-8.8 z" fill="#4a2c06"/>
    <circle cx="148.6" cy="174.6" r="1.4" fill="#fff" fill-opacity=".35"/>
  </g>
</svg>`;

// ---------- little chained hearts falling in the background ----------
export const MINI = html`
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <linearGradient id="lk-heart" x1="0" y1="0" x2="1" y2="1"><stop
        offset="0" stop-color="#ff86ab"/><stop offset=".5"
        stop-color="#f23d71"/><stop offset="1" stop-color="#9c0f45"/></linearGradient>
    <radialGradient id="lk-heart-shine" cx=".32" cy=".26" r=".55"><stop
        offset="0" stop-color="#fff" stop-opacity=".55"/><stop
        offset=".5" stop-color="#fff" stop-opacity=".12"/><stop
        offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="lk-steel" x1="0" y1="0" x2="1" y2="1"><stop
        offset="0" stop-color="#ffffff"/><stop offset=".45"
        stop-color="#c9c4d2"/><stop offset="1" stop-color="#7a7386"/></linearGradient>
    <linearGradient id="lk-gold" x1="0" y1="0" x2="0" y2="1"><stop
        offset="0" stop-color="#fff0b0"/><stop offset=".35"
        stop-color="#ffd35c"/><stop offset=".75" stop-color="#e9a62c"/><stop
        offset="1" stop-color="#a8681a"/></linearGradient>
    <linearGradient id="lk-petal-fill" x1="0" y1="0" x2="1" y2="1"><stop
        offset="0" stop-color="#e0344f"/><stop offset=".6"
        stop-color="#a50f2b"/><stop offset="1" stop-color="#5e0617"/></linearGradient>
    <radialGradient id="lk-spark-glow"><stop offset="0" stop-color="#fff6c8"/><stop
        offset=".45" stop-color="#ffd35c"/><stop offset="1" stop-color="#c98a1c" stop-opacity="0"/></radialGradient>
    <linearGradient id="lk-spark-fill" x1="0" y1="0" x2="1" y2="1"><stop
        offset="0" stop-color="#fffbe6"/><stop offset=".5"
        stop-color="#ffd35c"/><stop offset="1" stop-color="#b87a16"/></linearGradient>
  </defs>
  <symbol id="lk-spark" viewBox="0 0 60 58"><!-- New Year's (v360): gold sparkles instead of petals or hearts -->
    <circle cx="30" cy="29" r="16" fill="url(#lk-spark-glow)" opacity=".55"/>
    <path d="M30 3 C 32 20 36 25 52 29 C 36 33 32 38 30 55 C 28 38 24 33 8 29 C 24 25 28 20 30 3 Z" fill="url(#lk-spark-fill)"/>
  </symbol>
  <symbol id="lk-petal" viewBox="0 0 60 58">
    <path d="M30 5 C 52 12 56 36 31 54 C 8 40 6 16 30 5 Z" fill="url(#lk-petal-fill)"/>
    <path d="M30 9 C 34 22 34 38 31 50" fill="none" stroke="#ff8fa3" stroke-opacity=".35" stroke-width="1.5"/>
    <path d="M18 18 C 22 13 27 11 30 11" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>
  </symbol>
  <symbol id="lk-mini" viewBox="0 0 60 58">
    <path d="M30 53 C 10 40 3 27 10 17 C 16 8 26 9 30 19 C 34 9 44 8 50 17 C 57 27 50 40 30 53 Z" fill="url(#lk-heart)"/>
    <path d="M30 53 C 10 40 3 27 10 17 C 16 8 26 9 30 19 C 34 9 44 8 50 17 C 57 27 50 40 30 53 Z" fill="url(#lk-heart-shine)"/>
    <path d="M14 21 C 16 15 21 13 25 15" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M26.5 33 v-3 a3.5 3.5 0 0 1 7 0 v3" fill="none" stroke="url(#lk-steel)" stroke-width="1.8"/>
    <path d="M30 42 C 25.5 39.5 24 37 24.6 34.6 C 25.2 32.4 28.2 32 30 34.2 C 31.8 32 34.8 32.4 35.4 34.6 C 36 37 34.5 39.5 30 42 Z" fill="url(#lk-gold)"/>
  </symbol>
</svg>`;
export function rain(count = 16, symbol = "lk-mini") {
  const r = (a, b) => a + Math.random() * (b - a);
  return Array.from({ length: count }, () => {
    const size = r(20, 46), dur = r(9, 17);
    const near = size > 36; // bigger ones look closer: brighter and a little faster
    return html`<span class="lk-fall" style="left:${r(-4, 96).toFixed(1)}%;width:${size.toFixed(0)}px;animation-duration:${
      (near ? dur * 0.8 : dur).toFixed(1)}s;animation-delay:-${r(0, dur).toFixed(1)}s;opacity:${
      (near ? r(.55, .8) : r(.25, .45)).toFixed(2)}${size < 28 ? ";filter:blur(1.5px)" : ""}"><svg
        viewBox="0 0 60 58" style="animation-duration:${r(2.6, 4.6).toFixed(1)}s;animation-delay:-${r(0, 4).toFixed(1)}s;--tilt:${r(8, 22).toFixed(0)}deg"><use
        href="#${symbol}"/></svg></span>`;
  }).joinHtml("");
}

// ---------- which picture: the drawn one, or one of the painted ones ----------
export const ART_KEY = "daily-us-lock-art";
export const LOCK_ARTS = [
  { id: "drawn", label: "Drawn" },
  { id: "pink", label: "Pink heart", src: "./lock-pink2.webp", thumb: "./lock-pink2-thumb.webp", clip: "art/lock-pink-open.mp4" },
  { id: "satin", label: "Red satin", src: "./lock-satin2.webp", thumb: "./lock-satin2-thumb.webp", rain: "lk-petal", clip: "art/lock-satin-open.mp4" },
];
export const lockArt = () => LOCK_ARTS.find((a) => a.id === localStorage.getItem(ART_KEY)) || LOCK_ARTS[0];
export function setLockArt(id) { localStorage.setItem(ART_KEY, id); }
export const photoArt = (a) => html`<div class="lk-photo" data-lk="open" role="button" tabindex="0" aria-label="Unlock">
  <img src="${a.src}" alt="A heart with an arrow through it, chained shut with a heart-shaped padlock" draggable="false">
  ${a.clip ? html`<video class="lk-clip" muted playsinline preload="auto" aria-hidden="true"></video>` : ""}
  <span class="lk-flash"></span></div>`;

// The unlocking clip (ElevenLabs): the padlock opens and the chains fall. Loaded whole, as the key clip is,
// so it plays from memory; until it's there the picture opens the old way.
const clips = {};
export const clipFor = (a) => (clips[a.id] ||= fetch(a.clip).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => URL.createObjectURL(b)).catch((e) => { delete clips[a.id];
  logFailure("lock art: load clip")(e); return null; }));

