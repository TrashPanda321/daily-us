// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Games: "How well do you know me?" and "Would you rather" (one question a day each, the same for
// both of you; your partner's answer shows once you've answered too), and Memory match with your photos.
import { api, state } from "./state.js";
import { esc, friendlyError, isHidden, partnerName, toast, today } from "./helpers.js";
import { openOverlay } from "./compose.js";
import { blurOn } from "./blur.js";
import { puzzleLocked } from "./puzzles.js";
import { emojiArt, icon } from "../features/look.js";
import { openViewer } from "./viewer.js";
import { ROUND_GAMES, roundStatus, roundTurn } from "./rounds.js";

// [question about yourself, four answers]
const KNOW = [
  ["My favorite season?", ["Spring", "Summer", "Fall", "Winter"]],
  ["My perfect night in?", ["Movie & cuddles", "Takeout & games", "Bath & early bed", "Cooking together"]],
  ["If I won $1,000 today, I'd…", ["Save it", "Take us on a trip", "Go shopping", "Pay bills"]],
  ["My go-to comfort food?", ["Pizza", "Mac & cheese", "Ice cream", "Tacos"]],
  ["What do I want most right now?", ["Sleep", "A vacation", "A hug", "Food"]],
  ["My dream vacation?", ["Beach", "Mountains", "Big city", "Road trip"]],
  ["What scares me most?", ["Spiders", "Heights", "The dark", "Losing you"]],
  ["My love language?", ["Words", "Touch", "Gifts", "Quality time"]],
  ["Morning me is…", ["Sunshine", "Grumpy", "Coffee first", "Still asleep"]],
  ["My favorite thing about us?", ["We laugh a lot", "We're a team", "The cuddles", "The adventures"]],
  ["Which pet would I pick?", ["Dog", "Cat", "Both", "Something weird"]],
  ["My favorite kind of date?", ["Dinner out", "Adventure day", "Stay home", "Surprise me"]],
  ["When I'm stressed I…", ["Go quiet", "Vent", "Eat", "Clean"]],
  ["My guilty pleasure show?", ["Reality TV", "True crime", "Cartoons", "Rewatching old favorites"]],
  ["What would I grab in a fire?", ["Phone", "The pets", "Photos", "You"]],
  ["My favorite drink?", ["Coffee", "Soda", "Water", "Something fancy"]],
  ["My superpower would be…", ["Flying", "Teleporting", "Mind reading", "Invisibility"]],
  ["On a day off I'd rather…", ["Sleep in", "Go out", "Do chores", "Binge a show"]],
  ["The first thing I noticed about you?", ["Your smile", "Your eyes", "Your laugh", "Your vibe"]],
  ["My favorite holiday?", ["Christmas", "Halloween", "Thanksgiving", "Valentine's"]],
  ["Which meal do I love most?", ["Breakfast", "Lunch", "Dinner", "Midnight snack"]],
  ["What would I be famous for?", ["Singing", "Being funny", "Cooking", "Something chaotic"]],
  ["My ideal weather?", ["Sunny & hot", "Cool & cloudy", "Rainy", "Snowy"]],
  ["What do I do first when I wake up?", ["Check my phone", "Bathroom", "Coffee", "Snooze"]],
  ["Which would I give up for a year?", ["Social media", "Sweets", "TV", "Fast food"]],
  ["My favorite way to say I love you?", ["Saying it", "A kiss", "A text", "Doing something nice"]],
  ["If I could live anywhere?", ["By the beach", "In the woods", "In a city", "Right where we are"]],
  ["What makes me laugh hardest?", ["Your jokes", "Memes", "Funny videos", "Me, at myself"]],
];
const WYR = [
  ["Beach vacation", "Mountain cabin"], ["Breakfast for dinner", "Dinner for breakfast"], ["Be able to fly", "Be invisible"],
  ["Always hot", "Always cold"], ["Night out", "Night in"], ["Dogs", "Cats"], ["Live in the past", "Live in the future"],
  ["Only sweet food", "Only salty food"], ["Road trip", "Plane trip"], ["Rich & busy", "Broke & free"],
  ["No phone for a week", "No TV for a month"], ["Know the future", "Change the past"], ["Sunrise", "Sunset"],
  ["Pizza forever", "Tacos forever"], ["Big wedding", "Run away & elope"], ["Read minds", "Talk to animals"],
  ["Cook together", "Order in"], ["Summer forever", "Winter forever"], ["Talk to your younger self", "Talk to your older self"],
  ["Live by the ocean", "Live in the city"], ["Snow day", "Beach day"], ["Lose your keys", "Lose your phone"],
  ["Breakfast in bed", "Dinner by candlelight"], ["Horror movie", "Comedy"], ["Be famous", "Be rich"],
  ["Matching tattoos", "Matching outfits"], ["Never sleep", "Never eat"], ["Teleport anywhere", "Pause time"],
  ["Dance badly in public", "Sing badly in public"], ["One long vacation", "Lots of little ones"],
  ["Coffee", "Tea"], ["Fancy dinner", "Drive-thru & a parked car"], ["Camping", "Glamping"],
  ["Always be 10 minutes late", "Always be 20 minutes early"], ["Slow dance in the kitchen", "Stargaze on the roof"],
];
const MEMORY_KEY = "daily-us-memory-best"; // { moves, secs } on this phone

const dayN = (d) => { const [y, m, n] = d.split("-").map(Number); return Math.floor(Date.UTC(y, m - 1, n) / 864e5); };
export const knowFor = (d) => KNOW[(dayN(d) * 5 % KNOW.length + KNOW.length) % KNOW.length];
export const wyrFor = (d) => WYR[(dayN(d) * 3 % WYR.length + WYR.length) % WYR.length];
const mine = (game, d = today()) => state.gameAnswers.find((a) => a.game === game && a.day === d && a.user_id === state.userId);
const theirs = (game, d = today()) => state.gameAnswers.find((a) => a.game === game && a.day === d && a.user_id !== state.userId);
const yourTurn = () => (state.gamesEnabled ? ["know", "wyr"].filter((g) => state.gamesWaiting.includes(g) && !mine(g)).length : 0)
  + ROUND_GAMES.filter(([k]) => roundTurn(k)).length;

/** The button on Today. */
export function gamesButton() {
  if (!state.mods) return "";
  const n = yourTurn();
  return `<section class="card card-tap games-card"><button class="link cd-manage" data-action="games">${icon("puzzle", "🧩")} Games${n ? ` <b class="lt-count">${n}</b> <span class="muted">your turn</span>` : ""}</button></section>`;
}

const head = (title, back = false) => `<div class="sheet-head">
  ${back ? `<button class="link" data-action="games">‹ Back</button>` : `<span></span>`}<b>${title}</b>
  <button class="link strong" data-action="close-overlay">Done</button></div>`;

function status(game) {
  if (!state.gamesEnabled) return "Needs the update";
  if (mine(game)) return theirs(game) ? "See how you did" : `Waiting for ${esc(partnerName())}`;
  return state.gamesWaiting.includes(game) ? `${esc(partnerName())} answered · your turn` : "Today's question";
}

const ORDER_KEY = "daily-us-games-order", FAV_KEY = "daily-us-games-fav"; // your own, kept on the account (prefs.js)
const readList = (k) => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch { return []; } };
const writeList = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
let editing = false;

function gameRows() {
  const best = memoryBest();
  const rows = [
    ["know", `<button class="gm-row" data-action="game-know" ${state.gamesEnabled ? "" : "disabled"}><span class="gm-ic">${emojiArt("💑")}</span>
      <span><b>How well do you know me?</b><small>${status("know")}</small></span>`],
    ["wyr", `<button class="gm-row" data-action="game-wyr" ${state.gamesEnabled ? "" : "disabled"}><span class="gm-ic">${emojiArt("💭")}</span>
      <span><b>Would you rather</b><small>${status("wyr")}</small></span>`],
    ["memory", `<button class="gm-row" data-action="game-memory"><span class="gm-ic">${icon("hearts", "💞")}</span>
      <span><b>Memory match</b><small>${best ? `Best: ${best.moves} moves · ${best.secs}s` : "Match pairs of your photos"}</small></span>`],
    ...(state.mods ? ROUND_GAMES.map(([k, name, e]) => [k, `<button class="gm-row" data-action="round-open" data-kind="${k}"><span class="gm-ic">${emojiArt(e)}</span>
      <span><b>${name}</b><small class="${roundTurn(k) ? "gm-turn" : ""}">${roundStatus(k)}</small></span>`]) : []),
  ];
  // your order, then any game you haven't placed yet; favorites go first
  const order = readList(ORDER_KEY), favs = readList(FAV_KEY);
  const pos = (k) => { const i = order.indexOf(k); return i < 0 ? 1e3 + rows.findIndex((r) => r[0] === k) : i; };
  return rows.map(([k, html]) => ({ k, html, fav: favs.includes(k) }))
    .sort((a, b) => (b.fav - a.fav) || (pos(a.k) - pos(b.k)));
}

export function showGames() { editing = false; renderGames(); }

function renderGames() {
  const rows = gameRows();
  openOverlay(`<div class="sheet-head">
      <button class="link gm-edit" data-action="games-edit">${editing ? "Save" : "Edit"}</button><b>Games</b>
      <button class="link strong" data-action="close-overlay">Done</button></div>
    <div class="games${editing ? " gm-editing" : ""}">
      ${state.gamesEnabled ? "" : `<p class="muted small">The daily games need a quick database update (supabase/games.sql). Memory match works now.</p>`}
      ${rows.map((r, i) => editing
        ? `<div class="gm-item">${r.html.replace("<button ", "<button tabindex=\"-1\" ")}</button>
            <button class="gm-tool gm-star${r.fav ? " on" : ""}" data-action="games-fav" data-k="${r.k}" aria-label="Favorite">${emojiArt("⭐")}</button>
            <button class="gm-tool" data-action="games-move" data-k="${r.k}" data-d="-1" aria-label="Move up" ${i && rows[i - 1].fav === r.fav ? "" : "disabled"}>▲</button>
            <button class="gm-tool" data-action="games-move" data-k="${r.k}" data-d="1" aria-label="Move down" ${i < rows.length - 1 && rows[i + 1].fav === r.fav ? "" : "disabled"}>▼</button></div>`
        : r.html.replace(/<b>([^<]*)<\/b>/, `<b>$1${r.fav ? ` <span class="gm-fav">${emojiArt("⭐")}</span>` : ""}</b>`) + `<span class="chev">›</span></button>`).join("")}
    </div>`);
}

export function gamesEdit() { editing = !editing; renderGames(); }

export function gamesFav(k) {
  const favs = readList(FAV_KEY);
  writeList(FAV_KEY, favs.includes(k) ? favs.filter((x) => x !== k) : [...favs, k]);
  writeList(ORDER_KEY, gameRows().map((r) => r.k)); // keep where everything is showing now
  renderGames();
}

export function gamesMove(k, d) {
  const rows = gameRows(), i = rows.findIndex((r) => r.k === k), j = i + d;
  if (i < 0 || j < 0 || j >= rows.length || rows[i].fav !== rows[j].fav) return; // favorites stay on top
  [rows[i], rows[j]] = [rows[j], rows[i]];
  writeList(ORDER_KEY, rows.map((r) => r.k));
  renderGames();
}

async function answer(row, btn) {
  if (btn) btn.disabled = true;
  try {
    await api.answerGame(row);
    // now your partner's answer may be handed over
    const got = await api.listGames(today()).catch(() => null);
    if (got) Object.assign(state, { gameAnswers: got.answers, gamesWaiting: got.waiting });
    else state.gameAnswers.push({ ...row, user_id: state.userId, created_at: new Date().toISOString() });
    return true;
  } catch (e) { if (btn) btn.disabled = false; toast(friendlyError(e)); return false; }
}

// ---------- How well do you know me? ----------
function knowScore() {
  let me = 0, them = 0, days = 0;
  for (const a of state.gameAnswers.filter((x) => x.game === "know" && x.user_id === state.userId)) {
    const b = theirs("know", a.day);
    if (!b) continue;
    days++;
    if (a.guess === b.answer) me++;
    if (b.guess === a.answer) them++;
  }
  return { me, them, days };
}

export function showKnow() {
  const [q, opts] = knowFor(today());
  const m = mine("know"), t = theirs("know");
  if (!m) {
    openOverlay(`${head("How well do you know me?", true)}
      <div class="games gm-know">
        <p class="gm-step">1. About you</p><h2>${esc(q)}</h2>
        <div class="gm-opts" data-gm="answer">${opts.map((o, i) => `<button class="gm-opt" data-action="gm-pick" data-v="${i}">${esc(o)}</button>`).join("")}</div>
        <p class="gm-step">2. Guess ${esc(partnerName())}'s answer</p>
        <div class="gm-opts" data-gm="guess">${opts.map((o, i) => `<button class="gm-opt" data-action="gm-pick" data-v="${i}">${esc(o)}</button>`).join("")}</div>
        <button class="btn primary" data-action="gm-know-send">Lock it in</button>
      </div>`);
    return;
  }
  const s = knowScore();
  const line = (who, ans, guess, right) => `<div class="gm-res"><b>${who}</b><span>${esc(opts[ans] ?? "")}</span><small>${guess == null ? "" : right ? "Guessed right ✓" : `Guessed “${esc(opts[guess] ?? "")}” ✗`}</small></div>`;
  openOverlay(`${head("How well do you know me?", true)}
    <div class="games gm-know"><h2>${esc(q)}</h2>
      ${line("You", m.answer, m.guess, t && m.guess === t.answer)}
      ${t ? line(esc(partnerName()), t.answer, t.guess, t.guess === m.answer) : `<p class="muted gm-wait">Waiting for ${esc(partnerName())} to answer. You'll get a notification.</p>`}
      ${s.days ? `<div class="gm-score"><span>You <b>${s.me}</b></span><span>${esc(partnerName())} <b>${s.them}</b></span><small>right guesses over ${s.days} day${s.days === 1 ? "" : "s"}</small></div>` : ""}
      <p class="muted small gm-next">A new question tomorrow.</p>
    </div>`);
}

export function gmPick(el) {
  el.closest(".gm-opts").querySelectorAll(".gm-opt").forEach((b) => b.classList.toggle("on", b === el));
}

export async function sendKnow(btn) {
  const a = document.querySelector('[data-gm="answer"] .gm-opt.on')?.dataset.v;
  const g = document.querySelector('[data-gm="guess"] .gm-opt.on')?.dataset.v;
  if (a == null) { toast("Pick your answer first"); return; }
  if (g == null) { toast(`Guess ${partnerName()}'s answer`); return; }
  if (await answer({ id: crypto.randomUUID(), game: "know", day: today(), answer: a, guess: g }, btn)) showKnow();
}

// ---------- Would you rather ----------
function wyrMatches() {
  let matched = 0, days = 0;
  for (const a of state.gameAnswers.filter((x) => x.game === "wyr" && x.user_id === state.userId)) {
    const b = theirs("wyr", a.day);
    if (!b) continue;
    days++;
    if (a.answer === b.answer) matched++;
  }
  return { matched, days };
}

export function showWyr() {
  const pair = wyrFor(today());
  const m = mine("wyr"), t = theirs("wyr");
  const s = wyrMatches();
  openOverlay(`${head("Would you rather", true)}
    <div class="games gm-wyr">
      <div class="gm-ab">${pair.map((o, i) => {
        const v = String(i);
        const who = [m?.answer === v ? "You" : "", t?.answer === v ? esc(partnerName()) : ""].filter(Boolean).join(" & ");
        return `<button class="gm-choice ${m?.answer === v ? "on" : ""}" ${m ? "disabled" : `data-action="gm-wyr" data-v="${v}"`}><b>${esc(o)}</b>${who ? `<small>${who}</small>` : ""}</button>${i ? "" : `<span class="gm-or">or</span>`}`;
      }).join("")}</div>
      ${m ? (t ? `<p class="gm-verdict">${m.answer === t.answer ? `You matched! ${emojiArt("💞")}` : `You picked differently ${emojiArt("🤪")}`}</p>` : `<p class="muted gm-wait">Waiting for ${esc(partnerName())} to pick. You'll get a notification.</p>`) : ""}
      ${s.days ? `<div class="gm-score"><span>Matched <b>${s.matched}</b> of ${s.days} day${s.days === 1 ? "" : "s"}</span></div>` : ""}
      ${m ? `<p class="muted small gm-next">A new one tomorrow.</p>` : ""}
    </div>`);
}

export async function sendWyr(el) {
  if (mine("wyr")) return;
  if (await answer({ id: crypto.randomUUID(), game: "wyr", day: today(), answer: el.dataset.v }, el)) showWyr();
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
    openOverlay(`${head("Memory match", true)}<p class="muted games">Post a few more photos first: it needs 6.</p>`);
    mem = null;
    return;
  }
  const cards = [...pics, ...pics].map((p, i) => ({ item: p, path: p.path, pair: i % 6 })).sort(() => Math.random() - 0.5);
  mem = { cards, open: [], done: new Set(), moves: 0, start: 0, timer: null };
  openOverlay(`${head("Memory match", true)}
    <div class="games gm-mem">
      <div class="gm-mem-bar"><span data-mem-moves>0 moves</span><span data-mem-time>0s</span></div>
      <div class="gm-grid">${cards.map((c, i) => `<button class="gm-card" data-action="gm-flip" data-i="${i}" aria-label="Card ${i + 1}">
        <span class="gm-back">${icon("hearts", "💞")}</span><span class="gm-face"><img alt="" data-path="${esc(c.path)}"></span></button>`).join("")}</div>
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
  if (record) { try { localStorage.setItem(MEMORY_KEY, JSON.stringify(result)); } catch {} }
  const bar = document.querySelector(".gm-mem-bar");
  if (bar) bar.insertAdjacentHTML("afterend", `<p class="gm-verdict">All matched in ${result.moves} moves · ${result.secs}s${record ? ` · new best! ${emojiArt("🎉")}` : ""}</p><p class="muted small gm-next">Tap a photo to see all of it.</p>`);
}
