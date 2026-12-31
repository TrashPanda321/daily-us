// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Games: "How well do you know me?" and "Would you rather" (five a day each), the same
// for both of you; your partner's answer shows once you've answered too), and Memory match with your photos.
import { $overlay, api, state } from "./state.js";
import { esc, fmtDay, friendlyError, isHidden, partner, partnerName, toast, today, whoText } from "./helpers.js";
import { openOverlay } from "./compose.js";
import { blurOn } from "./blur.js";
import { puzzleLocked } from "./puzzles.js";
import { emojiArt, icon } from "../features/look.js";
import { openViewer } from "./viewer.js";
import { makeSortable } from "./arrange.js";
import { ROUND_GAMES, roundStatus, roundTurn } from "./rounds.js";
import { naughtyRow } from "./naughty.js";
import { KNOW, KNOW_FIRST, KNOW_SHOW } from "./know-questions.js";
import { WYR, WYR_FIRST } from "./wyr-questions.js";
import { html, raw } from "../features/html.js";
import { saveLocal } from "../features/storage.js";
import { addRow, setRows } from "./store.js";
import { logged } from "./errors.js";
const showSheet = (content) => openOverlay(content, { inPlace: true }); // each step updates the open sheet, no redraw

const MEMORY_KEY = "daily-us-memory-best"; // { moves, secs } on this phone

const dayN = (d) => { const [y, m, n] = d.split("-").map(Number); return Math.floor(Date.UTC(y, m - 1, n) / 864e5); };
// Five a day of each from FIVE_FROM on; one a day before.
const FIVE_FROM = "2026-12-21";
// one-a-day picks, for the days before (and as the first of FIVE_FROM's five, so that day's answer still counts)
const oneKnow = (d) => (dayN(d) * 5 % KNOW_FIRST + KNOW_FIRST) % KNOW_FIRST;
const oneWyr = (d) => (dayN(d) * 3 % WYR_FIRST + WYR_FIRST) % WYR_FIRST;
const perDay = (d = today()) => (d >= FIVE_FROM ? 5 : 1);
/** The day's questions, [question, answers] each, the same for both of you. */
export function knowSet(d) {
  if (d < FIVE_FROM) return [KNOW[oneKnow(d)]];
  const start = (dayN(d) - dayN(FIVE_FROM)) * 5 + oneKnow(FIVE_FROM);
  return Array.from({ length: perDay(d) }, (_, i) => KNOW[(start + i) % KNOW.length]);
}
/** The day's "Would you rather" pairs, the same for both of you. */
export function wyrSet(d) {
  if (d < FIVE_FROM) return [WYR[oneWyr(d)]];
  const start = (dayN(d) - dayN(FIVE_FROM)) * 5 + oneWyr(FIVE_FROM);
  return Array.from({ length: perDay(d) }, (_, i) => WYR[(start + i) % WYR.length]);
}
/** The day whose questions are up for a daily game. A set carries over until you've both answered every one of it;
 * the next day after that brings a new set. (Without the database's game_sets, as before: a new set each day.) */
export function gameDay(g) {
  const t = today(), s = state.gameSets[g];
  if (!s) return t;
  const full = perDay(s.day), mineN = state.gameAnswers.filter((a) => a.game === g && a.day === s.day && a.user_id === state.userId).length;
  if (mineN < full || s.theirs < full) return s.day;
  return s.day > t ? s.day : t; // your partner can be a day ahead of you (time zones)
}
const mine = (game, d = gameDay(game), n = 0) => state.gameAnswers.find((a) => a.game === game && a.day === d && (a.n || 0) === n && a.user_id === state.userId);
const theirs = (game, d = gameDay(game), n = 0) => state.gameAnswers.find((a) => a.game === game && a.day === d && (a.n || 0) === n && a.user_id !== state.userId);
const leftToday = (g) => Array.from({ length: perDay(gameDay(g)) }, (_, n) => n).filter((n) => !mine(g, gameDay(g), n));
const knowLeft = () => leftToday("know");
const done = (g) => !leftToday(g).length;
const turnDot = (on) => (on ? html`<i class="gm-dot" aria-label="your turn"></i>` : ""); // v346: which game is waiting on you
const askTurn = (g) => state.gamesWaiting.includes(g) && !done(g);
const yourTurn = () => ["know", "wyr"].filter((g) => state.gamesWaiting.includes(g) && !done(g)).length
  + ROUND_GAMES.filter(([k]) => roundTurn(k)).length;

/** The button on Today. */
/** The Games tile on Today, beside Love notes and Bucket list. */
export function gamesButton() {
  const n = yourTurn();
  return html`<button class="card today-tile games-card" data-action="games">${icon("puzzle", "🧩")}<b>Games</b>${n
    ? html`<small><b class="lt-count">${n}</b> your turn</small>`
    : ""}</button>`;
}

const head = (title, back = false) => html`<div class="sheet-head">
  ${back ? html`<button class="link" data-action="games">${icon("back", "‹")} Back</button>` : html`<span></span>`}<b>${title}</b>
  <button class="link strong" data-action="close-overlay">Done</button></div>`;

/** "Today's 5 questions", or "5 questions from Dec 24" for a set carried over. */
const setName = (game, what) => (gameDay(game) < today() ? `${what} from ${fmtDay(gameDay(game))}` : `Today's ${what}`);
function status(game) {
  if (perDay(gameDay(game)) > 1) {
    const left = leftToday(game).length;
    if (left) return state.gamesWaiting.includes(game)
      ? html`${esc(partnerName())} answered · your turn`
      : left === 5
      ? setName(game, `5 ${game === "know" ? "questions" : "picks"}`)
      : `${left} of 5 left`;
    const both = Array.from({ length: 5 }, (_, n) => theirs(game, gameDay(game), n)).filter(Boolean).length;
    return both === 5 ? "See how you did" : html`Waiting for ${esc(partnerName())}`;
  }
  if (mine(game)) return theirs(game) ? "See how you did" : html`Waiting for ${esc(partnerName())}`;
  return state.gamesWaiting.includes(game) ? html`${esc(partnerName())} answered · your turn` : setName(game, "question");
}

const ORDER_KEY = "daily-us-games-order", FAV_KEY = "daily-us-games-fav"; // your own, kept on the account (prefs.js)
const readList = (k) => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch { return []; } };
const writeList = (k, v) => { saveLocal(k, JSON.stringify(v)); };
let editing = false;

function gameRows() {
  const best = memoryBest();
  const rows = [
    ["know", html`<button class="gm-row" data-action="game-know"><span class="gm-ic">${emojiArt("💑")}</span>
      <span><b>How well do you know me?${turnDot(askTurn("know"))}</b><small>${status("know")}</small></span>`],
    ["wyr", html`<button class="gm-row" data-action="game-wyr"><span class="gm-ic">${emojiArt("💭")}</span>
      <span><b>Would you rather${turnDot(askTurn("wyr"))}</b><small>${status("wyr")}</small></span>`],
    ["memory", html`<button class="gm-row" data-action="game-memory"><span class="gm-ic">${icon("hearts", "💞")}</span>
      <span><b>Memory match</b><small>${best ? `Best: ${best.moves} moves · ${best.secs}s` : "Match pairs of your photos"}</small></span>`],
    ...ROUND_GAMES.map(([k, name, e]) => [k, html`<button class="gm-row" data-action="round-open" data-kind="${k}"><span class="gm-ic">${emojiArt(e)}</span>
      <span><b>${name}${turnDot(roundTurn(k))}</b><small class="${roundTurn(k) ? "gm-turn" : ""}">${roundStatus(k)}</small></span>`]),
  ];
  // your order, then any game you haven't placed yet; favorites go first
  const order = readList(ORDER_KEY), favs = readList(FAV_KEY);
  const pos = (k) => { const i = order.indexOf(k); return i < 0 ? 1e3 + rows.findIndex((r) => r[0] === k) : i; };
  return rows.map(([k, code]) => ({ k, html: code, fav: favs.includes(k) }))
    .sort((a, b) => (b.fav - a.fav) || (pos(a.k) - pos(b.k)));
}

export function showGames() { editing = false; renderGames(); }

function renderGames() {
  const rows = gameRows();
  showSheet(html`<div class="sheet-head">
      <button class="link gm-edit" data-action="games-edit">${editing ? "Save" : "Edit"}</button><b>Games</b>
      <button class="link strong" data-action="close-overlay">Done</button></div>
    <div class="games">
      <div class="gm-list">${rows.map((r) => editing
        ? html`<div class="gm-item" data-id="${r.k}">${raw(r.html.replace("<button ", '<button tabindex="-1" '))}</button>
            <button class="gm-star${r.fav ? " on" : ""}" data-action="games-fav" data-k="${r.k}" aria-label="Favorite">${emojiArt("⭐")}</button>
            <span class="drag-handle" aria-label="Drag to move">${icon("grip", "⠿")}</span></div>`
        : html`${raw(r.html.replace(/<b>([^<]*)<\/b>/, `<b>$1${r.fav ? html` <span
            class="gm-fav">${emojiArt("⭐")}</span>` : ""}</b>`))}<span
            class="chev">${icon("chev", "›")}</span></button>`).joinHtml("")}</div>
      ${editing ? "" : naughtyRow()}
    </div>`);
  if (editing) makeSortable($overlay.querySelector(".gm-list"), ".gm-item", ".drag-handle", (ids) => { writeList(ORDER_KEY, ids); renderGames(); });
}

export function gamesEdit() { editing = !editing; renderGames(); }

export function gamesFav(k) {
  const favs = readList(FAV_KEY);
  writeList(FAV_KEY, favs.includes(k) ? favs.filter((x) => x !== k) : [...favs, k]);
  writeList(ORDER_KEY, gameRows().map((r) => r.k)); // keep where everything is showing now
  renderGames();
}

async function answer(row, btn) {
  if (btn) btn.disabled = true;
  try {
    await api.answerGame(row);
    // now your partner's answer may be handed over
    const got = await api.listGames(today()).catch(logged("games: list games"));
    if (got) { setRows("gameAnswers", got.answers); setRows("gamesWaiting", got.waiting); setRows("gameSets", got.sets || {}); }
    else addRow("gameAnswers", { ...row, user_id: state.userId, created_at: new Date().toISOString() });
    return true;
  } catch (e) { toast(friendlyError(e)); return false; }
  finally { if (btn) btn.disabled = false; } // the sheet now updates in place, so the button stays: it mustn't stay off
}

/** After your last answer: new ones come once you've both answered, the day after. */
function nextSet(game, what) {
  const d = gameDay(game), they = Array.from({ length: perDay(d) }, (_, n) => theirs(game, d, n)).filter(Boolean).length;
  return they < perDay(d) && state.gameSets[game] ? `${what} once ${partnerName()} has answered these.` : `${what} tomorrow.`;
}

// ---------- How well do you know me? ----------
// Your answer can be more than one choice (every food you hate): saved as "0,3". A guess is one choice, right if it's among them.
const picks = (v) => String(v ?? "").split(",").filter((x) => x !== "");
const guessedRight = (guess, ans) => guess != null && picks(ans).includes(String(guess));
function knowScore() {
  let me = 0, them = 0, qs = 0;
  for (const a of state.gameAnswers.filter((x) => x.game === "know" && x.user_id === state.userId)) {
    const b = theirs("know", a.day, a.n || 0);
    if (!b) continue;
    qs++;
    if (guessedRight(a.guess, b.answer)) me++;
    if (guessedRight(b.guess, a.answer)) them++;
  }
  return { me, them, qs };
}

/** One question's two answers (today's, or a past day's for the log). */
function knowResult(n, d = gameDay("know")) {
  const [q, opts] = knowSet(d)[n];
  const m = mine("know", d, n), t = theirs("know", d, n), them = esc(partnerName());
  // an answer naming one of you ({me}/{them}) is in the words of the one it's about: you, or them
  const opt = (v, about = state.userId) => picks(v).map((x) => whoText(opts[x] ?? "", about)).filter(Boolean).join(", ");
  const mark = (right) => icon(right ? "check" : "close", right ? "✓" : "✗");
  const row = (who, what, right) => html`<div class="gm-kv"><span>${who}</span><b>${what}${right == null ? "" : html` ${mark(right)}`}</b></div>`;
  return html`<h2>${esc(q)}</h2>
    <div class="gm-about"><p class="gm-about-h">About you</p>
      ${row("You said", opt(m.answer))}
      ${t ? row(html`${them} guessed`, opt(t.guess), guessedRight(t.guess, m.answer)) : row(html`${them} guessed`, "…")}</div>
    <div class="gm-about"><p class="gm-about-h">About ${them}</p>
      ${t ? row(html`${them} said`, opt(t.answer, partner()?.user_id)) : row(html`${them} said`, "…")}
      ${row("You guessed", opt(m.guess, partner()?.user_id), t ? guessedRight(m.guess, t.answer) : null)}</div>
    ${t ? "" : html`<p class="muted gm-wait">${d < gameDay("know") ? html`${them} didn't answer this one.` : html`Waiting for ${them} to answer this one.`}</p>`}`;
}

// ---------- the log: every past day's questions, what you each said and guessed ----------
const knowDays = () => [...new Set(state.gameAnswers.filter((a) => a.game === "know" && a.user_id === state.userId && a.day < gameDay("know")).map((a) => a.day))]
  .sort().reverse();
/** Past games, newest first: each day folds open to its questions and both your answers. */
export function showKnowLog() {
  const them = esc(partnerName()), days = knowDays();
  const dayPart = (d) => {
    const ns = knowSet(d).map((_, n) => n).filter((n) => mine("know", d, n));
    let me = 0, they = 0, both = 0;
    for (const n of ns) {
      const m = mine("know", d, n), t = theirs("know", d, n);
      if (!t) continue;
      both++; if (guessedRight(m.guess, t.answer)) me++; if (guessedRight(t.guess, m.answer)) they++;
    }
    return html`<details class="card gm-log-day"><summary><b>${esc(fmtDay(d))}</b><span class="muted">${both
      ? html`You ${me}/${both} · ${them} ${they}/${both}` : html`${ns.length} answered`}</span></summary>
      ${ns.map((n) => html`<div class="gm-log-q">${knowResult(n, d)}</div>`).joinHtml("")}</details>`;
  };
  showSheet(html`<div class="sheet-head"><button class="link" data-action="game-know">${icon("back", "‹")} Back</button><b>Past games</b>
    <button class="link strong" data-action="close-overlay">Done</button></div>
    <div class="games gm-know gm-log">
      ${days.length ? days.map(dayPart).joinHtml("") : html`<p class="muted">Your past games will show here, starting tomorrow.</p>`}
    </div>`);
}
const logButton = () => (knowDays().length
  ? html`<button class="link gm-log-btn" data-action="game-know-log">${emojiArt("📅")} Past games</button>` : "");

/** The choices' positions in the order they show (data-v stays the saved position). */
const showOrder = (q, opts) => KNOW_SHOW[q] || opts.map((_, i) => i);
/** The next question to answer, or how the one just answered went ("show"), or all of today's. */
export function showKnow(show) {
  const d = gameDay("know"), count = perDay(d), set = knowSet(d), left = knowLeft();
  const step = (n) => (count > 1 ? html`<p class="gm-step gm-num">Question ${n + 1} of ${count}</p>` : "");
  if (show == null && left.length) {
    const n = left[0], [q, opts] = set[n];
    showSheet(html`${head("How well do you know me?", true)}
      <div class="games gm-know">${step(n)}
        <p class="gm-step">1. About you <small class="muted">(tap all that fit)</small></p><h2>${esc(q)}</h2>
        <div class="gm-opts" data-gm="answer" data-multi>${showOrder(q, opts).map((i) => html`<button
            class="gm-opt" data-action="gm-pick" data-v="${i}">${esc(whoText(opts[i]))}</button>`).joinHtml("")}</div>
        <p class="gm-step">2. Guess what ${esc(partnerName())} picked <small class="muted">(one)</small></p>
        <div class="gm-opts" data-gm="guess">${showOrder(q, opts).map((i) => html`<button
            class="gm-opt" data-action="gm-pick" data-v="${i}">${esc(whoText(opts[i], partner()?.user_id))}</button>`).joinHtml("")}</div>
        <button class="btn primary" data-action="gm-know-send" data-n="${n}">Lock it in</button>
        ${logButton()}
      </div>`);
    return;
  }
  const s = knowScore();
  const shown = show != null && left.length ? [show] : set.map((_, n) => n).filter((n) => mine("know", d, n));
  showSheet(html`${head("How well do you know me?", true)}
    <div class="games gm-know">
      ${shown.map((n) => html`${step(n)}${knowResult(n)}`).joinHtml("")}
      ${left.length ? html`<button class="btn primary" data-action="game-know">Next question ${icon("chev", "›")}</button>` : ""}
      ${s.qs
        ? html`<div class="gm-score"><span>You <b>${s.me}</b></span><span>${esc(partnerName())} <b>${s.them}</b></span><small>right
          guesses over ${s.qs} question${s.qs === 1 ? "" : "s"}</small></div>`
        : ""}
      ${left.length ? "" : html`<p class="muted small gm-next">${nextSet("know", count > 1 ? "5 new questions" : "A new question")}</p>`}
      ${logButton()}
    </div>`);
}

export function gmPick(el) {
  const box = el.closest(".gm-opts");
  if (box.hasAttribute("data-multi")) { el.classList.toggle("on"); return; } // your answer: as many as fit
  box.querySelectorAll(".gm-opt").forEach((b) => b.classList.toggle("on", b === el));
}

export async function sendKnow(btn) {
  const a = [...document.querySelectorAll('[data-gm="answer"] .gm-opt.on')].map((b) => b.dataset.v).sort((x, y) => x - y).join(",") || null;
  const g = document.querySelector('[data-gm="guess"] .gm-opt.on')?.dataset.v;
  if (a == null) { toast("Pick your answer first"); return; }
  if (g == null) { toast(`Guess what ${partnerName()} picked`); return; }
  const n = Number(btn.dataset.n) || 0;
  if (await answer({ id: crypto.randomUUID(), game: "know", day: gameDay("know"), ...(n ? { n } : {}), answer: a, guess: g }, btn)) showKnow(n);
}

// ---------- Would you rather ----------
function wyrMatches() {
  let matched = 0, qs = 0;
  for (const a of state.gameAnswers.filter((x) => x.game === "wyr" && x.user_id === state.userId)) {
    const b = theirs("wyr", a.day, a.n || 0);
    if (!b) continue;
    qs++;
    if (a.answer === b.answer) matched++;
  }
  return { matched, qs };
}

/** One pair: the two choices, who picked which, and whether you matched. */
function wyrPair(n, d = gameDay("wyr")) {
  const pair = wyrSet(d)[n], m = mine("wyr", d, n), t = theirs("wyr", d, n);
  return html`<div class="gm-ab">${pair.map((o, i) => {
      const v = String(i);
      const who = [m?.answer === v ? "You" : "", t?.answer === v ? esc(partnerName()) : ""].filter(Boolean).joinHtml(" & ");
      return html`<button class="gm-choice ${m?.answer === v ? "on" : ""}" ${m
        ? "disabled"
        : html`data-action="gm-wyr-pick" data-n="${n}" data-v="${v}"`}><b>${esc(o)}</b>${who ? html`<small>${who}</small>` : ""}</button>${i ? "" : html`<span
          class="gm-or">or</span>`}`;
    }).joinHtml("")}</div>
    ${m
      ? (t ? html`<p class="gm-verdict">${m.answer === t.answer
      ? html`You matched! ${emojiArt("💞")}`
      : html`You picked differently ${emojiArt("🤪")}`}</p>` : html`<p
        class="muted gm-wait">${d < gameDay("wyr") ? html`${esc(partnerName())} didn't pick this one.` : html`Waiting for ${esc(partnerName())} to pick this one.`}</p>`)
      : ""}`;
}
/** Past games, newest first: each day folds open to its pairs and who picked what. */
const wyrDays = () => [...new Set(state.gameAnswers.filter((a) => a.game === "wyr" && a.user_id === state.userId && a.day < gameDay("wyr")).map((a) => a.day))]
  .sort().reverse();
export function showWyrLog() {
  showSheet(html`<div class="sheet-head"><button class="link" data-action="game-wyr">${icon("back", "‹")} Back</button><b>Past games</b>
    <button class="link strong" data-action="close-overlay">Done</button></div>
    <div class="games gm-wyr gm-log">${wyrDays().length ? "" : html`<p class="muted">Your past games will show here, starting tomorrow.</p>`}${wyrDays().map((d) => {
      const ns = wyrSet(d).map((_, n) => n).filter((n) => mine("wyr", d, n));
      const both = ns.filter((n) => theirs("wyr", d, n)), same = both.filter((n) => mine("wyr", d, n).answer === theirs("wyr", d, n).answer).length;
      return html`<details class="card gm-log-day"><summary><b>${esc(fmtDay(d))}</b><span class="muted">${both.length
        ? html`Matched ${same} of ${both.length}` : html`${ns.length} picked`}</span></summary>
        ${ns.map((n) => html`<div class="gm-log-q">${wyrPair(n, d)}</div>`).joinHtml("")}</details>`;
    }).joinHtml("")}</div>`);
}
const wyrLogButton = () => (wyrDays().length
  ? html`<button class="link gm-log-btn" data-action="game-wyr-log">${emojiArt("📅")} Past games</button>` : "");

/** The next pair to pick, or how the one just picked went ("show"), or all of today's. */
export function showWyr(show) {
  const count = perDay(gameDay("wyr")), left = leftToday("wyr"), s = wyrMatches();
  const step = (n) => (count > 1 ? html`<p class="gm-step gm-num">${n + 1} of ${count}</p>` : "");
  const shown = show == null && left.length ? [left[0]] : show != null && left.length ? [show] : Array.from({ length: count }, (_, n) => n);
  const picking = show == null && left.length;
  // While picking, a tap only marks your choice (tap the other to switch); Next question sends it, and the last one says Finish.
  showSheet(html`${head("Would you rather", true)}
    <div class="games gm-wyr">
      ${shown.map((n) => html`${step(n)}${wyrPair(n)}`).joinHtml("")}
      ${picking ? html`<button class="btn primary gm-wyr-send" data-action="gm-wyr" data-n="${left[0]}">${left.length > 1
        ? html`Next question ${icon("chev", "›")}` : html`Finish ${icon("check", "✓")}`}</button>` : ""}
      ${!picking && left.length ? html`<button class="btn primary" data-action="game-wyr">Next one ${icon("chev", "›")}</button>` : ""}
      ${s.qs ? html`<div class="gm-score"><span>Matched <b>${s.matched}</b> of ${s.qs}</span></div>` : ""}
      ${left.length ? "" : html`<p class="muted small gm-next">${nextSet("wyr", count > 1 ? "5 new ones" : "A new one")}</p>`}
      ${wyrLogButton()}
    </div>`);
}

/** Marks a choice without sending it, so you can still switch. */
function pickWyr(el) {
  el.closest(".gm-ab").querySelectorAll(".gm-choice").forEach((b) => b.classList.toggle("on", b === el));
}
/** Sends the marked choice, then on to the next one (or, after the last, how they all went). */
export async function sendWyr(btn) {
  const n = Number(btn.dataset.n) || 0, v = document.querySelector(`#overlay .gm-choice.on[data-n="${n}"]`)?.dataset.v;
  if (mine("wyr", gameDay("wyr"), n)) return;
  if (v == null) { toast("Pick one first"); return; }
  if (await answer({ id: crypto.randomUUID(), game: "wyr", day: gameDay("wyr"), ...(n ? { n } : {}), answer: v }, btn)) showWyr();
}

// ---------- Memory match ----------
let mem = null; // { cards: [{ path, pair }], open: [i], done: Set, moves, start, timer }

function memoryBest() { try { return JSON.parse(localStorage.getItem(MEMORY_KEY)); } catch { return null; } }

function memoryPhotos() {
  const seen = new Set();
  return [...state.photos, ...state.extras]
    .filter((i) => i.path && !i.video_path && !isHidden(i) && !blurOn(i) && !puzzleLocked(i))
    .filter((i) => !seen.has(i.path) && seen.add(i.path));
}

export function startMemory() {
  clearInterval(mem?.timer);
  const pics = memoryPhotos().sort(() => Math.random() - 0.5).slice(0, 6);
  if (pics.length < 6) {
    showSheet(html`${head("Memory match", true)}<p class="muted games">Post a few more photos first: it needs 6.</p>`);
    mem = null;
    return;
  }
  const cards = [...pics, ...pics].map((p, i) => ({ item: p, path: p.path, pair: i % 6 })).sort(() => Math.random() - 0.5);
  mem = { cards, open: [], done: new Set(), moves: 0, start: 0, timer: null };
  showSheet(html`${head("Memory match", true)}
    <div class="games gm-mem">
      <div class="gm-mem-bar"><span data-mem-moves>0 moves</span><span data-mem-time>0s</span></div>
      <div class="gm-grid">${cards.map((c, i) => html`<button class="gm-card" data-action="gm-flip" data-i="${i}" aria-label="Card ${i + 1}">
        <span class="gm-back">${icon("hearts", "💞")}</span><span class="gm-face"><img alt="" data-path="${esc(c.path)}"></span></button>`).joinHtml("")}</div>
      <button class="btn" data-action="game-memory">Shuffle again</button>
    </div>`);
}

const secs = () => (mem?.start ? Math.round((Date.now() - mem.start) / 1000) : 0);

export function flipCard(el) {
  if (!mem || mem.busy) return;
  const i = Number(el.dataset.i);
  if (mem.done.has(i)) { // a matched one: see the whole photo
    const it = mem.cards[i].item;
    openViewer([{ ...it, kind: state.photos.includes(it) ? "main" : "extra" }], 0);
    return;
  }
  if (mem.open.includes(i)) return;
  if (!mem.start) {
    mem.start = Date.now();
    mem.timer = setInterval(() => {
      const t = document.querySelector("[data-mem-time]");
      if (t) t.textContent = `${secs()}s`; else clearInterval(mem?.timer);
    }, 1000);
  }
  el.classList.add("up");
  mem.open.push(i);
  if (mem.open.length < 2) return;
  mem.moves++;
  document.querySelector("[data-mem-moves]").textContent = `${mem.moves} move${mem.moves === 1 ? "" : "s"}`;
  const [a, b] = mem.open;
  const cards = document.querySelectorAll(".gm-card");
  if (mem.cards[a].pair === mem.cards[b].pair) {
    mem.done.add(a); mem.done.add(b); mem.open = [];
    cards[a].classList.add("matched"); cards[b].classList.add("matched");
    if (mem.done.size === mem.cards.length) memoryWon();
    return;
  }
  mem.busy = true;
  setTimeout(() => { cards[a]?.classList.remove("up"); cards[b]?.classList.remove("up"); if (mem) { mem.open = []; mem.busy = false; } }, 900);
}

function memoryWon() {
  clearInterval(mem.timer);
  const result = { moves: mem.moves, secs: secs() };
  const best = memoryBest();
  const record = !best || result.moves < best.moves || (result.moves === best.moves && result.secs < best.secs);
  if (record) { saveLocal(MEMORY_KEY, JSON.stringify(result)); }
  const bar = document.querySelector(".gm-mem-bar");
  if (bar) bar.insertAdjacentHTML("afterend", html`<p class="gm-verdict">All matched in ${result.moves} moves · ${result.secs}s${record ? html`
    · new best! ${emojiArt("🎉")}` : ""}</p><p
      class="muted small gm-next">Tap a photo to see all of it.</p>`);
}

// ---------- taps (data-action) ----------
export const actions = {
  "games": () => { showGames(); },
  "games-edit": () => { gamesEdit(); },
  "games-fav": (el) => { gamesFav(el.dataset.k); },
  "game-know": () => { showKnow(); },
  "game-know-log": () => { showKnowLog(); },
  "game-wyr-log": () => { showWyrLog(); },
  "game-wyr": () => { showWyr(); },
  "game-memory": () => { startMemory(); },
  "gm-pick": (el) => { gmPick(el); },
  "gm-know-send": (el) => { sendKnow(el); },
  "gm-wyr": (el) => { sendWyr(el); },
  "gm-wyr-pick": (el) => { pickWyr(el); },
  "gm-flip": (el) => { flipCard(el); },
};
