// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — question of the day, "on this day", milestones, moods, themes.
import { html } from "./html.js";
import { hasArt } from "./look.js";

// ---------- question of the day ----------
export const QUESTIONS = [
  "Show me your view right now 👀", "Something that made you smile today 😊", "What you're eating today 🍽️",
  "Something that reminded you of me 💭", "Your outfit of the day 👕", "The best thing you saw today ✨",
  "Where you're sitting right now 🪑", "Something you'd love to share with me 🥰", "Your favorite thing in this room 🏠",
  "Something the color of my eyes 💙", "A selfie with your best face 🤪", "Something you'd want to do together 💞",
  "What the sky looks like 🌤️", "Something you'd buy me 🎁", "Your current mood as a photo 🎭",
  "The first thing you see when you look left ⬅️", "Something cozy 🧸", "Your hands doing something 🙌",
  "A spot you'd take me on a date 🌹", "Where you wish we were right now 🏝️", "Your drink of choice today ☕",
  "Something tiny 🔍", "Something that made you laugh 😂", "Your favorite moment of today 🌅",
  "Something you made 🎨", "A shadow 🌗", "Something soft ☁️", "Something that smells good 🌸",
  "Something you'd cook for me 🍝", "A reflection 🪞", "Something you want to show me in person 💕",
  "Your shoes today 👟", "Something green 🌿", "Something that feels like home 🏡", "A sign or a word you saw 🪧",
  "Something red, like my heart for you ❤️", "Your view from bed 🛏️", "Something sweet 🍬", "Something that's ours 💑",
  "A selfie blowing me a kiss 😘",
  "Your best smile, just for me 😁", "Something heart-shaped 💗", "A selfie with your sleepy face 😴",
  "Your favorite snack right now 🍿", "Something that would make me laugh 🤭", "What you're wearing to bed tonight 🌙",
  "Your hair today 💇", "Something that looks like a face 🙃", "A place we've been together 📍",
  "The last thing you bought 🛍️", "Your feet up, relaxing 🦶", "A cute animal you spotted 🐶",
  "Something that's your favorite color 🎨", "Where you'd take me tonight 🌃", "Something you're wearing that I gave you 🎀",
  "Your workspace today 💻", "Something that made today better 🌈", "The prettiest thing you saw today 🌼",
  "Something you'd put in our home 🛋️", "A selfie with something you love 🤳",
];

function dayNumber(day) {
  const [y, m, d] = day.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 864e5);
}

/** Same question for both of you on the same day. */
export function questionFor(day) {
  const n = dayNumber(day);
  return QUESTIONS[((n * 7) % QUESTIONS.length + QUESTIONS.length) % QUESTIONS.length];
}

// ---------- on this day ----------
function shift(day, { months = 0, years = 0, days = 0 }) {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(y + years, m - 1 + months, d + days);
  if (months || years) { if (dt.getDate() !== d) return null; } // e.g. no Feb 30
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

/** Past days with photos, e.g. a week / month / year ago today. */
export function onThisDay(today, hasPhotos) {
  const out = [];
  for (const [label, delta] of [
    ["A year ago", { years: -1 }],
    ["6 months ago", { months: -6 }],
    ["A month ago", { months: -1 }],
    ["A week ago", { days: -7 }]
  ]) {
    const day = shift(today, delta);
    if (day && hasPhotos(day)) out.push({ label, day });
  }
  return out;
}

// ---------- countdowns ----------
export function daysUntil(day, today) {
  return dayNumber(day) - dayNumber(today);
}

// ---------- milestones ----------
export function milestones({ streak, best, together, photos, voice, trips, reactions }) {
  const counts = { best, together, photos, voice, trips, reactions };
  // what each kind counts, for the badge's page
  const how = { best: "Most days in a row you've both posted", together: "Days you've both posted", photos: "Photos and extras between you",
    voice: "Voice notes on your photos", trips: "Trips saved in Places", reactions: "Reactions and comments" };
  const m = (id, icon, title, kind, goal) => ({ id, icon, title, kind, have: counts[kind], goal, got: counts[kind] >= goal, how: how[kind] });
  return [
    m("first", "🌱", "First day together", "together", 1),
    m("s3", "🔥", "3-day streak", "best", 3),
    m("s7", "🔥", "One-week streak", "best", 7),
    m("s14", "⚡", "Two-week streak", "best", 14),
    m("s30", "🏅", "30-day streak", "best", 30),
    m("s100", "💯", "100-day streak", "best", 100),
    m("s365", "👑", "A whole year of streak", "best", 365),
    m("d10", "📅", "10 days together", "together", 10),
    m("d50", "🗓️", "50 days together", "together", 50),
    m("d100", "💞", "100 days together", "together", 100),
    m("p100", "📸", "100 photos", "photos", 100),
    m("p500", "🖼️", "500 photos", "photos", 500),
    m("p1000", "🏆", "1,000 photos", "photos", 1000),
    m("voice", "🎙️", "First voice note", "voice", 1),
    m("trip", "✈️", "First trip", "trips", 1),
    m("react", "😍", "10 reactions", "reactions", 10),
  ];
}

export function bestStreak(bothDays) {
  const sorted = [...bothDays].map(dayNumber).sort((a, b) => a - b);
  let best = 0, run = 0, prev = null;
  for (const n of sorted) { run = prev !== null && n === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = n; }
  return best;
}

// ---------- moods ----------
export const MOODS = ["😊", "🥰", "😂", "🤩", "😌", "😴", "🥲", "😤", "🤒", "🥳", "😎", "🤯"];

// ---------- themes ----------
export const THEMES = [
  { id: "rose", label: "Rose", swatch: "#f4577e" },
  { id: "lavender", label: "Lavender", swatch: "#8b6cf6" },
  { id: "ocean", label: "Ocean", swatch: "#2f8fd8" },
  { id: "sage", label: "Sage", swatch: "#4f9d69" },
  { id: "sunset", label: "Sunset", swatch: "#f2763b" },
  { id: "midnight", label: "Midnight", swatch: "#1f2340" },
  { id: "snowy", label: "Snowy", swatch: "#7fb8e6", icon: "❄️", fall: ["❄"] },
  // holidays: each has a little something drifting down the screen (or up, for hearts and fireworks)
  { id: "christmas", label: "Christmas", holiday: true, swatch: "#c8283c", icon: "🎄", fall: ["❄", "❄", "🎁", "⭐"] },
  { id: "hanukkah", label: "Hanukkah", holiday: true, swatch: "#2f62c8", icon: "🕎", fall: ["✨", "⭐", "✨"] },
  { id: "newyear", label: "New Year", holiday: true, swatch: "#d4a72c", bar: "#14121f", icon: "🎆", fall: ["✨", "🎉", "🥂", "✨"], up: true },
  { id: "valentine", label: "Valentine", holiday: true, swatch: "#e0245e", icon: "💘", fall: ["❤️", "💕", "💖", "🌹"], up: true },
  { id: "stpatrick", label: "St. Patrick", holiday: true, swatch: "#2e9e4f", icon: "☘️", fall: ["☘️", "🍀", "🪙"] },
  { id: "easter", label: "Easter", holiday: true, swatch: "#b48be0", icon: "🐣", fall: ["🌷", "🥚", "🌸", "🐰"] },
  { id: "july4", label: "July 4th", holiday: true, swatch: "#2b4fa8", icon: "🎆", fall: ["⭐", "🎆", "✨"], up: true },
  { id: "halloween", label: "Halloween", holiday: true, swatch: "#f07b1a", bar: "#16110d", icon: "🎃", fall: ["🦇", "🍂", "🎃", "👻"] },
  { id: "thanksgiving", label: "Thanksgiving", holiday: true, swatch: "#b5652a", icon: "🦃", fall: ["🍁", "🍂", "🍁"] },
];
export const THEME_KEY = "daily-us-theme";
export function currentTheme() { return localStorage.getItem(THEME_KEY) || "rose"; }

// ---------- switching to holiday themes by themselves ----------
// Off unless turned on in Settings. Each holiday can be left out, and picking a theme yourself
// during a holiday keeps yours until that holiday is over.
const AUTO_KEY = "daily-us-holiday-auto";      // "on" or missing
const SKIP_KEY = "daily-us-holiday-skip";      // holidays left out, e.g. ["hanukkah"]
const PAUSE_KEY = "daily-us-holiday-paused";   // "christmas-2026": picked your own this time
export const holidayAutoOn = () => localStorage.getItem(AUTO_KEY) === "on";
export function setHolidayAuto(on) {
  if (on) localStorage.setItem(AUTO_KEY, "on"); else localStorage.removeItem(AUTO_KEY);
  localStorage.removeItem(PAUSE_KEY);
}
export function skippedHolidays() { try { return JSON.parse(localStorage.getItem(SKIP_KEY)) || []; } catch { return []; } }
export function toggleHolidaySkip(id) {
  const skip = new Set(skippedHolidays());
  skip.has(id) ? skip.delete(id) : skip.add(id);
  localStorage.setItem(SKIP_KEY, JSON.stringify([...skip]));
}

const atDay = (y, m, d) => new Date(y, m - 1, d);
const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
function easter(y) { // Anonymous Gregorian method
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return atDay(y, month, day);
}
function thanksgiving(y) { const nov1 = atDay(y, 11, 1); return atDay(y, 11, 1 + ((4 - nov1.getDay() + 7) % 7) + 21); }
function hanukkah(y) { // starts the evening before 25 Kislev, which falls in late Nov or Dec
  try {
    const f = new Intl.DateTimeFormat("en-u-ca-hebrew", { month: "long", day: "numeric" });
    for (let d = atDay(y, 11, 20); d <= atDay(y, 12, 31); d = addDays(d, 1)) {
      const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
      if (p.month === "Kislev" && p.day === "25") return addDays(d, -1);
    }
  } catch {} // no Hebrew calendar on this phone
  return null;
}
/** Holiday windows for a year: [id, first day, last day]. Earlier entries win when two overlap. */
function holidayWindows(y) {
  const h = hanukkah(y), e = easter(y), t = thanksgiving(y);
  return [
    ["newyear", atDay(y - 1, 12, 27), atDay(y, 1, 2)],
    ["newyear", atDay(y, 12, 27), atDay(y + 1, 1, 2)],
    ...(h ? [["hanukkah", h, addDays(h, 8)]] : []),
    ["christmas", atDay(y, 12, 1), atDay(y, 12, 26)],
    ["valentine", atDay(y, 2, 7), atDay(y, 2, 14)],
    ["stpatrick", atDay(y, 3, 10), atDay(y, 3, 17)],
    ["easter", addDays(e, -7), addDays(e, 1)],
    ["july4", atDay(y, 7, 1), atDay(y, 7, 5)],
    ["halloween", atDay(y, 10, 24), atDay(y, 10, 31)],
    ["thanksgiving", addDays(t, -6), addDays(t, 1)],
  ];
}
/** The holiday on a date (or null), leaving out the ones in `skip`. Returns { id, start, end }. */
export function holidayOn(date = new Date(), skip = skippedHolidays()) {
  const day = atDay(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const hit = holidayWindows(day.getFullYear()).find(([id, a, b]) => !skip.includes(id) && day >= a && day <= b);
  return hit ? { id: hit[0], start: hit[1], end: hit[2] } : null;
}
/** Every holiday's next dates, for the list in Settings. */
export function upcomingHolidays(from = new Date()) {
  const today = atDay(from.getFullYear(), from.getMonth() + 1, from.getDate());
  const seen = new Map();
  for (const y of [today.getFullYear(), today.getFullYear() + 1]) {
    for (const [id, a, b] of holidayWindows(y)) if (b >= today && !seen.has(id)) seen.set(id, { id, start: a, end: b });
  }
  return HOLIDAY_ORDER.map((id) => seen.get(id)).filter(Boolean);
}
const HOLIDAY_ORDER = ["newyear", "valentine", "stpatrick", "easter", "july4", "halloween", "thanksgiving", "hanukkah", "christmas"];
const pauseTag = (h) => `${h.id}-${h.end.getFullYear()}-${h.end.getMonth()}`;
/** The holiday being shown right now, if the switch is on and you haven't picked your own this time. */
export function activeHoliday() {
  if (!holidayAutoOn()) return null;
  const h = holidayOn();
  return h && localStorage.getItem(PAUSE_KEY) !== pauseTag(h) ? h : null;
}
/** You picked a theme yourself: keep it for the rest of this holiday. */
export function pauseHoliday() { const h = holidayAutoOn() && holidayOn(); if (h) localStorage.setItem(PAUSE_KEY, pauseTag(h)); }
export const shownTheme = () => activeHoliday()?.id || currentTheme();

export function applyTheme(id = shownTheme()) {
  document.documentElement.dataset.theme = id;
  const meta = document.querySelector('meta[name="theme-color"]');
  const t = THEMES.find((x) => x.id === id) || THEMES[0];
  if (meta) meta.content = t.bar || t.swatch;
  // falling snow, hearts, leaves… for the themes that have them
  document.getElementById("snow")?.remove();
  if (t.fall && t.id === id) {
    const snow = document.createElement("div");
    snow.id = "snow"; snow.className = `fall-${t.id}${t.up ? " up" : ""}`; snow.setAttribute("aria-hidden", "true");
    if (!t.fall.every(hasArt)) snow.dataset.plain = ""; // painted only when every one of them has a picture, never half and half
    const n = t.fall.length > 1 ? 18 : 28; // emoji are busier than snowflakes, so fewer of them
    snow.innerHTML = Array.from({ length: n }, (_, i) =>
      html`<i style="left:${(i * 37) % 100}%;animation-delay:${-(i * 1.7) % 12}s;animation-duration:${
        9 + (i % 5) * 2}s;font-size:${(t.fall.length > 1 ? 12 : 10) + (i % 4) * 4}px">${t.fall[i % t.fall.length]}</i>`).joinHtml("");
    document.body.appendChild(snow);
  }
}
