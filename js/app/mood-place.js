// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Mood and place on a photo.
import { MOODS } from "../features/daily.js";
import { currentPlace, mapsLink, placeNote, townText } from "../features/places.js";
import { esc, toast } from "./helpers.js";
import { draft } from "./compose.js";
import { editing } from "./edit.js";
import { pendingExtras } from "./extras.js";
import { emojiArt, icon } from "../features/look.js";
import { html } from "../features/html.js";
import { replaceHTML } from "./patch.js";
import { moodsReady } from "./checkin.js";
import { reportError } from "./errors.js";

// ---------- mood & place on a photo ----------
export function metaTarget() { return editing || draft || pendingExtras; } // added photos share one place

export function metaBox(target, { mood = true } = {}) {
  if (!target) return "";
  return html`<div id="meta-box" class="meta-box">
    ${mood
      ? html`<div class="mood-row" role="group" aria-label="Mood">${MOODS.map((m) => html`<button
        class="mood ${target.mood === m ? "on" : ""}" data-action="set-mood"
        data-v="${m}">${emojiArt(m)}</button>`).joinHtml("")}</div>`
      : ""}
    <div class="place-row">
      <form class="place-form" data-place-form><input name="p"
          maxlength="80" value="${esc(placeNote(target.place))}"
          placeholder="Add a note or place" aria-label="Add a note or place (optional)"
          autocomplete="off"><button class="btn small" type="submit">Add</button></form>
      ${target.place?.lat != null
        ? html`<span class="place-at">${placeLine({ place: { ...target.place, name: townText(target.place) } }, "place-tag")}<button
            class="link" data-action="clear-place">Remove</button></span>`
        : html`<button class="locate" data-action="locate" aria-label="Use my location" title="Use my location">${icon("pin", "📍")}</button>`}</div>
  </div>`;
}

export function refreshMetaBox() {
  const box = document.getElementById("meta-box");
  const t = metaTarget();
  if (box && t) replaceHTML(box, metaBox(t, { mood: (t === draft || editing?.kind === "main") && !moodsReady() }));
}

export async function locate(button) {
  const t = metaTarget();
  if (!t) return;
  button.classList.add("finding"); button.disabled = true;
  try {
    const here = await currentPlace();
    const note = typedNote() ?? placeNote(t.place); // keep what's typed in the box
    t.place = { ...here, name: note || here.name };
    refreshMetaBox();
  }
  catch (e) {
    button.classList.remove("finding"); button.disabled = false; toast(e.message, 5000);
    // into the Problem log too, with the phone's own reason and how the app was opened (home screen or browser)
    const how = matchMedia("(display-mode: standalone)").matches || navigator.standalone ? "home-screen app" : window.DailyUsApp ? "Android app" : "browser";
    reportError("shown", e, `location: code ${e.code ?? "?"} · phone said "${e.said || "nothing"}" · ${how}`);
  }
}

const typedNote = () => document.querySelector("[data-place-form] input")?.value.trim();

/** The words in the box, saved as they're typed (no need to tap Add). */
export function setPlaceNote(words) {
  const t = metaTarget();
  if (!t) return;
  const p = t.place;
  if (p?.lat != null) t.place = { name: words || townText(p), lat: p.lat, lng: p.lng };
  else t.place = words ? { name: words } : null;
}

/** "Remove" next to the location: the spot goes, the note stays. */
export function clearLocation() {
  const t = metaTarget();
  if (!t) return;
  const note = typedNote() ?? placeNote(t.place);
  t.place = note ? { name: note } : null;
  refreshMetaBox();
}

// A spot from "Use my location" shows its town and opens Maps; typed words are a note and stay plain text.
export function placeLine(item, cls = "place-link") {
  const p = item?.place;
  if (!p?.name) return "";
  const link = mapsLink(p);
  if (!link) return html`<span class="${cls} place-note">${esc(p.name)}</span>`;
  const note = placeNote(p);
  return html`<span class="place-wrap" data-geo="${p.lat},${p.lng}"><a
      class="${cls}" href="${esc(link)}" target="_blank"
      rel="noopener">${icon("pin", "📍")} <span class="pl-name">${esc(townText(p))}</span></a>${note ? html`<span
      class="place-note">${esc(note)}</span>` : ""}</span>`;
}
