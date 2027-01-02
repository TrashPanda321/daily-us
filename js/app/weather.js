// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Weather on Today: each phone shares its own (town and forecast, never the exact spot), and
// shows both. Comes from NOAA's National Weather Service (features/weather.js).
import { forecastFor, forecastLinks, skyEmoji, weatherAt } from "../features/weather.js";
import { lastSpot, rememberSpot } from "../features/places.js";
import { icon, weatherArt } from "../features/look.js";
import { api, state } from "./state.js";
import { openOverlay } from "./compose.js";
import { esc, friendlyError, partner, partnerName, toast, today } from "./helpers.js";
import { html } from "../features/html.js";
import { setKey, setRows, setScreen } from "./store.js";
import { SAYINGS, SEASONS, seasonOf } from "./weather-sayings.js";
import { logged, reportError } from "./errors.js";
import { readJSON, saveLocal } from "../features/storage.js";
import { phaseOf, questionFor, QUESTION_RULES } from "../features/daily.js";

const FRESH_MS = 10 * 60 * 1000;
const WEATHER_LOGGED_KEY = "daily-us-weather-logged"; // the day a failed share was last put in the Problem log
let updating = false;

/** Rows from the database → state (null rows: weather isn't set up yet). */
export function setWeather(rows) {
  if (rows === null && state.weatherEnabled) return; // a failed read keeps what's showing
  setScreen({ weatherEnabled: rows !== null });
  setRows("weather", Object.fromEntries((rows || []).filter((r) => r.weather && typeof r.weather === "object").map((r) => [r.user_id, r.weather])));
}

/** Share this phone's weather: when the app opens and when it comes back on screen. */
export async function updateMyWeather(after) {
  if (!state.weatherEnabled || api.mode === "demo" || updating || !navigator.geolocation || document.visibilityState !== "visible") return;
  const mine = state.weather?.[state.userId];
  if (mine?.at && Date.now() - Date.parse(mine.at) < FRESH_MS) return;
  updating = true;
  try {
    // Ask the phone only if it already allows it (or it's never been asked): no popup every time it opens.
    const allowed = await navigator.permissions?.query({ name: "geolocation" }).then((p) => p.state === "granted", () => false);
    let spot = lastSpot();
    if (allowed || !spot) {
      const pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: false, timeout: 15000, maximumAge: FRESH_MS }));
      spot = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      rememberSpot(spot.lat, spot.lng);
    }
    const w = await weatherAt(spot.lat, spot.lng);
    if (!w) return;
    await api.saveWeather(w);
    setKey("weather", state.userId, w);
    after?.();
  } catch (e) {
    // the card keeps the last weather, but the Problem log gets why (location refused: code 1; no signal isn't logged)
    const how = matchMedia("(display-mode: standalone)").matches || navigator.standalone ? "home-screen app" : window.DailyUsApp ? "Android app" : "browser";
    if (localStorage.getItem(WEATHER_LOGGED_KEY) !== today()) { // once a day, or every opening would fill the log
      saveLocal(WEATHER_LOGGED_KEY, today());
      reportError("promise", e, `weather: couldn't share mine · code ${e?.code ?? "?"} · ${how}`);
    }
  } finally {
    updating = false;
  }
}

const deg = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n)) : "–");

function localTime(tz) {
  try { return new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: tz }); } catch { return ""; }
}

function age(at) {
  const mins = Math.round((Date.now() - Date.parse(at)) / 60000);
  if (!Number.isFinite(mins) || mins < 60) return "";
  return mins < 60 * 24 ? `${Math.round(mins / 60)}h ago` : `${Math.round(mins / 1440)}d ago`;
}

const pingBtn = () => html`<button class="link wx-ping" data-action="ping-weather">${icon("pin", "📍")} Ping</button>`;

/** Ask the other phone for its weather: it gets a notification that opens the app. */
export async function pingWeather(button) {
  const name = partnerName();
  button.disabled = true;
  try {
    const r = await api.pingWeather();
    toast({
      sent: `Pinged ${name} 📍 Their weather shows up when they open it`,
      wait: "Already pinged, give it a few minutes",
      "no-push": `${name} hasn't turned on Daily Us notifications yet`,
      muted: `${name} has notifications from you turned off`,
    }[r] || "Couldn't ping right now", 4000);
  } catch (e) {
    toast(/ping_weather|function/i.test(e?.message || "") ? "Run the new weather SQL first" : friendlyError(e), 5000);
  } finally {
    button.disabled = false;
  }
}

/** Your partner's weather. When they last shared from the same town as yours and yours is newer, the town's weather
 * is the same, so show yours: otherwise you'd be next to each other and see two temperatures. */
export function partnerWeather() {
  const mine = state.weather?.[state.userId], theirs = partner() && state.weather?.[partner().user_id];
  if (!mine || !theirs || !mine.town || mine.town !== theirs.town) return theirs || null;
  if (!(Date.parse(mine.at) > Date.parse(theirs.at))) return theirs;
  return { ...mine, placeAt: theirs.at };
}

function side(who, w, ping = false) {
  if (!w) return html`<div class="wx"><div class="wx-who"><b>${esc(who)}</b></div><div
      class="wx-none muted">No weather yet</div>${ping ? pingBtn() : ""}</div>`;
  const whose = ping ? "them" : "me";
  const time = localTime(w.tz), old = age(w.placeAt || w.at);
  const rain = Number(w.rain) || 0;
  return html`<div class="wx wx-tap" role="button" tabindex="0" data-action="weather-forecast" data-who="${whose}">
    <div class="wx-who"><b>${esc(who)}</b>${time ? html`<span>${esc(time)}</span>` : ""}</div>
    <div class="wx-now"><span class="wx-ic">${weatherArt(skyEmoji(String(w.sky || ""), w.day !== false))}</span><b>${deg(w.temp)}°</b></div>
    <div class="wx-sky">${esc(w.sky || "")}</div>
    <div class="wx-meta">H ${deg(w.hi)}° · L ${deg(w.lo)}°${rain >= 10 ? html` · ${weatherArt("☔")} ${deg(rain)}%` : ""}</div>
    ${w.town ? html`<div class="wx-town">${icon("pin", "📍")} ${esc(w.town)}</div>` : ""}
    ${api.isDown?.() && w.at ? html`<div class="wx-age">${icon("offline", "📵")} As of ${esc(new Date(w.placeAt || w.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }))}</div>`
      : old ? html`<div class="wx-age">${w.placeAt ? "There as of" : "Updated"} ${old}</div>` : ""}
    <div class="wx-more">Hourly &amp; 7-day ${icon("chev", "›")}</div>
    ${ping && old ? pingBtn() : ""}
  </div>`;
}

// What the sky is doing on a side, by NOAA's words (the same words skyEmoji reads)
const kindOf = (w) => {
  const s = String(w?.sky || "").toLowerCase();
  return /t-storm|thunder/.test(s) ? "storm" : /snow|sleet|ice|flurr|freez/.test(s) ? "snow" : /fog|haze|mist/.test(s) ? "fog"
    : /wind|breez|blustery/.test(s) ? "wind" : /sunny|clear|fair/.test(s) && !/partly|mostly cloudy/.test(s) ? "sun" : "";
};
const EMOJI = { storm: "⛈️", snow: "🌨️", rain: "🌧️", hot: "🥵", cold: "❄️", fog: "🌫️", wind: "💨", sun: "☀️", night: "🌙", calm: "⛅" };
const fill = (line, n, d) => line.replaceAll("{n}", n).replaceAll("{d}", String(d));
/** One saying a day from a list (the same on both phones and the widget), with its season's sayings joining in. */
// a season's lines that say sun or sunshine don't go on a clear night, and its "nights" lines don't go on a sunny day
// (v360 audit: "Same summer sun on both of us" under the moon)
const fitsSky = (kind, line) => (kind === "night" ? !/\bsun/i.test(line) : kind === "sun" ? !/\bnights?\b/i.test(line) : true);
function pick(list, kind, who) {
  const season = SEASONS[seasonOf(today())];
  const all = season && who && season.kinds.includes(kind) ? [...list, ...season[who].filter((l) => fitsSky(kind, l))] : list;
  return all[[...today()].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 100003, 7) % all.length];
}

/** What the weather line says, as plain words and the emoji at its end (the widget draws it too).
 *  Together (both in the same town): your reading, and a "together" saying. Apart: what you both have, or what one side has. */
export function weatherWords(a, b) {
  const n = partnerName();
  if (!a || !b) return { text: "Today's weather", emoji: "⛅", lead: true };
  const together = !!a.town && a.town === b.town;
  if (together) b = a;
  const wet = (w) => Number(w.rain) >= 50, hot = (w) => Number(w.temp) >= 90, cold = (w) => Number(w.temp) <= 40;
  const ka = kindOf(a), kb = kindOf(b), d = Math.round(Number(b.temp) - Number(a.temp));
  const who = together ? "together" : "apart";
  const say = (kind, part = who, emoji = EMOJI[kind]) => ({ text: fill(pick(SAYINGS[kind][part], kind, part === who ? who : null), n, Math.abs(d)), emoji });
  const both = (k) => ka === k && kb === k;
  if (both("storm")) return say("storm");
  if (kb === "storm") return say("storm", "them");
  if (ka === "storm" && !wet(b)) return say("storm", "you", "⚡");
  if (both("snow")) return say("snow");
  if (kb === "snow") return say("snow", "them");
  if (ka === "snow" && !wet(b)) return say("snow", "you", "❄️");
  if ((wet(a) || ka === "storm" || ka === "snow") && (wet(b) || kb === "storm" || kb === "snow")) return say("rain");
  if (wet(b)) return say("rain", "them", "☔");
  if (wet(a)) return say("rain", "you", "☔");
  if (hot(a) && hot(b)) return say("hot");
  if (cold(a) && cold(b)) return say("cold");
  if (!together && Math.abs(d) >= 3) {
    return { text: fill(pick(SAYINGS[d > 0 ? "warmer" : "cooler"]), n, Math.abs(d)), emoji: d > 0 ? "☀️" : "🌡️" };
  }
  if (both("fog")) return say("fog");
  if (both("wind")) return say("wind");
  if (both("sun")) return a.day === false ? say("night") : say("sun");
  if (Number.isFinite(d)) return say("calm");
  return { text: "Today's weather", emoji: "⛅", lead: true };
}

function lineText(a, b) {
  const w = weatherWords(a, b);
  return w.lead ? html`${weatherArt(w.emoji)} ${esc(w.text)}` : html`${esc(w.text)} ${weatherArt(w.emoji)}`;
}

/** The line comparing your weather, above the photos. Tap it for the full weather. */
export function weatherLine() {
  if (!state.weatherEnabled || !partner()) return "";
  const text = lineText(state.weather?.[state.userId], partnerWeather());
  return html`<button class="wx-line" data-action="open-weather"><span class="wx-words">${text}</span><span class="chev">${icon("chev", "›")}</span></button>`;
}

/** Both of your weather, from NOAA. */
export function openWeather() {
  forecastShowing = null;
  const mine = state.weather?.[state.userId];
  const theirs = partnerWeather();
  openOverlay(html`
    <div class="sheet-head"><span></span><b>Weather</b><button class="link" data-action="close-overlay">Done</button></div>
    <section class="card weather" aria-label="Weather">
      <div class="wx-pair">${side("You", mine)}${partner() ? side(partnerName(), theirs, true) : ""}</div>
      <p class="wx-src">Weather from NOAA's National Weather Service</p>
    </section>`, { inPlace: true });
}

// ---------- the forecast: the next 24 hours and the week, for either of you ----------
let forecastShowing = null; // "me" / "them" while its sheet is open

const hourOf = (t, tz) => { try { return new Date(t).toLocaleTimeString([], { hour: "numeric", timeZone: tz }); } catch { return ""; } };
const rainNote = (r) => (r >= 10 ? html`<small>${weatherArt("💧")} ${deg(r)}%</small>` : html`<small></small>`);

function forecastHTML(who, w, f, note = "") {
  const head = html`<div class="sheet-head"><button class="link" data-action="open-weather">${icon("back", "‹")} Weather</button><b>${esc(who)}</b><button
      class="link" data-action="close-overlay">Done</button></div>`;
  if (!f) return html`${head}<section class="card weather"><p class="muted">${note || "Getting the forecast…"}</p></section>`;
  const tz = w?.tz;
  return html`${head}<div class="sheet-scroll">
    <section class="card weather"><h3 class="wx-h">${w?.town ? html`${icon("pin", "📍")} ${esc(w.town)} · ` : ""}Next 24 hours</h3>
      <div class="wx-hours">${f.hours.map((h, i) => html`<div class="wx-hr"><span>${i ? hourOf(h.t, tz) : "Now"}</span><span
          class="wx-i">${weatherArt(skyEmoji(h.sky, h.day))}</span><b>${deg(h.temp)}°</b>${rainNote(h.rain)}</div>`).joinHtml("")}</div>
    </section>
    <section class="card weather"><h3 class="wx-h">The week</h3>
      ${f.days.map((d) => html`<div class="wx-day"><span class="wx-dname">${esc(d.name)}</span><span class="wx-i">${weatherArt(skyEmoji(d.sky, d.day))}</span>${rainNote(d.rain)}<span
          class="wx-dtemp">${d.lo != null ? html`<span class="muted">${deg(d.lo)}°</span>` : ""}${d.hi != null ? html` <b>${deg(d.hi)}°</b>` : ""}</span></div>`).joinHtml("")}
      <p class="wx-src">Weather from NOAA's National Weather Service</p>
    </section></div>`;
}

/** Tap your weather or theirs: the next 24 hours and the week. */
export async function openForecast(whose) {
  const them = whose === "them", who = them ? partnerName() : "You";
  const w = them ? partnerWeather() : state.weather?.[state.userId];
  forecastShowing = whose;
  openOverlay(forecastHTML(who, w, null), { inPlace: true });
  let links = w?.fc && w?.hr ? w : null;
  if (!links && !them) { const spot = lastSpot(); links = spot && await forecastLinks(spot.lat, spot.lng).catch(logged("weather: forecast links")); }
  const f = links && await forecastFor(links.fc, links.hr).catch(logged("weather: forecast"));
  if (forecastShowing !== whose || !document.querySelector("#overlay.open")) return; // closed or switched while it loaded
  const note = them && !links ? `The forecast for ${partnerName()} shows once their app has updated and they open it.` : "Couldn't get the forecast right now.";
  openOverlay(forecastHTML(who, { tz: links?.tz || w?.tz, town: w?.town }, f, note), { inPlace: true });
}

// ---------- today's question, matched to the weather (v345) ----------
const QUESTION_KEY = "daily-us-question"; // { day, part, q }: once picked with both forecasts in, it stays put for that part of the day
const skyOf = (w) => {
  const k = kindOf(w), out = new Set();
  if (Number(w.rain) >= 50 || k === "storm") out.add("rain");
  if (k === "snow") out.add("snow");
  if (k === "sun" && w.day) out.add("sun");
  return out;
};
/** The weather you both have right now ("rain", "snow", "sun"); null when either side's weather isn't in. */
export function sharedSky() {
  const a = state.weather?.[state.userId], b = partnerWeather();
  if (!a || !b) return null;
  const sa = skyOf(a), sb = skyOf(b);
  return new Set([...sa].filter((x) => sb.has(x)));
}
/** Today's question right now: a weather one only when it fits both of you, a time one only at its time of day (v346).
 * It stays put for the part of the day (morning, day, evening); your posted photo keeps the one it was posted with. */
export function todaysQuestion(now = new Date()) {
  const day = today(), part = phaseOf(now.getHours()) + (now.getHours() >= 12 ? "12" : ""), kept = readJSON(QUESTION_KEY, null);
  if (kept?.day === day && kept.part === part && kept.q && kept.rules === QUESTION_RULES) return kept.q;
  const sky = sharedSky(), q = questionFor(day, sky, now);
  if (sky) saveLocal(QUESTION_KEY, { day, part, q, rules: QUESTION_RULES }); // new rules (v355 holidays) pick again
  return q;
}
