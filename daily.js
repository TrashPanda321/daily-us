// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us — question of the day, "on this day", milestones, moods, themes.

// ---------- question of the day ----------
export const QUESTIONS = [
  "Show me your view right now 👀", "Something that made you smile today 😊", "What you're eating today 🍽️",
  "Something that reminded you of me 💭", "Your outfit of the day 👕", "The best thing you saw today ✨",
  "Where you're sitting right now 🪑", "Something you're grateful for 🙏", "Your favorite thing in this room 🏠",
  "Something the color of my eyes 💙", "A selfie with your best face 🤪", "Something that sounds like us 🎵",
  "What the sky looks like 🌤️", "Something you'd buy me 🎁", "Your current mood as a photo 🎭",
  "The first thing you see when you look left ⬅️", "Something cozy 🧸", "Your hands doing something 🙌",
  "Something old that means a lot 🕰️", "Where you wish we were right now 🏝️", "Your drink of choice today ☕",
  "Something tiny 🔍", "Something that made you laugh 😂", "Your favorite corner of your day 🌅",
  "Something you made 🎨", "A shadow 🌗", "Something soft ☁️", "Something that smells good 🌸",
  "What's on your screen right now 📱", "A reflection 🪞", "Something you want to show me in person 💕",
  "Your shoes today 👟", "Something green 🌿", "Something that feels like home 🏡", "A sign or a word you saw 🪧",
  "Something you're looking forward to 📆", "Your view from bed 🛏️", "Something sweet 🍬", "Something that's ours 💑",
  "Your best photo of today, no filter 📸",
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
  for (const [label, delta] of [["A year ago", { years: -1 }], ["6 months ago", { months: -6 }], ["A month ago", { months: -1 }], ["A week ago", { days: -7 }]]) {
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
  const list = [
    { id: "first", icon: "🌱", title: "First day together", got: together >= 1 },
    { id: "s3", icon: "🔥", title: "3-day streak", got: best >= 3 },
    { id: "s7", icon: "🔥", title: "One-week streak", got: best >= 7 },
    { id: "s14", icon: "⚡", title: "Two-week streak", got: best >= 14 },
    { id: "s30", icon: "🏅", title: "30-day streak", got: best >= 30 },
    { id: "s100", icon: "💯", title: "100-day streak", got: best >= 100 },
    { id: "s365", icon: "👑", title: "A whole year of streak", got: best >= 365 },
    { id: "d10", icon: "📅", title: "10 days together", got: together >= 10 },
    { id: "d50", icon: "🗓️", title: "50 days together", got: together >= 50 },
    { id: "d100", icon: "💞", title: "100 days together", got: together >= 100 },
    { id: "p100", icon: "📸", title: "100 photos", got: photos >= 100 },
    { id: "p500", icon: "🖼️", title: "500 photos", got: photos >= 500 },
    { id: "p1000", icon: "🏆", title: "1,000 photos", got: photos >= 1000 },
    { id: "voice", icon: "🎙️", title: "First voice note", got: voice >= 1 },
    { id: "trip", icon: "✈️", title: "First trip", got: trips >= 1 },
    { id: "react", icon: "😍", title: "10 reactions", got: reactions >= 10 },
  ];
  return list;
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
  { id: "snowy", label: "Snowy ❄️", swatch: "#7fb8e6", fall: ["❄"] },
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
export function applyTheme(id = currentTheme()) {
  document.documentElement.dataset.theme = id;
  const meta = document.querySelector('meta[name="theme-color"]');
  const t = THEMES.find((x) => x.id === id) || THEMES[0];
  if (meta) meta.content = t.bar || t.swatch;
  // falling snow, hearts, leaves… for the themes that have them
  document.getElementById("snow")?.remove();
  if (t.fall && t.id === id) {
    const snow = document.createElement("div");
    snow.id = "snow"; snow.className = `fall-${t.id}${t.up ? " up" : ""}`; snow.setAttribute("aria-hidden", "true");
    const n = t.fall.length > 1 ? 18 : 28; // emoji are busier than snowflakes, so fewer of them
    snow.innerHTML = Array.from({ length: n }, (_, i) =>
      `<i style="left:${(i * 37) % 100}%;animation-delay:${-(i * 1.7) % 12}s;animation-duration:${9 + (i % 5) * 2}s;font-size:${(t.fall.length > 1 ? 12 : 10) + (i % 4) * 4}px">${t.fall[i % t.fall.length]}</i>`).join("");
    document.body.appendChild(snow);
  }
}
