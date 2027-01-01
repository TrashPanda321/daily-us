// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Photos from an event: added through a countdown once it's here, they stay with that event (on the countdown and in
// Memories → Events) and off the rest of the app, unless their owner taps "Save to day" (then they're on that day too,
// the way a Pups photo is in its day and in Pups). Kept apart by setExtrasRows (store.js).
import { api, state } from "./state.js";
import { esc, fmtDay, friendlyError, itemsOf, toast, today } from "./helpers.js";
import { openOverlay } from "./compose.js";
import { render, thumb } from "./views.js";
import { openViewer, renderViewer, viewer } from "./viewer.js";
import { badgeArt, emojiArt, icon } from "../features/look.js";
import { eventMilestones } from "../features/daily.js";
import { MS_KEY } from "./cards.js";
import { adventuresCard, setMedalList } from "./adventures.js";
import { html } from "../features/html.js";
import { keepRows, putRow, resplitExtras, waitingForDay } from "./store.js";
import { isAndroid, libraryLink, openEventSource, straightToCamera } from "./media.js";
import { logFailure, timed } from "./errors.js";

// Where adding should come back to: the countdown's own sheet or the event page in Memories.
let from = "surprise";
/** After adding to an event (or backing out of it): reopen the sheet it was added from. */
export async function backToEvent(id) {
  if (!state.countdowns.some((c) => c.id === id)) return;
  if (from === "event") openEvent(id);
  else (await import("./cards.js")).openSurprise(id);
}

const byTime = (a, b) => (a.created_at || "").localeCompare(b.created_at || "");
/** Your partner's stay shut until you've posted that day, as on Today. */
const locked = (e) => e.user_id !== state.userId && !itemsOf(e.day, state.userId).length;
const ofEvent = (id) => state.eventPhotos.filter((e) => e.countdown_id === id).sort(byTime);
const shownOf = (id) => ofEvent(id).filter((e) => !locked(e));

// Add photo / Add video. The iPhone opens the camera straight away, with "From library" under them (v357); Android opens only the album unless
// the camera is asked for, so there each button first asks Camera or Album (openEventSource, media.js).
const addButton = (c) => { const off = state.adding ? "disabled" : "", day = today();
  const one = (kind, ic, emoji, label, accept) => isAndroid
    ? html`<button class="btn small add-more ${off}" data-action="event-source" data-kind="${kind}" data-day="${esc(day)}"
        data-countdown="${esc(c.id)}">${icon(ic, emoji)} ${label}</button>`
    : html`<label class="btn small add-more ${off}">${icon(ic, emoji)} ${label}<input class="file" type="file" accept="${accept}"
        ${straightToCamera()} data-pick-extra data-day="${esc(day)}" data-countdown="${esc(c.id)}"></label>`;
  return html`${one("photo", "camera", "📷", "Add photo", "image/*")}${one("video", "video", "🎥", "Add video", "video/*")}${
    libraryLink(html`data-pick-extra data-day="${esc(day)}" data-countdown="${esc(c.id)}"`, "image/*,video/*", true)}`; };
const thumbs = (c, list) => list.map((e, i) => thumb(e, html`data-action="event-photo" data-cd="${esc(c.id)}" data-i="${i}"`)).joinHtml("");
const lockNote = (c) => { const n = ofEvent(c.id).length - shownOf(c.id).length;
  return n ? html`<div class="strip-note muted">+${n} more ${icon("lock", "🔒")}</div>` : ""; };

/** On a countdown that has hit zero: a few of its photos, Add, and See all. */
export function eventPart(c) {
  from = "surprise";
  const list = shownOf(c.id);
  return html`<div class="cd-surprise-one cd-photos"><span class="muted">${icon("camera", "📷")} Photos from the event</span>
    ${list.length ? html`<div class="strip">${thumbs(c, list.slice(0, 4))}${list.length > 4
      ? html`<button class="thumb more" data-action="event-open" data-id="${esc(c.id)}">+${list.length - 4}</button>`
      : ""}</div>` : ""}${lockNote(c)}
    <div class="event-adds">${addButton(c)}</div>
    ${ofEvent(c.id).length ? html`<button class="link" data-action="event-open" data-id="${esc(c.id)}">See all in Memories ›</button>` : ""}</div>`;
}

/** One event's own page: all its photos from both of you. */
export function openEvent(id) {
  const c = state.countdowns.find((x) => x.id === id);
  if (!c) return;
  from = "event";
  openOverlay(html`<div class="sheet-head"><span></span><b>${emojiArt(c.emoji)} ${esc(c.title)}</b><button
      class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll event-page">
      <p class="muted cd-when">${esc(fmtDay(c.day))} · ${ofEvent(id).length} photo${ofEvent(id).length === 1 ? "" : "s"}</p>
      <div class="event-grid">${thumbs(c, shownOf(id))}</div>${lockNote(c)}
      <div class="event-adds">${addButton(c)}</div>
    </div>`);
}

// ---------- event milestones (events only) ----------
/** What the event medals count, from event photos and their reactions only. */
export function eventStats() {
  const evs = state.countdowns.filter((c) => ofEvent(c.id).length), ids = new Set(state.eventPhotos.map((e) => e.id));
  const hour = (e) => (e.created_at ? new Date(e.created_at).getHours() : 12);
  return {
    adventures: evs.length, photos: state.eventPhotos.length,
    midnight: evs.filter((c) => ofEvent(c.id).some((e) => e.day > c.day)).length,
    late: state.eventPhotos.filter((e) => hour(e) >= 2 && hour(e) < 6).length,
    home: state.eventPhotos.filter((e) => e.on_home).length,
    reactions: state.reactions.filter((r) => ids.has(r.item_id)).length,
    winter: evs.filter((c) => [12, 1, 2].includes(Number(c.day.slice(5, 7)))).length,
    both: evs.filter((c) => new Set(ofEvent(c.id).map((e) => e.user_id)).size >= 2).length,
  };
}
/** Each event medal and whether you have it; once earned it stays (the same synced seen list as the other milestones). */
export function eventMedals() {
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(MS_KEY)) || []; } catch {} // unreadable: only what the counts say
  return eventMilestones(eventStats()).map((m) => (m.got || !seen.includes(m.id) ? m : { ...m, got: true }));
}
setMedalList(eventMedals);
function medalsRow() {
  const ms = eventMedals(), got = ms.filter((m) => m.got), left = ms.filter((m) => !m.got);
  const one = (m, next) => html`<button class="badge ${m.got ? "" : "next"}" data-action="event-medal" data-id="${m.id}"><span>${badgeArt(m.id,
    m.icon)}</span><small>${next ? "Next: " : ""}${esc(m.title)}</small></button>`;
  return html`<section class="card milestones"><div class="ms-head"><b>Adventure medals</b><span class="muted">${got.length} / ${ms.length}</span></div>
    <div class="ms-row">${got.map((m) => one(m, false)).joinHtml("")}${left.map((m, i) => one(m, !i)).joinHtml("")}</div></section>`;
}
function openMedal(id) {
  const m = eventMedals().find((x) => x.id === id);
  if (!m) return;
  const have = m.got ? m.goal : Math.min(m.have, m.goal), pct = Math.round((have / m.goal) * 100);
  openOverlay(html`
    <div class="sheet-head"><span></span><b>Adventure medal</b><button class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll"><div class="card ms-page ${m.got ? "got" : ""}">
      <span class="ms-big">${badgeArt(m.id, m.icon)}</span><h2>${esc(m.title)}</h2>
      <p class="ms-status">${m.got ? "Earned 🎉" : "Not yet"}</p>
      <div class="ms-bar"><i style="width:${pct}%"></i></div>
      <p class="muted">${esc(m.how)}: <b>${m.have.toLocaleString()}</b> of ${m.goal.toLocaleString()}</p>
    </div></div>`);
}

/** Memories → Events: each event that has photos, newest first. */
export function viewEvents() {
  const events = state.countdowns.filter((c) => ofEvent(c.id).length).sort((a, b) => b.day.localeCompare(a.day));
  if (!events.length) return html`<div class="card empty-card events-none"><div class="empty-pic">${emojiArt("📸")}</div><b>Your event albums</b></div>`;
  return html`${adventuresCard()}${medalsRow()}<section class="events">${events.map((c) => { const list = shownOf(c.id);
    return html`<button class="card event-card" data-action="event-open" data-id="${esc(c.id)}">
      <b>${emojiArt(c.emoji)} ${esc(c.title)}</b><span class="muted small">${esc(fmtDay(c.day))} · ${ofEvent(c.id).length} photo${ofEvent(c.id).length === 1 ? "" : "s"}</span>
      <span class="event-peek">${list.slice(0, 4).map((e) => html`<img alt="" data-path="${esc(e.path)}">`).joinHtml("")}</span></button>`; }).joinHtml("")}</section>`;
}

/** Event photos aren't for Pups: take off any of your Pups tags on one (the button wrongly showed on them before). */
export function clearEventPupTags() {
  const mine = new Set(state.eventPhotos.map((e) => e.id));
  for (const t of state.pupTags.filter((x) => mine.has(x.item_id) && x.tagged_by === state.userId)) {
    api.untagPup(t.item_id).then(() => keepRows("pupTags", (x) => x.item_id !== t.item_id)).catch(logFailure("event: clear a pups tag"));
  }
}

/** The viewer's button on your own event photos: pin it to its day too, or take it back off. */
export function dayButton(item) {
  if (!item?.countdown_id || item.user_id !== state.userId) return "";
  const label = !item.on_home ? "Save to home" : waitingForDay(item) ? "Waiting for the day's photo" : "On home";
  return html`<button class="va ${item.on_home ? "pup-on" : ""}" data-action="event-day" data-id="${esc(item.id)}"><b
      class="va-ic">${icon("home", "🏠")}</b><span class="va-tx">${label}</span></button>`;
}

async function toggleDay(id) {
  const e = state.eventPhotos.find((x) => x.id === id);
  if (!e) return;
  try {
    const row = { ...e, on_home: !e.on_home };
    await timed("event: save to day", () => api.update("extras", id, { on_home: row.on_home }));
    putRow("eventPhotos", row);
    resplitExtras(); // on the day now, or waiting for that day's first photo
    for (const v of viewer?.items || []) if (v.id === id) v.on_home = row.on_home;
    toast(!row.on_home ? "Only in the event now" : waitingForDay(row) ? "Saved 🏠 It goes on home once that day's photo is taken"
      : "Saved to home 🏠");
    render(); if (viewer) renderViewer();
  } catch (err) { logFailure("event: save to day")(err); toast(friendlyError(err)); }
}

export const actions = {
  "event-open": (el) => { openEvent(el.dataset.id); },
  "event-photo": (el) => { openViewer(shownOf(el.dataset.cd).map((e) => ({ ...e, kind: "extra" })), Number(el.dataset.i) || 0); },
  "event-day": (el) => toggleDay(el.dataset.id),
  "event-back": (el) => { backToEvent(el.dataset.id); },
  "event-medal": (el) => { openMedal(el.dataset.id); },
  "event-source": (el) => { openEventSource(el.dataset.kind, el.dataset.day, el.dataset.countdown); },
};
