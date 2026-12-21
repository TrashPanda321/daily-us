// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The "Look" pictures: each part of the app can stay plain or use the pink heart or red satin art,
import { esc } from "./html.js";
import { html, raw } from "./html.js";
// the same two styles as the lock screen. Saved on this phone only.
const KEY = "daily-us-look";

export const LOOK_STYLES = [
  { id: "plain", label: "Plain" },
  { id: "pink", label: "Pink heart" },
  { id: "satin", label: "Red satin" },
];

export const LOOK_PARTS = [
  { id: "bg", label: "App background" },
  { id: "chat", label: "Chat background" },
  { id: "notes", label: "Love notes" },
  { id: "empty", label: "Empty photo spots" },
  { id: "icons", label: "Icons" },
  { id: "reacts", label: "Reactions" },
  { id: "badges", label: "Milestone badges" },
];

// Where each picture sits in the 4 x 4 icon sheets (art/icons-*.webp), read across.
const ICONS = ["camera", "hearts", "chat", "gear", "mic", "pencil", "letter", "phone",
  "pin", "sparkles", "memo", "plus", "music", "bell", "star", "video"];
// The second sheet (art/icons2-*.webp), read across the same way.
const ICONS2 = ["library", "lock", "fire", "calendar", "hourglass", "key", "suitcase", "sound",
  "mute", "moon", "sun", "clapper", "box", "trash", "auto", "download"];
// More icons (art/icons3-*.webp: one row, side by side).
const ICONS3 = ["scroll", "puzzle", "flower", "marker", "bulb", "eraser"];
// Arrows, send and the drag grip (art/icons4-*.webp: one row, side by side).
const ICONS4 = ["back", "chev", "send", "grip"];
// Check, close, play, stop and pause (art/icons5-*.webp: one row, side by side).
const ICONS5 = ["check", "close", "play", "stop", "pause"];
// Emoji art for the daily questions, moods and stickers (art/emoji-*.webp: 10 across, 8 down, read across).
const EMOJI = [
  "😊", "🤩", "😌", "😴", "🥲", "😤", "🤒", "🥳", "😎", "🤯",
  "👀", "🍽️", "💭", "👕", "🪑", "🏠", "💙", "🤪", "💞", "🌤️",
  "🎁", "🎭", "⬅️", "🧸", "🌹", "🏝️", "☕", "🔍", "🌅", "🎨",
  "🌗", "☁️", "🌸", "🍝", "🪞", "👟", "🌿", "🏡", "🪧", "🛏️",
  "🍬", "💑", "😁", "💗", "🍿", "🤭", "💇", "🙃", "🛍️", "🦶",
  "🐶", "🌃", "🎀", "💻", "🌈", "🌼", "🛋️", "🤳", "💖", "🙈",
  "🥺", "💋", "👑", "🎉", "🎈", "🌻", "💐", "🍀", "🍕", "🍰",
  "🍷", "🐱", "🦋", "🐻", "✈️",
];
// Bucket list art (art/bucket-*.webp: 4 x 4, read across).
const BUCKET = ["🚗", "🏕️", "🎢", "🍳", "🎤", "🏞️", "🎡", "🐬", "🎬", "🛶", "💃", "🧺", "🌌", "🪣", "✅", "🗺️"];
// Weather (art/weather-*.webp: 4 x 4, read across). "🌙☁️" is a moon behind a cloud, "🥵" the hot sun.
const WEATHER = ["🌦️", "🌧️", "⛈️", "🌨️", "🌫️", "💨", "⛅", "☁️", "🌡️", "☔", "🌙☁️", "💧", "❄️", "⚡", "🌈", "🥵"];
// Holidays, trips and countdowns (art/extras-*.webp: 4 x 4, read across).
const EXTRAS = ["🎄", "🕎", "🎆", "💘", "☘️", "🐣", "🎃", "🦃", "🏖️", "🏔️", "🌴", "🏙️", "🚢", "💍", "🎂", "🎟️"];
// The last ones: the rest of the falling holiday bits and a few screen emoji (art/extras2-*.webp, 4 x 4).
const EXTRAS2 = ["🥂", "🪙", "🌷", "🥚", "🐰", "🦇", "🍂", "👻", "🍁", "🧩", "😜", "❌", "🎮", "⚠️", "👋", "🎹"];
// Photo frames and their stickers (art/extras3-*.webp and extras4-*.webp, 4 x 4).
const EXTRAS3 = ["☃️", "⛄", "🎅", "🤶", "🦌", "🍪", "🥛", "🧦", "🌟", "🕯️", "🧣", "🎇", "🍾", "🎊", "🕛", "🪩"];
const EXTRAS4 = ["💝", "🍫", "🍺", "💚", "🐥", "🍔", "🌭", "🍉", "🦅", "🇺🇸", "🕷️", "🕸️", "🧙", "🍭", "🌕", "💀"];
// The rest: fall and spring bits, effects, the demo's photos, the empty favorite star and the editor's handles (art/extras5-*.webp).
const EXTRAS5 = ["🧡", "🥧", "🌽", "🍎", "🕊️", "💒", "🌳", "🍃", "🐇", "🌇", "🍜", "🍦", "🇵🇹", "☆", "↻", "✕"];
// Emoji that already have art in the icon and reaction sheets.
const EMOJI_ICONS = { "📸": "camera", "📷": "camera", "✨": "sparkles", "💌": "letter", "📍": "pin", "🎵": "music", "🎶": "music", "⭐": "star", "🌙": "moon",
  "☀️": "sun", "🔥": "fire", "🔒": "lock", "🔐": "key", "🔑": "key", "🔔": "bell", "✏️": "pencil", "🎬": "clapper", "🎙️": "mic", "🎤": "mic", "📝": "memo",
  "📅": "calendar", "🗓️": "calendar", "⏳": "hourglass", "🧳": "suitcase", "📦": "box", "🗑️": "trash", "📲": "phone", "📱": "phone", "💬": "chat",
  "⚙️": "gear", "📚": "library", "🖼️": "library", "🔊": "sound", "🔇": "mute", "⬇️": "download", "💾": "download", "🎥": "video", "📹": "video", "➕": "plus",
  "🌗": "auto" };

// Milestone id -> its spot in the 4 x 4 badge sheets (art/badges-*.webp).
const BADGES = ["first", "s3", "s7", "s14", "s30", "s100", "s365", "d10",
  "d50", "d100", "p100", "p500", "p1000", "voice", "trip", "react"];

// The quick reactions, in their spots in the 4 x 4 reaction sheets (art/reacts-*.webp), read across.
const REACTS = ["❤️", "😍", "🥰", "😘", "😂", "🤣", "🥹", "😭", "😮", "😢", "🔥", "👏", "🙌", "💯", "💕"];

const ALL_ART = new Set([...EMOJI, ...BUCKET, ...Object.keys(EMOJI_ICONS), ...REACTS, ...EXTRAS, ...EXTRAS2, ...EXTRAS3, ...EXTRAS4, ...EXTRAS5, ...WEATHER]);

function saved() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

export function look(part) {
  const v = saved()[part];
  return LOOK_STYLES.some((s) => s.id === v) ? v : "plain";
}

export function setLook(part, style) {
  const all = saved();
  if (part === "all") LOOK_PARTS.forEach((p) => { all[p.id] = style; });
  else all[part] = style;
  localStorage.setItem(KEY, JSON.stringify(all));
  applyLook();
}

// The style every part shares, or "" when they're mixed.
export function lookAll() {
  const first = look(LOOK_PARTS[0].id);
  return LOOK_PARTS.every((p) => look(p.id) === first) ? first : "";
}

// Puts data-look-<part>="pink|satin" on <html> so the stylesheets can show the art. Plain parts get nothing.
export function applyLook() {
  const root = document.documentElement;
  for (const p of LOOK_PARTS) {
    const v = look(p.id);
    if (v === "plain") delete root.dataset[`look${p.id[0].toUpperCase()}${p.id.slice(1)}`];
    else root.dataset[`look${p.id[0].toUpperCase()}${p.id.slice(1)}`] = v;
  }
}

// A button icon: the picked art, or the emoji when icons are plain (or the name isn't in the sheet).
export function icon(name, emoji) {
  if (look("icons") === "plain") return emoji;
  const i = ICONS.indexOf(name), j = ICONS2.indexOf(name);
  if (i >= 0) return html`<i class="ic sprite" data-i="${i}" aria-hidden="true"></i>`;
  if (j >= 0) return html`<i class="ic ic2 sprite" data-i="${j}" aria-hidden="true"></i>`;
  const n = ICONS3.indexOf(name);
  if (n >= 0) return html`<i class="ic ic3" data-i="${n}" aria-hidden="true"></i>`;
  const m = ICONS4.indexOf(name);
  if (m >= 0) return html`<i class="ic ic4" data-i="${m}" aria-hidden="true"></i>`;
  const k = ICONS5.indexOf(name);
  if (k >= 0) return html`<i class="ic ic4 ic5" data-i="${k}" aria-hidden="true"></i>`;
  return emoji;
}

// A reaction's picture, or its emoji when reactions are plain. Pass a style to show someone else's pick.
export function reactArt(emoji, style = null) {
  const i = REACTS.indexOf(emoji), st = style || look("reacts");
  if (i < 0 || st === "plain" || !LOOK_STYLES.some((x) => x.id === st)) return emoji;
  return html`<i class="rx sprite${style ? ` rx-${st}` : ""}" data-i="${i}" role="img" aria-label="${emoji}"></i>`;
}

// A milestone badge's picture, or its emoji when badges are plain.
export function badgeArt(id, emoji) {
  const i = BADGES.indexOf(id);
  if (i < 0 || look("badges") === "plain") return emoji;
  return html`<i class="mb sprite" data-i="${i}" aria-hidden="true"></i>`;
}

// Where an emoji's picture sits: which sheet, its column and row, and the sheet's size. Null when it has none or icons are plain.
function emojiCell(e, weather = false) {
  const style = look("icons");
  if (style === "plain" || !e) return null;
  const w = weather ? WEATHER.indexOf(e) : -1;
  if (w >= 0) return { src: `art/weather-${style}.webp`, i: w % 4, j: Math.floor(w / 4), cols: 4, rows: 4 };
  // the same emoji with or without the keyboard's hidden style mark (U+FE0F)
  if (e.endsWith("\uFE0F")) { if (!ALL_ART.has(e) && ALL_ART.has(e.slice(0, -1))) e = e.slice(0, -1); }
  else if (!ALL_ART.has(e) && ALL_ART.has(`${e}\uFE0F`)) e = `${e}\uFE0F`;
  const at = (src, n, cols, rows) => ({ src: `art/${src}-${style}.webp`, i: n % cols, j: Math.floor(n / cols), cols, rows });
  const n = EMOJI.indexOf(e);
  if (n >= 0) return at("emoji", n, 10, 8);
  const b = BUCKET.indexOf(e);
  if (b >= 0) return at("bucket", b, 4, 4);
  const name = EMOJI_ICONS[e];
  if (name) return ICONS.includes(name) ? at("icons", ICONS.indexOf(name), 4, 4) : at("icons2", ICONS2.indexOf(name), 4, 4);
  const r = REACTS.indexOf(e);
  if (r >= 0) return at("reacts", r, 4, 4);
  const x = EXTRAS.indexOf(e);
  if (x >= 0) return at("extras", x, 4, 4);
  const x2 = EXTRAS2.indexOf(e);
  if (x2 >= 0) return at("extras2", x2, 4, 4);
  const x3 = EXTRAS3.indexOf(e);
  if (x3 >= 0) return at("extras3", x3, 4, 4);
  const x4 = EXTRAS4.indexOf(e);
  if (x4 >= 0) return at("extras4", x4, 4, 4);
  const x5 = EXTRAS5.indexOf(e);
  if (x5 >= 0) return at("extras5", x5, 4, 4);
  const w2 = WEATHER.indexOf(e);
  return w2 >= 0 ? at("weather", w2, 4, 4) : null;
}


/** An emoji (a mood, a sticker, a question's) as the picked art; anything else comes back as escaped text. */
export function emojiArt(e, weather = false) {
  const c = emojiCell(e, weather);
  if (!c) return esc(weather && e === "🌙☁️" ? "☁️" : e || "");
  const pos = (k, n) => (n > 1 ? (k / (n - 1)) * 100 : 0);
  return html`<i class="em" role="img" aria-label="${esc(e)}"
      style="background-image: url(${c.src}); background-size: ${c.cols * 100}% ${c.rows * 100}%; background-position: ${pos(c.i, c.cols)}% ${pos(c.j, c.rows)}%"></i>`;
}

// Any emoji, with or without the hidden style mark, alone or joined (👨‍👩‍👧).
const ANY_EMOJI = /[\u{1F1E6}-\u{1F1FF}]{2}|\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*/gu;
/** Plain text with every emoji that has a picture drawn as that picture (the rest stays text, escaped). */
export function paintText(text) {
  const s = String(text ?? ""), parts = [];
  let at = 0;
  for (const m of s.matchAll(ANY_EMOJI)) {
    parts.push(esc(s.slice(at, m.index)), weatherArt(m[0]));
    at = m.index + m[0].length;
  }
  parts.push(esc(s.slice(at)));
  return raw(parts.map(String).join("")); // each part is escaped text or a picture made here
}

/** A weather picture (skyEmoji's, ☔, 🌡️…) from the painted weather sheet, falling back to the other sheets. */
export const weatherArt = (e) => emojiArt(e, true);

// The sheets, loaded once, for drawing stickers on a canvas.
const sheets = new Map(), loaded = new Map();
function sheet(src) {
  if (!sheets.has(src)) sheets.set(src, new Promise((res) => { const img = new Image();
    img.onload = () => res(img); img.onerror = () => res(null); img.src = src; }));
  return sheets.get(src);
}

/** Loads the sheets for these emoji, so emojiImage can draw them straight away. */
export function emojiArtReady(list) {
  return Promise.all([...new Set(list.map(emojiCell).filter(Boolean).map((c) => c.src))].map((src) => sheet(src).then((i) => i && loaded.set(src, i))));
}

/** What to draw for an emoji on a canvas: the sheet and the part of it, or null to draw the emoji itself. */
export function emojiImage(e) {
  const c = emojiCell(e);
  if (!c) return null;
  const img = loaded.get(c.src);
  if (!img) { sheet(c.src).then((i) => i && loaded.set(c.src, i)); return null; }
  const sw = img.naturalWidth / c.cols, sh = img.naturalHeight / c.rows;
  return { img, sx: c.i * sw, sy: c.j * sh, sw, sh };
}

// ---------- every emoji on screen ----------
// Screens are built in many places, and a line of text can carry an emoji from anywhere (a question, a
// bucket-list idea, a toast, a game). Rather than trust each place to remember, this watches the page and
// swaps any emoji that has a picture for that picture. Typed text (boxes, editable notes) is left alone.
const SKIP = "input, textarea, select, option, script, style, svg, canvas, title, [contenteditable], .share-glyph, [data-plain]";
const ONE_EMOJI = /[\u{1F1E6}-\u{1F1FF}]{2}|\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*/gu;

/** The picture for an emoji as a page element, or null when it has none (or icons are plain). */
function emojiEl(e) {
  const c = emojiCell(e, true);
  if (!c) return null;
  const pos = (k, n) => (n > 1 ? (k / (n - 1)) * 100 : 0);
  const el = document.createElement("i");
  el.className = "em"; el.setAttribute("role", "img"); el.setAttribute("aria-label", e);
  el.style.backgroundImage = `url(${c.src})`;
  el.style.backgroundSize = `${c.cols * 100}% ${c.rows * 100}%`;
  el.style.backgroundPosition = `${pos(c.i, c.cols)}% ${pos(c.j, c.rows)}%`;
  return el;
}

function paintNode(t) {
  const s = t.nodeValue;
  if (!s || !/\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]/u.test(s) || t.parentElement?.closest(SKIP)) return;
  const frag = document.createDocumentFragment();
  let at = 0, swapped = false;
  for (const m of s.matchAll(ONE_EMOJI)) {
    const el = emojiEl(m[0]);
    if (!el) continue;
    if (m.index > at) frag.append(s.slice(at, m.index));
    frag.append(el); at = m.index + m[0].length; swapped = true;
  }
  if (!swapped) return;
  if (at < s.length) frag.append(s.slice(at));
  t.replaceWith(frag);
}

/** Whether this emoji has a picture in the sheets (whatever style is picked). */
export const hasArt = (e) => ALL_ART.has(e) || ALL_ART.has(e.replace(/\uFE0F/g, "")) || ALL_ART.has(`${e}\uFE0F`);

/** Paints every emoji with a picture inside this part of the page. */
export function paintEmoji(root = document.body) {
  if (!root || look("icons") === "plain") return;
  if (root.nodeType === 3) { paintNode(root); return; }
  if (root.nodeType !== 1 || root.closest?.(SKIP)) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), found = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) found.push(n);
  found.forEach(paintNode);
}

let watching = null;
/** Keeps every emoji painted as screens change. */
export function watchEmoji() {
  if (watching || typeof MutationObserver === "undefined") return;
  paintEmoji();
  let queued = new Set();
  watching = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "characterData") queued.add(m.target);
      else m.addedNodes.forEach((n) => queued.add(n));
    }
    const now = queued; queued = new Set();
    now.forEach((n) => n.isConnected && paintEmoji(n));
  });
  watching.observe(document.body, { childList: true, subtree: true, characterData: true });
}
