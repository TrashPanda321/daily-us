// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The app's own keyboard (v348, his ask: "Can we make all 3 and add an option in settings to switch but make all the fonts
// script like the satin", "And the writing should all be in script"). Satin gold, Rose or Glass, picked in Settings → Look;
// "Phone keyboard" keeps the phone's own. It types into the app's text boxes (never passwords, email or the passcode),
// with suggestions that learn your words, a light autocorrect (tap the suggestion bar to undo it), emoji, and 🌐 to
// switch to the phone's keyboard for one box (voice, swipe).
import { html } from "../features/html.js";
import { saveLocal } from "../features/storage.js";
import { logged } from "./errors.js";
import { setHTML } from "./patch.js";
import { icon } from "../features/look.js";
import { api } from "./state.js";

export const KB_KEY = "daily-us-keyboard";
export const KB_STYLES = [["phone", "Phone keyboard"], ["satin", "Satin gold"], ["rose", "Rose"], ["glass", "Glass"]];
const LEARN_KEY = "daily-us-kb-words", EMOJI_KEY = "daily-us-kb-emoji";
export const kbStyle = () => { const v = localStorage.getItem(KB_KEY); return KB_STYLES.some(([id]) => id === v) ? v : "phone"; };
export function setKbStyle(v) {
  saveLocal(KB_KEY, v);
  applyKbStyle();
  if (v === "phone") hide();
}
/** Marks the page with the style, so the boxes show their words in script (css/20-keyboard.css). */
export function applyKbStyle() {
  const s = kbStyle();
  if (s === "phone") {
    delete document.documentElement.dataset.kb;
    // boxes it typed in get the phone's keyboard back
    document.querySelectorAll("[data-kb-own]").forEach((el) => { el.removeAttribute("inputmode"); delete el.dataset.kbOwn; });
  } else document.documentElement.dataset.kb = s;
  if (panel) panel.className = `ukb ukb-${s}`;
}

// ---------- which boxes it types in ----------
const TEXT_TYPES = new Set(["text", "search", "url", ""]);
export function ownField(el) {
  if (!el || kbStyle() === "phone" || el.readOnly || el.disabled || el.dataset?.kb === "off" || el.closest?.("#lock")) return false;
  if (el.tagName === "TEXTAREA") return true;
  return el.tagName === "INPUT" && TEXT_TYPES.has((el.getAttribute("type") || "").toLowerCase()) && el.autocomplete !== "one-time-code";
}

// ---------- words ----------
let words = null, rank = null; // the list, and each word's place in it
const loadWords = () => (words ? Promise.resolve() : import("./keyboard-words.js").then((m) => {
  words = m.WORDS.split(" "); rank = new Map(words.map((w, i) => [w, i]));
}).catch(logged("keyboard: words")));
const learned = () => { try { return JSON.parse(localStorage.getItem(LEARN_KEY)) || {}; } catch { return {}; } };
function learn(w) {
  if (!w || w.length < 2 || !/^[a-z']+$/i.test(w)) return;
  const l = learned(), k = w.toLowerCase();
  l[k] = (l[k] || 0) + 1;
  const keys = Object.keys(l);
  if (keys.length > 2000) for (const x of keys.sort((a, b) => l[a] - l[b]).slice(0, keys.length - 2000)) delete l[x];
  saveLocal(LEARN_KEY, JSON.stringify(l));
}
const known = (w) => rank?.has(w) || !!learned()[w];
const CONTRACT = { i: "I", im: "I'm", ive: "I've", youre: "you're", youve: "you've", youll: "you'll", theyre: "they're", theyve: "they've",
  weve: "we've", dont: "don't", doesnt: "doesn't", didnt: "didn't", cant: "can't", couldnt: "couldn't", wouldnt: "wouldn't",
  shouldnt: "shouldn't", wont: "won't", isnt: "isn't", arent: "aren't", wasnt: "wasn't", werent: "weren't", havent: "haven't",
  hasnt: "hasn't", hadnt: "hadn't", thats: "that's", whats: "what's", theres: "there's", wheres: "where's" };
/** Words starting with what's typed: yours first (the ones you use most), then the list's commonest. */
export function suggest(prefix, n = 3) {
  const p = prefix.toLowerCase();
  if (!p || !words) return [];
  const l = learned();
  const mine = Object.keys(l).filter((w) => w.startsWith(p) && w !== p).sort((a, b) => l[b] - l[a]);
  const out = [...mine];
  for (const w of words) { if (out.length >= n + 2) break; if (w.startsWith(p) && w !== p && !out.includes(w)) out.push(w); }
  return out.slice(0, n);
}
/** One letter off (a slip, a swap, one too many or too few): the commonest such word, or null. */
export function correct(word) {
  const w = word.toLowerCase();
  if (CONTRACT[w]) return CONTRACT[w];
  if (w.length < 3 || !words || known(w) || /[^a-z]/.test(w)) return null;
  const abc = "abcdefghijklmnopqrstuvwxyz", near = new Set();
  for (let i = 0; i <= w.length; i++) {
    for (const c of abc) near.add(w.slice(0, i) + c + w.slice(i)); // one missing
    if (i < w.length) {
      near.add(w.slice(0, i) + w.slice(i + 1)); // one extra
      for (const c of abc) near.add(w.slice(0, i) + c + w.slice(i + 1)); // one wrong
      if (i < w.length - 1) near.add(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2)); // two swapped
    }
  }
  let best = null, at = 6000; // only fairly common words, so a rare real word isn't swapped for a guess
  for (const c of near) { const r = rank.get(c); if (r !== undefined && r < at) { best = c; at = r; } }
  return best;
}
const matchCase = (from, to) => (from[0] === from[0].toUpperCase() && from[0] !== from[0].toLowerCase() ? to[0].toUpperCase() + to.slice(1) : to);

// ---------- the panel ----------
const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const NUMS = ["1234567890", "-/:;()$&@\"", ".,?!'"];
const SYMS = ["[]{}#%^*+=", "_\\|~<>€£¥•", ".,?!'"];
const EMOJI = ["😘", "😍", "🥰", "❤️", "💕", "💋", "😊", "😂", "🤣", "😭", "🥺", "😏", "😈", "🔥", "💦", "🍑", "🍆", "😉", "😜", "🤪", "😴", "🤗",
  "🙈", "👀", "💯", "✨", "🌹", "💐", "🎉", "🥂", "🍾", "🎆", "🙏", "👍", "👋", "💪", "🤞", "😅", "😬", "🙄", "😤", "😢", "😳", "🤤", "💖", "💘", "💞", "🌙"];
/** Keeps the phone's keyboard away from a box (marked, so picking Phone keyboard again gives it back). */
const mute = (el) => { el.setAttribute("inputmode", "none"); el.dataset.kbOwn = ""; };
let switching = false;
let panel = null, field = null, layer = "abc", shift = false, caps = false, lastShift = 0, fix = null, phoneFor = null, hideTimer = 0, lastSpace = 0;

const keyBtn = (k, label = k, cls = "") => html`<button type="button" class="ukb-k ${cls}" data-k="${k}">${label}</button>`;
function rowsFor() {
  if (layer === "emoji") {
    let recent = []; try { recent = JSON.parse(localStorage.getItem(EMOJI_KEY)) || []; } catch { /* none yet */ }
    const list = [...new Set([...recent, ...EMOJI])].slice(0, 40);
    return html`<div class="ukb-emoji">${list.map((e) => keyBtn(`emoji:${e}`, e, "ukb-e")).joinHtml("")}</div>
      <div class="ukb-row">${keyBtn("abc", "ABC", "w")}${keyBtn(" ", "space", "sp")}${keyBtn("del", icon("delete", "⌫"), "w")}</div>`;
  }
  const set = layer === "123" ? NUMS : layer === "sym" ? SYMS : ROWS;
  const up = shift || caps;
  const letters = (s) => [...s].map((c) => keyBtn(c, html`<span class="ukb-l">${layer === "abc" && up ? c.toUpperCase() : c}</span>`)).joinHtml("");
  const left = layer === "abc"
    ? keyBtn("shift", icon("shift", caps ? "⇪" : "⇧"), `w${up ? " on" : ""}${caps ? " caps" : ""}`)
    : keyBtn(layer === "123" ? "sym" : "123", layer === "123" ? "#+=" : "123", "w");
  return html`<div class="ukb-row">${letters(set[0])}</div><div class="ukb-row">${letters(set[1])}</div>
    <div class="ukb-row">${left}${letters(set[2])}${keyBtn("del", icon("delete", "⌫"), "w")}</div>
    <div class="ukb-row">${keyBtn(layer === "abc" ? "123" : "abc", layer === "abc" ? "123" : "ABC", "w")}${keyBtn("emoji", "😊", "w")}${
      keyBtn("phone", icon("globe", "🌐"), "w")}${keyBtn(" ", "space", "sp")}${canTalk() ? keyBtn("mic", icon("mic", "🎙️"), "w") : ""}${
      keyBtn("enter", icon("enter", "⏎"), "w hot")}</div>`;
}
function bar() {
  if (fix) return html`<button type="button" class="ukb-s undo" data-s="undo">“${fix.from}”</button>`;
  const w = wordBefore();
  return suggest(w.text).map((s) => html`<button type="button" class="ukb-s" data-s="${matchCase(w.text || s, s)}">${matchCase(w.text || s, s)}</button>`).joinHtml("");
}
function draw() {
  if (!panel) return;
  setHTML(panel, html`<div class="ukb-bar">${bar()}</div>${rowsFor()}`);
  panel.classList.toggle("up", layer === "abc" && (shift || caps));
  centerLetters();
}

// ---------- centering (his words: "There still not centered right", then "That looks stupid": letters jumping,
// capitals uneven sizes) ----------
// Each phone places the script font a little differently (his iPhone put the capitals low, the test browser high), so
// no fixed nudge fits both: the letters are measured on the phone itself. But like handwriting they keep ONE writing
// line: the whole row moves together so the band the letters share (the height of "x", or of "H" for capitals) sits in
// the middle of the keys; tails (q, y, g) hang below it. Side to side, each letter is centered in its own key. All the
// capitals share one size, small enough for the widest to fit.
const inkCache = new Map();
function inkOf(ch, font) {
  const id = `${font}|${ch}`;
  if (!inkCache.has(id)) {
    const g = document.createElement("canvas").getContext("2d");
    g.font = font;
    const m = g.measureText(ch);
    inkCache.set(id, { left: m.actualBoundingBoxLeft, right: m.actualBoundingBoxRight, up: m.actualBoundingBoxAscent,
      down: m.actualBoundingBoxDescent, ascent: m.fontBoundingBoxAscent, descent: m.fontBoundingBoxDescent });
  }
  return inkCache.get(id);
}
function centerLetters() {
  if (!panel) return;
  const spans = [...panel.querySelectorAll(".ukb-l")];
  for (const s of spans) { s.style.transform = ""; s.style.transformOrigin = ""; }
  const placed = [];
  for (const s of spans) {
    const cs = getComputedStyle(s), font = `${cs.fontSize} ${cs.fontFamily}`, ink = inkOf(s.textContent, font);
    const capital = s.textContent !== s.textContent.toLowerCase(), band = inkOf(capital ? "H" : "x", font);
    if (![ink.ascent, ink.up, band.up].every(Number.isFinite)) continue;
    const k = s.parentElement.getBoundingClientRect(), b = s.getBoundingClientRect();
    if (!k.width || !b.height) continue;
    // the baseline sits in the middle of the line box, between the font's ascent and descent
    const base = b.top + (b.height + ink.ascent - ink.descent) / 2;
    placed.push({ s, k, b, x: b.left + (ink.right - ink.left) / 2, y: base - (band.up - band.down) / 2, wide: ink.left + ink.right });
  }
  // one size for the row: the widest letter keeps 3px clear each side
  const fit = Math.min(1, ...placed.map((p) => (p.k.width - 6) / p.wide));
  for (const { s, k, b, x, y } of placed) {
    const dx = k.left + k.width / 2 - x, dy = k.top + k.height / 2 - y;
    s.style.transformOrigin = `${(x - b.left).toFixed(1)}px ${(y - b.top).toFixed(1)}px`;
    s.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)${fit < 1 ? ` scale(${fit.toFixed(3)})` : ""}`;
  }
}
// the script font can arrive after the keyboard is first drawn: measure again once it's in
document.fonts?.addEventListener?.("loadingdone", () => { inkCache.clear(); centerLetters(); });
function show(el) {
  clearTimeout(hideTimer);
  field = el;
  if (!panel) {
    panel = document.createElement("div");
    panel.setAttribute("aria-hidden", "true");
    document.body.appendChild(panel);
    // keys act the moment a finger lands, and never take the focus from the box
    panel.addEventListener("pointerdown", onPress);
    panel.addEventListener("pointerup", stopRepeat); panel.addEventListener("pointercancel", stopRepeat); panel.addEventListener("pointerleave", stopRepeat);
    panel.addEventListener("mousedown", (ev) => ev.preventDefault());
  }
  applyKbStyle();
  autoShift();
  draw();
  panel.hidden = false;
  document.body.classList.add("kb-open");
  document.documentElement.style.setProperty("--kb-h", `${panel.offsetHeight}px`);
  loadWords().then(() => { if (field) draw(); });
  setTimeout(() => field?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 60);
}
function hide() {
  if (panel) panel.hidden = true;
  document.body.classList.remove("kb-open");
  field = null; fix = null; layer = "abc";
}

// ---------- voice (his ask: "Don't forget microphone"): the phone's own speech-to-text, where the browser offers it ----------
const Talk = () => window.SpeechRecognition || window.webkitSpeechRecognition;
// the phone's voice typing needs service: hidden with none (offline mode, v358), back once online
export const canTalk = () => !!Talk() && !api.isDown?.();
let talking = null;
function talk() {
  if (talking) { talking.stop(); return; }
  const r = new (Talk())();
  r.lang = navigator.language || "en-US"; r.interimResults = false; r.continuous = false;
  r.onresult = (ev) => {
    const said = [...ev.results].map((x) => x[0].transcript).join(" ").trim();
    if (!said || !field) return;
    const before = field.value.slice(0, field.selectionStart ?? field.value.length);
    put(`${before && !/\s$/.test(before) ? " " : ""}${shift ? said[0].toUpperCase() + said.slice(1) : said}`);
    autoShift(); draw();
  };
  r.onend = () => { talking = null; panel?.classList.remove("talking"); };
  r.onerror = logged("keyboard: voice");
  talking = r; panel?.classList.add("talking");
  try { r.start(); } catch (e) { talking = null; panel?.classList.remove("talking"); logged("keyboard: voice start")(e); }
}

// ---------- typing ----------
function wordBefore() {
  if (!field) return { text: "", start: 0 };
  const v = field.value, end = field.selectionStart ?? v.length;
  let s = end; while (s > 0 && /[A-Za-z']/.test(v[s - 1])) s--;
  return { text: v.slice(s, end), start: s, end };
}
function put(text, from = field.selectionStart ?? field.value.length, to = field.selectionEnd ?? from) {
  if (field.maxLength > 0 && field.value.length - (to - from) + text.length > field.maxLength) return;
  field.setRangeText(text, from, to, "end");
  field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
}
function autoShift() {
  if (!field || caps) return;
  const before = field.value.slice(0, field.selectionStart ?? field.value.length);
  shift = !before.trim() || /[.!?]\s+$/.test(before) || /\n\s*$/.test(before);
}
/** At a space or a stop: learn the word, or fix it (and offer the undo). */
function endWord() {
  const w = wordBefore();
  if (!w.text) return;
  const to = correct(w.text);
  if (to && to !== w.text) {
    const out = matchCase(w.text, to);
    put(out, w.start, w.end);
    fix = { from: w.text, to: out, start: w.start };
  } else { learn(w.text); fix = null; }
}
function press(k) {
  if (!field) return;
  if (k === "shift") {
    const now = Date.now();
    if (caps) { caps = false; shift = false; } else if (shift && now - lastShift < 350) caps = true; else shift = !shift;
    lastShift = now; draw(); return;
  }
  if (k === "123" || k === "abc" || k === "sym" || k === "emoji") { layer = k; draw(); return; }
  if (k === "phone") { usePhone(); return; }
  if (k === "mic") { talk(); return; }
  if (k === "del") {
    fix = null;
    const s = field.selectionStart, e = field.selectionEnd;
    if (s !== e) put("", s, e);
    else if (s > 0) { const step = /[\uDC00-\uDFFF]/.test(field.value[s - 1]) ? 2 : 1; put("", s - step, s); }
    autoShift(); draw(); return;
  }
  if (k === "enter") {
    endWord();
    if (field.tagName === "TEXTAREA") put("\n");
    else {
      const f = field.form; // a box in a form sends it (Chat); one on its own hears Enter, as from a keyboard
      if (f) { f.requestSubmit(); setTimeout(() => { autoShift(); draw(); }, 50); } else field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    }
    autoShift(); draw(); return;
  }
  if (k.startsWith("emoji:")) {
    const e = k.slice(6);
    put(e);
    let recent = []; try { recent = JSON.parse(localStorage.getItem(EMOJI_KEY)) || []; } catch { /* none yet */ }
    saveLocal(EMOJI_KEY, JSON.stringify([e, ...recent.filter((x) => x !== e)].slice(0, 16)));
    draw(); return;
  }
  if (k === " ") {
    const now = Date.now(), v = field.value, at = field.selectionStart;
    if (now - lastSpace < 400 && v[at - 1] === " " && /[A-Za-z0-9]/.test(v[at - 2] || "")) { put(". ", at - 1, at); lastSpace = 0; autoShift(); draw(); return; }
    endWord(); put(" "); lastSpace = now;
    if (layer !== "abc" && layer !== "emoji") layer = "abc";
    autoShift(); draw(); return;
  }
  if (/^[.,?!]$/.test(k)) { endWord(); put(k); autoShift(); draw(); return; }
  put(layer === "abc" && (shift || caps) ? k.toUpperCase() : k);
  if (fix) fix = null;
  if (shift && !caps) shift = false;
  draw();
}
let repeat = 0;
function stopRepeat() { clearTimeout(repeat); clearInterval(repeat); repeat = 0; }
function onPress(ev) {
  ev.preventDefault();
  const s = ev.target.closest("[data-s]");
  if (s) { pick(s.dataset.s); return; }
  const k = ev.target.closest("[data-k]")?.dataset.k;
  if (!k) return;
  press(k);
  if (k === "del") { stopRepeat(); repeat = setTimeout(() => { repeat = setInterval(() => press("del"), 70); }, 400); }
}
function pick(s) {
  if (!field) return;
  if (s === "undo" && fix) { // put back what she typed, and never fix that word again
    const now = field.value.slice(fix.start, fix.start + fix.to.length);
    if (now === fix.to) put(fix.from, fix.start, fix.start + fix.to.length);
    learn(fix.from); learn(fix.from);
    fix = null; draw(); return;
  }
  const w = wordBefore();
  put(`${s} `, w.start, w.end);
  learn(s);
  fix = null; autoShift(); draw();
}
/** 🌐: the phone's keyboard for this box until it's left (voice typing, swipe). */
function usePhone() {
  const el = field;
  phoneFor = el;
  el.removeAttribute("inputmode"); delete el.dataset.kbOwn;
  hide();
  switching = true; // this blur is ours: the box stays the phone's until she leaves it
  el.blur();
  setTimeout(() => { el.focus(); switching = false; }, 30);
}

// ---------- watching the boxes ----------
let started = false;
export function startKeyboard() {
  if (started) return;
  started = true;
  applyKbStyle();
  // before the box takes the focus, so the phone's keyboard never opens on top
  document.addEventListener("pointerdown", (ev) => {
    const el = ev.target.closest?.("input, textarea");
    if (el && ownField(el) && el !== phoneFor) mute(el);
  }, true);
  document.addEventListener("focusin", (ev) => {
    const el = ev.target;
    if (!ownField(el) || el === phoneFor) { if (field && el !== field && !panel?.contains(el)) hide(); return; }
    mute(el);
    show(el);
  });
  document.addEventListener("focusout", (ev) => {
    if (ev.target === phoneFor) { if (!switching) phoneFor = null; return; }
    if (ev.target !== field) return;
    hideTimer = setTimeout(() => { if (!document.activeElement || !ownField(document.activeElement)) hide(); }, 120);
  });
  // the box changed by the app (a sent message clears it): start the next one with a capital
  document.addEventListener("input", (ev) => { if (ev.target === field && !(ev instanceof InputEvent && ev.inputType === "insertText")) { autoShift(); draw(); } });
  document.addEventListener("selectionchange", () => { if (field && document.activeElement === field) { autoShift(); draw(); } });
}
