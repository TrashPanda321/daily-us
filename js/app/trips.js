// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Trips: grouping days away together.
import { dayKey } from "../data/backend.js";
import { daysUntil } from "../features/daily.js";
import { placeLine } from "./mood-place.js";
import { imageUrls, state, api } from "./state.js";
import { esc, fmtDay, isHidden, itemsOf, parseDay, partner, today, friendlyError, toast } from "./helpers.js";
import { openOverlay, closeOverlay } from "./compose.js";
import { thumb, render } from "./views.js";
import { emojiArt, icon } from "../features/look.js";
import { playSlideshow } from "./slideshow.js";
import { html } from "../features/html.js";
import { keepRows, setRows } from "./store.js";

// ---------- trips ----------
export const TRIP_EMOJI = ["✈️", "🏖️", "🏔️", "🚗", "🏕️", "🗺️", "🌴", "🏙️", "🚢", "🎢", "❄️", "🌸"];
export const tripItemsOf = (trip) => {
  const p = partner();
  const out = [];
  for (let d = trip.start_day; d <= trip.end_day; d = shiftDay(d, 1)) {
    out.push(...itemsOf(d, state.userId), ...(p ? itemsOf(d, p.user_id) : []));
  }
  return out.filter((i) => !isHidden(i)).sort((a, b) => a.day.localeCompare(b.day) || (a.created_at || "").localeCompare(b.created_at || ""));
};
export function shiftDay(day, n) { const d = parseDay(day); d.setDate(d.getDate() + n); return dayKey(d); }
export const tripDates = (t) => t.start_day === t.end_day ? fmtDay(t.start_day) : `${fmtDay(t.start_day)} – ${fmtDay(t.end_day)}`;
export const tripPlaces = (items) => [...new Map(items.filter((i) => i.place?.name && i.place.lat != null).map((i) => [i.place.name, i.place])).values()];

export function activeTripBanner() {
  const t = today();
  const trip = state.trips.find((x) => x.start_day <= t && t <= x.end_day);
  if (!trip) return "";
  const n = daysUntil(t, trip.start_day) + 1, total = daysUntil(trip.end_day, trip.start_day) + 1;
  return html`<button class="card trip-banner" data-action="open-trip"
      data-id="${trip.id}">${emojiArt(trip.emoji)} <b>Day ${n} of ${total}</b> · ${esc(trip.name)}<span
      class="chev">${icon("chev", "›")}</span></button>`;
}

export function viewTrips() {
  const trips = state.trips.slice().sort((a, b) => b.start_day.localeCompare(a.start_day));
  return html`<section class="recaps">
    <button class="btn primary" data-action="new-trip">${icon("plus", "➕")} Add a trip</button>
    ${trips.length ? trips.map((t) => {
      const items = tripItemsOf(t);
      const places = tripPlaces(items);
      const cover = items[0];
      return html`<button class="recap-card card trip-card" data-action="open-trip" data-id="${t.id}">
        <div class="recap-head"><b>${emojiArt(t.emoji)} ${esc(t.name)}</b><span class="chev">${icon("chev", "›")}</span></div>
        <div class="muted recap-stats">${esc(tripDates(t))} · ${items.length} photo${items.length === 1 ? "" : "s"}${places.length
          ? ` · ${places.length} place${places.length === 1 ? "" : "s"}`
          : ""}</div>
        ${cover
          ? html`<div class="trip-strip">${items.slice(0, 4).map((i) => html`<div
            class="mini"><img alt="" data-path="${esc(i.path)}"
            ${imageUrls.get(i.path) ? html`src="${imageUrls.get(i.path)}"` : ""}></div>`).joinHtml("")}</div>`
          : html`<p class="muted">No photos in these dates yet.</p>`}
      </button>`;
    }).joinHtml("") : html`<div class="empty-state small-empty"><div
        class="big-emoji">${icon("suitcase", "🧳")}</div><p>Add a trip and every photo from those days
          becomes its own album, with places and a slideshow.</p></div>`}
  </section>`;
}

export function tripForm(trip = null) {
  const t = today();
  openOverlay(html`
    <div class="sheet-head"><button class="link" data-action="close-overlay">Cancel</button><b>${trip ? "Edit trip" : "New trip"}</b><span></span></div>
    <div class="sheet-scroll">
      <form class="card form" data-trip-form ${trip ? html`data-id="${trip.id}"` : ""}>
        <label>Trip name<input name="name" maxlength="80" placeholder="Portugal" value="${esc(trip?.name || "")}" required></label>
        <label>First day<input name="start_day" type="date" value="${trip?.start_day || t}" required></label>
        <label>Last day<input name="end_day" type="date" value="${trip?.end_day || t}" required></label>
        <div class="emoji-pick">${TRIP_EMOJI.map((e, i) => html`<label><input
            type="radio" name="emoji" value="${e}" ${(trip ? trip.emoji === e : i === 0) ? "checked" : ""}><span>${emojiArt(e)}</span></label>`).joinHtml("")}</div>
        <button class="btn primary" type="submit">${trip ? "Save trip" : "Add trip"}</button>
      </form>
      <p class="muted small">Tip: tag places on your photos (${icon("pin", "📍")} when posting) to see them listed on the trip.</p>
    </div>`);
}

export function openTrip(id) {
  const trip = state.trips.find((x) => x.id === id);
  if (!trip) return;
  const items = tripItemsOf(trip);
  const places = tripPlaces(items);
  const days = daysUntil(trip.end_day, trip.start_day) + 1;
  setRows("recapItems", items);
  openOverlay(html`
    <div class="sheet-head"><span></span><b>${emojiArt(trip.emoji)} ${esc(trip.name)}</b><button class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll">
      <p class="muted trip-dates">${esc(tripDates(trip))}</p>
      <div class="stat-tiles">
        <div class="stat"><b>${days}</b><span>day${days === 1 ? "" : "s"}</span></div>
        <div class="stat"><b>${items.length}</b><span>photo${items.length === 1 ? "" : "s"}</span></div>
      </div>
      ${items.length >= 2
        ? html`<button class="btn primary slideshow-btn" data-action="play-trip"
          data-id="${trip.id}">${icon("clapper", "▶")} Play trip slideshow</button>`
        : ""}
      ${places.length ? html`<div class="card"><b>Places</b><div class="places">${places.map((place) => placeLine({ place })).joinHtml("")}</div></div>` : ""}
      ${items.length
        ? html`<div class="extras-grid">${items.map((it, i) => thumb(it, html`data-action="open-recap-photo" data-index="${i}"`)).joinHtml("")}</div>`
        : html`<p class="muted">Photos you both take between these dates will show up here.</p>`}
      <div class="detail-actions">
        <button class="btn small" data-action="edit-trip" data-id="${trip.id}">${icon("pencil", "✏️")} Edit trip</button>
        <button class="btn small danger" data-action="delete-trip" data-id="${trip.id}">Delete trip</button>
      </div>
    </div>`);
}

// ---------- taps (data-action) ----------
export const actions = {
  "new-trip": () => { tripForm(); },
  "open-trip": (el) => { openTrip(el.dataset.id); },
  "edit-trip": (el) => { tripForm(state.trips.find((x) => x.id === el.dataset.id)); },
  "delete-trip": async (el) => {
    const tr = state.trips.find((x) => x.id === el.dataset.id);
    if (!tr || !confirm(`Delete the trip "${tr.name}"? Your photos stay.`)) return;
    try { await api.remove("trips", tr); } catch (e) { toast(friendlyError(e)); return; }
    keepRows("trips", (x) => x.id !== tr.id);
    closeOverlay(); render();
  },
  "play-trip": (el) => {
    const tr = state.trips.find((x) => x.id === el.dataset.id);
    if (tr) playSlideshow(tripItemsOf(tr), `${tr.emoji} ${tr.name}`);
  },
};
