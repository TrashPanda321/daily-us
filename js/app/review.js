// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Year in review: your best photos, a favorite from each month, your places and moods,
// played like a story. A card in Memories, and it plays by itself the first time you open the app in January.
import { state } from "./state.js";
import { dayTitle, esc, isHidden, partner, partnerName, today } from "./helpers.js";
import { blurOn } from "./blur.js";
import { puzzleLocked } from "./puzzles.js";
import { reactionsFor } from "./reactions.js";
import { hydrateImages } from "./media.js";
import { townText } from "../features/places.js";
import { HEART_SVG } from "./new-hearts.js";
import { emojiArt, icon } from "../features/look.js";
import { html } from "../features/html.js";

const SEEN_KEY = (y) => `daily-us-review-${y}`; // played on New Year's already
const SLIDE_MS = 6000;

/** Everything from the year that can be shown: blurred and puzzle-locked ones sit it out. */
function yearItems(y) {
  return [...state.photos, ...state.extras]
    .filter((i) => i.day?.startsWith(`${y}-`) && !isHidden(i) && !blurOn(i) && !puzzleLocked(i));
}
export const reviewYears = () => [...new Set(state.photos.map((p) => Number(p.day.slice(0, 4))))]
  .filter((y) => yearItems(y).length >= 3).sort((a, b) => b - a);

const loves = (i) => reactionsFor(i.id).length;
const byLove = (a, b) => loves(b) - loves(a) || (a.created_at || "").localeCompare(b.created_at || "");
const who = (i) => (i.user_id === state.userId ? "You" : partnerName());
const pic = (i, cls = "") => html`<img class="${cls}" alt="" data-path="${esc(i.path)}">`;

function slides(y) {
  const items = yearItems(y);
  const days = new Set(items.map((i) => i.day)).size;
  const out = [];
  // 1. the year
  out.push(html`<div class="rv-slide rv-intro">
    <div class="rv-mosaic">${[...items].sort(byLove).slice(0, 9).map((i) => pic(i)).joinHtml("")}</div>
    <div class="rv-words"><div class="rv-heart">${HEART_SVG}</div><h1>Our ${y}</h1>
      <p>${items.length} photos · ${days} days</p></div></div>`);
  // 2. the most-loved photos
  const top = [...items].filter((i) => loves(i) > 0).sort(byLove).slice(0, 5);
  top.forEach((i, n) => out.push(html`<div class="rv-slide rv-photo">${pic(i, "rv-bg")}${pic(i, "rv-main")}
    <div class="rv-cap"><b>${n === 0 ? "Most loved" : `#${n + 1}`} · ${HEART_SVG} ${loves(i)}</b>
      <span>${esc(who(i))} · ${esc(dayTitle(i.day))}</span>${i.caption ? html`<em>${esc(i.caption)}</em>` : ""}</div></div>`));
  // 3. a favorite from each month
  const months = [];
  for (let m = 1; m <= 12; m++) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    const best = items.filter((i) => i.day.startsWith(key)).sort(byLove)[0];
    if (best) months.push({ m, best });
  }
  if (months.length) out.push(html`<div class="rv-slide rv-months"><h2>Month by month</h2>
    <div class="rv-grid">${months.map(({ m, best }) => {
      const month = new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "short" });
      return html`<figure>${pic(best)}<figcaption>${month}</figcaption></figure>`;
    }).joinHtml("")}</div></div>`);
  // 4. places
  const towns = new Map();
  for (const i of items) if (i.place?.lat != null) { const t = townText(i.place); towns.set(t, (towns.get(t) || 0) + 1); }
  const places = [...towns].sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (places.length) out.push(html`<div class="rv-slide rv-list"><h2>${icon("pin", "📍")} Where we were</h2>
    <ol>${places.map(([t, n]) => html`<li><span>${esc(t)}</span><b>${n}</b></li>`).joinHtml("")}</ol>
    <p>${towns.size} place${towns.size === 1 ? "" : "s"} this year</p></div>`);
  // 5. moods
  const moodsOf = (uid) => {
    const c = new Map();
    for (const p of state.photos) if (p.user_id === uid && p.day.startsWith(`${y}-`) && p.mood) c.set(p.mood, (c.get(p.mood) || 0) + 1);
    return [...c].sort((a, b) => b[1] - a[1]).slice(0, 3);
  };
  const people = [["You", moodsOf(state.userId)], [partnerName(), partner() ? moodsOf(partner().user_id) : []]].filter(([, m]) => m.length);
  if (people.length) out.push(html`<div class="rv-slide rv-list rv-moods"><h2>Our moods</h2>
    ${people.map(([name, ms]) => {
      const moods = ms.map(([e, n]) => html`<i>${emojiArt(e)}<small>${n}</small></i>`).joinHtml("");
      return html`<div class="rv-mood-row"><b>${esc(name)}</b><span>${moods}</span></div>`;
    }).joinHtml("")}</div>`);
  // 6. the end
  out.push(html`<div class="rv-slide rv-intro rv-end">
    <div class="rv-mosaic">${[...items].sort(byLove).slice(9, 18).map((i) => pic(i)).joinHtml("")}</div>
    <div class="rv-words"><div class="rv-heart">${HEART_SVG}</div><h1>Here's to ${y + 1}</h1><p>More days, more us.</p></div></div>`);
  return out;
}

let root = null;
/** Plays the year. Tap the right side for next, the left side for back. */
export function playReview(y) {
  closeReview();
  const list = slides(y);
  root = document.createElement("div");
  root.id = "review";
  root.innerHTML = html`<div class="rv-bars">${list.map(() => html`<i><b></b></i>`).joinHtml("")}</div>
    <button class="rv-close" data-rv="close" aria-label="Close">${icon("close", "✕")}</button>
    <div class="rv-stage">${list.joinHtml("")}</div>`;
  document.body.appendChild(root);
  document.body.classList.add("no-scroll");
  hydrateImages(root);
  const all = [...root.querySelectorAll(".rv-slide")], bars = [...root.querySelectorAll(".rv-bars b")];
  let at = -1, timer = null;
  const go = (n) => {
    if (n >= all.length) { closeReview(); return; }
    at = Math.max(0, n);
    all.forEach((s, k) => s.classList.toggle("on", k === at));
    bars.forEach((b, k) => { b.style.transition = "none"; b.style.width = k < at ? "100%" : "0"; });
    void bars[at].offsetWidth;
    bars[at].style.transition = `width ${SLIDE_MS}ms linear`;
    bars[at].style.width = "100%";
    clearTimeout(timer);
    timer = setTimeout(() => go(at + 1), SLIDE_MS);
  };
  root.addEventListener("click", (e) => {
    if (e.target.closest("[data-rv=close]")) { closeReview(); return; }
    go(e.clientX < window.innerWidth / 3 ? at - 1 : at + 1);
  });
  root.stop = () => clearTimeout(timer);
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
    <span class="review-heart">${icon("hearts", "💞")}</span><b>${y} in review</b><span
        class="chev">${icon("chev", "›")}</span></button>`).joinHtml("")}</section>`;
}

/** The first time you open the app in January, last year plays by itself (once). */
export function reviewOnNewYear() {
  const t = today(), y = Number(t.slice(0, 4)) - 1;
  if (t.slice(5, 7) !== "01" || !reviewYears().includes(y)) return false;
  try { if (localStorage.getItem(SEEN_KEY(y))) return false; localStorage.setItem(SEEN_KEY(y), "1"); } catch { return false; }
  playReview(y);
  return true;
}
