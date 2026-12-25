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

const FRESH_MS = 10 * 60 * 1000;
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
  } catch {
    // location off or NOAA busy: the card keeps the last weather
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
    ${old ? html`<div class="wx-age">${w.placeAt ? "There as of" : "Updated"} ${old}</div>` : ""}
    <div class="wx-more">Hourly &amp; 7-day ${icon("chev", "›")}</div>
    ${ping && old ? pingBtn() : ""}
  </div>`;
}

// A new saying each day (the same on both phones and the widget): picked by the date.
const SAME_SKY = [
  "Same weather, same sky", "Same sky, miles apart", "Under the same clouds today", "Matching weather, matching hearts",
  "The sky is on our side today", "Same forecast, same feelings", "Same sky, thinking of you", "Twin weather today",
];
const BOTH_RAIN = [
  "Rain for both of you today. Cuddle weather", "Rainy day for two. Blanket weather", "Rain on both roofs. Movie and cuddle day",
  "Same rain, same umbrella", "Rainy skies for both. Hoodie weather", "Rain for you both. Hot cocoa weather",
  "Raindrops for two today", "Rain all around. Stay in and cuddle",
];
// n: your partner's name; d: how many degrees
const RAIN_THEM = [
  (n) => `Rain's headed ${n}'s way. Maybe send a cozy note`, (n) => `${n} has rain today. Send something sweet`,
  (n) => `Rainy day for ${n}. A love note would help`, (n) => `${n}'s getting rain. Be their sunshine`,
  (n) => `Gray skies for ${n} today. Send a smile`, (n) => `Rain for ${n}. Maybe a photo to brighten it`,
];
const RAIN_YOU = [
  (n) => `Rain's on your side today, ${n} has it drier`, (n) => `You've got the rain today. ${n} stays dry`,
  (n) => `Rainy for you, drier for ${n}`, (n) => `Rain on your side. ${n} can send the sunshine`,
  (n) => `You get the rain, ${n} gets the sun`, (n) => `Umbrella day for you. ${n}'s staying dry`,
];
const WARMER = [
  (n, d) => `It's ${d}° warmer where ${n} is`, (n, d) => `${n}'s ${d}° warmer today`, (n, d) => `${d}° warmer at ${n}'s`,
  (n, d) => `${n} has it ${d}° warmer. Lucky`, (n, d) => `Warmer by ${d}° where ${n} is`, (n, d) => `${n} wins on warmth today: ${d}° warmer`,
];
const COOLER = [
  (n, d) => `It's ${d}° cooler where ${n} is`, (n, d) => `${n}'s ${d}° cooler today`, (n, d) => `${d}° cooler at ${n}'s`,
  (n, d) => `${n} has it ${d}° cooler. Send a warm hug`, (n, d) => `Cooler by ${d}° where ${n} is`, (n, d) => `${n} could use warming up: ${d}° cooler`,
];
const ofDay = (list) => list[[...today()].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 100003, 7) % list.length];

/** What the weather line says, as plain words and the emoji at its end (the widget draws it too). */
export function weatherWords(a, b) {
  const n = partnerName();
  if (!a || !b) return { text: "Today's weather", emoji: "⛅", lead: true };
  const wetA = Number(a.rain) >= 50, wetB = Number(b.rain) >= 50;
  const d = Math.round(Number(b.temp) - Number(a.temp));
  if (wetA && wetB) return { text: ofDay(BOTH_RAIN), emoji: "🌧️" };
  if (wetB) return { text: ofDay(RAIN_THEM)(n), emoji: "☔" };
  if (wetA) return { text: ofDay(RAIN_YOU)(n), emoji: "☀️" };
  if (Math.abs(d) >= 3) return { text: ofDay(d > 0 ? WARMER : COOLER)(n, Math.abs(d)), emoji: d > 0 ? "☀️" : "🌡️" };
  if (Number.isFinite(d)) return { text: ofDay(SAME_SKY), emoji: "⛅" };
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
  if (!links && !them) { const spot = lastSpot(); links = spot && await forecastLinks(spot.lat, spot.lng).catch(() => null); }
  const f = links && await forecastFor(links.fc, links.hr).catch(() => null);
  if (forecastShowing !== whose || !document.querySelector("#overlay.open")) return; // closed or switched while it loaded
  const note = them && !links ? `${partnerName()}'s forecast shows once their app has updated and they open it.` : "Couldn't get the forecast right now.";
  openOverlay(forecastHTML(who, { tz: links?.tz || w?.tz, town: w?.town }, f, note), { inPlace: true });
}
