// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Which cover a hidden photo gets, and how it looks today. Each of you picks the covers for your own photos
// (Settings → Look → Covers on my photos, members.covers); the day picks one of your picks, the same
// on both phones and the widget. Near a holiday, anyone who has picked gets that holiday's own cover. No picks saved: the key
// or the steam, as before. The pictures are painted (ElevenLabs), the saying part of each one.
import { state } from "./state.js";
import { today } from "./helpers.js";
import { HOLIDAYS } from "../features/frames.js";

/** Every cover you can pick: how it opens (for the Settings list). The holiday ones come by themselves. */
export const COVER_KINDS = [
  { id: "key", name: "Key and keyhole", how: "Drag the key into the keyhole" },
  { id: "steam", name: "Steamy glass", how: "Wipe the steam off" },
  { id: "scratch", name: "Scratch-off", how: "Scratch the gold off" },
  { id: "frost", name: "Frosted ice", how: "Rub the frost away" },
  { id: "lipstick", name: "Lipstick mirror", how: "Wipe the lipstick off" },
  { id: "petals", name: "Rose petals", how: "Swipe the petals away" },
  { id: "curtains", name: "Velvet curtains", how: "Swipe the curtains open" },
  { id: "letter", name: "Love letter", how: "Tap the wax seal" },
  { id: "polaroid", name: "Polaroid", how: "Rub or shake it to develop" },
];
export const PICKABLE = COVER_KINDS.map((k) => k.id);
/** Each holiday's own cover ("h-<id>"), painted with ElevenLabs, and how it opens. */
export const HOLIDAY_COVERS = [
  { id: "christmas", name: "Christmas", open: "gift", how: "Pull the ribbon down" },
  { id: "newyear", name: "New Year", open: "wipe", how: "Scratch the glitter off" },
  { id: "valentine", name: "Valentine's", open: "letter", how: "Tap the wax seal" },
  { id: "stpatrick", name: "St. Patrick's", open: "wipe", how: "Scratch the gold off" },
  { id: "easter", name: "Easter", open: "egg", how: "Tap the egg to crack it" },
  { id: "july4", name: "July 4th", open: "curtains", how: "Swipe the curtains open" },
  { id: "halloween", name: "Halloween", open: "wipe", how: "Wipe the webs away" },
  { id: "thanksgiving", name: "Thanksgiving", open: "wipe", how: "Swipe the leaves away" },
];
const OPENS = { key: "key", steam: "wipe", scratch: "wipe", frost: "wipe", lipstick: "wipe", petals: "wipe", curtains: "curtains",
  letter: "letter", polaroid: "polaroid" };
/** How a cover opens: "key", "wipe", "curtains", "letter", "gift", "egg" or "polaroid". */
export const openOf = (kind) => OPENS[kind] || HOLIDAY_COVERS.find((h) => `h-${h.id}` === kind)?.open || "wipe";
/** How to open it, in words (Try it, and what a screen reader says). */
export const howOf = (kind) => (COVER_KINDS.find((k) => k.id === kind) || HOLIDAY_COVERS.find((h) => `h-${h.id}` === kind))?.how || "";

const hash = (s) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 100003, 7);
const dateOf = (day) => new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));

/** The holiday cover's holiday on a day: the day before, of and after a holiday's main day (Christmas, Valentine's…). */
export function giftHoliday(day = today()) {
  const d = dateOf(day);
  for (const h of HOLIDAYS) {
    if (!h.date) continue; // birthdays and anniversaries have no fixed day
    for (const y of [d.getFullYear() - 1, d.getFullYear(), d.getFullYear() + 1]) {
      if (Math.abs(Math.round((h.date(y) - d) / 86400000)) <= 1) return GIFT_OF[h.id] || "";
    }
  }
  return "";
}
const GIFT_OF = { christmas: "christmas", newyear: "newyear", valentine: "valentine", stpatricks: "stpatrick", easter: "easter",
  july4: "july4", halloween: "halloween", thanksgiving: "thanksgiving" };
/** The kinds someone picked for their photos, or [] when none are saved. */
export const picksOf = (uid) => (state.coverPicks?.[uid] || []).filter((k) => PICKABLE.includes(k));

/** The cover on someone's hidden photos on a day ("" when there's none: the plain "Tap to peek"). */
export function coverKind(uid, day = today()) {
  if (!uid) return "";
  const picks = picksOf(uid);
  if (!picks.length) return baseCover(uid); // nothing picked yet: the one cover, as before (no gift)
  if (giftHoliday(day)) return `h-${giftHoliday(day)}`;
  return picks[hash(`${day}${uid}`) % picks.length];
}
/** The one cover saved before picks (members.cover): "key", "steam" or "". */
function baseCover(uid) {
  const covers = state.covers || {};
  if (covers[uid]) return covers[uid] === "key" ? "key" : "steam";
  const other = Object.entries(covers).find(([id]) => id !== uid)?.[1]; // only the other one is set: the opposite
  if (!other) return "";
  return other === "key" ? "steam" : "key";
}
/** The kinds ticked in Settings for you: your picks, or the one you have now. */
export const myPicks = () => (picksOf(state.userId).length ? picksOf(state.userId) : [baseCover(state.userId)].filter(Boolean));

// The 7 painted steam and key sayings (ElevenLabs): one a day now, the same for every photo.
const PAINTED = ["love", "miss-you", "kiss-me", "only-you", "xoxo", "all-yours", "hey-babe"];
const painted = (day) => PAINTED[hash(day) % PAINTED.length];
export const steamArt = (day = today()) => `art/steam-day-${painted(day)}.webp`;
export const keyArt = (day = today()) => `art/key-day-${painted(day)}.webp`;

/** The picture for a kind on a day: the key and steam have 7 painted sayings (one a day); the others one painting each. */
export function coverPicture(kind, day = today()) {
  if (kind === "key") return keyArt(day);
  if (kind === "steam") return steamArt(day);
  if (kind.startsWith("h-")) return `art/holiday-${kind.slice(2)}.webp`;
  return `art/cover-${kind}.webp`;
}
