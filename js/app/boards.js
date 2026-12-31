// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Tic-tac-toe and Four in a row: the board from a round's moves, who's next, who won. Shared by the Games sheet
// (rounds.js) and the widget's game screen (game.html), so both play by exactly the same rules.
import { state } from "./state.js";
import { partner } from "./helpers.js";

const LINES3 = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const BOARD_GAMES = [["ttt", "Tic-tac-toe"], ["four", "Four in a row"]];

const other = () => partner()?.user_id;
/** The newest round of a game (state.rounds from api.listRounds), or null. */
export function latestRound(kind) {
  return (state.rounds?.rounds || []).filter((r) => r.kind === kind).sort((a, b) => a.created_at.localeCompare(b.created_at)).at(-1) || null;
}
const movesOf = (id, extra = []) => [...(state.rounds?.events || []), ...extra].filter((e) => e.round_id === id && e.kind === "move")
  .sort((a, b) => a.created_at.localeCompare(b.created_at));

/** The board after every move (plus `extra` moves not sent yet). cells hold who's piece is there. */
export function board(r, extra = []) {
  const moves = movesOf(r.id, extra);
  const firstP = r.started_by, secondP = firstP === state.userId ? other() : state.userId;
  const cells = r.kind === "ttt" ? Array(9).fill(null) : Array(42).fill(null); // four: 6 rows x 7 columns, row 0 on top
  for (const [k, m] of moves.entries()) {
    const who = k % 2 ? secondP : firstP;
    if (r.kind === "ttt") cells[m.data.i] = who;
    else { const c = m.data.col; for (let row = 5; row >= 0; row--) if (!cells[row * 7 + c]) { cells[row * 7 + c] = who; break; } }
  }
  const won = r.kind === "ttt" ? win3(cells) : win4(cells), winner = won?.p || null;
  const full = cells.every(Boolean);
  const next = moves.length % 2 ? secondP : firstP;
  // line: the squares of the winning row, so the finished board can show how it was won
  // last: the square the newest move landed in, so the board can show it (v346, his ask: "show the last move that was made")
  let last = -1;
  const lm = moves.at(-1);
  if (lm) last = r.kind === "ttt" ? lm.data.i : (() => { for (let row = 0; row < 6; row++) if (cells[row * 7 + lm.data.col]) return row * 7 + lm.data.col; return -1; })();
  return { cells, moves, winner, line: won?.line || [], draw: !winner && full, next, firstP, secondP, over: !!winner || full, last };
}
function win3(c) { for (const [a, b, d] of LINES3) if (c[a] && c[a] === c[b] && c[a] === c[d]) return { p: c[a], line: [a, b, d] }; return null; }
function win4(c) {
  const at = (r, k) => (r >= 0 && r < 6 && k >= 0 && k < 7 ? c[r * 7 + k] : null);
  for (let r = 0; r < 6; r++) for (let k = 0; k < 7; k++) {
    const p = at(r, k);
    if (!p) continue;
    for (const [dr, dk] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      if ([1, 2, 3].every((n) => at(r + dr * n, k + dk * n) === p)) return { p, line: [0, 1, 2, 3].map((n) => (r + dr * n) * 7 + k + dk * n) };
    }
  }
  return null;
}

/** The move for a tap (a square in Tic-tac-toe, a column in Four in a row), or null if it can't be played:
 *  not your turn, the game is over, the square is taken or the column is full. `end` says if it ends the game. */
export function moveFor(r, at) {
  const b = board(r);
  if (b.over || b.next !== state.userId) return null;
  const data = r.kind === "ttt" ? { i: at } : { col: at };
  if (!Number.isInteger(at) || at < 0 || at >= (r.kind === "ttt" ? 9 : 7)) return null;
  if (r.kind === "ttt" ? b.cells[at] : b.cells[at]) return null; // taken, or the column's top square is full
  const nb = board(r, [{ round_id: r.id, kind: "move", data, created_at: "9999" }]);
  if (nb.over) data.end = nb.winner ? "win" : "draw";
  return { data, over: nb.over };
}

/** True when a board game is waiting on you. */
export function boardTurn(kind) {
  const r = latestRound(kind);
  if (!other() || !r || r.finished_at) return false;
  const b = board(r);
  return !b.over && b.next === state.userId && (b.moves.length > 0 || r.started_by === state.userId);
}
