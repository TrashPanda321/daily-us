// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Keeping small things on this phone. Storage can be full or switched off (private browsing);
// everything kept here is a nice-to-have, so a failed save is skipped, never an error.

/** Saves a string; false if the phone wouldn't keep it. */
export function saveLocal(key, value, store = localStorage) {
  try { store.setItem(key, value); return true; } catch { return false; }
}

/** Removes a saved value. */
export function dropLocal(key, store = localStorage) {
  try { store.removeItem(key); } catch { /* nothing to remove */ }
}

/** Reads a saved JSON value, or the fallback if it's missing or unreadable. */
export function readJSON(key, fallback = null, store = localStorage) {
  try { const v = JSON.parse(store.getItem(key)); return v ?? fallback; } catch { return fallback; }
}
