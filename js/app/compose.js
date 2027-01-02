// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Sharing today's photo: the sheet you see after picking one, and posting it.
import { patchHTML, setHTML } from "./patch.js";
import { questionFor } from "../features/daily.js";
import { moodsReady } from "./checkin.js";
import { openEditor } from "../features/editor.js";
import { lockIfDue } from "../features/lock.js";
import { $overlay, $toast, api, imageUrls, state } from "./state.js";
import { todaysQuestion } from "./weather.js";
import { closeReminders, entries, esc, fmtDay, friendlyError, streak, toast, today } from "./helpers.js";
import { blurSwitch, setBlur } from "./blur.js";
import { puzzleSwitch, setPuzzle } from "./puzzles.js";
import { openDay } from "./day.js";
import { stopExport } from "./download.js";
import { hydrateImages, openTakeChoice, preparePhoto } from "./media.js";
import { metaBox, clearLocation, locate, metaTarget, refreshMetaBox } from "./mood-place.js";
import { closeClipSheet, musicPicker, withMusic } from "./music.js";
import { hydrateDrawings } from "./notes.js";
import { forgetDaySave } from "./save-photos.js";
import { render } from "./views.js";
import { commentsOpen } from "./reactions.js";
import { viewer } from "./viewer.js";
import { voiceButton, recordFor, refreshComposeVoice } from "./voice.js";
import { icon } from "../features/look.js";
import { html } from "../features/html.js";
import { addRow, allExtras, keepRows, resplitExtras, setExtrasRows, setScreen } from "./store.js";
import { logged } from "./errors.js";

// ---------- overlays ----------

/**
 * Opens a sheet. With { inPlace: true }, a sheet that's already open changes only what's different
 * (no slide-up again, pictures not reloaded): for games, where every tap shows the next step.
 */
/** The parts of the open sheet under its top bar. */
const sheetBody = () => [...($overlay.querySelector(".sheet")?.children || [])].filter((el) => !el.classList.contains("sheet-head"));
/** A new step in a sheet that's already open: its content fades across (the sheet itself stays put). */
function stepIn() {
  for (const el of sheetBody()) { el.classList.remove("step-in"); void el.offsetWidth; el.classList.add("step-in"); } // restart the fade
}

export function openOverlay(content, { inPlace = false } = {}) {
  const markup = html`<div class="sheet-backdrop" data-action="close-overlay"></div><div class="sheet">${content}</div>`;
  const wasOpen = $overlay.classList.contains("open") && !!$overlay.querySelector(".sheet");
  const drawn = () => sheetBody().map((el) => el.outerHTML.replace(/ step-in/g, "")).join("");
  if (inPlace && wasOpen) {
    const title = (el) => el?.querySelector(".sheet-head b")?.textContent || "";
    const before = title($overlay), was = drawn();
    patchHTML($overlay, markup);
    if (title($overlay) !== before) $overlay.querySelectorAll(".sheet, .sheet-scroll").forEach((el) => { el.scrollTop = 0; }); // another game: from the top
    if (drawn() !== was) stepIn();
  } else {
    setHTML($overlay, markup);
    $overlay.classList.toggle("stepping", wasOpen); // from one sheet to the next: no slide up again
    if (wasOpen) stepIn();
  }
  $overlay.classList.add("open");
  document.body.classList.add("no-scroll");
  hydrateImages($overlay);
  hydrateDrawings($overlay);
}

export function closeOverlay() {
  closeClipSheet();
  if (!viewer) commentsOpen.clear(); // hidden comments on a love note or drawing blur again
  setScreen({ openDayKey: null });
  $overlay.classList.remove("open");
  $overlay.innerHTML = "";
  document.body.classList.remove("no-scroll");
  stopExport(); // closing the download screen stops the download
  forgetDaySave();
  lockIfDue();
}

export let draft = null; // { original, blob, url, edit }
/** "Back" while composing a photo for another day: return to that day. */
export function composeBack() {
  const d = draft?.day;
  if (draft) URL.revokeObjectURL(draft.url);
  draft = null;
  if (d) openDay(d); else closeOverlay();
}

/** A photo just picked or taken: the sheet opens at once with it, while it's made ready (turned upright, at most
 *  2560 px) behind it (v362: it used to sit on nothing for a second or two first). Share and Decorate wait for the
 *  ready copy, so the picked file itself is never sent. One that can't be read closes the sheet and says so. */
export function openComposePicked(file, day = null) {
  const ready = preparePhoto(file);
  openCompose(file, day, null, ready);
  const d = draft;
  ready.then((blob) => {
    if (draft !== d) return;
    URL.revokeObjectURL(d.url);
    d.original = d.blob = blob; d.url = URL.createObjectURL(blob); d.ready = null;
    const img = document.getElementById("compose-preview");
    if (img) img.src = d.url;
  }, (e) => {
    if (draft !== d) return;
    URL.revokeObjectURL(d.url); draft = null;
    if (document.getElementById("compose-preview")) closeOverlay();
    toast(friendlyError(e));
  });
}
/** Waits for a just-picked photo to be ready; false if it couldn't be read or the draft changed meanwhile. */
async function draftReady() {
  const d = draft;
  if (!d?.ready) return !!d;
  toast("Getting your photo ready…", 60000);
  try { await d.ready; } catch { return false; } // its own note is already showing (openComposePicked)
  $toast.classList.remove("show");
  return draft === d;
}

/** keep: a draft that didn't send, opened again just as it was (with its caption). */
export function openCompose(blob, day = null, keep = null, ready = null) {
  if (draft && draft !== keep) URL.revokeObjectURL(draft.url);
  if (day === today()) day = null;
  draft = keep || { original: blob, blob, url: URL.createObjectURL(blob), edit: null, mood: null, place: null, day, music: null, blur: false, puzzle: false,
    question: day ? null : todaysQuestion(), ready }; // the question shown while posting is the one saved with the photo (v346)
  openOverlay(html`
    <div class="sheet-head">
      <button class="link" data-action="${day ? "compose-back" : "close-overlay"}">Cancel</button>
      <b>${day ? html`Photo for ${esc(fmtDay(day))}` : "Today's photo"}</b>
      <button class="link strong" data-action="post">Share</button>
    </div>
    <img class="preview" id="compose-preview" src="${draft.url}" alt="Preview">
    <div class="compose-tools">
      <button class="btn decorate-btn" data-action="decorate">${icon("sparkles", "✨")} Decorate</button>
      ${voiceButton(draft.audio, html`data-action="record-voice"`)}
    </div>
    ${metaBox(draft, { mood: !moodsReady() })}
    <textarea id="caption" rows="2" maxlength="500" placeholder="Add a caption (optional)${day ? "" : html`
      · ${esc(draft.question || todaysQuestion())}`}">${esc(draft.caption || "")}</textarea>
    ${musicPicker(draft.music, "draft")}
    ${blurSwitch(draft.blur, "draft")}
    ${puzzleSwitch(draft.puzzle, "draft")}`);
}

export function decoratePhrases() {
  const d = new Date();
  const n = streak();
  return [
    d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }),
    "Good morning ☀️", "Good night 🌙", "Miss you 💕", "Love you ❤️", "Thinking of you",
    "Wish you were here", "Date night 🍷", "Coffee first ☕", "Us 💑", "Hi cutie 😘",
    ...(n > 1 ? [`${n} day streak 🔥`] : []),
  ];
}

let readying = false; // a second tap on Share or Decorate while the photo gets ready does nothing
export async function decorate() {
  if (!draft || readying) return;
  readying = true;
  try { if (!(await draftReady())) return; } finally { readying = false; }
  const result = await openEditor(draft.original, { edit: draft.edit, phrases: decoratePhrases() });
  if (!result || !draft) return;
  URL.revokeObjectURL(draft.url);
  draft.blob = result.blob;
  draft.edit = result.edit;
  draft.url = URL.createObjectURL(result.blob);
  const img = document.getElementById("compose-preview");
  if (img) img.src = draft.url;
}

// ---------- posting today's photo ----------

export async function post() {
  if (!draft || state.posting || readying) return;
  readying = true;
  try { if (!(await draftReady())) return; } finally { readying = false; }
  const caption = document.getElementById("caption")?.value.trim() || "";
  const blob = draft.blob;
  const day = draft.day || today();
  const sending = draft;
  let failed = false;
  setScreen({ posting: true });
  closeOverlay();
  render();
  toast("Sharing…", 60000);
  try {
    const previous = entries(day).mine;
    const keep = draft.edit && draft.blob !== draft.original;
    const photo = await api.uploadPhoto({ day, caption, blob, previous, audio: draft.audio, keepPrevious: true,
      mood: moodsReady() ? undefined : draft.mood, place: draft.place, question: day === today() ? draft.question || todaysQuestion() : questionFor(day),
      original: keep ? draft.original : null, edit: setPuzzle(setBlur(withMusic(keep ? draft.edit : null, draft.music), draft.blur), draft.puzzle) });
    imageUrls.set(photo.path, URL.createObjectURL(blob));
    keepRows("photos", (p) => !(p.user_id === photo.user_id && p.day === photo.day));
    addRow("photos", photo, { first: true });
    resplitExtras(); // event photos picked for this day were waiting for it
    if (day === today()) closeReminders();
    if (previous) {
      setExtrasRows((await api.listExtras().catch(logged("compose: list extras"))) || allExtras());
      toast("Shared 💗 Your earlier photo moved to your extras.", 3500);
    } else toast("Shared 💗");
  } catch (e) {
    failed = true;
    toast(`Couldn't share: ${friendlyError(e)}. Your photo is still here, tap Share to try again.`, 6000);
  } finally {
    setScreen({ posting: false });
    draft = null;
    render();
    // a send that failed keeps the photo, its decorations and the caption, ready to try again
    if (failed) openCompose(sending.blob, sending.day, Object.assign(sending, { caption }));
    else if (day !== today()) openDay(day);
  }
}

// ---------- taps (data-action) ----------
export const actions = {
  "post": () => { post(); },
  "decorate": () => { decorate(); },
  "record-voice": () => {
    if (draft) recordFor(draft, refreshComposeVoice);
  },
  "compose-back": () => { composeBack(); },
  "take-choice": (el) => { openTakeChoice(el.dataset.day); },
  "set-mood": (el) => {
    const t = metaTarget();
    if (t) { t.mood = t.mood === el.dataset.v ? null : el.dataset.v; refreshMetaBox(); }
  },
  "clear-place": () => { clearLocation(); },
  "locate": (el) => { locate(el); },
};
