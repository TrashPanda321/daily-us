// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Year in review, played like a story with the slideshow's music: then vs now, our questions, month by month,
// you vs your partner awards, love notes & chat, where we were. The last slide saves a collage of the year.
// A card in Memories, and it plays by itself the first time you open the app in January.
import { api, state } from "./state.js";
import { dayLocked, dayTitle, esc, friendlyError, isHidden, partner, partnerName, toast, today } from "./helpers.js";
import { blurOn } from "./blur.js";
import { puzzleLocked } from "./puzzles.js";
import { reactionsFor } from "./reactions.js";
import { hydrateImages } from "./media.js";
import { saveBlob } from "./save-photos.js";
import { dayQuestionLine } from "./day.js";
import { moodsOf } from "./checkin.js";
import { townText } from "../features/places.js";
import { HEART_SVG } from "./new-hearts.js";
import { emojiArt, icon } from "../features/look.js";
import { html, raw } from "../features/html.js";
import { setHTML } from "./patch.js";
import { createMusic, isMusic } from "../features/slide-music.js";
import { slidePrefs } from "../features/slideshow.js";

const SEEN_KEY = (y) => `daily-us-review-${y}`; // played on New Year's already
const SLIDE_MS = 6000;

/** Everything from the year that can be shown: blurred and puzzle-locked ones sit it out. */
function yearItems(y) {
  return [...state.photos, ...state.extras]
    .filter((i) => i.day?.startsWith(`${y}-`) && !isHidden(i) && !blurOn(i) && !puzzleLocked(i));
}
export const reviewYears = () => [...new Set(state.photos.map((p) => Number(p.day.slice(0, 4))))]
  .filter((y) => yearItems(y).length >= 3).sort((a, b) => b - a);

// Reactions on event photos stay with the event (they count in Our adventures, not here), even on one saved to home.
const eventIds = () => new Set(state.eventPhotos.map((e) => e.id));
const loves = (i) => (i.countdown_id ? 0 : reactionsFor(i.id).length);
const byLove = (a, b) => loves(b) - loves(a) || (a.created_at || "").localeCompare(b.created_at || "");
const byTime = (a, b) => a.day.localeCompare(b.day) || (a.created_at || "").localeCompare(b.created_at || "");
const pic = (i, cls = "") => html`<img class="${cls}" alt="" data-path="${esc(i.path)}">`;
const inYear = (y, x) => (x.day || x.created_at || "").startsWith(`${y}-`);
const people = () => [[state.userId, "You"], [partner()?.user_id, partnerName()]].filter(([id]) => id);
const top = (list) => [...list.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0];
const EMOJI = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu;

/** The month's favorite: the most-loved photo of each month that has one. */
function monthBests(y, items) {
  const out = [];
  for (let m = 1; m <= 12; m++) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    const best = items.filter((i) => i.day.startsWith(key)).sort(byLove)[0];
    if (best) out.push({ m, best });
  }
  return out;
}

/** You vs your partner: who wins each, by how many. A tie names you both. */
function awards(y) {
  const ppl = people(), [a, b] = ppl;
  if (!b) return [];
  const mains = state.photos.filter((p) => inYear(y, p) && !isHidden(p));
  const first = [];
  for (const d of new Set(mains.map((p) => p.day))) {
    const two = mains.filter((p) => p.day === d);
    if (two.length === 2) first.push(two.sort((x, z) => (x.created_at || "").localeCompare(z.created_at || ""))[0].user_id);
  }
  const count = (list, key) => ppl.map(([id]) => list.filter((x) => key(x) === id).length);
  const win = (title, emoji, what, [na, nb]) => (na || nb)
    ? { title, emoji, what, who: na === nb ? "Both of you" : na > nb ? a[1] : b[1], n: Math.max(na, nb) }
    : null;
  const list = [
    win("Early bird", "🌅", "posted first", count(first, (x) => x)),
    win("Reaction royalty", "😍", "reactions given", count(((ev) => state.reactions.filter((r) => inYear(y, r) && !ev.has(r.item_id)))(eventIds()), (r) => r.user_id)),
    win("Chatterbox", "💬", "messages sent", count(state.messages.filter((m) => inYear(y, m)), (m) => m.from_user)),
    win("Voice of the year", "🎙️", "voice notes", count(yearItems(y).filter((i) => i.audio_path), (i) => i.user_id)),
  ].filter(Boolean);
  const moods = ppl.map(([id, name]) => [name, top(moodsOf(id).filter((m) => m.day.startsWith(`${y}-`)).map((m) => m.mood))]).filter(([, t]) => t);
  return { list, moods };
}

function slides(y) {
  const items = yearItems(y), mains = items.filter((i) => state.photos.includes(i));
  const days = new Set(items.map((i) => i.day)).size;
  const out = [];
  // 1. the year
  out.push(html`<div class="rv-slide rv-intro">
    <div class="rv-mosaic">${[...items].sort(byLove).slice(0, 9).map((i) => pic(i)).joinHtml("")}</div>
    <div class="rv-words"><div class="rv-heart">${HEART_SVG}</div><h1>Our ${y}</h1>
      <p>${items.length} photos · ${days} days</p></div></div>`);
  // 2. then vs now: each of you, your first photo of the year beside your last
  for (const [id, name] of people()) {
    const own = mains.filter((i) => i.user_id === id).sort(byTime);
    if (own.length < 2) continue;
    const [a, z] = [own[0], own[own.length - 1]];
    out.push(html`<div class="rv-slide rv-then"><h2>${name}, then &amp; now</h2>
      <div class="rv-two"><figure>${pic(a)}<figcaption>${esc(dayTitle(a.day))}</figcaption></figure><figure>${pic(z)}<figcaption>${esc(dayTitle(z.day))}</figcaption></figure></div></div>`);
  }
  // 3. our questions: three days you both answered, the most-loved first
  const pairs = [...new Set(mains.map((i) => i.day))].map((d) => mains.filter((i) => i.day === d)).filter((p) => p.length === 2)
    .sort((p, q) => loves(q[0]) + loves(q[1]) - loves(p[0]) - loves(p[1]) || q[0].day.localeCompare(p[0].day)).slice(0, 3);
  if (pairs.length) out.push(html`<div class="rv-slide rv-questions"><h2>Our questions</h2>${pairs.map((p) => {
    const [mine, theirs] = p[0].user_id === state.userId ? p : [p[1], p[0]];
    return html`<div class="rv-q"><p>${esc(dayQuestionLine(mine.day))}</p><div class="rv-two small">${pic(mine)}${pic(theirs)}</div></div>`;
  }).joinHtml("")}</div>`);
  // 4. a favorite from each month
  const months = monthBests(y, items);
  if (months.length) out.push(html`<div class="rv-slide rv-months"><h2>Month by month</h2>
    <div class="rv-grid">${months.map(({ m, best }) => {
      const month = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "short" });
      return html`<figure>${pic(best)}<figcaption>${month}</figcaption></figure>`;
    }).joinHtml("")}</div></div>`);
  // 5. you vs your partner
  const aw = awards(y);
  if (aw.list?.length || aw.moods?.length) out.push(html`<div class="rv-slide rv-list rv-awards"><h2>The awards</h2>
    <ol>${aw.list.map((w) => html`<li><span>${emojiArt(w.emoji)} ${w.title}</span><b>${esc(w.who)}<small>${w.n} ${w.what}</small></b></li>`).joinHtml("")}
    ${aw.moods.map(([name, [e]]) => html`<li class="rv-mood"><span>Mood of the year</span><b>${esc(name)} ${emojiArt(e)}</b></li>`).joinHtml("")}</ol></div>`);
  // 6. love notes & chat
  const notes = state.notes.filter((n) => inYear(y, n) && n.body && !n.shadow && !(n.to_user === state.userId && dayLocked(n.day)));
  const chats = state.messages.filter((m) => inYear(y, m));
  const emoji = top(chats.flatMap((m) => (m.body || "").match(EMOJI) || []));
  const again = [...notes].filter((n) => n.body.length >= 30).sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))[0];
  if (notes.length || chats.length) out.push(html`<div class="rv-slide rv-list rv-notes"><h2>Love notes &amp; chat</h2>
    <ol>${notes.length ? html`<li><span>${emojiArt("💌")} Love notes</span><b>${notes.length}</b></li>` : ""}${chats.length
      ? html`<li><span>${emojiArt("💬")} Messages</span><b>${chats.length}</b></li>`
      : ""}${emoji ? html`<li><span>Most used in chat</span><b>${emojiArt(emoji[0])}</b></li>` : ""}</ol>
    ${again ? html`<blockquote class="rv-note">${esc(again.body)}<cite>${again.from_user === state.userId ? "You" : esc(partnerName())}, ${esc(dayTitle(again.day))}</cite></blockquote>` : ""}</div>`);
  // 7. places
  const towns = new Map();
  for (const i of items) if (i.place?.lat != null) { const t = townText(i.place); towns.set(t, (towns.get(t) || 0) + 1); }
  const places = [...towns].sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (places.length) out.push(html`<div class="rv-slide rv-list"><h2>${icon("pin", "📍")} Where we were</h2>
    <ol>${places.map(([t, n]) => html`<li><span>${esc(t)}</span><b>${n}</b></li>`).joinHtml("")}</ol>
    <p>${towns.size} place${towns.size === 1 ? "" : "s"} this year</p></div>`);
  // 8. the end, with the collage to keep
  out.push(html`<div class="rv-slide rv-intro rv-end">
    <div class="rv-mosaic">${[...items].sort(byLove).slice(9, 18).map((i) => pic(i)).joinHtml("")}</div>
    <div class="rv-words"><div class="rv-heart">${HEART_SVG}</div><h1>Here's to ${y + 1}</h1><p>More days, more us.</p>
      <button class="btn primary rv-save" data-rv="save">${icon("phone", "📲")} Save our year</button></div></div>`);
  return out;
}

// ---------- the collage: our year on one picture, a favorite from each month ----------
let readyYear = null; // made, but the phone wanted another tap before it would share it
async function saveYear(y, button) {
  const name = `daily-us-our-${y}.jpg`;
  if (readyYear?.name === name) {
    if (await saveBlob(readyYear.blob, name) !== "blocked") readyYear = null;
    return;
  }
  button.disabled = true;
  const label = button.innerHTML;
  button.textContent = "Making your collage…";
  try {
    const blob = await drawYear(y);
    if (await saveBlob(blob, name) === "blocked") { readyYear = { name, blob }; button.textContent = "Tap to save"; button.disabled = false; return; }
  } catch (e) {
    toast(`Couldn't make the collage: ${friendlyError(e)}`, 5000);
  }
  button.disabled = false;
  setHTML(button, raw(label)); // the button's own markup, put back as it was
}

async function drawYear(y) {
  const W = 1080, H = 1350, PAD = 60, GAP = 14, COLS = 3;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  const font = (w, s) => `${w} ${s}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = "#12060c"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fff"; ctx.font = font(800, 84); ctx.textAlign = "center"; ctx.fillText(`Our ${y}`, W / 2, PAD + 80);
  const items = yearItems(y);
  ctx.fillStyle = "#ff8fab"; ctx.font = font(600, 32);
  ctx.fillText(`${items.length} photos · ${new Set(items.map((i) => i.day)).size} days`, W / 2, PAD + 132);
  const months = monthBests(y, items);
  const top0 = PAD + 180, cell = (W - PAD * 2 - GAP * (COLS - 1)) / COLS, rows = Math.ceil(months.length / COLS);
  const ch = Math.min(cell, (H - top0 - PAD - 40 - GAP * (rows - 1)) / Math.max(rows, 1));
  let missing = 0;
  await Promise.all(months.map(async ({ m, best }, k) => {
    const x = PAD + (k % COLS) * (cell + GAP), yy = top0 + Math.floor(k / COLS) * (ch + GAP);
    ctx.save();
    ctx.beginPath(); ctx.roundRect?.(x, yy, cell, ch, 18) ?? ctx.rect(x, yy, cell, ch); ctx.clip();
    try {
      const img = await createImageBitmap(await api.loadImage(best.path));
      const s = Math.max(cell / img.width, ch / img.height);
      ctx.drawImage(img, x + (cell - img.width * s) / 2, yy + (ch - img.height * s) / 2, img.width * s, img.height * s);
    } catch { missing++; ctx.fillStyle = "#2a0c16"; ctx.fillRect(x, yy, cell, ch); } // a photo that won't load leaves its spot blank; counted below
    const g = ctx.createLinearGradient(0, yy + ch - 70, 0, yy + ch); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.7)");
    ctx.fillStyle = g; ctx.fillRect(x, yy + ch - 70, cell, 70);
    ctx.fillStyle = "#fff"; ctx.font = font(700, 30);
    ctx.fillText(new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "short" }), x + cell / 2, yy + ch - 20);
    ctx.restore();
  }));
  ctx.fillStyle = "#8a7a80"; ctx.font = font(600, 26); ctx.textAlign = "center"; ctx.fillText("Daily Us", W / 2, H - PAD / 2);
  if (missing) toast(`${missing} photo${missing === 1 ? "" : "s"} couldn't load, so ${missing === 1 ? "its spot is" : "their spots are"} blank.`, 5000);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("the picture couldn't be made"))), "image/jpeg", 0.9));
}

// ---------- playing ----------
let root = null;
/** Plays the year. Tap the right side for next, the left side for back. With the slideshow's music when it was opened by a tap. */
export function playReview(y, { sound = true } = {}) {
  playStory(slides(y), (button) => saveYear(y, button), { sound });
}
/** Plays a story of slides (the year, or Our adventures); the last slide's Save button calls onSave. */
export function playStory(list, onSave, { sound = true } = {}) {
  closeReview();
  root = document.createElement("div");
  root.id = "review";
  root.innerHTML = html`<div class="rv-bars">${list.map(() => html`<i><b></b></i>`).joinHtml("")}</div>
    <button class="rv-sound" data-rv="sound" aria-label="Sound">${icon("music", "🎵")}</button>
    <button class="rv-close" data-rv="close" aria-label="Close">${icon("close", "✕")}</button>
    <div class="rv-stage">${list.joinHtml("")}</div>`;
  document.body.appendChild(root);
  document.body.classList.add("no-scroll");
  hydrateImages(root);
  const all = [...root.querySelectorAll(".rv-slide")], bars = [...root.querySelectorAll(".rv-bars b")];
  const style = isMusic(slidePrefs().music) ? slidePrefs().music : "piano";
  let at = -1, timer = null, music = null;
  const setSound = (on) => {
    if (on && !music) { music = createMusic(style); music?.start(); } else if (!on && music) { music.stop(); music = null; }
    root.classList.toggle("muted", !music);
  };
  const go = (n) => {
    if (n >= all.length) { closeReview(); return; }
    at = Math.max(0, n);
    all.forEach((s, k) => s.classList.toggle("on", k === at));
    bars.forEach((b, k) => { b.style.transition = "none"; b.style.width = k < at ? "100%" : "0"; });
    void bars[at].offsetWidth;
    bars[at].style.transition = `width ${SLIDE_MS}ms linear`;
    bars[at].style.width = "100%";
    clearTimeout(timer);
    if (at < all.length - 1) timer = setTimeout(() => go(at + 1), SLIDE_MS); // the last one stays, for Save
  };
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rv]")?.dataset.rv;
    if (b === "close") { closeReview(); return; }
    if (b === "sound") { setSound(!music); return; }
    if (b === "save") { onSave(e.target.closest("button")); return; }
    go(e.clientX < window.innerWidth / 3 ? at - 1 : at + 1);
  });
  root.stop = () => { clearTimeout(timer); setSound(false); };
  setSound(sound);
  go(0);
}
export function closeReview() {
  if (!root) return;
  root.stop?.();
  root.remove();
  root = null;
  if (!document.querySelector("#overlay.open, .editor")) document.body.classList.remove("no-scroll");
}

/** Memories: a card for each year. */
export function reviewCard() {
  const ys = reviewYears();
  if (!ys.length) return "";
  return html`<section class="review-cards">${ys.map((y) => html`<button class="card review-card" data-action="play-review" data-year="${y}">
    <span class="review-heart">${icon("hearts", "💞")}</span><b>Our ${y}</b><span
        class="chev">${icon("chev", "›")}</span></button>`).joinHtml("")}</section>`;
}

/** The first time you open the app in January, last year plays by itself (once). No tap yet, so no sound till 🎵. */
export function reviewOnNewYear() {
  const t = today(), y = Number(t.slice(0, 4)) - 1;
  if (t.slice(5, 7) !== "01" || !reviewYears().includes(y)) return false;
  try { if (localStorage.getItem(SEEN_KEY(y))) return false; localStorage.setItem(SEEN_KEY(y), "1"); } catch { return false; }
  playReview(y, { sound: false });
  return true;
}
