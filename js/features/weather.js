// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — weather and town names from NOAA's National Weather Service (api.weather.gov):
// the US government's own forecasts, free, no account or key. Covers the United States.
// Only coordinates rounded to about 1 km are ever sent.
import { coarsen } from "./privacy.js";
import { saveLocal } from "./storage.js";

const NWS = "https://api.weather.gov";

async function nws(url, tries = 2) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { Accept: "application/geo+json" }, signal: AbortSignal.timeout?.(8000) });
      if (r.ok) return (await r.json()).properties;
      if (r.status === 404) return null; // outside the US
    } catch {} // no signal or a timeout: try again
  }
  return null;
}

// Where a spot's forecast lives and what NOAA calls the place. Stays the same, so it's kept on the phone.
const POINTS_KEY = "du-nws-points";
const points = (() => { try { return JSON.parse(localStorage.getItem(POINTS_KEY) || "{}"); } catch { return {}; } })();
const asking = new Map();

/** NOAA's info for a spot: { town, forecast, hourly, tz } (null outside the US or if it can't be reached). */
export function pointAt(lat, lng) {
  const k = `${coarsen(lat)},${coarsen(lng)}`;
  if (points[k]) return Promise.resolve(points[k]);
  if (!asking.has(k)) {
    asking.set(k, nws(`${NWS}/points/${coarsen(lat)},${coarsen(lng)}`).then((p) => {
      const where = p?.relativeLocation?.properties;
      if (!p?.forecastHourly) return null;
      const info = { town: where?.city
        ? [where.city, where.state].filter(Boolean).joinHtml(", ")
        : null, forecast: p.forecast, hourly: p.forecastHourly, tz: p.timeZone };
      points[k] = info;
      saveLocal(POINTS_KEY, JSON.stringify(points));
      return info;
    }).finally(() => setTimeout(() => asking.delete(k), 60000)));
  }
  return asking.get(k);
}

const tidy = (s = "") => s.replace(/ And /g, " & ").replace(/Thunderstorms?/g, "T-storms");

/**
 * The weather at a spot right now, for sharing: { town, temp, sky, day, hi, lo, rain, tz, at }.
 * hi/lo are for the rest of today; rain is the highest chance in the next 12 hours.
 */
export async function weatherAt(lat, lng) {
  const pt = await pointAt(lat, lng);
  if (!pt) return null;
  const [hourly, daily] = await Promise.all([nws(pt.hourly), nws(pt.forecast)]);
  const hours = hourly?.periods;
  if (!hours?.length) return null;
  const now = hours[0];
  const day = now.startTime.slice(0, 10); // NOAA writes times in the place's own time zone
  const temps = hours.filter((h) => h.startTime.slice(0, 10) === day).map((h) => h.temperature);
  const periods = daily?.periods || [];
  const dayPart = periods.find((p) => p.isDaytime && p.startTime.slice(0, 10) === day);
  const night = periods.find((p) => !p.isDaytime);
  if (dayPart) temps.push(dayPart.temperature);
  const hi = Math.max(...temps);
  const lo = Math.min(...temps, night ? night.temperature : Infinity);
  const rain = Math.max(0, ...hours.slice(0, 12).map((h) => h.probabilityOfPrecipitation?.value || 0));
  return { town: pt.town, temp: now.temperature, sky: tidy(now.shortForecast), day: !!now.isDaytime, hi, lo, rain, tz: pt.tz, at: new Date().toISOString() };
}

/** An emoji for NOAA's short forecast words. */
export function skyEmoji(sky = "", day = true) {
  const s = sky.toLowerCase();
  if (/t-storm|thunder/.test(s)) return "⛈️";
  if (/snow|sleet|ice|flurr|freez/.test(s)) return "🌨️";
  if (/drizzle|slight chance|chance/.test(s) && /rain|shower/.test(s)) return "🌦️";
  if (/rain|shower/.test(s)) return "🌧️";
  if (/fog|haze|smoke|mist/.test(s)) return "🌫️";
  if (/wind|breez|blustery/.test(s)) return "💨";
  if (/partly|mostly sunny|mostly clear/.test(s)) return day ? "⛅" : "☁️";
  if (/cloud|overcast/.test(s)) return "☁️";
  if (/sunny|clear|fair/.test(s)) return day ? "☀️" : "🌙";
  return "🌡️";
}
