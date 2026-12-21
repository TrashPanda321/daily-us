// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// What you've opened (the "new" hearts) and which puzzles you've solved, kept on your account
// as well as on this phone, so a new phone or a reinstall remembers them. While the connection's
// down, this phone's copy is used; what didn't make it up goes the next time the app loads.
import { api, state } from "./state.js";
import { logFailure } from "./errors.js";
import { setScreen } from "./store.js";

const takers = []; // (rows, push) => void, one per kind of mark: merge what's on the account, send up what's only here
export function onMarks(take) { takers.push(take); }
/** rows: everything on your account. New marks go up once this has run. */
export function syncMarks(rows) {
  setScreen({ marksSynced: true });
  const up = [];
  for (const take of takers) take(rows, (r) => up.push(r));
  if (up.length) api.addMarks(up).catch(logFailure("marks: send what's only here"));
}
/** Saves new marks to your account (this phone has already kept them). */
export function pushMarks(kind, ids, at = null) {
  if (!state.marksSynced || !ids.length) return;
  api.addMarks(ids.map((item_id) => ({ kind, item_id, ...(at ? { at } : {}) }))).catch(logFailure("marks: save"));
}
export function dropMark(kind, id) {
  if (state.marksSynced) api.removeMark(kind, id).catch(logFailure("marks: remove"));
}
