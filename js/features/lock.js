// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// App lock: a 4-digit passcode, kept on this device and on your account (app/prefs.js).
// The passcode itself is never stored: only a salted PBKDF2 hash of it.
import { html } from "./html.js";
import { appVersion, appVersionReady, inApp, toApp } from "../app/native.js";
import { saveLocal } from "./storage.js";
import { ART, MINI, clipFor, lockArt, photoArt, rain } from "./lock-art.js";

const KEY = "daily-us-lock";        // { v, salt, hash, it }
const TRIES_KEY = "daily-us-lock-tries"; // { n, until }
const BIO_KEY = "daily-us-lock-bio";   // "1": her fingerprint or face opens the lock (Android app only)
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
/** Removes the passcode from this phone. keepFingerprint (signing out): the fingerprint choice stays for when
 *  the passcode comes back with the account's settings; otherwise (turning the lock off, forgot) it goes too. */
export function clearLock({ keepFingerprint = false } = {}) {
  localStorage.removeItem(KEY);
  if (!keepFingerprint && localStorage.getItem(BIO_KEY)) setBio(false);
  localStorage.removeItem(TRIES_KEY);
}

// ---------- fingerprint or face (the Android app) ----------
/** On when she's turned it on, the lock is on, and this is the app. */
export function bioOn() { return inApp && lockEnabled() && localStorage.getItem(BIO_KEY) === "1"; }
/** Whether this phone has a fingerprint or face the app can use (an older app: no). */
export async function bioReady() { const r = await toApp("bio-ready", {}, 3000).catch(() => null); return !!(r?.ok && r.ready); }
/** Android's prompt: { passed, why }. "changed": a fingerprint was added to the phone since, so it's turned off. */
async function bioAsk(setUp = false) {
  const r = await toApp("bio-ask", { setUp }, 120000).catch(() => null);
  return { passed: !!(r?.ok && r.passed === true), why: String(r?.why || "") };
}
/** App 2.3: listens for her finger with no box over the app, while the lock screen shows. Resolves once: { passed, why }. */
async function bioListen() {
  const r = await toApp("bio-listen", {}, 3600000).catch(() => null);
  return { passed: !!(r?.ok && r.passed === true), why: String(r?.why || "unsupported") };
}
const bioQuiet = () => bioOn() && parseFloat(appVersion()) >= 2.3;
/** Turns it on (only once her finger has passed) or off (the phone forgets its key too). */
export async function setBio(on) {
  if (!on) { localStorage.removeItem(BIO_KEY); if (inApp) toApp("bio-off", {}, 3000).catch(() => {}); return true; } // an older app keeps no key
  if (!lockEnabled() || !(await bioAsk(true)).passed) return false;
  localStorage.setItem(BIO_KEY, "1");
  return true;
}

// ---------- the screen ----------
let root = null;
let unlockedBy = null; // how the lock was last opened, for the app's health line: { how, touches, keys }
/** How the lock was last opened this session (null if it hasn't been): fingerprint or passcode, and for the passcode,
 *  how many touches landed on the keypad and how many of them counted as a key. */
export function lastUnlock() { return unlockedBy; }
let busy = false;

function dots(n) {
  return Array.from({ length: LEN }, (_, i) => html`<span class="lk-dot ${i < n ? "on" : ""}"></span>`).joinHtml("");
}
// a drawn fingerprint for the keypad's fingerprint key
const FINGER = html`<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"
  aria-hidden="true"><path d="M6.5 6.2A8 8 0 0 1 20 12v1.5"/><path d="M4 12a8 8 0 0 1 1-3.9"/><path d="M8 12a4 4 0 0 1 8 0v2.5a9 9 0 0 1-1.3 4.7"/>
  <path d="M12 12v3a12 12 0 0 1-2 6.5"/><path d="M4.5 16a14 14 0 0 0 .5-4"/><path d="M7.5 19.5A12 12 0 0 0 8.5 15"/></svg>`;
function keypad(bio = false) {
  const k = (d, label = d) => html`<button type="button" class="lk-key" data-lk-key="${d}" aria-label="${label}">${d === "del" ? "⌫" : d}</button>`;
  const bioKey = bio ? html`<button type="button" class="lk-key lk-bio" data-lk="bio" aria-label="Use your fingerprint">${FINGER}</button>` : html`<span></span>`;
  return html`<div class="lk-keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => k(String(d))).joinHtml("")}${bioKey}${k("0")}${k("del", "Delete")}</div>`;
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
        <p class="lk-hint">${mode === "preview" ? "Preview · tap the lock to close" : ""}</p>
        <div class="lk-entry">
          <p class="lk-title">${title()}</p>
          <div class="lk-dots">${dots(0)}</div>
          <p class="lk-msg" aria-live="polite"></p>
          ${keypad(mode === "unlock" && bioOn())}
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

    const finish = (ok, how = "passcode") => {
      if (ok && mode === "unlock") unlockedBy = { how, touches: padTouches, keys: padKeys };
      if (listening) { listening = false; toApp("bio-stop", {}, 2000).catch(() => {}); } // opened another way: stop listening for her finger
      document.removeEventListener("visibilitychange", onBack);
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
      padKeys++;
      if (k === "del") entry = entry.slice(0, -1);
      else if (entry.length < LEN) entry += k;
      draw();
      if (entry.length === LEN) setTimeout(submit, 120);
    };

    // fingerprint: asked only when she taps the fingerprint key on the keypad (no pop-up on opening); the passcode stays as the backup
    let bioBusy = false;
    const tryBio = async () => {
      if (mode !== "unlock" || !bioOn() || bioBusy || busy) return;
      bioBusy = true;
      const shown = root, r = await bioAsk();
      bioBusy = false;
      if (r.why === "changed") { setBio(false); if (root === shown) say("A fingerprint was added to this phone, so fingerprint unlock is off. Use your passcode, then turn it back on in Settings."); }
      if (r.passed && root && root === shown) { localStorage.removeItem(TRIES_KEY); finish(true, "fingerprint"); }
      else if (root && root === shown && r.why !== "changed") setTimeout(listen, 300); // back to listening for her finger (app 2.3)
    };

    // app 2.3: her finger on the sensor opens it, with no box over the app (where the phone allows it)
    let listening = false;
    const $hint = root.querySelector(".lk-hint");
    const listen = async () => {
      await appVersionReady; // the lock shows before the app has said which version it is
      if (mode !== "unlock" || !bioQuiet() || listening || document.visibilityState !== "visible") return;
      listening = true; $hint.textContent = "Touch the fingerprint sensor";
      const shown = root, r = await bioListen();
      if (root !== shown) return; // the lock has gone
      listening = false;
      if (r.passed) { localStorage.removeItem(TRIES_KEY); finish(true, "fingerprint"); return; }
      if (r.why !== "stopped") $hint.textContent = "";
      if (r.why === "changed") { setBio(false); say("A fingerprint was added to this phone, so fingerprint unlock is off. Use your passcode, then turn it back on in Settings."); }
      else if (r.why === "lockout") say("Too many tries with a fingerprint. Use your passcode.");
    };
    const onBack = () => { if (document.visibilityState === "visible") setTimeout(listen, 300); }; // the app stops listening when it's put away
    document.addEventListener("visibilitychange", onBack);
    listen();

    const openUp = () => {
      if (!root?.classList.contains("lk-closed")) return;
      if (mode === "preview") { finish(true); return; } // just show how unlocking looks
      root.classList.remove("lk-closed");
      root.classList.add("lk-asking");
    };

    // keys go the moment a finger touches them: a "click" waits for the finger to lift without moving, and phones drop quick taps
    let touchedAt = 0, padTouches = 0, padKeys = 0;
    root.addEventListener("pointerdown", (ev) => {
      if (ev.target.closest(".lk-keys")) padTouches++; // anywhere on the pad, gaps included
      const key = ev.target.closest("[data-lk-key]");
      if (!key || ev.button > 0) return;
      ev.preventDefault(); touchedAt = Date.now();
      key.classList.add("lk-down"); setTimeout(() => key.classList.remove("lk-down"), 140);
      press(key.dataset.lkKey);
    });
    root.addEventListener("click", (ev) => {
      const key = ev.target.closest("[data-lk-key]");
      if (key) { if (Date.now() - touchedAt > 600) press(key.dataset.lkKey); return; } // the keyboard's Enter, or a click with no touch first
      const act = ev.target.closest("[data-lk]")?.dataset.lk;
      if (act === "open") openUp();
      else if (act === "bio") { padKeys++; tryBio(); } // a key too, for the touch count
      else if (act === "cancel") finish(false);
      else if (act === "forgot") {
        if (confirm("Forgot your passcode? You'll be signed out and the passcode will be removed. Sign back in with your email and password, then set a new one in Settings.")) {
          clearLock(); finish(true); onForgot?.();
        }
      } else if (root?.classList.contains("lk-closed")) openUp(); // anywhere on the closed screen: the clock, the heart, the countdown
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

/** Resolves true once the app isn't locked (at once if it isn't now), or false after `wait` ms. Watches, never polls. */
export function whenUnlocked(wait = 600000) {
  const open = () => !document.body.classList.contains("locked") && !document.querySelector("#lock:not(.lk-gone)");
  if (open()) return Promise.resolve(true);
  return new Promise((done) => {
    const watch = new MutationObserver(() => { if (open()) { finish(true); } });
    const timer = setTimeout(() => finish(false), wait);
    function finish(ok) { watch.disconnect(); clearTimeout(timer); done(ok); }
    watch.observe(document.body, { attributes: true, attributeFilter: ["class"], childList: true, subtree: true });
  });
}
