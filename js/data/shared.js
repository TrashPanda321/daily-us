// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// What both backends share: spotting a dropped connection, the date key, and the photo cache.

export const PHOTO_CACHE = "daily-us-photos";

// ---------- dropped connections ----------
// Safari says "Load failed", Chrome "Failed to fetch", Firefox "NetworkError…".
export const isNetworkError = (e) =>
  /load failed|failed to fetch|networkerror|network connection was lost|internet connection appears to be offline/i.test(e?.message || String(e || ""));
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- quiet failures ----------
// A step that may fail without stopping anything (tidying up files) goes to the problem log.
// The app hands in the logger (app/errors.js), so the data layer doesn't depend on the app.
let quietLog = null;
export const setQuietLog = (fn) => { quietLog = fn; };
export const logQuietly = (place) => (err) => quietLog?.(err, place);


// Photo files never change (a retake gets a new path), so cache them forever by path.
export const memBlobs = new Map(); // fallback when the Cache API isn't available

/** Forget every photo, video and voice note kept on this phone (used when signing out). */
export async function clearLocalMedia() {
  memBlobs.clear();
  try { await caches.delete(PHOTO_CACHE); } catch {} // no photo cache on this phone
}

// What a stored file is, from its name: voice notes and clips must not come back labelled as pictures,
// or iPhone won't play them (files kept before version 109 were all saved as image/jpeg).
const MEDIA_TYPES = {
  m4a: "audio/mp4",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  ogg: "audio/ogg",
  mp3: "audio/mpeg",
  aac: "audio/aac",
  wav: "audio/wav"
};
export function typeFor(path) {
  const ext = (path.split(".").pop() || "").toLowerCase();
  if (/-voice-/.test(path)) return { mp4: "audio/mp4", webm: "audio/webm" }[ext] || MEDIA_TYPES[ext] || "audio/mp4";
  return MEDIA_TYPES[ext] || "image/jpeg";
}
export const typed = (path, blob) => (blob && blob.type !== typeFor(path) && (!blob.type || blob.type === "image/jpeg")
  ? new Blob([blob], { type: typeFor(path) })
  : blob);
export const keepResponse = (path, blob) => new Response(blob, { headers: { "Content-Type": blob.type || typeFor(path) } });

export async function cachedBlob(path, fetchBlob) {
  if (memBlobs.has(path)) return memBlobs.get(path);
  const key = new Request(`/__photo__/${path}`);
  let cache = null;
  try {
    cache = await caches.open(PHOTO_CACHE);
    const hit = await cache.match(key);
    if (hit) { const b = typed(path, await hit.blob()); memBlobs.set(path, b); return b; }
  } catch { /* Cache API unavailable (e.g. private mode) */ }
  const blob = typed(path, await fetchBlob());
  memBlobs.set(path, blob);
  if (cache) {
    try { await cache.put(key, keepResponse(path, blob)); } catch {} // no room on the phone: it's fetched again next time
  }
  return blob;
}

/** The phone's copy of a file, if it has one (without keeping anything new). */
export async function peekBlob(path) {
  if (memBlobs.has(path)) return memBlobs.get(path);
  try {
    const hit = await (await caches.open(PHOTO_CACHE)).match(new Request(`/__photo__/${path}`));
    if (hit) return typed(path, await hit.blob());
  } catch {} // no photo cache on this phone
  return null;
}

export async function forgetBlob(path) {
  memBlobs.delete(path);
  try { (await caches.open(PHOTO_CACHE)).delete(new Request(`/__photo__/${path}`)); } catch {} // not kept here anyway
}

export function dayKey(date = new Date()) {
  const y = date.getFullYear(), m = String(date.getMonth() + 1).padStart(2, "0"), d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
