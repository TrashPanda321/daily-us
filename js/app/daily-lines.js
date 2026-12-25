// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The words on the photo tiles (Today, the day pages, the widget): a new line each day, the same on both phones.
// {n} is your partner's name; it's never followed by "'s" (a nickname like "Babe! <3" reads badly).
import { today } from "./helpers.js";

const TAKE = [
  "Take today's photo", "Show me your day", "Snap a smile for {n}", "Share your day", "Capture today for us", "Say cheese, love",
  "Your turn to shine", "Make today a memory", "Show {n} your world", "A photo for {n}", "Today's memory is waiting", "Let {n} see your day",
];
const LOCKED = [
  "Post yours to see", "Share yours to peek", "Your photo unlocks it", "Post to unlock", "A surprise is waiting", "Post yours, see theirs",
  "Swap photos to see", "Your turn first, love",
];
const WAITING = [
  "Waiting for {n}…", "{n} is on the way…", "Soon from {n}…", "Can't wait to see {n}…", "{n} hasn't posted yet…", "Keep an eye out for {n}…",
  "Any moment now, {n}…", "Waiting on a photo from {n}…",
];
const LISTS = { take: TAKE, locked: LOCKED, waiting: WAITING };

/** Today's line for a tile ("take", "locked", "waiting"), with the name filled in. */
export function tileLine(kind, name = "") {
  const list = LISTS[kind], day = today();
  const n = [...`${kind}${day}`].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 100003, 7);
  return list[n % list.length].replaceAll("{n}", name);
}
