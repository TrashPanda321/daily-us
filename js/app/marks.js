// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// What you've opened (the "new" hearts) and which puzzles you've solved, kept on your account
// (supabase/done/marks.sql) as well as on this phone, so a new phone or a reinstall remembers them.
// Until that's set up, or while the connection's down, this phone's copy is used; what didn't
// make it up goes the next time the app loads.
import { api, state } from "./state.js";

const takers = []; // (rows, push) => void, one per kind of mark: merge what's on the account, send up what's only here
export function onMarks(take) { takers.push(take); }
/** rows: everything on your account, or null when marks.sql hasn't been run. */
export function syncMarks(rows) {
  state.marksEnabled = !!rows;
  if (!rows) return;
  const up = [];
  for (const take of takers) take(rows, (r) => up.push(r));
  if (up.length) api.addMarks(up).catch(() => {});
}
/** Saves new marks to your account (this phone has already kept them). */
export function pushMarks(kind, ids, at = null) {
  if (!state.marksEnabled || !ids.length) return;
  api.addMarks(ids.map((item_id) => ({ kind, item_id, ...(at ? { at } : {}) }))).catch(() => {});
}
export function dropMark(kind, id) {
  if (state.marksEnabled) api.removeMark(kind, id).catch(() => {});
}
