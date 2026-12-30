// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — tagging a place on a photo.
import { coarsen } from "./privacy.js";
import { pointAt } from "./weather.js";
import { saveLocal } from "./storage.js";
import { logged } from "../app/errors.js";

/** Asks the phone for its location, then looks up a readable place name. */
export async function currentPlace() {
  if (!navigator.geolocation) throw new Error("This phone can't share its location.");
  const pos = await new Promise((res, rej) =>
    navigator.geolocation.getCurrentPosition(res, (e) => rej(Object.assign(new Error(e.code === 1
      ? "Location is turned off for Daily Us. Allow it in your phone's settings, or type the place."
      : "Couldn't find your location. Try typing the place instead."), { code: e.code, said: e.message })), // what the phone said, for the Problem log
    { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 }));
  // Rounded to about 1 km before it leaves the phone: enough for the town, not the street.
  const lat = coarsen(pos.coords.latitude), lng = coarsen(pos.coords.longitude);
  rememberSpot(lat, lng);
  return { name: (await townAt(lat, lng)) || `${lat}, ${lng}`, lat, lng };
}

// ---------- the last spot (rounded) this phone shared ----------
// iPhone home-screen apps forget the location "Allow" every launch, so opening the app reuses this
// instead of asking again. It's refreshed whenever you tap the pin (or the phone says it's allowed).
const SPOT_KEY = "du-last-spot";
export function rememberSpot(lat, lng) { saveLocal(SPOT_KEY, JSON.stringify({ lat: coarsen(lat), lng: coarsen(lng) })); }
export function lastSpot() { try { return JSON.parse(localStorage.getItem(SPOT_KEY)); } catch { return null; } }

// ---------- coordinates → town name ----------
// From NOAA's National Weather Service (see weather.js): the town it names for that spot.
const CITY_KEY = "du-towns-nws";
const towns = (() => { try { return JSON.parse(localStorage.getItem(CITY_KEY) || "{}"); } catch { return {}; } })();

/** The town at these coordinates, from this phone's memory or looked up (null if nothing answers). */
export async function townAt(lat, lng) {
  const k = `${coarsen(lat)},${coarsen(lng)}`;
  if (towns[k]) return towns[k];
  const town = (await pointAt(lat, lng).catch(logged("places: town")))?.town || null;
  if (town) { towns[k] = town; saveLocal(CITY_KEY, JSON.stringify(towns)); }
  return town;
}

/** A place saved as plain numbers (its town couldn't be found then). */
export const isCoords = (name) => /^-?\d+(\.\d+)?, ?-?\d+(\.\d+)?$/.test(String(name || "").trim());

// A place is { name, lat?, lng? }. With lat/lng it's a spot from "Use my location"; its name is then
// either the town or words typed with it (a note), and the town comes from the coordinates.
const located = (p) => p?.lat != null && p?.lng != null;
export const cachedTown = (p) => (located(p) ? towns[`${coarsen(p.lat)},${coarsen(p.lng)}`] || null : null);

/** The town to show for a located place (numbers until it's known). */
export function townText(p) {
  return cachedTown(p) || (isCoords(p.name) || townLike(p.name) ? p.name : `${p.lat}, ${p.lng}`);
}
// "Maple Grove, FL": how a town name was saved with a location (as opposed to words typed with it).
const townLike = (s) => /^[^,]{2,40}, [A-Z]{2}$/.test(s || "");

/** The words typed on a place, apart from its town. */
export function placeNote(p) {
  if (!p?.name) return "";
  if (!located(p)) return p.name;
  return isCoords(p.name) || townLike(p.name) || p.name === cachedTown(p) ? "" : p.name;
}

/** One line of text for a place (slideshow, downloads). */
export function placeName(p) {
  if (!p?.name) return "";
  if (!located(p)) return p.name;
  return [`📍 ${townText(p)}`, placeNote(p)].filter(Boolean).joinHtml(" · ");
}

/** Places on screen still showing numbers get their town filled in when it arrives. */
export function watchTowns() {
  const fill = () => document.querySelectorAll("[data-geo]").forEach((el) => {
    const name = el.querySelector(".pl-name");
    if (!name || el.dataset.filled) return;
    el.dataset.filled = "1";
    const [lat, lng] = el.dataset.geo.split(",").map(Number);
    townAt(lat, lng).then((town) => {
      if (!town || !el.isConnected || name.textContent === town) return;
      name.textContent = town;
      const note = el.querySelector(".place-note");
      if (note?.textContent === town) note.remove(); // an older place saved just its town
    });
  });
  let queued = false;
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; fill(); }); } })
    .observe(document.body, { childList: true, subtree: true });
  fill();
}

/** Maps opens on the spot itself; a place that's only typed words has no link. */
export function mapsLink(place) {
  return place?.lat != null ? `https://maps.google.com/?q=${place.lat},${place.lng}` : null;
}
