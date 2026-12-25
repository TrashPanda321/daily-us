// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Which cover a hidden photo gets, and how it looks today. Each of you picks the covers for your own photos
// (Settings → Look → Covers on my photos, members.covers); the day picks one of your picks and a saying, the same
// on both phones and the widget. Near a holiday, anyone who has picked gets the gift. No picks saved: the key or the steam, as before.
import { state } from "./state.js";
import { today } from "./helpers.js";
import { HOLIDAYS } from "../features/frames.js";
import { seasonOf } from "./weather-sayings.js";
import { paintCover } from "../features/cover-paint.js";

/** Every cover: how it opens (for the Settings list). The gift isn't picked; it comes with the holidays. */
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
/** How each one opens: wiped (a canvas), split in two halves, the polaroid, or the key. */
export const WIPED = ["steam", "scratch", "frost", "lipstick", "petals"];
export const SPLIT = ["curtains", "letter", "gift"];

// Today's saying on the drawn covers. Never a name followed by "'s".
export const COVER_SAYINGS = [
  "Just for you", "All yours", "Miss you", "Kiss me", "Only you", "Hey babe", "xoxo", "Thinking of you", "You and me",
  "Forever yours", "My love", "Be mine", "Sweet dreams", "Hello gorgeous", "Love you more", "Come closer", "Peek, love",
  "Made you smile", "Yours always", "Hold me", "Always us", "My favorite", "Take a look", "Hi handsome", "Hi beautiful",
  "Missing you", "Love, me", "With all my heart", "Open me", "Guess what",
];
const HOLIDAY_WORDS = {
  christmas: "Merry Christmas", newyear: "Happy New Year", valentine: "Be my Valentine",
  stpatrick: "Lucky in love", easter: "Happy Easter", july4: "Red, white & you", halloween: "Trick or treat", thanksgiving: "Thankful for you",
};

const hash = (s) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 100003, 7);
const dateOf = (day) => new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));

/** The gift's holiday on a day: the day before, of and after a holiday's main day (Christmas, Valentine's…). */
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
  if (giftHoliday(day)) return "gift";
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

/** Today's words on a drawn cover. */
export function coverSaying(kind, day = today()) {
  if (kind === "gift") return HOLIDAY_WORDS[giftHoliday(day)] || "For you";
  return COVER_SAYINGS[hash(`${kind}${day}`) % COVER_SAYINGS.length];
}

/** The picture for a kind on a day: the painted art for key and steam, else drawn by the app. */
export function coverPicture(kind, day = today()) {
  if (kind === "key") return keyArt(day);
  if (kind === "steam") return steamArt(day);
  return paintCover(kind, { text: coverSaying(kind, day), holiday: giftHoliday(day) || "christmas", season: seasonOf(day), seed: day });
}
