// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Saving a day, week or month (or one photo) to the phone's Photos.
import { periodDays } from "../features/recaps.js";
import { api, isIOS } from "./state.js";
import { esc, toast } from "./helpers.js";
import { dayItems } from "./slideshow.js";
import { icon } from "../features/look.js";
import { html } from "../features/html.js";
import { saveLocal } from "../features/storage.js";
import { replaceHTML, setHTML } from "./patch.js";

export let daySave = null; // a day's photos fetched and waiting for a tap to save them
export function forgetDaySave() { daySave = null; }
// What this phone has already put in its Photos (by file), so "Save this day" doesn't make doubles.
export const SAVED_KEY = "daily-us-saved-to-photos";
export const savedToPhotos = new Set((() => { try { return JSON.parse(localStorage.getItem(SAVED_KEY)) || []; } catch { return []; } })());
export const mediaPath = (it) => it.video_path || it.path;
/** After the list changed on another phone (prefs.js). */
export function reloadSaved() {
  savedToPhotos.clear();
  try { for (const p of JSON.parse(localStorage.getItem(SAVED_KEY)) || []) savedToPhotos.add(p); } catch {} // storage off or unreadable: nothing saved yet
}
export const isSaved = (path) => savedToPhotos.has(path);
export function forgetSaved(paths) {
  for (const p of paths) savedToPhotos.delete(p);
  saveLocal(SAVED_KEY, JSON.stringify([...savedToPhotos]));
}
export function markSaved(paths) {
  for (const p of paths) { savedToPhotos.delete(p); savedToPhotos.add(p); }
  const keep = [...savedToPhotos].slice(-3000); // kept on your account too (prefs.js), so not too many
  saveLocal(SAVED_KEY, JSON.stringify(keep));
}
export async function saveBlob(blob, name, type = "image/jpeg") {
  const file = new File([blob], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return "shared"; }
    catch (err) { return err?.name === "NotAllowedError" ? "blocked" : "cancelled"; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return "downloaded";
}

// ---------- save a day, week or month to the phone's Photos ----------
// A "set" is "day:2026-12-08", "week:<key>" or "month:<key>".
export const SAVE_BATCH = 25; // a month can be big: save it in handfuls so the phone copes
export const SET_WORD = { day: "this day", week: "this week", month: "this month" };
export const setKind = (id) => id.slice(0, id.indexOf(":"));
export const setKey = (id) => id.slice(id.indexOf(":") + 1);

export function setItems(id) {
  const kind = setKind(id), key = setKey(id);
  return kind === "day" ? dayItems(key) : periodDays(kind, key).flatMap((d) => dayItems(d)); // only what you can see
}

export function saveSetButton(id, inList = false) {
  const items = setItems(id);
  if (!items.length) return "";
  const fresh = items.filter((i) => !isSaved(mediaPath(i))).length;
  const done = items.length - fresh;
  const waiting = daySave?.id === id;
  const label = waiting ? html`${icon("phone", "📲")} Tap to save ${daySave.files.length} to Photos`
    : !fresh ? html`${icon("check", "✓")} All ${items.length > 1 ? `${items.length} ` : ""}saved to Photos`
    : fresh > SAVE_BATCH ? html`${icon("phone", "📲")} Save ${SAVE_BATCH} to Photos · ${fresh} to go`
    : done ? html`${icon("phone", "📲")} Save ${fresh} new to Photos · ${done} already saved`
    : html`${icon("phone", "📲")} Save ${SET_WORD[setKind(id)]} to Photos${items.length > 1 ? ` · ${items.length}` : ""}`;
  return html`<button class="btn ${inList ? "small in-list" : ""} save-day-btn ${!fresh && !waiting ? "all-saved" : ""}"
      data-action="${waiting ? "save-set-now" : "save-set"}"
      data-set="${esc(id)}">${label}</button>`;
}
export const saveDayButton = (day, inList = false) => saveSetButton(`day:${day}`, inList);

/** iPhone: share sheet ("Save N Items" puts them in Photos). Elsewhere: download each file. */
export async function giveFiles(files) {
  if (isIOS && navigator.canShare?.({ files })) {
    try { await navigator.share({ files }); return "shared"; }
    catch (err) { return err?.name === "NotAllowedError" ? "needs-tap" : "cancelled"; }
  }
  for (const f of files) {
    const url = URL.createObjectURL(f);
    const a = Object.assign(document.createElement("a"), { href: url, download: f.name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    await new Promise((r) => setTimeout(r, 350)); // one at a time, so the browser keeps them all
  }
  return "downloaded";
}

export async function saveSet(id, btn) {
  const all = setItems(id);
  let todo = all.filter((i) => !isSaved(mediaPath(i))); // skip what this phone already saved
  if (!todo.length) {
    if (!all.length || !confirm(`You've already saved all of these to Photos from this phone. Save them all again?${all.length > SAVE_BATCH
      ? ` They'll come ${SAVE_BATCH} at a time.`
      : ""}`)) return;
    forgetSaved(all.map(mediaPath));
    todo = all;
  }
  const items = todo.slice(0, SAVE_BATCH);
  btn.disabled = true;
  btn.textContent = `Getting ${items.length === 1 ? "it" : `${items.length} ready`}…`;
  const files = [], paths = [];
  let failed = 0;
  for (const it of items) {
    const path = mediaPath(it);
    try {
      const blob = await api.fetchFile(path);
      const ext = it.video_path ? (path.match(/\.([a-z0-9]{2,4})$/i)?.[1] || "mp4").toLowerCase() : "jpg";
      const type = it.video_path ? videoType(ext, blob) : "image/jpeg";
      const n = dayItems(it.day).findIndex((x) => x.id === it.id) + 1;
      files.push(new File([blob], `daily-us-${it.day}-${n || 1}.${ext}`, { type }));
      paths.push(path);
    } catch { failed += 1; }
  }
  btn.disabled = false;
  if (!files.length) { toast("Couldn't get those photos. Check your connection and try again."); refreshSaveButtons(); return; }
  daySave = { id, files, paths, skipped: all.length - todo.length, left: todo.length - items.length };
  const how = await giveFiles(files);
  if (how === "needs-tap") { refreshSaveButtons(); return; } // took too long for the phone: one more tap
  setSaved(how, failed);
}

export function setSaved(how, failed = 0) {
  const { files, paths, skipped, left } = daySave || { files: [], paths: [], skipped: 0, left: 0 };
  const n = files.length;
  if (how !== "cancelled") markSaved(paths);
  daySave = null;
  refreshSaveButtons();
  if (how === "cancelled") return;
  const more = left > 0 ? ` Tap again for the next ${Math.min(SAVE_BATCH, left)} (${left} to go).` : "";
  if (how === "downloaded") toast(`Saved ${n} 💗 They're in your Downloads and Gallery.${more}`, 4500);
  else if (more) toast(`Saved ${n} 💗${more}`, 4500);
  else if (skipped) toast(`Saved ${n} new 💗 Skipped ${skipped} you'd already saved.`, 4000);
  if (failed) toast(`${failed} couldn't be downloaded. Try again later.`, 4000);
}

/** Every save button on screen: the day page, the recap page, and the ones in Memories. */
export function refreshSaveButtons() {
  document.querySelectorAll(".save-day-btn[data-set]").forEach((btn) => {
    replaceHTML(btn, saveSetButton(btn.dataset.set, btn.classList.contains("in-list")));
  });
}

export const videoType = (ext, blob) => blob?.type?.startsWith("video/") ? blob.type
  : ext === "mov" ? "video/quicktime" : ext === "webm" ? "video/webm" : "video/mp4";

export async function savePhoto(path, day, btn) {
  if (isSaved(path) && !confirm("You already saved this to Photos from this phone. Save it again?")) return;
  const ext = (path.match(/\.([a-z0-9]{2,4})$/i)?.[1] || "jpg").toLowerCase();
  const blob = await api.loadImage(path);
  const how = await saveBlob(blob, `daily-us-${day}.${ext}`, ext === "jpg" || ext === "jpeg" ? "image/jpeg" : videoType(ext, blob));
  if (how === "blocked") { toast("It's ready. Tap Save again 💗", 3500); return; }
  if (how === "cancelled") return;
  markSaved([path]);
  if (btn?.isConnected) { if (btn.classList.contains("va")) setHTML(btn, html`<b
      class="va-ic">${icon("check", "✓")}</b><span class="va-tx">Saved</span>`); else setHTML(btn, html`${icon("check", "✓")} Saved to Photos`); }
  refreshSaveButtons();
}

// ---------- taps (data-action) ----------
export const actions = {
  "save-set": (el) => { saveSet(el.dataset.set, el); },
  "save-set-now": async (el) => {
    if (daySave?.id !== el.dataset.set) { saveSet(el.dataset.set, el); return; }
    const how = await giveFiles(daySave.files);
    if (how !== "needs-tap") setSaved(how);
  },
  "save-photo": (el) => { savePhoto(el.dataset.path, el.dataset.day, el); },
};
