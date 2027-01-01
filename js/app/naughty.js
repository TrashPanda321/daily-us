// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The naughty games: a section of Games that each of you turns on for yourself (Settings), and that opens only
// behind the second lock (the passcode again, or the fingerprint), every time. Spin the dice and Tease timer are
// played together on one phone; Naughty This or that and Quick-fire are rounds (rounds.js, "n-…"); a photo dare
// is answered with a photo, kept only in the Naughty album here. None of it shows on the widget, in a notification
// (supabase/naughty.sql), in Memories, search or the year in review. They are in the backup (backup.js, v337).
import { isPicking } from "./photo-source.js";
import { NEWER_CARDS, needNewerCards } from "./fresh.js";
import { api, state } from "./state.js";
import { esc, fmtDay, friendlyError, partner, partnerName, toast } from "./helpers.js";
import { closeOverlay, openOverlay } from "./compose.js";
import { libraryLink, preparePhoto, straightToCamera } from "./media.js";
import { emojiArt, icon } from "../features/look.js";
import { html } from "../features/html.js";
import { saveLocal } from "../features/storage.js";
import { setRows } from "./store.js";
import { logFailure, logged, reportError } from "./errors.js";
import { confirmLock } from "../features/lock.js";
import { roundStatus, roundTurn } from "./rounds.js";
import { DARES, DICE, HEATS, RETIRED, TIMER, deckFor, freshCard, heatName } from "./naughty-decks.js";

const NAUGHTY_KEY = "daily-us-naughty"; // "1": the naughty games show for you (kept on the account: prefs.js)
export const naughtyOn = () => { try { return localStorage.getItem(NAUGHTY_KEY) === "1"; } catch { return false; } };
export function setNaughtyOn(on) {
  try { if (on) localStorage.setItem(NAUGHTY_KEY, "1"); else localStorage.removeItem(NAUGHTY_KEY); } catch { /* private mode: stays as it was */ }
}
/** Steamy in plain words: one setting for both of you (supabase/explicit.sql, Settings → Naughty games). */
export const explicitOn = () => !!state.couple?.explicit;
/** The naughty games are ready once supabase/naughty.sql is run (it keeps them out of notifications). */
const ready = () => !!state.rounds?.naughty;

const showSheet = (content) => openOverlay(content, { inPlace: true });
/** Whether a naughty screen is open now (so it was unlocked): only then may another one open without the lock. */
const inside = () => !!document.querySelector("#overlay.open [data-naughty]");
const head = (title, back = "naughty-home") => html`<div class="sheet-head" data-naughty><button class="link"
    data-action="${back}">${icon("back", "‹")} Back</button><b>${title}</b>
  <button class="link strong" data-action="close-overlay">Done</button></div>`;
const rand = (n, not = -1) => { let i = Math.floor(Math.random() * n); if (n > 1 && i === not) i = (i + 1) % n; return i; };

let watching = false;
/** Leaving the app closes it, so coming back needs the lock again. */
function watchLeave() {
  if (watching) return;
  watching = true;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && inside() && !isPicking()) { stopTimer(); closeOverlay(); } // not for the camera/album (v341)
  });
}

/** Settings → Naughty games: the Steamy wording, one switch for both phones. Before explicit.sql: says so, can't change. */
export function explicitSwitch() {
  if (!naughtyOn()) return "";
  const c = state.couple, who = c?.changed_by === state.userId ? "you" : esc(partnerName());
  const note = !c ? "Needs one database update first (explicit.sql)."
    : c.changed_at ? `Turned ${c.explicit ? "on" : "off"} by ${who}, ${fmtDay(new Date(c.changed_at).toLocaleDateString("en-CA"))}.`
    : "Off: Steamy is hot but tasteful.";
  return html`<label class="switch-row holiday-auto"><span><b>Steamy in plain words (18+)</b><span class="muted small">Changes it for
    both of you: either of you can turn it on or off. ${note}</span></span>
    <input type="checkbox" class="switch" data-explicit-on ${c?.explicit ? "checked" : ""} ${c ? "" : "disabled"}></label>`;
}
/** Either of you turns plain words on or off: for both phones, and a line in the Problem log. */
export async function setExplicit(input) {
  const on = input.checked;
  input.disabled = true;
  try {
    await api.setExplicit(on);
    setRows("couple", await api.getCoupleSettings());
    reportError("ok", `naughty games: Steamy in plain words turned ${on ? "on" : "off"} (for both)`, "naughty setting");
  } catch (e) { input.checked = !on; toast(friendlyError(e)); } finally { input.disabled = false; }
}

/** The Naughty row in Games. */
export function naughtyRow() {
  if (!naughtyOn()) return "";
  return html`<button class="gm-row gm-naughty" data-action="naughty"><span class="gm-ic">${icon("fire", "🔥")}</span>
    <span><b>Naughty</b><small>Behind your passcode</small></span><span class="chev">${icon("chev", "›")}</span></button>`;
}

/** From Games: asks for the lock, then opens the naughty games. */
export async function openNaughty() {
  if (!naughtyOn()) return;
  if (!inside() && !(await confirmLock())) return;
  watchLeave();
  showHome();
}
/** Back to the naughty games from one of them (no lock: you're already in). */
function home() { if (inside()) showHome(); else openNaughty(); }

const dares = () => (state.rounds?.rounds || []).filter((r) => r.kind === "dare").sort((a, b) => a.created_at.localeCompare(b.created_at));
const photoOf = (r) => (state.rounds?.events || []).find((e) => e.round_id === r.id && e.kind === "found")?.data || null;
// a dare on cards this phone doesn't have (a newer phone's) gets the newest version, never a blank (v339)
const dareText = (r) => { const t = DARES[r.state?.naughty]?.[r.state?.d]; if (t == null) { needNewerCards(`dare ${r.state?.naughty} ${r.state?.d}`); return NEWER_CARDS; } return t; };
const forMe = () => dares().filter((r) => r.started_by !== state.userId && !photoOf(r));
const album = () => dares().filter((r) => photoOf(r)?.path).reverse();
// An answered dare stays on the Photo dare page, with its photo, until the one who sent it opens it (v343, his
// pick: "Dare page until seen"); then it's only in the album. Seen is kept on this phone.
const SEEN_KEY = "daily-us-dares-seen";
const seenDares = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || "[]")); } catch { return new Set(); } };
function markDareSeen(id) {
  const s = seenDares();
  if (s.has(id)) return;
  s.add(id);
  saveLocal(SEEN_KEY, JSON.stringify([...s].slice(-300)));
}
const answeredForMe = () => album().filter((r) => r.started_by === state.userId && !seenDares().has(r.id));

function row(action, e, title, small, extra = "") {
  return html`<button class="gm-row" data-action="${action}"${extra}><span class="gm-ic">${emojiArt(e)}</span>
    <span><b>${title}</b><small>${small}</small></span><span class="chev">${icon("chev", "›")}</span></button>`;
}

function showHome() {
  stopTimer();
  const turn = (k) => (roundTurn(k) ? "gm-turn" : "");
  const waiting = forMe().length + answeredForMe().length, pics = album().length;
  showSheet(html`<div class="sheet-head" data-naughty><button class="link" data-action="games">${icon("back", "‹")} Back</button>
      <b>Naughty ${emojiArt("🔥")}</b><button class="link strong" data-action="close-overlay">Done</button></div>
    <div class="games nt">
      <div class="gm-list">
        ${row("nt-dice", "💋", "Spin the dice", "Roll for a move and a spot")}
        ${row("nt-timer", "⏳", "Tease timer", "A challenge against the clock")}
        ${ready() ? html`
          <button class="gm-row" data-action="round-open" data-kind="n-thisthat"><span class="gm-ic">${emojiArt("🤪")}</span>
            <span><b>Naughty This or that</b><small class="${turn("n-thisthat")}">${roundStatus("n-thisthat")}</small></span><span
            class="chev">${icon("chev", "›")}</span></button>
          <button class="gm-row" data-action="round-open" data-kind="n-trivia"><span class="gm-ic">${emojiArt("⚡")}</span>
            <span><b>Naughty Quick-fire</b><small class="${turn("n-trivia")}">${roundStatus("n-trivia")}</small></span><span
            class="chev">${icon("chev", "›")}</span></button>
          ${row("nt-dares", "📸", "Photo dare", waiting ? html`<span class="gm-turn">${waiting} for you</span>` : "Dare them to send a photo")}
          ${row("nt-album", "🖼️", "Naughty album", pics ? `${pics} photo${pics === 1 ? "" : "s"}` : "Your dare photos, kept here")}`
        : html`<p class="muted small nt-wait">Naughty This or that, Quick-fire and Photo dare are coming: they need one database update first.</p>`}
      </div>
    </div>`);
}

// ---------- Flirty or Steamy ----------
function askHeat(game, title) {
  showSheet(html`${head(title)}<div class="games rd nt" data-nt="heat">
    <p class="rd-turn">How hot?</p>
    <div class="nt-heats">${HEATS.map(([h, name, e]) => html`<button class="btn ${h === "steamy" ? "primary" : ""}" data-action="nt-heat"
      data-game="${game}" data-heat="${h}">${emojiArt(e)} ${name}</button>`).joinHtml("")}</div>
    <p class="muted small nt-18">Steamy is 18+${explicitOn() ? ", in plain words" : ""}.</p></div>`);
}
// the heat picked (Flirty or Steamy), as the deck it plays from: Steamy is the plain-words deck while that's on
const heatOf = (el) => deckFor(el?.dataset.heat === "steamy" ? "steamy" : "flirty", explicitOn());
const other = (deck) => (deck === "flirty" ? "steamy" : "flirty"); // the Switch link

// ---------- Spin the dice ----------
let dice = { heat: "flirty", act: -1, spot: -1, rolling: false, timer: 0 };
const recent = { acts: [], spots: [] }; // the last 8 landed faces (cleared when the heat changes: another deck)
const fresh = (n, last) => { const keep = last.slice(-Math.min(8, n - 1)); let i; do i = Math.floor(Math.random() * n); while (keep.includes(i)); return i; };
const remember = (list, i) => { list.push(i); if (list.length > 8) list.shift(); };
function showDice() {
  const d = DICE[dice.heat], face = (list, i) => (i < 0 ? "?" : list[i]);
  showSheet(html`${head("Spin the dice")}<div class="games rd nt" data-nt="dice">
    <p class="rd-turn">${heatName(dice.heat)}</p>
    <div class="nt-dice${dice.rolling ? " rolling" : ""}"><b class="nt-die">${esc(face(d.acts, dice.act))}</b><b
      class="nt-die">${esc(face(d.spots, dice.spot))}</b></div>
    <button class="btn primary" data-action="nt-roll" ${dice.rolling ? "disabled" : ""}>${dice.act < 0 ? "Roll" : "Roll again"}</button>
    <button class="link nt-switch" data-action="nt-heat" data-game="dice"
      data-heat="${other(dice.heat)}">Switch to ${heatName(other(dice.heat))}</button>
  </div>`);
}
function roll() {
  if (dice.rolling || !inside()) return;
  const d = DICE[dice.heat];
  dice.rolling = true;
  let n = 0;
  clearInterval(dice.timer);
  dice.timer = setInterval(() => { // tumbles through a few faces, then lands
    dice.act = rand(d.acts.length, dice.act); dice.spot = rand(d.spots.length, dice.spot);
    if (++n >= 7) { // lands: never on a move or spot from the last 8 rolls (v344: the same spot came up twice in a row)
      dice.act = fresh(d.acts.length, recent.acts); dice.spot = fresh(d.spots.length, recent.spots);
      remember(recent.acts, dice.act); remember(recent.spots, dice.spot);
      clearInterval(dice.timer); dice.rolling = false;
    }
    if (document.querySelector("#overlay.open [data-nt=dice]")) showDice(); else clearInterval(dice.timer);
  }, 110);
}

// ---------- Tease timer ----------
let tease = { heat: "flirty", i: -1, left: 0, phase: "ready", timer: 0, done: 0 };
function stopTimer() { clearInterval(tease.timer); tease.timer = 0; }
function nextTease() {
  stopTimer();
  tease.i = rand(TIMER[tease.heat].length, tease.i);
  tease.left = TIMER[tease.heat][tease.i][1];
  tease.phase = "ready";
  showTimer();
}
function showTimer() {
  const [what, secs] = TIMER[tease.heat][tease.i] || ["", 0];
  const buttons = tease.phase === "ready"
    ? html`<button class="btn primary" data-action="nt-go">Start</button><button class="link" data-action="nt-next">Skip</button>`
    : tease.phase === "going"
    ? html`<button class="btn primary" data-action="nt-done">Done</button>`
    : html`<button class="btn primary" data-action="nt-next">Next</button>`;
  showSheet(html`${head("Tease timer")}<div class="games rd nt" data-nt="timer">
    <p class="rd-turn">${heatName(tease.heat)}${tease.done ? ` · ${tease.done} done` : ""}</p>
    <h2 class="qf-q">${esc(what)}</h2>
    <div class="nt-clock ${tease.phase}"><b>${tease.phase === "over" ? "Time's up!" : `${tease.left}s`}</b></div>
    ${tease.phase === "going" ? html`<div class="qf-clock nt-bar"><i style="animation-duration:${secs}s"></i></div>` : ""}
    ${buttons}</div>`);
}
function goTimer() {
  if (!inside() || tease.phase !== "ready") return;
  tease.phase = "going";
  showTimer();
  tease.timer = setInterval(() => {
    if (!document.querySelector("#overlay.open [data-nt=timer]")) { stopTimer(); return; }
    tease.left -= 1;
    if (tease.left <= 0) { stopTimer(); tease.left = 0; tease.phase = "over"; tease.done += 1; }
    showTimer();
  }, 1000);
}

// ---------- Photo dare ----------
let dareDraft = { heat: "flirty", d: -1 };
async function reload() {
  const got = await api.listRounds().catch(logged("naughty: list rounds"));
  if (got) setRows("rounds", got);
}
function showDares() {
  const name = esc(partnerName()), mine = dares().filter((r) => r.started_by === state.userId && !photoOf(r));
  showSheet(html`${head("Photo dare")}<div class="games rd nt" data-nt="dares" data-naughty-live="dares">
    ${answeredForMe().map((r) => html`<button class="card nt-dare nt-answered" data-action="nt-photo" data-id="${r.id}" data-from="dares">
      <small>${name} answered your dare · ${heatName(r.state?.naughty)}</small><b>${esc(dareText(r))}</b>
      <img class="nt-answer" alt="" data-path="${esc(photoOf(r).path)}"><span class="muted small">Tap to open</span></button>`).joinHtml("")}
    ${forMe().map((r) => html`<div class="card nt-dare"><small>${name} dares you · ${heatName(r.state?.naughty)}</small><b>${esc(dareText(r))}</b>
      <label class="btn primary nt-snap">${icon("camera", "📷")} Answer with a photo<input class="file" type="file" accept="image/*"
        ${straightToCamera()} data-dare-pic data-id="${r.id}"></label>${libraryLink(html`data-dare-pic data-id="${r.id}"`)}</div>`).joinHtml("")}
    ${partner() ? html`<button class="btn ${forMe().length ? "" : "primary"}" data-action="nt-dare-new">Send ${name} a dare</button>` : ""}
    ${mine.length ? html`<p class="rd-turn">Waiting for a photo from ${name}</p>${mine.map((r) => html`<div class="card nt-dare"><b>${esc(dareText(r))}</b>
      <button class="link" data-action="nt-dare-delete" data-id="${r.id}">Take it back</button></div>`).joinHtml("")}` : ""}
    ${album().length ? html`<button class="link gm-log-btn" data-action="nt-album">${emojiArt("🖼️")} Naughty album</button>` : ""}
  </div>`);
}
function showDareDraft() {
  showSheet(html`${head("Photo dare", "nt-dares")}<div class="games rd nt" data-nt="dare-draft">
    <p class="rd-turn">${heatName(dareDraft.heat)}</p><h2 class="qf-q">${esc(DARES[dareDraft.heat][dareDraft.d] || "")}</h2>
    <button class="btn primary" data-action="nt-dare-send">Send it</button><button class="link" data-action="nt-dare-another">Another one</button>
  </div>`);
}
async function sendDare(btn) {
  if (!inside() || dareDraft.d < 0) return;
  btn.disabled = true;
  try {
    await api.startRound({ id: crypto.randomUUID(), kind: "dare", state: { naughty: dareDraft.heat, d: dareDraft.d } });
    await reload();
    toast("Dare sent");
    showDares();
  } catch (e) { toast(friendlyError(e)); } finally { btn.disabled = false; }
}
/** The photo answering a dare. */
export async function darePic(input) {
  const file = input.files?.[0], r = dares().find((x) => x.id === input.dataset.id);
  if (!file || !r || !inside()) return;
  toast("Adding your photo…", 60000);
  let path = null, sent = false;
  try {
    path = await api.uploadNaughtyPhoto(await preparePhoto(file));
    await api.roundEvent({ id: crypto.randomUUID(), round_id: r.id, kind: "found", data: { n: 0, path } });
    sent = true;
    await api.finishRound(r.id);
    await reload();
    toast("Sent ✓");
    showDares();
  } catch (e) {
    if (path && !sent) api.removeFiles?.([path])?.catch(logFailure("photo dare: remove an unused photo"));
    toast(friendlyError(e));
  }
}

// ---------- the Naughty album ----------
function showAlbum() {
  const pics = album();
  showSheet(html`${head("Naughty album")}<div class="games rd nt" data-nt="album" data-naughty-live="album">
    ${pics.length ? html`<div class="nt-album">${pics.map((r) => html`<button class="nt-pic" data-action="nt-photo" data-id="${r.id}"><img
      alt="" data-path="${esc(photoOf(r).path)}"><small>${esc(dareText(r))}</small></button>`).joinHtml("")}</div>`
      : html`<p class="muted">Photos from your dares show here, only here.</p>`}
    <p class="muted small">Dares from both of you, kept only here and in the backup: never in your photos or Memories.</p></div>`);
}
function showPhoto(id) {
  const r = album().find((x) => x.id === id);
  if (!r || !inside()) { showAlbum(); return; }
  if (r.started_by === state.userId) markDareSeen(r.id); // opened: from now on it's in the album only
  const by = (state.rounds?.events || []).find((e) => e.round_id === r.id && e.kind === "found")?.user_id;
  showSheet(html`${head("Naughty album", "nt-album")}<div class="games rd nt" data-nt="photo">
    <img class="nt-big" alt="" data-path="${esc(photoOf(r).path)}">
    <b>${esc(dareText(r))}</b><small class="muted">${by === state.userId ? "You" : esc(partnerName())} ·
      ${esc(fmtDay(new Date(r.created_at).toLocaleDateString("en-CA")))}</small>
    <button class="btn danger" data-action="nt-dare-delete" data-id="${r.id}">Delete</button></div>`);
}
async function deleteDare(btn) {
  const r = dares().find((x) => x.id === btn.dataset.id);
  if (!r || !inside()) return;
  const pic = photoOf(r);
  if (!confirm(pic ? "Delete this photo for both of you?" : "Take this dare back?")) return;
  btn.disabled = true;
  try {
    await api.deleteDare(r, pic?.path || null);
    await reload();
    if (pic) showAlbum(); else showDares();
  } catch (e) { toast(friendlyError(e)); } finally { btn.disabled = false; }
}

/** When the other one sends a dare or a photo while it's open, show it. */
export function refreshNaughty() {
  const live = document.querySelector("#overlay.open [data-naughty-live]")?.dataset.naughtyLive;
  if (live === "dares") showDares();
  else if (live === "album") showAlbum();
}

// ---------- taps (data-action); each checks a naughty screen is open, so none of them opens without the lock ----------
const only = (fn) => (el) => { if (inside()) fn(el); };
export const actions = {
  "naughty": () => { openNaughty(); },
  "naughty-home": () => { home(); },
  "nt-dice": only(() => askHeat("dice", "Spin the dice")),
  "nt-timer": only(() => askHeat("timer", "Tease timer")),
  "nt-heat": only((el) => {
    const h = heatOf(el);
    if (el.dataset.game === "dice") { dice = { heat: h, act: -1, spot: -1, rolling: false, timer: 0 }; recent.acts = []; recent.spots = []; showDice(); }
    else if (el.dataset.game === "timer") { tease = { heat: h, i: -1, left: 0, phase: "ready", timer: 0, done: 0 }; nextTease(); }
    else if (el.dataset.game === "dare") { dareDraft = { heat: h, d: freshCard(DARES[h], RETIRED.dares[h]) }; showDareDraft(); }
  }),
  "nt-roll": only(() => roll()),
  "nt-go": only(() => goTimer()),
  "nt-done": only(() => { stopTimer(); tease.done += 1; nextTease(); }),
  "nt-next": only(() => nextTease()),
  "nt-dares": only(() => { if (ready()) showDares(); }),
  "nt-dare-new": only(() => askHeat("dare", "Photo dare")),
  "nt-dare-another": only(() => { dareDraft.d = freshCard(DARES[dareDraft.heat], RETIRED.dares[dareDraft.heat], dareDraft.d); showDareDraft(); }),
  "nt-dare-send": only((el) => { sendDare(el); }),
  "nt-dare-delete": only((el) => { deleteDare(el); }),
  "nt-album": only(() => { if (ready()) showAlbum(); }),
  "nt-photo": only((el) => showPhoto(el.dataset.id)),
};
