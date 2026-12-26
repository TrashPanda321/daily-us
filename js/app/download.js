// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// "Download all our photos": saving everything as zip files.
import { PART_BYTES, Zip, cleanName, fmtBytes } from "../features/export.js";
import { api, state } from "./state.js";
import { me, partnerName } from "./helpers.js";
import { openOverlay } from "./compose.js";
import { dayItems } from "./slideshow.js";
import { icon } from "../features/look.js";
import { placeName } from "../features/places.js";
import { html } from "../features/html.js";
import { setHTML } from "./patch.js";

export let exportJob = null; // the "Download all our photos" in progress, if any
export function stopExport() { exportJob = null; }
/** Starts saving files as zips: all our photos, or (with a name) another list, like the backup. */
export function startExport(files = exportEntries(), name = "daily-us") {
  exportJob = {
    files,
    name,
    i: 0,
    saved: 0,
    failed: 0,
    part: 1,
    zip: new Zip(),
    lines: [],
    from: null,
    to: null,
    ready: null,
    carry: null,
    carryBlob: null
  };
  runExport();
}
// ---------- download all our photos ----------
/** A file's own extension, or d when it has none. */
const ext = (p, d) => (p.match(/\.([a-z0-9]{2,4})$/i)?.[1] || d).toLowerCase();
export function exportEntries() {
  const days = [...new Set([...state.photos, ...state.extras].map((x) => x.day))].sort();
  const files = [];
  for (const day of days) {
    const n = {};
    for (const it of dayItems(day)) {
      const who = cleanName(it.user_id === state.userId ? (me()?.display_name || "You") : partnerName());
      const k = (n[who] = (n[who] || 0) + 1);
      const when = new Date(it.created_at || `${day}T12:00:00`);
      const caption = [it.mood, it.caption, placeName(it.place)].filter(Boolean).joinHtml("  ");
      const line = caption ? `${day}  ${who} ${k}${it.kind === "main" ? " (main photo)" : it.video_path ? " (clip)" : ""}: ${caption}` : null;
      const base = { day, when, line };
      if (it.video_path) files.push({ ...base, path: it.video_path, name: `${day}/${who} ${k} clip.${ext(it.video_path, "mp4")}` });
      else if (it.path) files.push({ ...base, path: it.path, name: `${day}/${who} ${k}${it.kind === "main" ? " (main)" : ""}.jpg` });
      if (it.audio_path) files.push({ ...base, line: null, path: it.audio_path, name: `${day}/${who} ${k} voice note.${ext(it.audio_path, "m4a")}` });
    }
  }
  // photos from events that weren't saved to their day: a folder of their own per event
  for (const e of state.eventPhotos.filter((x) => !x.on_home && x.path)) {
    const c = state.countdowns.find((x) => x.id === e.countdown_id), who = cleanName(e.user_id === state.userId ? (me()?.display_name || "You") : partnerName());
    const folder = `events/${e.day} ${cleanName(c?.title || "event")}`;
    const base = { day: e.day, when: new Date(e.created_at || `${e.day}T12:00:00`), line: null };
    files.push({ ...base, path: e.path, name: `${folder}/${who} ${e.id.slice(0, 6)}.jpg` });
    if (e.video_path) files.push({ ...base, path: e.video_path, name: `${folder}/${who} ${e.id.slice(0, 6)} clip.${ext(e.video_path, "mp4")}` });
  }
  return files;
}

export function exportCard() {
  const total = state.photos.length + state.extras.length;
  if (!total) return "";
  return html`<div class="card notif"><h2>${icon("download", "⬇︎")} Download all our photos</h2>
    <p class="muted small">Saves every photo, clip and voice note from both of you as .zip files, with
      a folder for each day and a list of your captions. Big collections come in parts of up to ${fmtBytes(PART_BYTES)}.</p>
    <button class="btn" data-action="export-start">${icon("download", "⬇︎")} Download all our photos</button>
  </div>`;
}

export function exportSheet() {
  const j = exportJob;
  if (!j) return;
  const done = j.i >= j.files.length && !j.carry && !j.ready;
  const body = j.ready
    ? html`<p><b>${j.ready.label}</b> is ready</p>
       <p class="muted small">${j.ready.count} files · ${fmtBytes(j.ready.size)}${j.ready.part > 1 || j.i < j.files.length || j.carry
         ? ` · part ${j.ready.part}`
         : ""}</p>
       <button class="btn primary wide" data-action="export-save">${icon("download", "💾")} Save it</button>
       <p class="muted small">${/iphone|ipad|ipod/i.test(navigator.userAgent)
         ? html`Choose <b>Save to Files</b>. `
         : ""}${j.i < j.files.length || j.carry
         ? "The next part gets ready once this one is saved."
         : ""}</p>`
    : done
      ? html`<p><b>All done 💗</b></p><p class="muted small">${j.saved} file${j.saved === 1 ? "" : "s"}
        saved${j.part > 2 ? ` in ${j.part - 1} parts` : ""}.${j.failed
        ? ` ${j.failed} couldn't be downloaded. Try again later to get them.`
        : ""}</p>`
      : html`<p>${j.name === "daily-us" ? "Getting your photos ready…" : "Getting the backup ready…"}</p>
         <div class="exp-bar"><span style="width:${Math.round(100 * j.i / Math.max(1, j.files.length))}%"></span></div>
         <p class="muted small" id="exp-count">${j.i} of ${j.files.length}</p>`;
  const inner = html`<div class="sheet-head"><button class="link"
      data-action="export-cancel">${done ? "Close" : "Cancel"}</button><b>Download</b><span></span></div>
    <div class="sheet-scroll exp-body">${body}</div>`;
  const open = document.getElementById("export-sheet");
  if (open) setHTML(open, inner); // update in place, no slide-in again
  else openOverlay(html`<div id="export-sheet">${inner}</div>`);
}
export function exportProgress() {
  const j = exportJob, bar = document.querySelector("#export-sheet .exp-bar span"), c = document.getElementById("exp-count");
  if (!j || !bar) return;
  bar.style.width = `${Math.round(100 * j.i / Math.max(1, j.files.length))}%`;
  c.textContent = `${j.i} of ${j.files.length}`;
}

export function finishPart() {
  const j = exportJob;
  const lines = [...new Set(j.lines)];
  if (!j.lines.length && j.name !== "daily-us") return readyPart(j); // a backup has no captions list
  const notes = `Daily Us 💗\n${j.from === j.to ? j.from : `${j.from} to ${j.to}`}\n\n${lines.length ? lines.joinHtml("\n") : "No captions in these days."}\n`;
  return j.zip.add("captions.txt", new Blob([notes], { type: "text/plain" }), new Date()).then(() => readyPart(j, 1));
}
function readyPart(j, extra = 0) {
  const short = (d) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  const label = j.from === j.to ? short(j.from) : `${short(j.from)} – ${short(j.to)}`;
  j.ready = { blob: j.zip.toBlob(), size: j.zip.size, count: j.zip.count - extra, part: j.part,
    label, name: `${j.name}-${j.from}${j.from === j.to ? "" : `-to-${j.to}`}.zip` };
  j.part += 1;
  j.zip = new Zip(); j.lines = []; j.from = j.to = null;
}

export async function runExport() {
  const j = exportJob;
  exportSheet();
  while (exportJob === j && (j.carry || j.i < j.files.length)) {
    let item = j.carry, blob = j.carryBlob;
    if (!item) {
      item = j.files[j.i];
      try { blob = await (item.get ? item.get() : api.fetchFile(item.path)); }
      catch { j.failed += 1; j.i += 1; exportProgress(); continue; }
      if (exportJob !== j || !document.getElementById("export-sheet")) { if (exportJob === j) exportJob = null; return; }
      j.i += 1;
    }
    j.carry = j.carryBlob = null;
    if (j.zip.count && j.zip.size + blob.size > PART_BYTES) {
      j.carry = item; j.carryBlob = blob; // goes in the next part
      await finishPart(); exportSheet(); return; // wait for "Save it"
    }
    await j.zip.add(item.name, blob, item.when);
    j.saved += 1;
    if (item.line) j.lines.push(item.line);
    j.from = j.from && j.from < item.day ? j.from : item.day;
    j.to = j.to && j.to > item.day ? j.to : item.day;
    exportProgress();
  }
  if (exportJob !== j) return;
  if (j.zip.count) await finishPart();
  exportSheet();
}
