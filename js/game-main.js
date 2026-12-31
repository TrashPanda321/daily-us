// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// game.html: the Android widget's game screen. Tic-tac-toe and Four in a row, played over the home screen without
// opening the app, so the app stays locked. It reads only the members and the game rounds, and writes only moves and
// new games (the same as the Games sheet, by the same rules: boards.js). The back arrow goes back to the home screen.
import { api, state } from "./app/state.js";
import { setRows, setScreen } from "./app/store.js";
import { partnerName, toast, friendlyError } from "./app/helpers.js";
import { BOARD_GAMES, board, boardTurn, latestRound, moveFor } from "./app/boards.js";
import { html, esc } from "./features/html.js";
import { setHTML } from "./app/patch.js";
import { applyTheme } from "./features/daily.js";
import { applyLook, emojiArt, icon } from "./features/look.js";
import { readJSON, saveLocal } from "./features/storage.js";
import { logged } from "./app/errors.js";

const PICK_KEY = "daily-us-widget-game"; // the game last played here
const app = document.getElementById("app");
let kind = BOARD_GAMES.some(([k]) => k === readJSON(PICK_KEY, "")) ? readJSON(PICK_KEY, "") : null, busy = false;

/** Back to the home screen: the app closes this screen when it's asked to go anywhere. */
function goHome() { location.href = "game.html?home"; }

const piece = (b, who) => (who === b.firstP ? icon("hearts", "💞") : icon("star", "⭐"));
const whoName = (uid) => (uid === state.userId ? "You" : esc(partnerName()));

function draw() {
  if (!kind) kind = BOARD_GAMES.find(([k]) => boardTurn(k))?.[0] || "ttt"; // the one waiting on you, else Tic-tac-toe
  const r = latestRound(kind), b = r ? board(r) : null, playing = !!r; // a finished game keeps its board, winning row lit
  const tabs = html`<div class="gp-tabs">${BOARD_GAMES.map(([k, name]) => html`<button class="gp-tab${k === kind ? " on" : ""}" data-gp="pick"
      data-kind="${k}">${name}${boardTurn(k) ? html` <span class="gp-dot" aria-label="your turn"></span>` : ""}</button>`).joinHtml("")}</div>`;
  let body;
  if (!playing) {
    body = html`<p class="gm-verdict">${b ? (b.winner ? html`${whoName(b.winner)} won! ${emojiArt("🎉")}` : "A tie!") : ""}</p>
      ${b ? "" : html`<p class="muted gp-how">${kind === "ttt" ? "Take turns. Three in a row wins." : "Drop a piece in a column. Four in a row, any way, wins."}</p>`}
      <button class="btn primary gp-new" data-gp="new">${b ? "Rematch" : "Start a game"}</button>`;
  } else {
    const mine = b.next === state.userId && !b.over;
    const win = (i) => (b.line.includes(i) ? " rd-win" : "") + (i === b.last ? " rd-last" : ""), over = b.winner ? " rd-over" : "";
    const grid = kind === "ttt"
      ? html`<div class="rd-ttt${over}">${b.cells.map((c, i) => html`<button class="rd-cell${win(i)}" data-gp="move"
        data-at="${i}">${c ? piece(b, c) : ""}</button>`).joinHtml("")}</div>`
      : html`<div class="rd-four${over}">${b.cells.map((c, i) => html`<button class="rd-slot${win(i)}" data-gp="move"
        data-at="${i % 7}">${c ? piece(b, c) : ""}</button>`).joinHtml("")}</div>`;
    body = html`<div class="rd-legend"><span>${piece(b, b.firstP)} ${whoName(b.firstP)}</span><span>${piece(b, b.secondP)} ${whoName(b.secondP)}</span></div>
      <p class="rd-turn">${b.over ? (b.winner ? html`${whoName(b.winner)} won! ${emojiArt("🎉")}` : "A tie!") : mine ? "Your move" : html`Waiting for ${esc(partnerName())}`}</p>
      ${grid}
      ${b.over ? html`<button class="btn primary gp-new" data-gp="new">Rematch</button>` : ""}`;
  }
  setHTML(app, html`<main class="gp card">
    <div class="sheet-head gp-head"><button class="link" data-gp="home">${icon("back", "‹")} Back</button><b>Games</b><span></span></div>
    ${tabs}<div class="games rd gp-body">${body}</div></main>`);
}

async function reload() {
  const got = await api.listRounds().catch(logged("widget game: list rounds")); // offline: the board stays as it was
  if (got) { setRows("rounds", got); if (!busy) draw(); }
}

async function act(fn) {
  if (busy) return;
  busy = true;
  try { await fn(); } catch (e) { toast(friendlyError(e)); } finally { busy = false; }
  await reload();
}

document.body.addEventListener("click", (ev) => { if (ev.target === document.body || ev.target === app) goHome(); }); // a tap around the card
app.addEventListener("click", (ev) => {
  const el = ev.target.closest("[data-gp]");
  if (!el) return;
  const what = el.dataset.gp;
  if (what === "home") return goHome();
  if (what === "pick") { kind = el.dataset.kind; saveLocal(PICK_KEY, JSON.stringify(kind)); return draw(); }
  if (what === "new") {
    const open = latestRound(kind);
    return act(async () => { if (open && !open.finished_at) await api.finishRound(open.id); await api.startRound({ id: crypto.randomUUID(), kind, state: {} }); });
  }
  if (what === "move") {
    const r = latestRound(kind), mv = r && moveFor(r, Number(el.dataset.at));
    if (!mv) return; // not your turn, taken, or the column is full
    return act(async () => {
      await api.roundEvent({ id: crypto.randomUUID(), round_id: r.id, kind: "move", data: mv.data });
      if (mv.over) await api.finishRound(r.id);
    });
  }
});

async function start() {
  applyTheme(); applyLook(); // her colors and painted or plain icons, from this phone's settings
  const userId = await api.getUserId().catch(logged("widget game: user"));
  if (!userId || await api.needsCode?.().catch(logged("widget game: two-step check", true))) {
    setHTML(app, html`<main class="gp card"><div class="sheet-head gp-head"><button class="link" data-gp="home">${icon("back", "‹")} Back</button><b>Games</b><span></span></div>
      <p class="muted gp-how">Open Daily Us and sign in first.</p></main>`);
    return;
  }
  setScreen({ userId });
  const members = await api.listMembers().catch(logged("widget game: members"));
  if (members) setRows("members", members);
  await reload();
  setInterval(() => { if (document.visibilityState === "visible") reload(); }, 4000); // the other one's moves show within a few seconds
}
start();
