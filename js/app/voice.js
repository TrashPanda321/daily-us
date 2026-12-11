// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Voice notes on photos: recording and playing them.
import { canRecord, fmt as fmtTime, openRecorder } from "../features/recorder.js";
import { api, imageUrls, state } from "./state.js";
import { friendlyError, toast } from "./helpers.js";
import { draft } from "./compose.js";
import { icon } from "../features/look.js";

// ---------- voice notes ----------

export const voiceAvailable = () => state.voiceEnabled && canRecord();

export function voiceButton(audio, attrs) {
  if (!voiceAvailable()) return "";
  return `<button class="btn voice-btn ${audio ? "has" : ""}" ${attrs}>${audio ? (audio.seconds ? `${icon("mic", "🎙️")} ${fmtTime(audio.seconds)} ✓` : `${icon("mic", "🎙️")} Voice note ✓`) : `${icon("mic", "🎙️")} Voice note`}</button>`;
}

export async function recordFor(target, rerender) {
  const r = await openRecorder(target.audio || null);
  if (r === null) return;
  target.audio = r === "remove" ? null : r;
  rerender();
}

export function refreshComposeVoice() {
  const b = document.querySelector('[data-action="record-voice"]');
  if (b) b.outerHTML = voiceButton(draft?.audio, `data-action="record-voice"`);
}

export let playingNote = null; // { audio, button }
export async function toggleVoiceNote(path, button) {
  if (playingNote) {
    const same = playingNote.path === path;
    playingNote.audio.pause();
    playingNote.button.innerHTML = `▶ ${icon("mic", "🎙️")} Voice note`;
    playingNote = null;
    if (same) return;
  }
  button.textContent = "Loading…";
  try {
    if (!imageUrls.has(path)) imageUrls.set(path, URL.createObjectURL(await api.loadImage(path)));
    const audio = new Audio(imageUrls.get(path));
    playingNote = { audio, button, path };
    audio.onended = () => { if (playingNote?.audio === audio) { button.innerHTML = `▶ ${icon("mic", "🎙️")} Voice note`; playingNote = null; } };
    await audio.play();
    button.innerHTML = `⏸ ${icon("mic", "🎙️")} Playing…`;
  } catch (e) {
    button.innerHTML = `▶ ${icon("mic", "🎙️")} Voice note`;
    playingNote = null;
    toast(`Couldn't play the voice note: ${friendlyError(e)}`);
  }
}

export function stopVoiceNote() {
  if (!playingNote) return;
  playingNote.audio.pause();
  playingNote = null;
}
