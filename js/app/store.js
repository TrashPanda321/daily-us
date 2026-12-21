// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The shared data (what's on the account: photos, messages, reactions…) changes only through these,
// so every change can be found by searching for its name. Screen flags (which tab is open, "posting…")
// stay plain fields on state. A check (tests, "modules") fails if a file changes shared data directly.
import { state } from "./state.js";

/** Every field of state that holds data from the account. */
export const SHARED = ["photos", "extras", "members", "reactions", "notes", "countdowns", "trips", "cdSecrets", "cdSurprises",
  "rounds", "bucket", "letters", "reactLooks", "cycle", "messages", "dayNotes", "covers", "weather", "pupTags", "pupMoments",
  "gameAnswers", "gamesWaiting", "recapItems"];

const sameId = (a, b) => a.id === b.id;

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
