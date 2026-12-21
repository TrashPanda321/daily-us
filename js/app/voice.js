// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Voice notes on photos: recording and playing them.
import { canRecord, fmt as fmtTime, openRecorder } from "../features/recorder.js";
import { api, imageUrls } from "./state.js";
import { friendlyError, toast } from "./helpers.js";
import { draft } from "./compose.js";
import { icon } from "../features/look.js";
import { html } from "../features/html.js";
import { replaceHTML, setHTML } from "./patch.js";

// ---------- voice notes ----------

export const voiceAvailable = () => canRecord();

export function voiceButton(audio, attrs) {
  if (!voiceAvailable()) return "";
  return html`<button class="btn voice-btn ${audio ? "has" : ""}" ${attrs}>${audio
    ? (audio.seconds
    ? html`${icon("mic", "🎙️")} ${fmtTime(audio.seconds)} ${icon("check", "✓")}`
    : html`${icon("mic", "🎙️")} Voice note ${icon("check", "✓")}`)
    : html`${icon("mic", "🎙️")} Voice note`}</button>`;
}

export async function recordFor(target, rerender) {
  const r = await openRecorder(target.audio || null);
  if (r === null) return;
  target.audio = r === "remove" ? null : r;
  rerender();
}

export function refreshComposeVoice() {
  const b = document.querySelector('[data-action="record-voice"]');
  if (b) replaceHTML(b, voiceButton(draft?.audio, html`data-action="record-voice"`));
}

/** A voice note button's inside: the icon on top and a short word under it (or side by side on a wide button). */
export const voiceLabel = (state = "play") => state === "playing"
  ? html`<b class="va-ic">${icon("pause", "⏸")} ${icon("mic", "🎙️")}</b><span class="va-tx">Playing…</span>`
  : html`<b class="va-ic">${icon("play", "▶")} ${icon("mic", "🎙️")}</b><span class="va-tx">Voice note</span>`;

export let playingNote = null; // { audio, button }
export async function toggleVoiceNote(path, button) {
  if (playingNote) {
    const same = playingNote.path === path;
    playingNote.audio.pause();
    setHTML(playingNote.button, voiceLabel());
    playingNote = null;
    if (same) return;
  }
  setHTML(button, html`<b class="va-ic">…</b><span class="va-tx">Loading</span>`);
  try {
    if (!imageUrls.has(path)) imageUrls.set(path, URL.createObjectURL(await api.loadImage(path)));
    const audio = new Audio(imageUrls.get(path));
    playingNote = { audio, button, path };
    audio.onended = () => { if (playingNote?.audio === audio) { setHTML(button, voiceLabel()); playingNote = null; } };
    await audio.play();
    setHTML(button, voiceLabel("playing"));
  } catch (e) {
    setHTML(button, voiceLabel());
    playingNote = null;
    toast(`Couldn't play the voice note: ${friendlyError(e)}`);
  }
}

export function stopVoiceNote() {
  if (!playingNote) return;
  playingNote.audio.pause();
  playingNote = null;
}
