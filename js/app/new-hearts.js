// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The little hearts on things from your partner you haven't opened yet.
import { patchElement, replaceHTML } from "./patch.js";
import { state } from "./state.js";
import { entries, esc, isHidden, itemsOf, partner, partnerName } from "./helpers.js";
import { tabBar, thumb } from "./views.js";
import { hydrateImages } from "./media.js";
import { onMarks, pushMarks } from "./marks.js";
import { html } from "../features/html.js";
import { saveLocal } from "../features/storage.js";

// ---------- new from your partner: a heart on what you haven't opened yet ----------
// Kept on this phone and on your account (marks.js). Anything already there the first time this runs counts as seen.
export const SEEN_KEY = "daily-us-seen", SEEN_SINCE_KEY = "daily-us-seen-since";
export const seenItems = new Set((() => { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || []; } catch { return []; } })());
export let seenSince = Number(localStorage.getItem(SEEN_SINCE_KEY)) || 0;
if (!seenSince) { seenSince = Date.now(); saveLocal(SEEN_SINCE_KEY, String(seenSince)); }

const unseen = (x, since = seenSince) => !seenItems.has(x.id) && Date.parse(x.created_at || 0) > since;
// Reactions only count from when this phone first had reaction hearts (v143), so old ones don't light up.
const REACT_SINCE_KEY = "daily-us-react-seen-since";
let reactSince = Number(localStorage.getItem(REACT_SINCE_KEY)) || 0;
if (!reactSince) { reactSince = Date.now(); saveLocal(REACT_SINCE_KEY, String(reactSince)); }
/** Reactions and comments from your partner on one of your photos or notes that you haven't looked at yet. */
export const newReacts = (id) => state.reactions.filter((r) => r.item_id === id && r.user_id !== state.userId && unseen(r, reactSince));

/** Your partner's photo you haven't opened, or your own photo with a reaction or comment you haven't seen. */
export function isNew(item) {
  if (!item || !state.userId) return false;
  if (item.user_id === state.userId) return newReacts(item.id).length > 0;
  return unseen(item) && !isHidden(item);
}
/** The heart for a photo: your partner's new photo, or a new reaction on yours. */
export const itemHeart = (item) => newHeart(item.user_id === state.userId ? html`data-new-react="${item.id}"` : html`data-new-id="${item.id}"`);
/** A heart on a note or drawing you sent once your partner reacts or comments. */
export const noteHeart = (n) => (n.from_user === state.userId && newReacts(n.id).length ? newHeart(html`data-new-react="${n.id}"`) : "");
/** Mark what's been looked at: the item itself and any new reactions on it. */
export const markItemSeen = (id) => markSeen([id, ...newReacts(id).map((r) => r.id)]);
/** Everything new from your partner, newest first. */
export function newItems() {
  const p = partner();
  if (!p) return [];
  return [...state.photos.filter((x) => x.user_id === p.user_id).map((x) => ({ ...x, kind: "main" })),
          ...state.extras.filter((x) => x.user_id === p.user_id).map((x) => ({ ...x, kind: "extra" }))]
    .filter((x) => isNew(x) && entries(x.day).mine) // her photos for a day only once you've posted that day (v341)
    .sort((a, b) => b.day.localeCompare(a.day) || (b.created_at || "").localeCompare(a.created_at || ""));
}
export const dayHasNew = (day, userId = partner()?.user_id) => !!userId && itemsOf(day, userId).some(isNew);
export const newHeart = (attrs) => html`<span class="new-heart" ${attrs} aria-label="New">${HEART_SVG}</span>`;
export const HEART_SVG = html`<svg viewBox="0 0 24 22" aria-hidden="true"><path
    d="M12 21s-8.5-5.3-10.6-10.2C-.2 6.9 2.3 2 6.7 2c2.4 0 4 1.3 5.3 3.1C13.3 3.3 14.9 2 17.3 2c4.4 0 6.9 4.9 5.3 8.8C20.5 15.7 12 21 12 21z"/></svg>`;

export function markSeen(ids) {
  let changed = false;
  for (const id of ids) if (id && !seenItems.has(id)) { seenItems.add(id); changed = true; }
  if (!changed) return;
  saveSeen();
  pushMarks("seen", ids.filter(Boolean));
  refreshHearts();
}
const saveSeen = () => { saveLocal(SEEN_KEY, JSON.stringify([...seenItems].slice(-5000))); };

// From your account: what you opened on another phone counts here too, and the earliest "since" wins,
// so a new phone shows the same hearts. What's only on this phone goes up.
onMarks((rows, up) => {
  const there = new Set();
  for (const r of rows) if (r.kind === "seen") { there.add(r.item_id); seenItems.add(r.item_id); }
  for (const id of seenItems) if (!there.has(id)) up({ kind: "seen", item_id: id });
  saveSeen();
  const since = (name, local, set) => {
    const r = rows.find((x) => x.kind === "since" && x.item_id === name);
    const remote = r ? Date.parse(r.at) : 0;
    if (remote && remote < local) set(remote);
    else if (!remote) up({ kind: "since", item_id: name, at: new Date(local).toISOString() });
  };
  since("seen", seenSince, (t) => { seenSince = t; saveLocal(SEEN_SINCE_KEY, String(t)); });
  since("react", reactSince, (t) => { reactSince = t; saveLocal(REACT_SINCE_KEY, String(t)); });
});

/** Take hearts off things you've now seen, wherever they are on screen. */
export function refreshHearts() {
  document.querySelectorAll(".new-heart[data-new-id]").forEach((h) => { if (seenItems.has(h.dataset.newId)) h.remove(); });
  document.querySelectorAll(".new-heart[data-new-react]").forEach((h) => { if (!newReacts(h.dataset.newReact).length) h.remove(); });
  if (!state.notes.some((n) => n.from_user === state.userId && newReacts(n.id).length)) document.querySelectorAll(".new-heart[data-new-notes]").forEach((h) => h.remove());
  document.querySelectorAll(".new-heart[data-new-day]").forEach((h) => { if (!dayHasNew(h.dataset.newDay, h.dataset.newUser || undefined)) h.remove(); });
  const card = document.getElementById("new-card");
  if (card) { replaceHTML(card, newCard()); const fresh = document.getElementById("new-card"); if (fresh) hydrateImages(fresh); } // keeps blurred ones blurred
  const nav = document.querySelector("nav.tabbar");
  if (nav) patchElement(nav, tabBar()); // only the parts that changed, so a tap on a tab isn't lost
}

export function newCard() {
  const items = newItems();
  if (!items.length) return html`<div id="new-card" hidden></div>`;
  const shown = items.slice(0, 6);
  return html`<section class="card new-card" id="new-card">
    <div class="new-head"><b>${HEART_SVG} New from ${esc(partnerName())} · ${items.length}</b>
      <button class="link small" data-action="seen-all">Mark all seen</button></div>
    <div class="strip">${shown.map((it, i) => thumb(it, html`data-action="open-new" data-index="${i}"`)).joinHtml("")}
      ${items.length > shown.length
        ? html`<button class="thumb more" data-action="open-new"
          data-index="${shown.length}">+${items.length - shown.length}</button>`
        : ""}</div>
  </section>`;
}
