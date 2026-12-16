// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Photos as 12-piece puzzles: play any photo for fun, or send one your partner has to solve to see.
// Sent as a puzzle: saved as edit.puzzle = true (like blur). Solved ones are remembered on this phone.
import { api, imageUrls, state } from "./state.js";
import { friendlyError, partnerName, toast } from "./helpers.js";
import { renderViewer, viewer } from "./viewer.js";
import { render } from "./views.js";
import { revealed } from "./blur.js";
import { openPuzzle } from "../features/puzzle.js";
import { icon } from "../features/look.js";

const SOLVED_KEY = "daily-us-puzzles-solved";
const solved = new Set((() => { try { return JSON.parse(localStorage.getItem(SOLVED_KEY)) || []; } catch { return []; } })());
const markSolved = (id) => { solved.add(id); try { localStorage.setItem(SOLVED_KEY, JSON.stringify([...solved])); } catch {} };

export const puzzleOn = (item) => !!item?.edit?.puzzle;
/** Your partner's puzzle you haven't solved yet: the photo stays hidden until you do. */
export const puzzleLocked = (item) => puzzleOn(item) && item.user_id !== state.userId && !solved.has(item.id);
/** The pictures under the puzzle cover: your partner's until solved, and your own puzzle-locked ones (so you can see they're locked). */
export function puzzlePaths() {
  const s = new Set();
  for (const it of [...state.photos, ...state.extras]) if (puzzleLocked(it) || (puzzleOn(it) && it.user_id === state.userId)) s.add(it.path);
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
/** Lock or unlock your own photos; turn off your partner's lock too, once supabase/puzzle.sql is set up. */
export const canTogglePuzzle = (item) => state.editEnabled && !!item && !item.video_path && (item.user_id === state.userId || (puzzleOn(item) && state.puzzleShared));
/** The lock button under a photo, to send it as a puzzle (or not) after it's posted. */
export const puzzleLockButton = (item) => `<button class="va" data-action="toggle-puzzle" data-id="${item.id}"><b class="va-ic">${icon("puzzle", "🧩")}</b><span class="va-tx">${puzzleOn(item) ? "Unlock" : "Lock"}</span></button>`;
export async function togglePuzzle(id) {
  const list = state.photos.some((p) => p.id === id) ? state.photos : state.extras;
  const item = list.find((x) => x.id === id);
  const mine = item?.user_id === state.userId;
  if (!item || state.posting || !canTogglePuzzle(item)) return;
  const on = !puzzleOn(item), kind = list === state.photos ? "main" : "extra";
  try {
    const updated = mine ? await api.updateItem(kind, item, { edit: setPuzzle(item.edit, on) }) : await api.puzzleOff(kind, item);
    const i = list.findIndex((x) => x.id === id);
    if (i >= 0) list[i] = updated;
    if (viewer) { const j = viewer.items.findIndex((x) => x.id === id); if (j >= 0) viewer.items[j] = { ...updated, kind: viewer.items[j].kind }; }
    if (on) revealed.add(id); // you're looking at it: keep it showing until you leave
    toast(on ? `Puzzle locked 🧩 ${partnerName()} has to solve it to see it.` : mine ? "Puzzle lock off 💗" : "Puzzle lock off for both of you 💗");
  } catch (e) { toast(`Couldn't save: ${friendlyError(e)}`, 5000); }
  render(); renderViewer();
}
