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
  let name = `${lat}, ${lng}`;
  try {
    // Free lookup made for apps like this; only the rounded coordinates are sent (no account, no key).
    const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`);
    if (r.ok) {
      const j = await r.json();
      const city = j.city || j.locality || j.principalSubdivision;
      const area = j.countryCode === "US" ? j.principalSubdivisionCode?.replace("US-", "") || j.principalSubdivision : j.countryName;
      if (city) name = [city, area].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(", ");
    }
  } catch {}
  return { name, lat, lng };
}

export function mapsLink(place) {
  if (place?.lat != null) return `https://maps.google.com/?q=${place.lat},${place.lng}`;
  return `https://maps.google.com/?q=${encodeURIComponent(place?.name || "")}`;
}
