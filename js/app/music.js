// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Music: a tune with a photo, and background music on video clips.
import { MUSIC_STYLES } from "../features/slideshow.js";
import { createMusic } from "../features/slide-music.js";
import { $overlay, api, state } from "./state.js";
import { esc, friendlyError, partnerName, toast } from "./helpers.js";
import { blurOn, setBlur } from "./blur.js";
import { closeOverlay, openOverlay, draft } from "./compose.js";
import { openDay } from "./day.js";
import { mediaUrl } from "./media.js";
import { $viewer, closeViewer } from "./viewer.js";
import { render } from "./views.js";
import { icon } from "../features/look.js";
import { editing } from "./edit.js";
import { html } from "../features/html.js";
import { findExtra, putExtra, setScreen } from "./store.js";
import { setHTML } from "./patch.js";

// ---------- background music on clips ----------
// Saved as extras.edit = { music, sound }: a music style from the slideshow list,
// and whether the clip's own sound plays too. The music is generated live while it plays.
export let clipSheet = null;   // { url, music, sound, title, saveLabel, onSave, onCancel, returnTo }
export let clipPreview = null; // music playing in the sheet
export let viewerMusic = null; // music playing in the viewer

export const clipMusicOf = (item) => (item?.video_path && item.edit?.music ? { music: item.edit.music, sound: item.edit.sound !== false } : null);
export const clipEdit = (c) => (c.music || !c.sound ? { music: c.music || null, sound: c.sound } : null);
export const musicLabel = (id) => MUSIC_STYLES.find((m) => m.id === id)?.label || "🎵 Music";

// ---------- a tune with a photo ----------
// Saved in the photo's edit next to its decorations: edit = { frame, layers, …, music }. Decorating only ever
// sees the decorations part, and the tune is put back on when saving.
export const photoMusicOf = (item) => (!item?.video_path && MUSIC_STYLES.some((m) => m.id === item?.edit?.music && m.id !== "off") ? item.edit.music : null);
export const decoOf = (edit) => (edit && Array.isArray(edit.layers) ? (({ music, snow, blur, ...d }) => d)(edit) : null);
export const withMusic = (deco, music) => (deco || music ? { ...(deco || {}), ...(music ? { music } : {}) } : null);

export function musicPicker(current, target) {
  return html`<div class="photo-music"><h3 class="clip-h">${icon("music", "🎵")} Add a tune</h3>
    <div class="clip-music">${MUSIC_STYLES.map((m) => html`<button
        class="chip ${(current || "off") === m.id ? "on" : ""}"
        data-action="photo-music" data-for="${target}" data-v="${m.id}">${m.id === "off" ? html`${icon("mute", "🔇")}
          None` : m.label}</button>`).joinHtml("")}</div>
    <p class="muted small-text">Plays when ${esc(partnerName())} opens the photo.</p></div>`;
}

export let photoPreviewTimer = null;
/** Tap a tune: remember it and play a few seconds of it (from the tap, so phones allow the sound). */
export function pickPhotoMusic(id, target) {
  const music = id === "off" ? null : id;
  target.music = music;
  $overlay.querySelectorAll("[data-action=photo-music]").forEach((b) => b.classList.toggle("on", b.dataset.v === (music || "off")));
  stopClipPreview(); clearTimeout(photoPreviewTimer);
  if (music) {
    clipPreview = createMusic(music);
    clipPreview?.start();
    photoPreviewTimer = setTimeout(stopClipPreview, 9000);
  }
}

// short, so it fits on the row under the photo: play or stop, the instrument, then the word
export const tuneButtonText = (id, playing) => html`${playing ? icon("stop", "■") : icon("play", "▶")} ${musicLabel(id).split(" ")[0]} ${playing ? "Stop" : "Play"}`;
export function togglePhotoMusic(btn) {
  if (viewerMusic) { stopViewerMusic(); setHTML(btn, tuneButtonText(btn.dataset.music, false)); return; }
  viewerMusic = createMusic(btn.dataset.music);
  viewerMusic?.start();
  setHTML(btn, tuneButtonText(btn.dataset.music, true));
}

export function stopClipPreview() { clipPreview?.stop(); clipPreview = null; }
export function closeClipSheet() { stopClipPreview(); clipSheet = null; }
export function stopViewerMusic() { viewerMusic?.stop(); viewerMusic = null; }

export function openClipSheet(opts) {
  clipSheet = { music: null, sound: true, ...opts };
  const c = clipSheet;
  openOverlay(html`
    <div class="sheet-head">
      <button class="link" data-action="clip-cancel">Cancel</button>
      <b>${esc(c.title)}</b>
      <button class="link strong" data-action="clip-save">${esc(c.saveLabel)}</button>
    </div>
    <div class="sheet-scroll">
      <video class="clip-preview" playsinline controls loop src="${c.url}" ${c.sound ? "" : "muted"}></video>
      <h3 class="clip-h">${icon("music", "🎵")} Background music</h3>
      <div class="clip-music">${MUSIC_STYLES.map((m) => html`<button
          class="chip ${(c.music || "off") === m.id ? "on" : ""}"
          data-action="clip-music" data-v="${m.id}">${m.id === "off" ? html`${icon("mute", "🔇")} None` : m.label}</button>`).joinHtml("")}</div>
      <label class="switch-row clip-sound"><span>${icon("sound", "🔊")} Keep the clip's own sound</span><input
          type="checkbox" class="switch" data-clip-sound ${c.sound ? "checked" : ""}></label>
      <p class="muted small">Tap a song to hear it with your clip. It plays for both of you, in the viewer and in slideshows.</p>
    </div>
    <button class="btn primary" data-action="clip-save">${esc(c.saveLabel)}</button>`);
  setScreen({ openDayKey: c.returnTo || null });
  const v = $overlay.querySelector(".clip-preview");
  v.muted = !c.sound;
  v.onplay = () => clipPreview?.start();
  v.onpause = () => clipPreview?.pause();
}

/** Called from a tap, so phones let the music start. */
export function pickClipMusic(id) {
  const c = clipSheet;
  if (!c) return;
  c.music = id === "off" ? null : id;
  $overlay.querySelectorAll("[data-action=clip-music]").forEach((b) => b.classList.toggle("on", b.dataset.v === id));
  stopClipPreview();
  const v = $overlay.querySelector(".clip-preview");
  if (c.music) {
    clipPreview = createMusic(c.music);
    if (c.sound) clipPreview?.duck(true);
  }
  if (v) { v.currentTime = 0; v.play().catch(() => {}); if (!v.paused || c.music) clipPreview?.start(); } // the phone blocked autoplay: it stays paused
}

export function setClipSound(on) {
  const c = clipSheet;
  if (!c) return;
  c.sound = on;
  const v = $overlay.querySelector(".clip-preview");
  if (v) v.muted = !on;
  clipPreview?.duck(on);
}

export function finishClipSheet(save) {
  const c = clipSheet;
  if (!c) return;
  clipSheet = null;
  closeOverlay();
  if (save) c.onSave(c); else { c.onCancel?.(); if (c.returnTo) openDay(c.returnTo); }
}

export async function changeClipMusic(id) {
  const item = findExtra(id);
  if (!item) return;
  const cur = clipMusicOf(item) || { music: null, sound: item.edit?.sound !== false };
  closeViewer();
  const returnTo = state.openDayKey;
  try {
    const url = await mediaUrl(item.video_path);
    openClipSheet({
      url, title: "Clip music", saveLabel: "Save", returnTo, music: cur.music, sound: cur.sound,
      onSave: async (c) => {
        const edit = setBlur(clipEdit(c), blurOn(item));
        if (JSON.stringify(edit) === JSON.stringify(item.edit || null)) { if (returnTo) openDay(returnTo); return; }
        toast("Saving…", 30000);
        try {
          const updated = await api.updateItem("extra", item, { edit });
          putExtra(updated); // an event video stays in its event
          toast("Saved 💗");
        } catch (e) { toast(`Couldn't save: ${friendlyError(e)}`, 6000); }
        render();
        if (returnTo) openDay(returnTo);
      },
    });
  } catch { toast("Couldn't load that clip."); }
}

/** Viewer: clip and music play, pause and stop together. */
export function wireClipMusic(v) {
  const sound = v.dataset.sound !== "off";
  v.muted = !sound;
  const ensure = () => {
    if (!viewerMusic) { viewerMusic = createMusic(v.dataset.music); if (sound) viewerMusic?.duck(true); }
    return viewerMusic;
  };
  v.onplay = () => { ensure()?.start(); v.parentElement.querySelector(".clip-play")?.remove(); };
  v.onpause = () => viewerMusic?.pause();
  v.onended = () => viewerMusic?.pause();
  v._ensureMusic = ensure;
}

export function playClipWithMusic() {
  const v = $viewer.querySelector("video[data-music]");
  if (!v) return;
  v._ensureMusic?.(); // inside the tap
  v.currentTime = 0;
  v.play().catch(() => {}); // the phone blocked autoplay: it stays paused
}

// ---------- taps (data-action) ----------
export const actions = {
  "clip-music": (el) => { pickClipMusic(el.dataset.v); },
  "photo-music": (el) => {
    { const target = el.dataset.for === "edit" ? editing : draft; if (target) pickPhotoMusic(el.dataset.v, target); }
  },
  "photo-play": (el) => { togglePhotoMusic(el); },
  "clip-save": () => { finishClipSheet(true); },
  "clip-cancel": () => { finishClipSheet(false); },
  "clip-play": () => { playClipWithMusic(); },
  "clip-change-music": (el) => { changeClipMusic(el.dataset.id); },
};
