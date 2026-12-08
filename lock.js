// App lock: a 4-digit passcode kept on this device only.
// The passcode itself is never stored: only a salted PBKDF2 hash of it.

const KEY = "daily-us-lock";        // { v, salt, hash, it }
const TRIES_KEY = "daily-us-lock-tries"; // { n, until }
const SEEN_KEY = "daily-us-lock-seen";   // sessionStorage: when the app was last on screen
const GRACE_MS = 60 * 1000;          // back within a minute: no need to unlock again
const LEN = 4;
const MAX_TRIES = 5;
const WAIT_MS = 30 * 1000;

const supported = () => !!(globalThis.crypto && crypto.subtle);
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
    out += i % 2
      ? `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="9" ry="2.6" transform="rotate(${ang.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" class="lk-link side"/>`
      : `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="10.5" ry="6" transform="rotate(${ang.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" class="lk-link"/>`;
  }
  return out;
}
// Two feathers at the tail of the arrow, one each side of the shaft.
function feathers() {
  const [x0, y0, x1, y1] = [34, 236, 262, 46];
  const len = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / len, dy = (y1 - y0) / len;
  const at = (t, side = 0, w = 0, back = 0) => [x0 + dx * (t - back) - dy * side * w, y0 + dy * (t - back) + dx * side * w].map((v) => v.toFixed(1)).join(" ");
  return [1, -1].map((side) => `<path d="M${at(4)} L${at(4, side, 12, 7)} L${at(28, side, 12, 7)} L${at(32)} Z" fill="${side > 0 ? "#ff8fb1" : "#ff6f9c"}" stroke="#fff" stroke-opacity=".5" stroke-width="1"/>`).join("");
}
const HEART = "M150 236 C 64 178 34 126 62 84 C 88 46 134 50 150 88 C 166 50 212 46 238 84 C 266 126 236 178 150 236 Z";
const ART = `
<svg class="lk-art" viewBox="0 0 300 290" role="img" aria-label="A heart with an arrow through it, chained shut with a padlock">
  <defs>
    <linearGradient id="lk-heart" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7aa2"/><stop offset=".55" stop-color="#f03a6e"/><stop offset="1" stop-color="#a3124a"/></linearGradient>
    <linearGradient id="lk-steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f1f6"/><stop offset=".5" stop-color="#a9a3b3"/><stop offset="1" stop-color="#6d6778"/></linearGradient>
    <linearGradient id="lk-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset=".5" stop-color="#f2b53c"/><stop offset="1" stop-color="#b9781a"/></linearGradient>
    <radialGradient id="lk-glow"><stop offset="0" stop-color="#ff5c8d" stop-opacity=".45"/><stop offset="1" stop-color="#ff5c8d" stop-opacity="0"/></radialGradient>
  </defs>
  <circle cx="150" cy="140" r="140" fill="url(#lk-glow)" class="lk-glow"/>
  <g class="lk-arrow">
    <line x1="34" y1="236" x2="262" y2="46" stroke="#e9d3a8" stroke-width="5" stroke-linecap="round"/>
    <path d="M262 46 l-26 6 l14 14 z" fill="#f2c4d4" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>
    ${feathers()}
  </g>
  <path d="${HEART}" fill="url(#lk-heart)" class="lk-heart"/>
  <path d="M92 92 C 100 74 120 70 132 82" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="7" stroke-linecap="round"/>
  <g class="lk-chain">
    <g class="lk-chain-a">${chainLinks(30, 100, 270, 196, 20)}</g>
    <g class="lk-chain-b">${chainLinks(30, 196, 270, 100, 20)}</g>
  </g>
  <g class="lk-padlock" data-lk="open" role="button" aria-label="Unlock" tabindex="0">
    <rect x="110" y="108" width="80" height="120" fill="transparent"/>
    <path class="lk-shackle" d="M131 158 V 140 a19 19 0 0 1 38 0 V 158" fill="none" stroke="url(#lk-steel)" stroke-width="8" stroke-linecap="round"/>
    <rect x="120" y="154" width="60" height="50" rx="10" fill="url(#lk-gold)" stroke="#8a5a12" stroke-width="1.5"/>
    <rect x="124" y="158" width="52" height="8" rx="4" fill="#fff" fill-opacity=".35"/>
    <circle cx="150" cy="176" r="6" fill="#5b3a0c"/><path d="M147 179 h6 l2 13 h-10 z" fill="#5b3a0c"/>
  </g>
</svg>`;

// ---------- little chained hearts falling in the background ----------
const MINI = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <symbol id="lk-mini" viewBox="0 0 60 58">
    <path d="M30 53 C 10 40 3 27 10 17 C 16 8 26 9 30 19 C 34 9 44 8 50 17 C 57 27 50 40 30 53 Z" fill="url(#lk-heart)"/>
    <path d="M15 19 C 17 14 22 13 25 16" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2.4" stroke-linecap="round"/>
    <g fill="none" stroke="url(#lk-steel)" stroke-width="1.5">${miniChain(4, 22, 56, 40)}${miniChain(4, 40, 56, 22)}</g>
    <path d="M26.5 33 v-3.5 a3.5 3.5 0 0 1 7 0 v3.5" fill="none" stroke="url(#lk-steel)" stroke-width="1.8"/>
    <rect x="24.5" y="32" width="11" height="9" rx="2" fill="url(#lk-gold)"/>
    <circle cx="30" cy="36" r="1.2" fill="#5b3a0c"/>
  </symbol>
</svg>`;
function miniChain(x1, y1, x2, y2) {
  const n = 9, ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
  let out = "";
  for (let i = 0; i <= n; i++) {
    const x = (x1 + (x2 - x1) * i / n).toFixed(1), y = (y1 + (y2 - y1) * i / n).toFixed(1);
    out += `<ellipse cx="${x}" cy="${y}" rx="${i % 2 ? 3.2 : 3.6}" ry="${i % 2 ? 0.9 : 2}" transform="rotate(${ang.toFixed(1)} ${x} ${y})"/>`;
  }
  return out;
}
function rain(count = 16) {
  const r = (a, b) => a + Math.random() * (b - a);
  return Array.from({ length: count }, () => {
    const size = r(20, 46), dur = r(9, 17);
    const near = size > 36; // bigger ones look closer: brighter and a little faster
    return `<span class="lk-fall" style="left:${r(-4, 96).toFixed(1)}%;width:${size.toFixed(0)}px;` +
      `animation-duration:${(near ? dur * 0.8 : dur).toFixed(1)}s;animation-delay:-${r(0, dur).toFixed(1)}s;opacity:${(near ? r(.55, .8) : r(.25, .5)).toFixed(2)}">` +
      `<svg viewBox="0 0 60 58" style="animation-duration:${r(2.6, 4.6).toFixed(1)}s;animation-delay:-${r(0, 4).toFixed(1)}s;--tilt:${r(8, 22).toFixed(0)}deg"><use href="#lk-mini"/></svg></span>`;
  }).join("");
}

// ---------- the screen ----------
let root = null;
let busy = false;

function dots(n) {
  return Array.from({ length: LEN }, (_, i) => `<span class="lk-dot ${i < n ? "on" : ""}"></span>`).join("");
}
function keypad() {
  const k = (d, label = d) => `<button type="button" class="lk-key" data-lk-key="${d}" aria-label="${label}">${d === "del" ? "⌫" : d}</button>`;
  return `<div class="lk-keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => k(String(d))).join("")}<span></span>${k("0")}${k("del", "Delete")}</div>`;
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
    root.className = mode === "unlock" ? "lk-closed" : "lk-asking";
    document.body.appendChild(root);
    document.body.classList.add("locked");

    let entry = "";
    let first = null; // in "set" mode: the first entry, waiting to be confirmed
    const title = () => mode === "set" ? (first ? "Type it again" : "Choose a 4-digit passcode")
      : mode === "check" ? "Enter your passcode" : "Enter your passcode";

    root.innerHTML = `
      ${MINI}
      <div class="lk-rain" aria-hidden="true">${rain()}</div>
      <div class="lk-wrap">
        <div class="lk-stage">${ART}</div>
        <p class="lk-hint">${mode === "unlock" ? "Tap the lock 💗" : ""}</p>
        <div class="lk-entry">
          <p class="lk-title">${title()}</p>
          <div class="lk-dots">${dots(0)}</div>
          <p class="lk-msg" aria-live="polite"></p>
          ${keypad()}
          <div class="lk-foot">
            ${mode === "unlock" && onForgot ? `<button type="button" class="lk-link-btn" data-lk="forgot">Forgot passcode?</button>` : ""}
            ${mode !== "unlock" ? `<button type="button" class="lk-link-btn" data-lk="cancel">Cancel</button>` : ""}
          </div>
        </div>
      </div>`;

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
      clearInterval(waitTimer);
      document.removeEventListener("keydown", onKey, true);
      const el = root;
      root = null;
      if (ok && mode === "unlock") {
        // keypad clears, heart grows back, padlock springs open and drops, chains fall away
        const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
        const steps = reduce
          ? [[0, "lk-gone"], [450, "done"]]
          : [[0, "lk-opening"], [280, "lk-big"], [800, "lk-unlocked"], [1150, "lk-falling"], [2500, "lk-gone"], [3000, "done"]];
        for (const [t, step] of steps) setTimeout(() => {
          if (step === "done") { el.remove(); return; }
          el.classList.add(step);
          if (step === "lk-falling") burst(el);
          if (step === "lk-gone") document.body.classList.remove("locked");
        }, t);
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
      else if (ev.key === "Escape" && mode !== "unlock") finish(false);
      else return;
      ev.preventDefault(); ev.stopPropagation();
    };
    document.addEventListener("keydown", onKey, true);
  });
}

// little hearts floating up as the lock comes off
function burst(el) {
  const stage = el.querySelector(".lk-stage");
  if (!stage) return;
  const b = document.createElement("div");
  b.className = "lk-burst";
  b.innerHTML = Array.from({ length: 9 }, (_, i) => {
    const x = (i - 4) * 28 + (i % 2 ? 8 : -8);
    return `<span style="--x:${x}px;--d:${(i % 3) * 0.12}s;--s:${0.8 + (i % 4) * 0.15}">💗</span>`;
  }).join("");
  stage.appendChild(b);
}

// ---------- when to lock ----------
function markSeen() { try { sessionStorage.setItem(SEEN_KEY, String(Date.now())); } catch {} }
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
export function startLock({ onForgot, hold = () => false } = {}) {
  lockNow = () => {
    if (!lockEnabled() || root) return;
    if (hold()) { due = true; return; }
    due = false;
    showScreen("unlock", { onForgot });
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
