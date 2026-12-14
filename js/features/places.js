// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — tagging a place on a photo.
import { coarsen } from "./privacy.js";

/** Asks the phone for its location, then looks up a readable place name. */
export async function currentPlace() {
  if (!navigator.geolocation) throw new Error("This phone can't share its location.");
  const pos = await new Promise((res, rej) =>
    navigator.geolocation.getCurrentPosition(res, (e) => rej(new Error(e.code === 1
      ? "Location is turned off for Daily Us. Allow it in your phone's settings, or type the place."
      : "Couldn't find your location. Try typing the place instead.")), { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 }));
  // Rounded to about 1 km before it leaves the phone: enough for the town, not the street.
  const lat = coarsen(pos.coords.latitude), lng = coarsen(pos.coords.longitude);
  return { name: (await townAt(lat, lng)) || `${lat}, ${lng}`, lat, lng };
}

// ---------- coordinates → town name ----------
// Free lookups made for apps like this; only the rounded coordinates are sent (no account, no key).
// Tried in turn, so one being down or busy doesn't leave a place showing as numbers.
const timed = (url, opts = {}) => fetch(url, { ...opts, signal: AbortSignal.timeout?.(6000) }).then((r) => (r.ok ? r.json() : null));
const join = (...parts) => parts.filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(", ") || null;
const STATES = { Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY", "District of Columbia": "DC" };
const area = (state, country, us) => (us ? STATES[state] || state : country);
const LOOKUPS = [
  async (lat, lng) => {
    const j = await timed(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`);
    return j && join(j.city || j.locality, area(j.principalSubdivision, j.countryName, j.countryCode === "US"));
  },
  async (lat, lng) => {
    // OpenStreetMap asks apps to say where requests come from: just the site's address, nothing else.
    const j = await timed(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=jsonv2&zoom=10&accept-language=en`, { referrerPolicy: "origin" });
    const a = j?.address;
    return a && join(a.city || a.town || a.village || a.hamlet || a.suburb || a.county, area(a.state, a.country, a.country_code === "us"));
  },
  async (lat, lng) => {
    const p = (await timed(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&lang=en`))?.features?.[0]?.properties;
    return p && join(p.city || p.town || p.village || p.district || p.county || p.name, area(p.state, p.country, p.countrycode === "US"));
  },
];
const CITY_KEY = "du-towns";
const towns = (() => { try { return JSON.parse(localStorage.getItem(CITY_KEY) || "{}"); } catch { return {}; } })();
const asking = new Map();

/** The town at these coordinates, from this phone's memory or looked up (null if nothing answers). */
export function townAt(lat, lng) {
  const k = `${coarsen(lat)},${coarsen(lng)}`;
  if (towns[k]) return Promise.resolve(towns[k]);
  if (!asking.has(k)) {
    asking.set(k, (async () => {
      for (const look of LOOKUPS) {
        try { const name = await look(coarsen(lat), coarsen(lng)); if (name) { towns[k] = name; try { localStorage.setItem(CITY_KEY, JSON.stringify(towns)); } catch {} return name; } } catch {}
      }
      return null;
    })().finally(() => setTimeout(() => asking.delete(k), 60000))); // don't ask again straight away if all were down
  }
  return asking.get(k);
}

/** A place saved as plain numbers (its town couldn't be found then). */
export const isCoords = (name) => /^-?\d+(\.\d+)?, ?-?\d+(\.\d+)?$/.test(String(name || "").trim());

// A place is { name, lat?, lng? }. With lat/lng it's a spot from "Use my location"; its name is then
// either the town or words typed with it (a note), and the town comes from the coordinates.
const located = (p) => p?.lat != null && p?.lng != null;
export const cachedTown = (p) => (located(p) ? towns[`${coarsen(p.lat)},${coarsen(p.lng)}`] || null : null);

/** The town to show for a located place (numbers until it's known). */
export function townText(p) {
  return cachedTown(p) || (isCoords(p.name) ? p.name : `${p.lat}, ${p.lng}`);
}

/** The words typed on a place, apart from its town. */
export function placeNote(p) {
  if (!p?.name) return "";
  if (!located(p)) return p.name;
  return isCoords(p.name) || p.name === cachedTown(p) ? "" : p.name;
}

/** One line of text for a place (slideshow, downloads). */
export function placeName(p) {
  if (!p?.name) return "";
  if (!located(p)) return p.name;
  return [`📍 ${townText(p)}`, placeNote(p)].filter(Boolean).join(" · ");
}

/** Places on screen still showing numbers get their town filled in when it arrives. */
export function watchTowns() {
  const fill = () => document.querySelectorAll("[data-geo]").forEach((el) => {
    const name = el.querySelector(".pl-name");
    if (!name || !isCoords(name.textContent)) return;
    const [lat, lng] = el.dataset.geo.split(",").map(Number);
    townAt(lat, lng).then((town) => {
      if (!town || !el.isConnected) return;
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
