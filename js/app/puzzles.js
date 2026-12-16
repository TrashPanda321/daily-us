// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Photos as 12-piece puzzles: play any photo for fun, or send one your partner has to solve to see.
// Sent as a puzzle: saved as edit.puzzle = true (like blur). Solved ones are remembered on this phone.
import { imageUrls, state } from "./state.js";
import { partnerName, toast } from "./helpers.js";
import { openPuzzle } from "../features/puzzle.js";
import { icon } from "../features/look.js";

const SOLVED_KEY = "daily-us-puzzles-solved";
const solved = new Set((() => { try { return JSON.parse(localStorage.getItem(SOLVED_KEY)) || []; } catch { return []; } })());
const markSolved = (id) => { solved.add(id); try { localStorage.setItem(SOLVED_KEY, JSON.stringify([...solved])); } catch {} };

export const puzzleOn = (item) => !!item?.edit?.puzzle;
/** Your partner's puzzle you haven't solved yet: the photo stays hidden until you do. */
export const puzzleLocked = (item) => puzzleOn(item) && item.user_id !== state.userId && !solved.has(item.id);
export function puzzlePaths() {
  const s = new Set();
  for (const it of [...state.photos, ...state.extras]) if (puzzleLocked(it)) s.add(it.path);
  return s;
}
/** The edit with the puzzle turned on or off; null when nothing's left in it. */
export function setPuzzle(edit, on) {
  const e = { ...(edit || {}) };
  if (on) e.puzzle = true; else delete e.puzzle;
  return Object.keys(e).length ? e : null;
}
export function puzzleSwitch(on, target) {
  if (!state.editEnabled) return "";
  return `<label class="switch-row puzzle-row"><span><b>${icon("puzzle", "🧩")} Send as a puzzle</b><span class="muted small">${partnerName()} has to put a 12-piece puzzle together to see it.</span></span>
    <input type="checkbox" class="switch" data-puzzle-for="${target}" ${on ? "checked" : ""}></label>`;
}
/** done(): after a locked one is solved. */
export function startPuzzle(item, done = () => {}) {
  const src = imageUrls.get(item?.path);
  if (!src) { toast("The photo's still loading. Try again in a moment."); return; }
  const locked = puzzleLocked(item);
  openPuzzle(src, { onSolved: () => { if (locked) { markSolved(item.id); done(); } } });
}
export const puzzleButton = (item) => `<button class="va" data-action="puzzle" data-id="${item.id}"><b class="va-ic">${icon("puzzle", "🧩")}</b><span class="va-tx">Puzzle</span></button>`;
