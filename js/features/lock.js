// App lock: a 4-digit passcode, kept on this device and on your account (app/prefs.js).
// The passcode itself is never stored: only a salted PBKDF2 hash of it.
import { html } from "./html.js";
import { saveLocal } from "./storage.js";

const KEY = "daily-us-lock";        // { v, salt, hash, it }
const TRIES_KEY = "daily-us-lock-tries"; // { n, until }
const SEEN_KEY = "daily-us-lock-seen";   // sessionStorage: when the app was last on screen
const GRACE_MS = 60 * 1000;          // back within a minute: no need to unlock again
const LEN = 4;
const MAX_TRIES = 5;
const WAIT_MS = 30 * 1000;

const supported = () => !!(globalThis.crypto && crypto.subtle);
export const NEXT_CD_KEY = "daily-us-next-countdown"; // { title, emoji, at }: shown on the lock screen
const read = (k, store = localStorage) => { try { return JSON.parse(store.getItem(k)); } catch { return null; } };
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function lockEnabled() {
  const s = read(KEY);
  return !!(s && s.hash && s.salt);
}
export function lockSupported() { return supported(); }

async function derive(pin, salt, it) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: it }, key, 256));
}
async function savePin(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const it = 150000;
  localStorage.setItem(KEY, JSON.stringify({ v: 1, salt: b64(salt), it, hash: await derive(pin, salt, it) }));
}
async function checkPin(pin) {
  const s = read(KEY);
  if (!s) return true;
  const got = await derive(pin, unb64(s.salt), s.it || 150000);
  let diff = got.length ^ s.hash.length; // compare without stopping early
  for (let i = 0; i < Math.max(got.length, s.hash.length); i++) diff |= (got.charCodeAt(i) || 0) ^ (s.hash.charCodeAt(i) || 0);
  return diff === 0;
}
export function clearLock() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(TRIES_KEY);
}

// ---------- the picture: a heart with an arrow through it, chained up with a padlock ----------
function chainLinks(x1, y1, x2, y2, n) {
  const ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
  let out = "";
  for (let i = 0; i <= n; i++) {
    const x = x1 + (x2 - x1) * i / n, y = y1 + (y2 - y1) * i / n;
    out = html`${out}${i % 2
      ? html`<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="9" ry="2.6" transform="rotate(${ang.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" class="lk-link side"/>`
      : html`<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="10.5" ry="6" transform="rotate(${ang.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" class="lk-link"/>`}`;
  }
  return out;
}
// Two feathers at the tail of the arrow, one each side of the shaft, with a little vein down each.
function feathers() {
  const [x0, y0, x1, y1] = [34, 236, 262, 46];
  const len = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / len, dy = (y1 - y0) / len;
  const at = (t, side = 0, w = 0, back = 0) => [x0 + dx * (t - back) - dy * side * w, y0 + dy * (t - back) + dx * side * w].map((v) => v.toFixed(1)).joinHtml(" ");
  return [1, -1].map((side) => html`
    <path d="M${at(2)} L${at(2, side, 13, 8)} Q${at(18, side, 15, 8)} ${at(34, side, 12, 6)} L${at(36)} Z" fill="url(#lk-feather)" stroke="#fff" stroke-opacity=".6" stroke-width="1"/>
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
const twinkle = (x, y, r, d) => html`<path class="lk-twinkle" style="animation-delay:${d}s" d="M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z" fill="#fff"/>`;
const HEART = "M150 236 C 64 178 34 126 62 84 C 88 46 134 50 150 88 C 166 50 212 46 238 84 C 266 126 236 178 150 236 Z";
const LOCK_HEART = "M150 210 C 121 193 112 178 116 165 C 120 151 140 149 150 162 C 160 149 180 151 184 165 C 188 178 179 193 150 210 Z";
const ART = html`
<svg class="lk-art" viewBox="0 0 300 290" role="img" aria-label="A heart with an arrow through it, chained shut with a heart-shaped padlock">
  <defs>
    <radialGradient id="lk-heart-shade" cx=".6" cy=".95" r=".6"><stop offset="0" stop-color="#5a0626" stop-opacity=".55"/><stop offset="1" stop-color="#5a0626" stop-opacity="0"/></radialGradient>
    <linearGradient id="lk-shaft" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#c98d2c"/><stop offset=".5" stop-color="#ffe3a0"/><stop offset="1" stop-color="#c98d2c"/></linearGradient>
    <linearGradient id="lk-feather" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc2d6"/><stop offset="1" stop-color="#ff5f92"/></linearGradient>
    <radialGradient id="lk-glow"><stop offset="0" stop-color="#ff5c8d" stop-opacity=".5"/><stop offset=".6" stop-color="#ff5c8d" stop-opacity=".12"/><stop offset="1" stop-color="#ff5c8d" stop-opacity="0"/></radialGradient>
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
    <path d="M150 203 C 127 189 121 178 124 168 C 127 158 141 157 150 168 C 159 157 173 158 176 168 C 179 178 173 189 150 203 Z" fill="none" stroke="#fff3c4" stroke-opacity=".7" stroke-width="1.2"/>
    <path d="M124 166 C 126 158 136 156 142 161" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="3" stroke-linecap="round"/>
    <circle cx="150" cy="176" r="5.5" fill="#4a2c06"/><path d="M147.2 178 h5.6 l1.6 11 h-8.8 z" fill="#4a2c06"/>
    <circle cx="148.6" cy="174.6" r="1.4" fill="#fff" fill-opacity=".35"/>
  </g>
</svg>`;

// ---------- little chained hearts falling in the background ----------
const MINI = html`
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <linearGradient id="lk-heart" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff86ab"/><stop offset=".5" stop-color="#f23d71"/><stop offset="1" stop-color="#9c0f45"/></linearGradient>
    <radialGradient id="lk-heart-shine" cx=".32" cy=".26" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <linearGradient id="lk-steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#c9c4d2"/><stop offset="1" stop-color="#7a7386"/></linearGradient>
    <linearGradient id="lk-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b0"/><stop offset=".35" stop-color="#ffd35c"/><stop offset=".75" stop-color="#e9a62c"/><stop offset="1" stop-color="#a8681a"/></linearGradient>
    <linearGradient id="lk-petal-fill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e0344f"/><stop offset=".6" stop-color="#a50f2b"/><stop offset="1" stop-color="#5e0617"/></linearGradient>
  </defs>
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
function rain(count = 16, symbol = "lk-mini") {
  const r = (a, b) => a + Math.random() * (b - a);
  return Array.from({ length: count }, () => {
    const size = r(20, 46), dur = r(9, 17);
    const near = size > 36; // bigger ones look closer: brighter and a little faster
    return html`<span class="lk-fall" style="left:${r(-4, 96).toFixed(1)}%;width:${size.toFixed(0)}px;animation-duration:${(near ? dur * 0.8 : dur).toFixed(1)}s;animation-delay:-${r(0, dur).toFixed(1)}s;opacity:${(near ? r(.55, .8) : r(.25, .45)).toFixed(2)}${size < 28 ? ";filter:blur(1.5px)" : ""}"><svg viewBox="0 0 60 58" style="animation-duration:${r(2.6, 4.6).toFixed(1)}s;animation-delay:-${r(0, 4).toFixed(1)}s;--tilt:${r(8, 22).toFixed(0)}deg"><use href="#${symbol}"/></svg></span>`;
  }).joinHtml("");
}

// ---------- which picture: the drawn one, or one of the painted ones ----------
const ART_KEY = "daily-us-lock-art";
export const LOCK_ARTS = [
  { id: "drawn", label: "Drawn" },
  { id: "pink", label: "Pink heart", src: "./lock-pink2.webp", thumb: "./lock-pink2-thumb.webp", clip: "art/lock-pink-open.mp4" },
  { id: "satin", label: "Red satin", src: "./lock-satin2.webp", thumb: "./lock-satin2-thumb.webp", rain: "lk-petal", clip: "art/lock-satin-open.mp4" },
];
export const lockArt = () => LOCK_ARTS.find((a) => a.id === localStorage.getItem(ART_KEY)) || LOCK_ARTS[0];
export function setLockArt(id) { localStorage.setItem(ART_KEY, id); }
const photoArt = (a) => html`<div class="lk-photo" data-lk="open" role="button" tabindex="0" aria-label="Unlock">
  <img src="${a.src}" alt="A heart with an arrow through it, chained shut with a heart-shaped padlock" draggable="false">
  ${a.clip ? html`<video class="lk-clip" muted playsinline preload="auto" aria-hidden="true"></video>` : ""}
  <span class="lk-flash"></span></div>`;

// The unlocking clip (ElevenLabs): the padlock opens and the chains fall. Loaded whole, as the key clip is,
// so it plays from memory; until it's there the picture opens the old way.
const clips = {};
const clipFor = (a) => (clips[a.id] ||= fetch(a.clip).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => URL.createObjectURL(b)).catch(() => { delete clips[a.id]; return null; }));

// ---------- the screen ----------
let root = null;
let busy = false;

function dots(n) {
  return Array.from({ length: LEN }, (_, i) => html`<span class="lk-dot ${i < n ? "on" : ""}"></span>`).joinHtml("");
}
function keypad() {
  const k = (d, label = d) => html`<button type="button" class="lk-key" data-lk-key="${d}" aria-label="${label}">${d === "del" ? "⌫" : d}</button>`;
  return html`<div class="lk-keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => k(String(d))).joinHtml("")}<span></span>${k("0")}${k("del", "Delete")}</div>`;
}

/**
 * Show the full-screen lock. mode "unlock" asks for the passcode; "set" asks for a new one twice;
 * "check" asks for the current one (to change or turn off the lock). Resolves true when done,
 * false when cancelled.
 */
function showScreen(mode, { onForgot } = {}) {
  return new Promise((resolve) => {
    root?.remove();
    root = document.createElement("div");
    root.id = "lock";
    const art = lockArt();
    root.className = `${mode === "unlock" || mode === "preview" ? "lk-closed" : "lk-asking"} lk-art-${art.id}`;
    if (art.src) { // the screen stays plain until its picture is ready, so it never shows half drawn
      const shown = root, pic = new Image(), ready = () => shown.classList.remove("lk-wait");
      shown.classList.add("lk-wait");
      pic.src = art.src;
      pic.decode().catch(() => {}).then(ready); // shown either way
      setTimeout(ready, 800);
    }
    document.body.appendChild(root);
    document.body.classList.add("locked");

    let entry = "";
    let first = null; // in "set" mode: the first entry, waiting to be confirmed
    const title = () => mode === "set" ? (first ? "Type it again" : "Choose a 4-digit passcode")
      : mode === "check" ? "Enter your passcode" : "Enter your passcode";

    root.innerHTML = html`
      ${MINI}
      ${art.src ? html`<div class="lk-backdrop" style="background-image:url('${art.src}')"></div>` : ""}
      <div class="lk-rain" aria-hidden="true">${rain(art.rain ? 14 : 16, art.rain)}</div>
      <div class="lk-wrap">
        <div class="lk-clock" aria-hidden="true"><b></b><span></span></div>
        <div class="lk-stage">${art.src ? photoArt(art) : ART}</div>
        <div class="lk-cd" aria-live="off" hidden><span></span><b></b></div>
        <p class="lk-hint">${mode === "unlock" ? "Tap the lock 💗" : mode === "preview" ? "Preview · tap the lock to close" : ""}</p>
        <div class="lk-entry">
          <p class="lk-title">${title()}</p>
          <div class="lk-dots">${dots(0)}</div>
          <p class="lk-msg" aria-live="polite"></p>
          ${keypad()}
          <div class="lk-foot">
            ${mode === "unlock" && onForgot ? html`<button type="button" class="lk-link-btn" data-lk="forgot">Forgot passcode?</button>` : ""}
            ${mode !== "unlock" ? html`<button type="button" class="lk-link-btn" data-lk="cancel">Cancel</button>` : ""}
          </div>
        </div>
      </div>`;
    const clip = root.querySelector(".lk-clip");
    if (clip) clipFor(art).then((url) => { if (url) { clip.src = url; clip.load(); } });

    const $clock = root.querySelector(".lk-clock");
    const tickClock = () => {
      const now = new Date();
      $clock.querySelector("b").textContent = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M$/i, "");
      $clock.querySelector("span").textContent = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
    };
    tickClock();
    const clockTimer = setInterval(tickClock, 15000);
    // your next countdown, ticking under the heart (saved by the app's Today screen: NEXT_CD_KEY)
    const $cd = root.querySelector(".lk-cd"), next = read(NEXT_CD_KEY);
    const tickCd = () => {
      const ms = next?.at ? next.at - Date.now() : 0;
      if (ms <= 0) { $cd.hidden = true; return; }
      const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
      $cd.querySelector("span").textContent = `${next.emoji || ""} ${next.title} in`.trim();
      $cd.querySelector("b").textContent = d ? `${d}d ${h}h ${m}m` : `${h}h ${m}m ${s % 60}s`;
      $cd.hidden = false;
    };
    tickCd();
    const cdTimer = setInterval(tickCd, 1000);
    const $dots = root.querySelector(".lk-dots");
    const $msg = root.querySelector(".lk-msg");
    const $title = root.querySelector(".lk-title");
    const say = (t) => { $msg.textContent = t; };
    const draw = () => { $dots.innerHTML = dots(entry.length); };
    const shake = () => { $dots.classList.remove("shake"); void $dots.offsetWidth; $dots.classList.add("shake"); };

    const waitLeft = () => { const t = read(TRIES_KEY); return t?.until ? t.until - Date.now() : 0; };
    let waitTimer = null;
    const showWait = () => {
      clearInterval(waitTimer);
      const tick = () => {
        const left = waitLeft();
        if (left <= 0) { clearInterval(waitTimer); say(""); return; }
        say(`Too many tries. Try again in ${Math.ceil(left / 1000)}s`);
      };
      tick(); waitTimer = setInterval(tick, 500);
    };
    if (mode !== "set" && waitLeft() > 0) showWait();

    const finish = (ok) => {
      clearInterval(waitTimer); clearInterval(clockTimer); clearInterval(cdTimer);
      document.removeEventListener("keydown", onKey, true);
      const el = root;
      root = null;
      if (ok && (mode === "unlock" || mode === "preview")) {
        // keypad clears, heart grows back, padlock springs open and drops, chains fall away
        const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
        const clip = el.querySelector(".lk-clip");
        if (!reduce && clip?.src) playClip(el, clip);
        else animate(el, reduce ? [[0, "lk-gone"], [450, "done"]]
          : [[0, "lk-opening"], [280, "lk-big"], [800, "lk-unlocked"], [1150, "lk-falling"], [2500, "lk-gone"], [3000, "done"]]);
      } else {
        document.body.classList.remove("locked");
        el.remove();
      }
      markSeen();
      resolve(ok);
    };

    const submit = async () => {
      if (busy) return;
      const pin = entry;
      if (mode === "set") {
        if (!first) { first = pin; entry = ""; draw(); $title.textContent = title(); say(""); return; }
        if (pin !== first) { first = null; entry = ""; shake(); draw(); $title.textContent = title(); say("Those didn't match. Let's start again."); return; }
        busy = true;
        try { await savePin(pin); } finally { busy = false; }
        localStorage.removeItem(TRIES_KEY);
        finish(true);
        return;
      }
      if (waitLeft() > 0) { entry = ""; draw(); showWait(); return; }
      busy = true;
      let ok = false;
      try { ok = await checkPin(pin); } finally { busy = false; }
      if (ok) { localStorage.removeItem(TRIES_KEY); finish(true); return; }
      const t = read(TRIES_KEY) || { n: 0 };
      t.n += 1;
      if (t.n >= MAX_TRIES) { t.n = 0; t.until = Date.now() + WAIT_MS; }
      localStorage.setItem(TRIES_KEY, JSON.stringify(t));
      entry = ""; shake(); draw();
      if (t.until && waitLeft() > 0) showWait(); else say("Not quite. Try again.");
    };

    const press = (k) => {
      if (busy || root?.classList.contains("lk-closed")) return;
      if (k === "del") entry = entry.slice(0, -1);
      else if (entry.length < LEN) entry += k;
      draw();
      if (entry.length === LEN) setTimeout(submit, 120);
    };

    const openUp = () => {
      if (!root?.classList.contains("lk-closed")) return;
      if (mode === "preview") { finish(true); return; } // just show how unlocking looks
      root.classList.remove("lk-closed");
      root.classList.add("lk-asking");
    };

    root.addEventListener("click", (ev) => {
      const key = ev.target.closest("[data-lk-key]");
      if (key) { press(key.dataset.lkKey); return; }
      const act = ev.target.closest("[data-lk]")?.dataset.lk;
      if (act === "open") openUp();
      else if (act === "cancel") finish(false);
      else if (act === "forgot") {
        if (confirm("Forgot your passcode? You'll be signed out and the passcode will be removed. Sign back in with your email and password, then set a new one in Settings.")) {
          clearLock(); finish(true); onForgot?.();
        }
      } else if (root?.classList.contains("lk-closed") && ev.target.closest(".lk-stage, .lk-hint")) openUp();
    });
    const onKey = (ev) => {
      if (!root) return;
      if (/^[0-9]$/.test(ev.key)) { openUp(); press(ev.key); }
      else if (ev.key === "Backspace") press("del");
      else if ((ev.key === "Enter" || ev.key === " ") && root.classList.contains("lk-closed")) openUp();
      else if (ev.key === "Escape" && mode !== "unlock") finish(mode === "preview");
      else return;
      ev.preventDefault(); ev.stopPropagation();
    };
    document.addEventListener("keydown", onKey, true);
  });
}

// little hearts floating up as the lock comes off
function animate(el, steps) {
  for (const [t, step] of steps) setTimeout(() => {
    if (step === "done") { el.remove(); return; }
    el.classList.add(step);
    if (step === "lk-falling") burst(el);
    if (step === "lk-gone") document.body.classList.remove("locked");
  }, t);
}

/** The painted picture's unlock: the keypad clears, the picture grows, then the clip plays and the screen fades.
 *  If the phone won't play it, the picture opens the old way. */
function playClip(el, clip) {
  el.classList.add("lk-opening");
  let gone = false;
  const go = () => {
    if (gone) return;
    gone = true;
    el.classList.add("lk-gone");
    document.body.classList.remove("locked");
    setTimeout(() => el.remove(), 500);
  };
  setTimeout(() => el.classList.add("lk-big"), 280);
  setTimeout(() => {
    clip.play().then(() => {
      el.classList.add("lk-playing");
      clip.addEventListener("ended", go, { once: true });
      setTimeout(go, (clip.duration || 5) * 1000 + 800); // in case "ended" never comes
    }).catch(() => animate(el, [[0, "lk-unlocked"], [350, "lk-falling"], [1700, "lk-gone"], [2200, "done"]]));
  }, 750);
}

function burst(el) {
  const stage = el.querySelector(".lk-stage");
  if (!stage) return;
  const b = document.createElement("div");
  b.className = "lk-burst";
  b.innerHTML = Array.from({ length: 9 }, (_, i) => {
    const x = (i - 4) * 28 + (i % 2 ? 8 : -8);
    return html`<span style="--x:${x}px;--d:${(i % 3) * 0.12}s;--s:${0.8 + (i % 4) * 0.15}">💗</span>`;
  }).joinHtml("");
  stage.appendChild(b);
}

// ---------- when to lock ----------
function markSeen() { saveLocal(SEEN_KEY, String(Date.now()), sessionStorage); }
function recentlySeen() {
  const t = Number(sessionStorage.getItem(SEEN_KEY) || 0);
  return t && Date.now() - t < GRACE_MS;
}
let hiddenAt = 0;
let lockNow = () => {};
let due = false; // the lock should be on, but something asked it to wait

/**
 * Call once at start-up. Locks now if needed, and again when the app comes back after a minute away.
 * hold(): return true while something mustn't be interrupted (like a download); the lock then waits
 * until lockIfDue() is called.
 */
const hooks = { onForgot: null, hold: () => false }; // filled in by the app once it has loaded
/** What "Forgot passcode?" does, and what makes the lock wait. */
export function lockHooks(h) { Object.assign(hooks, h); }
let started = false;
export function startLock(h = {}) {
  lockHooks(h);
  if (started) return;
  started = true;
  lockNow = () => {
    if (!lockEnabled() || root) return;
    if (hooks.hold()) { due = true; return; }
    due = false;
    showScreen("unlock", { onForgot: () => hooks.onForgot?.() });
  };
  if (!recentlySeen()) lockNow();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      hiddenAt = Date.now();
      if (!root) markSeen();
    } else if (hiddenAt && Date.now() - hiddenAt > GRACE_MS) {
      lockNow();
    }
  });
  addEventListener("pagehide", () => { if (!root) markSeen(); });
}

/** Put the lock on now if it was held back while something finished. */
export function lockIfDue() {
  if (due) lockNow();
}

/** Settings: show the lock screen with the chosen picture, without asking for the passcode. */
export async function previewLock() {
  if (root) return false;
  return showScreen("preview");
}
/** Settings: choose a passcode. */
export async function setupLock() {
  return showScreen("set");
}
/** Settings: change the passcode (asks for the current one first). */
export async function changeLock() {
  if (lockEnabled() && !(await showScreen("check"))) return false;
  return showScreen("set");
}
/** Settings: turn the lock off (asks for the current one first). */
export async function disableLock() {
  if (lockEnabled() && !(await showScreen("check"))) return false;
  clearLock();
  return true;
}
