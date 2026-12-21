// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Shared app state: the data both phones see, plus the page's main elements.
import { createBackend } from "../data/backend.js";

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
export const rememberTab = () => { try { localStorage.setItem("du-tab", JSON.stringify({ tab: state.tab, at: Date.now() })); } catch {} };

export const state = {
  userId: null,
  email: "",
  members: [],
  photos: [],
  tab: lastTab(),
  authMode: "signin",
  posting: false,
  installPrompt: null,
  loadError: null,
  push: "checking", // checking | unsupported | needs-install | denied | off | on
  extras: [],
  extrasEnabled: true, // false until the extras table exists
  memView: "days",     // days | weeks | months | trips | pups
  openDayKey: null,
  adding: false,
  voiceEnabled: false, // true once supabase/done/voice.sql has been run
  editEnabled: false,  // true once supabase/done/edit.sql has been run
  mods: false,         // true once supabase/done/mods.sql has been run
  drawEnabled: false,  // true once supabase/done/drawings.sql has been run
  noteReactions: false, // true once supabase/done/note-reactions.sql has been run
  puzzleShared: false, // each other's puzzle locks: "off" once supabase/done/puzzle.sql is run (turn them off), "both" with puzzle-lock.sql
  cdSecret: false, // true once supabase/done/countdown-secrets.sql has been run: each of you can hide a surprise that opens at zero
  cycleEnabled: false, // true once supabase/done/cycle.sql has been run
  letters: [], // open-when letters
  lettersEnabled: false, // true once supabase/done/letters.sql has been run
  bucket: [], // the shared bucket list
  bucketEnabled: false, // true once supabase/done/bucket.sql has been run
  pupTags: [], // photos in the pups album ({ item_id })
  pupMoments: [], // the pups' funny moments
  pupsEnabled: false, // true once supabase/done/pups.sql has been run
  pupView: "album", // album | moments
  gameAnswers: [], // daily game answers you may see (yours, and your partner's once you've answered)
  gamesWaiting: [], // today's games your partner has answered
  gamesEnabled: false, // true once supabase/done/games.sql has been run
  knowFive: false, // "How well do you know me?" five a day, once the database takes more than one a day
  rounds: { rounds: [], events: [], answers: [], answered: [] }, // games played in rounds (supabase/done/rounds.sql)
  roundsEnabled: false,
  cycle: [], // { user_id, day }: the days her period started
  reactLooks: null, // { user_id: "pink" | "satin" | "plain" }: each of your reaction styles, once supabase/done/reacts-look.sql has been run
  cdSecrets: [], // the surprises you can see: yours, and your partner's once their day has come
  cdSurprises: [], // { countdown_id, user_id }: who has hidden one where
  marksEnabled: false, // true once supabase/done/marks.sql has been run: what you've opened and solved is kept on your account
  blurShared: false, // true once supabase/done/blur.sql has been run: either of you can blur/unblur any photo
  chatEnabled: false,  // true once supabase/done/chat.sql has been run
  dayNotesEnabled: false, // true once supabase/done/day-notes.sql has been run
  cdTime: false,       // true once supabase/done/countdown-time.sql has been run: countdowns can have a time
  dayNotes: [],        // "What we did": one shared note per day
  organize: false,     // true once supabase/done/organize.sql has been run
  messages: [],
  chatDraft: "",
  reactions: [],
  notes: [],
  countdowns: [],
  trips: [],
  covers: {},          // user_id -> "key" | "steam" (supabase/done/covers.sql)
};
export const imageUrls = new Map(); // path -> object URL

// When the app comes back on screen, main.js checks for a newer version. New drawings wait for that
// check, so they never pop up in yesterday's code just before the new version reloads the page.
let updateCheck = Promise.resolve(), reloading = false;
export const setUpdateCheck = (p) => { updateCheck = p; };
export const afterUpdateCheck = () => Promise.race([updateCheck, new Promise((r) => setTimeout(r, 4000))]);
export const markReloading = () => { reloading = true; };
export const isReloading = () => reloading;

export const APP_VERSION = 217; // keep in step with VERSION in sw.js
