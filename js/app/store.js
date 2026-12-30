// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The shared data (what's on the account: photos, messages, reactions…) changes only through these,
// so every change can be found by searching for its name. Screen flags (which tab is open, "posting…")
// stay plain fields on state. A check (tests, "modules") fails if a file changes shared data directly.
import { state } from "./state.js";

/** Every field of state that holds data from the account. */
export const SHARED = ["photos", "extras", "members", "reactions", "notes", "countdowns", "trips", "cdSecrets", "cdSurprises", "cdReplies",
  "rounds", "bucket", "letters", "reactLooks", "cycle", "messages", "dayNotes", "covers", "coverPicks", "coversHidden", "moods", "weather", "pupTags", "pupMoments",
  "gameAnswers", "gamesWaiting", "gameSets", "recapItems", "gifts", "eventPhotos", "couple"];

const sameId = (a, b) => a.id === b.id;

/** Extra photos as they come from the account: the ones added through a countdown (its event) go to eventPhotos and stay
 *  off the rest of the app, unless saved to the day (on_home), when they're in both (supabase/done/countdown-photos.sql,
 *  event-home.sql). */
export function setExtrasRows(rows) {
  state.extras = rows.filter((e) => !e.countdown_id || (e.on_home && !waitingForDay(e)));
  state.eventPhotos = rows.filter((e) => e.countdown_id);
}
/** A picked event photo waits until its owner's daily photo for that day is up (an event that runs past midnight
 *  starts the next day: its photos from then on go to that day once its first daily picture is taken). */
export const waitingForDay = (e) => !state.photos.some((p) => p.user_id === e.user_id && p.day === e.day);
/** All the extra photos, event ones included, once each. */
export const allExtras = () => [...state.extras.filter((e) => !e.countdown_id), ...state.eventPhotos]; // event photos: their own list is the latest
/** An extra photo by id, from the home list or an event. */
export const findExtra = (id) => state.extras.find((x) => x.id === id) || state.eventPhotos.find((x) => x.id === id);
/** Puts back a changed extra: an event photo goes in its event's list (and on home again if saved there). */
export function putExtra(row) {
  if (row.countdown_id) { putRow("eventPhotos", row); resplitExtras(); } else putRow("extras", row);
}
/** Sorts the extras again after the daily photos change (a waiting event photo may be due now). */
export const resplitExtras = () => setExtrasRows(allExtras());

/** Replaces the whole value (a fresh load). */
export function setRows(name, value) { state[name] = value; }

/** Adds a row at the end (or the front with { first: true }). */
export function addRow(name, row, { first = false } = {}) {
  state[name] = first ? [row, ...state[name]] : [...state[name], row];
}

/** Puts a row in place of the one with the same id (or what `same` matches), or adds it if there's none. */
export function putRow(name, row, same = sameId) {
  const list = state[name];
  state[name] = list.some((x) => same(x, row)) ? list.map((x) => (same(x, row) ? row : x)) : [...list, row];
}

/** Keeps only the rows that pass the test; returns the ones taken out. */
export function keepRows(name, test) {
  const out = state[name].filter((x) => !test(x));
  if (out.length) state[name] = state[name].filter(test);
  return out;
}

/** Changes one field of a keyed object (state.weather, state.covers…). */
export function setKey(name, key, value) { state[name] = { ...state[name], [key]: value }; }

/** Changes fields of a row in place (screens holding the row see it too). */
export function updateRow(row, fields) { return Object.assign(row, fields); }

/** Screen and session fields: which tab is open, "posting…", who's signed in. Not account data. */
export const SCREEN = ["tab", "authMode", "posting", "adding", "installPrompt", "loadError", "push", "memView", "memYear", "openDayKey", "dayBack",
  "chatDraft", "pupView", "weatherEnabled", "marksSynced", "userId", "email", "codeNeeded"];

/** Changes screen fields, e.g. setScreen({ tab: "chat" }). A name that isn't one of them is a mistake. */
export function setScreen(fields) {
  for (const k of Object.keys(fields)) if (!SCREEN.includes(k)) throw new Error(`setScreen: "${k}" isn't a screen field`);
  Object.assign(state, fields);
}

// What every kind of account data looks like before anything has loaded, kept for signing out.
const EMPTY = structuredClone(Object.fromEntries(SHARED.map((k) => [k, state[k]])));

/** Signing out: every kind of account data goes back to empty, and the screen back to the start. */
export function clearAccount() {
  Object.assign(state, structuredClone(EMPTY));
  setScreen({ userId: null, email: null, chatDraft: "", tab: "today", loadError: null, marksSynced: false, openDayKey: null, dayBack: null, codeNeeded: false });
}
