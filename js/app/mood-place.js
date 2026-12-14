// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Mood and place on a photo.
import { MOODS } from "../features/daily.js";
import { currentPlace, mapsLink, placeName } from "../features/places.js";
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
      ? `${placeLine(target, "place-tag")}<button class="link" data-action="clear-place">Remove</button>`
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

// A spot from "Use my location" shows its town and opens Maps; typed words are a note and stay plain text.
export function placeLine(item, cls = "place-link") {
  const p = item?.place;
  if (!p?.name) return "";
  const link = mapsLink(p);
  if (!link) return `<span class="${cls} place-note">${esc(p.name)}</span>`;
  return `<a class="${cls}" href="${esc(link)}" target="_blank" rel="noopener" data-geo="${p.lat},${p.lng}">${icon("pin", "📍")} <span class="pl-name">${esc(placeName(p))}</span></a>`;
}
