// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Photos your partner added to an earlier day: a pop-up when you open the app,
// and a notification about one opens it straight away.
import { $overlay, afterUpdateCheck, isReloading, state } from "./state.js";
import { esc, fmtDay, partnerName, today } from "./helpers.js";
import { closeOverlay, openOverlay } from "./compose.js";
import { HEART_SVG, newItems } from "./new-hearts.js";
import { openDay } from "./day.js";
import { thumb } from "./views.js";
import { openViewer } from "./viewer.js";
import { html } from "../features/html.js";
import { saveLocal } from "../features/storage.js";

const SHOWN_KEY = "daily-us-earlier-shown"; // the ones already popped up, so each pops up once
const shownIds = () => { try { return new Set(JSON.parse(localStorage.getItem(SHOWN_KEY) || "[]")); } catch { return new Set(); } };
function remember(items) {
  const s = shownIds();
  items.forEach((i) => s.add(i.id));
  saveLocal(SHOWN_KEY, JSON.stringify([...s].slice(-500)));
}

/** New from your partner on days before today (newest first). */
export const earlierNew = () => newItems().filter((i) => i.day < today());
let popped = []; // what the open pop-up is about

const daysText = (days) => {
  const d = days.slice(0, 3).map(fmtDay);
  const list = d.length > 1 ? `${d.slice(0, -1).joinHtml(", ")} and ${d[d.length - 1]}` : d[0];
  return days.length > 3 ? `${list} and earlier` : list;
};

/** On opening the app: says what was added to earlier days, once. */
export async function showEarlierNew() {
  if (!state.userId || document.visibilityState !== "visible") return;
  await afterUpdateCheck();
  if (isReloading() || document.visibilityState !== "visible") return;
  if (document.querySelector(".editor, #xmas") || $overlay.classList.contains("open")) return; // don't interrupt (a gift: right after it); next time
  const seen = shownIds();
  const items = earlierNew().filter((i) => !seen.has(i.id));
  if (!items.length) return;
  remember(items);
  popped = items;
  const days = [...new Set(items.map((i) => i.day))];
  const n = items.length;
  openOverlay(html`<div class="earlier-new">
    <div class="earlier-heart">${HEART_SVG}</div>
    <h2>${esc(partnerName())} added ${n === 1 ? "a photo" : `${n} photos`} to ${esc(daysText(days))}</h2>
    <div class="strip">${items.slice(0, 4).map((it, i) => thumb(it, html`data-action="earlier-see" data-index="${i}"`)).joinHtml("")}</div>
    <div class="row-btns"><button class="btn" data-action="close-overlay">Later</button>
      <button class="btn primary" data-action="earlier-see" data-index="0">See ${n === 1 ? "it" : "them"}</button></div></div>`);
}

/** "See them" on the pop-up. */
export function seeEarlier(index = 0) {
  const items = popped.length ? popped : earlierNew();
  closeOverlay();
  if (items.length) openViewer(items, Math.min(index, items.length - 1));
}

/** A notification about a photo on an earlier day was tapped: open what's new on that day. */
export function openNewOn(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || "") || day >= today()) return;
  const items = newItems().filter((i) => i.day === day);
  remember(items); // no pop-up about these as well
  if ($overlay.classList.contains("open")) closeOverlay();
  if (!items.length) { openDay(day); return; } // already seen: the day itself
  openViewer(items, 0);
}
