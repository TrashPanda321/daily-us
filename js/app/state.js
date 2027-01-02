// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Shared app state: the data both phones see, plus the page's main elements.
import { createBackend } from "../data/backend.js";
import { saveLocal } from "../features/storage.js";

export const api = createBackend();
export const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const $app = document.getElementById("app");
export const $overlay = document.getElementById("overlay");
export const $toast = document.getElementById("toast");

// If the phone closed the app in the background, open it again on the same screen (for a little while).
function lastTab() {
  try {
    const { tab, at } = JSON.parse(localStorage.getItem("du-tab") || "{}");
    return ["memories", "chat", "settings"].includes(tab) && Date.now() - at < 10 * 60 * 1000 ? tab : "today";
  } catch { return "today"; }
}
export const rememberTab = () => { saveLocal("du-tab", JSON.stringify({ tab: state.tab, at: Date.now() })); };

export const state = {
  userId: null,
  email: "",
  members: [],
  photos: [],
  tab: lastTab(),
  authMode: "signin",
  codeNeeded: false, // signed in with the password; two-step sign-in still wants its code
  posting: false,
  installPrompt: null,
  loadError: null,
  push: "checking", // checking | unsupported | needs-install | denied | off | on | app-none (Android app without notifications set up) | app-web (sideloaded iPhone app: the web app has them)
  extras: [],
  eventPhotos: [], // photos added through a countdown: with their event (Memories → Events), and on the day only if saved there
  memView: "days",     // days | weeks | months | trips | pups | events
  memYear: null,       // Months: an earlier year opened (its months listed under it)
  openDayKey: null,
  adding: false,
  letters: [], // open-when letters
  gifts: [], // hidden gifts (the Christmas unveiling): yours, and your partner's once its day has come
  bucket: [], // the shared bucket list
  pupTags: [], // photos in the pups album ({ item_id })
  pupMoments: [], // the pups' funny moments
  pupView: "album", // album | moments
  gameAnswers: [], // daily game answers you may see (yours, and your partner's once you've answered)
  gamesWaiting: [], // games whose current questions your partner has answered and you haven't
  gameSets: {}, // per daily game, its latest set of questions: { day, theirs } (how many your partner has answered); see gameDay()
  rounds: { rounds: [], events: [], answers: [], answered: [] }, // games played in rounds (supabase/done/rounds.sql)
  cycle: [], // { user_id, day }: the days her period started
  reactLooks: null, // { user_id: "pink" | "satin" | "plain" }: each of your reaction styles
  cdSecrets: [], // the surprises you can see: yours, and your partner's once their day has come
  cdSurprises: [], // { countdown_id, user_id }: who has hidden one where
  cdReplies: null, // answers to surprises; null until the database has them (countdown-replies.sql): no answer box till then
  marksSynced: false, // what you've opened and solved has been matched up with your account this time the app opened
  dayNotes: [],        // "What we did": one shared note per day
  messages: [],
  chatDraft: "",
  reactions: [],
  notes: [],
  countdowns: [],
  trips: [],
  covers: {},          // user_id -> "key" | "steam" (supabase/done/covers.sql)
  coverPicks: null,    // user_id -> the covers they picked (covers-pick.sql); null until it's loaded
  coversHidden: null,  // user_id -> the covers they'd rather not see on the other's photos; null until loaded (checkin-covers-question.sql)
  couple: null,        // what the two of you share as one setting { explicit, changed_by, changed_at }; null until loaded (explicit.sql)
  moods: null,         // the daily mood check-ins { user_id, day, mood }; null until loaded (checkin-covers-question.sql)
};
export const imageUrls = new Map(); // path -> object URL

// When the app comes back on screen, main.js checks for a newer version. New drawings wait for that
// check, so they never pop up in yesterday's code just before the new version reloads the page.
let updateCheck = Promise.resolve(), reloading = false;
export const setUpdateCheck = (p) => { updateCheck = p; };
export const afterUpdateCheck = () => Promise.race([updateCheck, new Promise((r) => setTimeout(r, 4000))]);
export const markReloading = () => { reloading = true; };
export const isReloading = () => reloading;

export const APP_VERSION = 361; // keep in step with VERSION in sw.js
