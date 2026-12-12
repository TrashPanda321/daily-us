// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Mood and place on a photo.
import { MOODS } from "../features/daily.js";
import { currentPlace, mapsLink } from "../features/places.js";
import { state } from "./state.js";
import { esc, toast } from "./helpers.js";
import { draft } from "./compose.js";
import { editing } from "./edit.js";
import { icon } from "../features/look.js";

// ---------- mood & place on a photo ----------
export function metaTarget() { return editing || draft; }

export function metaBox(target, { mood = true } = {}) {
  if (!state.mods || !target) return "";
  return `<div id="meta-box" class="meta-box">
    ${mood ? `<div class="mood-row" role="group" aria-label="Mood">${MOODS.map((m) => `<button class="mood ${target.mood === m ? "on" : ""}" data-action="set-mood" data-v="${m}">${m}</button>`).join("")}</div>` : ""}
    <div class="place-row">${target.place
      ? `<span class="place-tag">${icon("pin", "📍")} ${esc(target.place.name)}</span><button class="link" data-action="clear-place">Remove</button>`
      : `<form class="place-form" data-place-form><input name="p" maxlength="80" placeholder="Add a place" aria-label="Add a place (optional)" autocomplete="off"><button class="btn small" type="submit">Add</button></form>
         <button class="link locate" data-action="locate">${icon("pin", "📍")} Use my location</button>`}</div>
  </div>`;
}

export function refreshMetaBox() {
  const box = document.getElementById("meta-box");
  const t = metaTarget();
  if (box && t) box.outerHTML = metaBox(t, { mood: t === draft || editing?.kind === "main" });
}

export async function locate(button) {
  const t = metaTarget();
  if (!t) return;
  button.textContent = "Finding you…";
  try { t.place = await currentPlace(); refreshMetaBox(); }
  catch (e) { button.innerHTML = `${icon("pin", "📍")} Use my location`; toast(e.message, 5000); }
}

export function placeLine(item) {
  if (!item?.place?.name) return "";
  return `<a class="place-link" href="${esc(mapsLink(item.place))}" target="_blank" rel="noopener">${icon("pin", "📍")} ${esc(item.place.name)}</a>`;
}
