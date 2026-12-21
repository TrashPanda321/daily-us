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
  return { town: pt.town, temp: now.temperature, sky: tidy(now.shortForecast), day: !!now.isDaytime, hi, lo, rain, tz: pt.tz,
    fc: pt.forecast, hr: pt.hourly, at: new Date().toISOString() };
}

// Only NOAA's own forecast addresses are ever fetched (the partner's come from the account).
const GRID = /^https:\/\/api\.weather\.gov\/gridpoints\/[A-Z]{3}\/\d+,\d+\/forecast(\/hourly)?$/;
const forecasts = new Map(); // address → { at, value }, for 10 minutes

/** Your own spot's forecast addresses (for the forecast sheet). */
export async function forecastLinks(lat, lng) {
  const pt = await pointAt(lat, lng);
  return pt ? { fc: pt.forecast, hr: pt.hourly, tz: pt.tz } : null;
}

/**
 * The next 24 hours and the week from a NOAA forecast: { hours: [{ t, temp, sky, day, rain }],
 * days: [{ name, hi, lo, sky, day, rain }] } (a day starting at night has only lo). Null if it can't be had.
 */
export async function forecastFor(fc, hr) {
  if (!GRID.test(fc || "") || !GRID.test(hr || "")) return null;
  const key = `${fc} ${hr}`, kept = forecasts.get(key);
  if (kept && Date.now() - kept.at < 10 * 60 * 1000) return kept.value;
  const [hourly, daily] = await Promise.all([nws(hr), nws(fc)]);
  if (!hourly?.periods?.length && !daily?.periods?.length) return null;
  const rainOf = (p) => p.probabilityOfPrecipitation?.value || 0;
  const hours = (hourly?.periods || []).slice(0, 24).map((h) => ({ t: h.startTime, temp: h.temperature, sky: tidy(h.shortForecast), day: !!h.isDaytime, rain: rainOf(h) }));
  const days = [];
  for (const p of daily?.periods || []) {
    const last = days[days.length - 1];
    if (!p.isDaytime && last && last.lo == null && last.hi != null) { last.lo = p.temperature; last.rain = Math.max(last.rain, rainOf(p)); continue; }
    days.push({ name: p.name, hi: p.isDaytime ? p.temperature : null, lo: p.isDaytime ? null : p.temperature, sky: tidy(p.shortForecast), day: !!p.isDaytime, rain: rainOf(p) });
  }
  const value = { hours, days: days.slice(0, 7) };
  forecasts.set(key, { at: Date.now(), value });
  return value;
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
  if (/partly|mostly sunny|mostly clear/.test(s)) return day ? "⛅" : "🌙☁️";
  if (/cloud|overcast/.test(s)) return "☁️";
  if (/sunny|clear|fair/.test(s)) return day ? "☀️" : "🌙";
  return "🌡️";
}
