// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The "Look" pictures: each part of the app can stay plain or use the pink heart or red satin art,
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
  { id: "badges", label: "Milestone badges" },
];

// Where each picture sits in the 4 x 4 icon sheets (art/icons-*.webp), read across.
const ICONS = ["camera", "hearts", "chat", "gear", "mic", "pencil", "letter", "phone",
  "pin", "sparkles", "memo", "plus", "music", "bell", "star", "video"];
// Milestone id -> its spot in the 4 x 4 badge sheets (art/badges-*.webp).
const BADGES = ["first", "s3", "s7", "s14", "s30", "s100", "s365", "d10",
  "d50", "d100", "p100", "p500", "p1000", "voice", "trip", "react"];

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

// Puts data-look-<part>="pink|satin" on <html> so styles.css can show the art. Plain parts get nothing.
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
  const i = ICONS.indexOf(name);
  if (i < 0 || look("icons") === "plain") return emoji;
  return `<i class="ic sprite" data-i="${i}" aria-hidden="true"></i>`;
}

// A milestone badge's picture, or its emoji when badges are plain.
export function badgeArt(id, emoji) {
  const i = BADGES.indexOf(id);
  if (i < 0 || look("badges") === "plain") return emoji;
  return `<i class="mb sprite" data-i="${i}" aria-hidden="true"></i>`;
}
