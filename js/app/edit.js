// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Editing a photo you already shared.
import { openEditor } from "../features/editor.js";
import { openRecorder } from "../features/recorder.js";
import { $toast, api, imageUrls, state } from "./state.js";
import { esc, friendlyError, toast } from "./helpers.js";
import { blurOn, blurSwitch, setBlur } from "./blur.js";
import { puzzleOn, puzzleSwitch, setPuzzle } from "./puzzles.js";
import { closeOverlay, decoratePhrases, openOverlay } from "./compose.js";
import { openDay } from "./day.js";
import { metaBox } from "./mood-place.js";
import { moodsReady } from "./checkin.js";
import { decoOf, musicPicker, photoMusicOf, withMusic } from "./music.js";
import { closeViewer } from "./viewer.js";
import { render } from "./views.js";
import { voiceButton } from "./voice.js";
import { icon } from "../features/look.js";
import { html } from "../features/html.js";
import { findExtra, putExtra, putRow, setScreen } from "./store.js";
import { logged } from "./errors.js";

// ---------- editing a photo you already shared ----------

export let editing = null; // { item, kind, original, blob, edit, url, audio (undefined = unchanged), existingAudio, returnTo }

export async function openEditItem(item) {
  closeViewer();
  const returnTo = state.openDayKey;
  toast("Opening…", 15000);
  try {
    const current = await api.loadImage(item.path);
    const original = item.original_path ? await api.loadImage(item.original_path).catch(logged("edit: load original")) : null;
    let existingAudio = null;
    if (item.audio_path) existingAudio = { blob: await api.loadImage(item.audio_path), type: "", ext: "", seconds: 0 };
    editing = {
      item, kind: item.kind || (state.photos.some((p) => p.id === item.id) ? "main" : "extra"),
      original: original || current, edit: original ? decoOf(item.edit) : null, music: photoMusicOf(item),
      blob: null, url: URL.createObjectURL(current), audio: undefined, existingAudio, returnTo,
      mood: item.mood || null, place: item.place || null, blur: blurOn(item), puzzle: puzzleOn(item),
    };
    $toast.classList.remove("show");
    renderEditItem();
  } catch (e) {
    toast(`Couldn't open that photo: ${friendlyError(e)}`, 5000);
  }
}

export function renderEditItem() {
  const e = editing;
  if (!e) return;
  const audio = e.audio !== undefined ? e.audio : e.existingAudio;
  const caption = document.getElementById("edit-caption")?.value ?? e.pendingCaption ?? e.item.caption ?? "";
  openOverlay(html`
    <div class="sheet-head">
      <button class="link" data-action="edit-cancel">Cancel</button>
      <b>Edit photo</b>
      <button class="link strong" data-action="edit-save">Save</button>
    </div>
    <img class="preview" src="${e.url}" alt="Preview">
    <div class="compose-tools">
      <button class="btn decorate-btn" data-action="edit-decorate">${icon("sparkles", "✨")} ${e.edit || e.blob ? "Change decorations" : "Decorate"}</button>
      ${voiceButton(audio, html`data-action="edit-voice"`)}
    </div>
    ${metaBox(e, { mood: e.kind === "main" && !moodsReady() })}
    ${e.kind === "main" ? html`<textarea id="edit-caption" rows="2" maxlength="500" placeholder="Add a caption (optional)">${esc(caption)}</textarea>` : ""}
    ${e.item.video_path ? "" : musicPicker(e.music, "edit")}
    ${blurSwitch(e.blur, "edit")}
    ${e.item.video_path ? "" : puzzleSwitch(e.puzzle, "edit")}
  `);
  setScreen({ openDayKey: e.returnTo });
}

export async function editDecorate() {
  const e = editing;
  if (!e) return;
  const result = await openEditor(e.original, { edit: e.edit, phrases: decoratePhrases() });
  if (!result || editing !== e) return;
  URL.revokeObjectURL(e.url);
  e.blob = result.blob;
  e.edit = result.edit.layers.length || result.edit.frame !== "none" ? result.edit : null;
  e.url = URL.createObjectURL(result.blob);
  renderEditItem();
}

export async function editVoice() {
  const e = editing;
  if (!e) return;
  const current = e.audio !== undefined ? e.audio : e.existingAudio;
  const r = await openRecorder(current);
  if (r === null || editing !== e) return;
  e.audio = r === "remove" ? null : r;
  renderEditItem();
}

export function cancelEdit() {
  const e = editing;
  editing = null;
  if (e) URL.revokeObjectURL(e.url);
  closeOverlay();
  if (e?.returnTo) openDay(e.returnTo);
}

export async function saveEdit() {
  const e = editing;
  if (!e || state.posting) return;
  const changes = {};
  if (e.kind === "main") {
    const caption = document.getElementById("edit-caption")?.value.trim() ?? "";
    if (caption !== (e.item.caption || "")) changes.caption = caption;
  }
  const musicChanged = (e.music || null) !== photoMusicOf(e.item);
  if (e.blob) { changes.blob = e.blob; changes.edit = withMusic(e.edit, e.music); changes.keepOriginal = true; }
  else if (musicChanged) changes.edit = withMusic(decoOf(e.item.edit), e.music);
  if (changes.edit !== undefined) changes.edit = setBlur(changes.edit, e.blur);
  else if (e.blur !== blurOn(e.item)) changes.edit = setBlur(e.item.edit, e.blur);
  if (changes.edit !== undefined) changes.edit = setPuzzle(changes.edit, e.puzzle);
  else if (e.puzzle !== puzzleOn(e.item)) changes.edit = setPuzzle(e.item.edit, e.puzzle);
  if (e.audio !== undefined) changes.audio = e.audio;
  if (e.kind === "main" && (e.mood || null) !== (e.item.mood || null)) changes.mood = e.mood;
  if (JSON.stringify(e.place || null) !== JSON.stringify(e.item.place || null)) changes.place = e.place;
  editing = null;
  closeOverlay();
  if (!Object.keys(changes).length) { if (e.returnTo) openDay(e.returnTo); return; }
  setScreen({ posting: true });
  render();
  toast("Saving…", 60000);
  try {
    const updated = await api.updateItem(e.kind, e.item, changes);
    if (e.blob) imageUrls.set(updated.path, e.url);
    if (e.kind === "main") putRow("photos", updated);
    else putExtra(updated); // an event photo stays in its event
    toast("Saved 💗");
  } catch (err) {
    toast(`Couldn't save: ${friendlyError(err)}. Your changes are still here, tap Save to try again.`, 6000);
    if (changes.caption !== undefined) e.pendingCaption = changes.caption;
    editing = e; // keep the changes, ready to try again
  } finally {
    setScreen({ posting: false });
    render();
    if (editing === e) renderEditItem();
    else if (e.returnTo) openDay(e.returnTo);
  }
}

// ---------- taps (data-action) ----------
export const actions = {
  "edit-item": (el) => {
    const found = el.dataset.kind === "main" ? state.photos.find((x) => x.id === el.dataset.id) : findExtra(el.dataset.id);
    if (found) openEditItem({ ...found, kind: el.dataset.kind });
  },
  "edit-decorate": () => { editDecorate(); },
  "edit-voice": () => { editVoice(); },
  "edit-save": () => { saveEdit(); },
  "edit-cancel": () => { cancelEdit(); },
};
