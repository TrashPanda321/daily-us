// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Weather on Today: each phone shares its own (town and forecast, never the exact spot), and
// shows both. Comes from NOAA's National Weather Service (features/weather.js).
import { skyEmoji, weatherAt } from "../features/weather.js";
import { lastSpot, rememberSpot } from "../features/places.js";
import { icon } from "../features/look.js";
import { api, state } from "./state.js";
import { openOverlay } from "./compose.js";
import { esc, friendlyError, partner, partnerName, toast } from "./helpers.js";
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
  const time = localTime(w.tz), old = age(w.placeAt || w.at);
  const rain = Number(w.rain) || 0;
  return html`<div class="wx">
    <div class="wx-who"><b>${esc(who)}</b>${time ? html`<span>${esc(time)}</span>` : ""}</div>
    <div class="wx-now"><span class="wx-ic">${skyEmoji(String(w.sky || ""), w.day !== false)}</span><b>${deg(w.temp)}°</b></div>
    <div class="wx-sky">${esc(w.sky || "")}</div>
    <div class="wx-meta">H ${deg(w.hi)}° · L ${deg(w.lo)}°${rain >= 10 ? ` · ☔ ${deg(rain)}%` : ""}</div>
    ${w.town ? html`<div class="wx-town">${icon("pin", "📍")} ${esc(w.town)}</div>` : ""}
    ${old ? html`<div class="wx-age">${w.placeAt ? "There as of" : "Updated"} ${old}</div>` : ""}
    ${ping && old ? pingBtn() : ""}
  </div>`;
}

function lineText(a, b) {
  const n = esc(partnerName());
  if (!a || !b) return "🌤️ Today's weather";
  const wetA = Number(a.rain) >= 50, wetB = Number(b.rain) >= 50;
  const d = Math.round(Number(b.temp) - Number(a.temp));
  if (wetA && wetB) return "Rain for both of you today. Cuddle weather 🌧️💕";
  if (wetB) return html`Rain's headed ${n}'s way. Maybe send a cozy note ☔`;
  if (wetA) return html`Rain's on your side today, ${n} has it drier ☀️`;
  if (Math.abs(d) >= 3) return html`It's ${Math.abs(d)}° ${d > 0 ? "warmer" : "cooler"} where ${n} is ${d > 0 ? "☀️" : "🧥"}`;
  if (Number.isFinite(d)) return "Same weather, same sky 💕";
  return "🌤️ Today's weather";
}

/** The line comparing your weather, above the photos. Tap it for the full weather. */
export function weatherLine() {
  if (!state.weatherEnabled || !partner()) return "";
  const text = lineText(state.weather?.[state.userId], partnerWeather());
  return html`<button class="wx-line" data-action="open-weather">${text}<span class="chev">${icon("chev", "›")}</span></button>`;
}

/** Both of your weather, from NOAA. */
export function openWeather() {
  const mine = state.weather?.[state.userId];
  const theirs = partnerWeather();
  openOverlay(html`
    <div class="sheet-head"><span></span><b>Weather</b><button class="link" data-action="close-overlay">Done</button></div>
    <section class="card weather" aria-label="Weather">
      <div class="wx-pair">${side("You", mine)}${partner() ? side(partnerName(), theirs, true) : ""}</div>
      <p class="wx-src">Weather from NOAA's National Weather Service</p>
    </section>`);
}
