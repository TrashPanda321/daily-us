// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The "Look" pictures: each part of the app can stay plain or use the pink heart or red satin art,
import { esc, html, raw } from "./html.js";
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
// The keyboard's keys (art/icons6-*.webp: one row, side by side; v350).
const ICONS6 = ["shift", "delete", "enter", "globe"];
// Offline mode (art/icons7-*.webp and icons8-*.webp: one row each, side by side; v358): no service, sending, waiting,
// couldn't send; and service, kept on the phone, opens on time, storage full.
const ICONS7 = ["offline", "sync", "outbox", "warn"];
const ICONS8 = ["online", "kept", "ontime", "full"];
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
// More medals, same round style (art/badges2-4-*.webp, read across). The x-… ones are spares for milestones to come.
const BADGES_MORE = [
  ["d200", "d365", "m1", "m6", "y1", "p250", "p2000", "voice10", "voice50", "trip5", "react100", "react500", "note1", "note25", "note100", "did1"],
  ["did30", "mood7", "mood100", "letter1", "bucket1", "bucket10", "game10", "game100", "hol1", "hol5", "pups10",
    "x-snow", "x-home", "x-infinity", "x-shooting-star", "x-lock"],
  ["x-coffee", "x-rainbow", "x-peak", "x-hourglass", "x-clover", "x-balloons", "x-cheers", "x-heart"]];

// The quick reactions, in their spots in the 4 x 4 reaction sheets (art/reacts-*.webp), read across.
const REACTS = ["❤️", "😍", "🥰", "😘", "😂", "🤣", "🥹", "😭", "😮", "😢", "🔥", "👏", "🙌", "💯", "💕"];

// Every emoji with a picture -> which sheet and spot, in the order they're looked up (the first sheet wins).
const sheet4 = (name, list) => ({ name, list, cols: 4, rows: 4 });
const EMOJI_SHEETS = [{ name: "emoji", list: EMOJI, cols: 10, rows: 8 }, sheet4("bucket", BUCKET), "icons", sheet4("reacts", REACTS),
  sheet4("extras", EXTRAS), sheet4("extras2", EXTRAS2), sheet4("extras3", EXTRAS3), sheet4("extras4", EXTRAS4), sheet4("extras5", EXTRAS5),
  sheet4("weather", WEATHER), { name: "icons7", list: ["📵", "🔄", "📤", "⚠️"], cols: 4, rows: 1 }, { name: "icons8", list: ["📶"], cols: 4, rows: 1 }];
const ART = new Map();
for (const sh of EMOJI_SHEETS) {
  const spots = sh === "icons"
    ? Object.entries(EMOJI_ICONS).map(([e, name]) => (ICONS.includes(name) ? [e, "icons", ICONS.indexOf(name)] : [e, "icons2", ICONS2.indexOf(name)]))
    : sh.list.map((e, n) => [e, sh.name, n, sh.cols, sh.rows]);
  for (const [e, name, n, cols = 4, rows = 4] of spots) if (!ART.has(e)) ART.set(e, { name, n, cols, rows });
}
// The same emoji with or without the keyboard's hidden style mark (U+FE0F).
const artFor = (e) => ART.get(e) || ART.get(e.replace(/\uFE0F/g, "")) || ART.get(`${e}\uFE0F`) || null;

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
  for (const [list, cls] of ICON_SHEETS) {
    const i = list.indexOf(name);
    if (i >= 0) return html`<i class="${cls}" data-i="${i}" aria-hidden="true"></i>`;
  }
  return emoji;
}
const ICON_SHEETS = [[ICONS, "ic sprite"], [ICONS2, "ic ic2 sprite"], [ICONS3, "ic ic3"], [ICONS4, "ic ic4"], [ICONS5, "ic ic4 ic5"], [ICONS6, "ic ic4 ic6"],
  [ICONS7, "ic ic4 ic7"], [ICONS8, "ic ic4 ic8"]];

// A reaction's picture, or its emoji when reactions are plain. Pass a style to show someone else's pick.
export function reactArt(emoji, style = null) {
  const i = REACTS.indexOf(emoji), st = style || look("reacts");
  if (i < 0 || st === "plain" || !LOOK_STYLES.some((x) => x.id === st)) return emoji;
  return html`<i class="rx sprite${style ? ` rx-${st}` : ""}" data-i="${i}" role="img" aria-label="${emoji}"></i>`;
}

// A milestone badge's picture, or its emoji when badges are plain.
export function badgeArt(id, emoji) {
  if (look("badges") === "plain") return emoji;
  const i = BADGES.indexOf(id);
  if (i >= 0) return html`<i class="mb sprite" data-i="${i}" aria-hidden="true"></i>`;
  const more = BADGES_MORE.findIndex((l) => l.includes(id));
  if (more < 0) return emoji;
  return html`<i class="mb mb${more + 2} sprite" data-i="${BADGES_MORE[more].indexOf(id)}" aria-hidden="true"></i>`;
}

// Where an emoji's picture sits: which sheet, its column and row, and the sheet's size. Null when it has none or icons are plain.
// Weather looks in the weather sheet first (its cloud and moon differ from the others').
function emojiCell(e, weather = false) {
  const style = look("icons");
  if (style === "plain" || !e) return null;
  const w = weather ? WEATHER.indexOf(e) : -1;
  const spot = w >= 0 ? { name: "weather", n: w, cols: 4, rows: 4 } : artFor(e);
  if (!spot) return null;
  return { src: `art/${spot.name}-${style}.webp`, i: spot.n % spot.cols, j: Math.floor(spot.n / spot.cols), cols: spot.cols, rows: spot.rows };
}

// The CSS that shows one picture from its sheet.
const pos = (k, n) => (n > 1 ? (k / (n - 1)) * 100 : 0);
const cellCSS = (c) => ({ backgroundImage: `url(${c.src})`, backgroundSize: `${c.cols * 100}% ${c.rows * 100}%`,
  backgroundPosition: `${pos(c.i, c.cols)}% ${pos(c.j, c.rows)}%` });

/** An emoji (a mood, a sticker, a question's) as the picked art; anything else comes back as escaped text. */
export function emojiArt(e, weather = false) {
  const c = emojiCell(e, weather);
  if (!c) return esc(weather && e === "🌙☁️" ? "☁️" : e || "");
  const css = cellCSS(c);
  return html`<i class="em" role="img" aria-label="${esc(e)}"
      style="background-image: ${css.backgroundImage}; background-size: ${css.backgroundSize}; background-position: ${css.backgroundPosition}"></i>`;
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
export function emojiArtReady(list, weather = false) {
  return Promise.all([...new Set(list.map((e) => emojiCell(e, weather)).filter(Boolean).map((c) => c.src))].map((src) => sheet(src).then((i) => i && loaded.set(src, i))));
}

/** What to draw for an emoji on a canvas: the sheet and the part of it, or null to draw the emoji itself. */
export function emojiImage(e, weather = false) {
  const c = emojiCell(e, weather);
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
  const el = document.createElement("i");
  el.className = "em"; el.setAttribute("role", "img"); el.setAttribute("aria-label", e);
  Object.assign(el.style, cellCSS(c));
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
export const hasArt = (e) => !!artFor(e);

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
