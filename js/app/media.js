// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Loading pictures and videos onto the screen, and preparing new ones to share.
import { stripVideoLocation } from "../features/privacy.js";
import { $toast, api, imageUrls, state } from "./state.js";
import { friendlyError, toast } from "./helpers.js";
import { applyBlur } from "./blur.js";
import { openOverlay } from "./compose.js";
import { reviewExtras } from "./extras.js";
import { clipEdit, openClipSheet, wireClipMusic } from "./music.js";
import { render } from "./views.js";
import { icon } from "../features/look.js";
import { html } from "../features/html.js";
import { addRow, setScreen } from "./store.js";
import { logFailure, note } from "./errors.js";
import { appHas, inApp } from "./native.js";

// Loads any <img data-path> that doesn't have its picture yet.
export function hydrateImages(root = document) {
  applyBlur(root);
  root.querySelectorAll("img[data-path]").forEach(async (img) => {
    const path = img.dataset.path;
    if (imageUrls.has(path)) { img.src = imageUrls.get(path); return; }
    try {
      const blob = await api.loadImage(path);
      const url = URL.createObjectURL(blob);
      imageUrls.set(path, url);
      if (img.dataset.path === path) img.src = url;
    } catch { img.closest(".tile")?.classList.add("broken"); }
  });
}

// Resize to max 2560px and re-encode as JPEG (~0.6–1.2 MB): sharp enough to zoom in on.
export async function preparePhoto(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => createImageBitmap(file));
  const max = 2560;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read that photo."))), "image/jpeg", 0.88));
}

// ---------- video clips (extras only) ----------
export async function prepareVideo(file) {
  if (file.size > 50 * 1024 * 1024) throw new Error("That video is over 50 MB. Try a shorter clip. Recorded videos are large, so about 20 seconds is safest.");
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
  await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error("Couldn't read that video.")); });
  if (v.duration > 31) { URL.revokeObjectURL(url); throw new Error("Clips can be up to 30 seconds. Trim it first, then try again."); }
  v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
  await new Promise((res) => { v.onseeked = res; setTimeout(res, 2500); });
  const max = 1080, k = Math.min(1, max / Math.max(v.videoWidth || max, v.videoHeight || max));
  const c = document.createElement("canvas");
  c.width = Math.round((v.videoWidth || 720) * k); c.height = Math.round((v.videoHeight || 1280) * k);
  c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  const poster = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read that video."))), "image/jpeg", 0.8));
  const type = file.type || "video/mp4";
  const ext = type.includes("quicktime") ? "mov" : type.includes("webm") ? "webm" : "mp4";
  const { blob } = await stripVideoLocation(file); // remove where it was filmed
  return { poster, video: { blob, type: type.split(";")[0], ext } };
}

/** Photo pickers also take videos once clips are turned on (mods.sql). */
export function extraAccept() { return "image/*,video/*"; }
/** Several at a time, except in the Android app before 2.5: it gets nothing back from a multi-pick, so there it's one at a time. */
export const pickSeveral = () => !(inApp && isAndroid && !appHas("multiPick"));
export const isVideoFile = (f) => (f.type || "").startsWith("video/") || /\.(mov|mp4|m4v|webm|3gp)$/i.test(f.name || "");

// Android's camera only opens in photo mode when one picker allows both, so there
// the app asks first. iPhone's camera has its own Photo / Video switch.
export const isAndroid = /Android/i.test(navigator.userAgent);
// The iPhone: a photo button opens the camera straight away, like the rest of the app, not Apple's "Photo Library /
// Take Photo / Choose Files" menu (his ask, v357), with a small "From library" link under it for an older photo. Android
// keeps its own Camera / Album chooser (photo-source.js), so neither is added there.
export const straightToCamera = () => (isAndroid ? "" : html`capture="environment"`);
export const libraryLink = (attrs, accept = "image/*", several = false) => (isAndroid ? ""
  : html`<label class="link lib-link">${icon("library", "🖼️")} From library<input class="file" type="file" accept="${accept}"
      ${several ? "multiple" : ""} ${attrs}></label>`);
export function askPhotoOrVideo() { return isAndroid; }

export function openTakeChoice(day) {
  const tag = html`data-pick-extra data-day="${day}"`;
  openOverlay(html`
    <div class="sheet-head"><button class="link" data-action="close-overlay">Cancel</button><b>Take another</b><span></span></div>
    <div class="take-choice">
      <label class="btn primary">${icon("camera", "📷")} Photo
        <input class="file" type="file" accept="image/*" capture="environment" ${tag}></label>
      <label class="btn primary">${icon("video", "🎥")} Video
        <input class="file" type="file" accept="video/*" capture="environment" ${tag}></label>
    </div>
    <p class="muted small take-hint">Videos can be up to 30 seconds.</p>`);
}

/** Android, adding to an event: Camera or Album for a photo or a video (the album alone is all Android offers otherwise). */
export function openEventSource(kind, day, countdown) {
  const accept = kind === "video" ? "video/*" : "image/*", tag = html`data-pick-extra data-day="${day}" data-countdown="${countdown}"`;
  openOverlay(html`
    <div class="sheet-head"><button class="link" data-action="event-back" data-id="${countdown}">Cancel</button><b>${kind === "video"
      ? "Add video" : "Add photo"}</b><span></span></div>
    <div class="take-choice">
      <label class="btn primary">${icon(kind === "video" ? "video" : "camera", kind === "video" ? "🎥" : "📷")} Camera
        <input class="file" type="file" accept="${accept}" capture="environment" ${tag}></label>
      <label class="btn primary">${icon("library", "🖼️")} Album
        <input class="file" type="file" accept="${accept}" ${kind === "video" || !pickSeveral() ? "" : "multiple"} ${tag}></label>
    </div>${kind === "video" ? html`<p class="muted small take-hint">Videos can be up to 30 seconds.</p>` : ""}`);
}

/** Photos go to the photo review; a video goes to the clip screen (one at a time). */
export function pickedExtras(files, day, countdown = null) {
  const videos = files.filter(isVideoFile);
  const photos = files.filter((f) => !videos.includes(f));
  if (photos.length) {
    reviewExtras(photos, day, countdown);
    if (videos.length) setTimeout(() => toast("Videos go one at a time. Add your video on its own.", 5000), 1500);
  } else if (videos.length) {
    if (videos.length > 1) toast("Videos go one at a time, starting with the first.", 4000);
    reviewClip(videos[0], day, countdown);
  }
}

/** Pick background music, then send. */
export async function reviewClip(file, day, countdown = null) {
  if (state.adding) return;
  const returnTo = state.openDayKey;
  const back = () => { if (countdown) import("./event-photos.js").then((m) => m.backToEvent(countdown)); };
  note("clip: picked", `${file.type || "no type"} · ${Math.round((file.size || 0) / 1e6)} MB${countdown ? " · event" : ""}`);
  toast("Getting your clip ready…", 120000);
  let prepared;
  try { prepared = await prepareVideo(file); }
  catch (e) { logFailure("clip: couldn't get it ready")(e); toast(`Couldn't add the clip: ${friendlyError(e)}`, 6000); back(); return; }
  $toast.classList.remove("show");
  const url = URL.createObjectURL(file);
  openClipSheet({
    url, title: "New clip", saveLabel: "Send", returnTo,
    onSave: (c) => { URL.revokeObjectURL(url); addVideo(prepared, day, clipEdit(c), countdown); },
    onCancel: () => { URL.revokeObjectURL(url); back(); },
  });
}

export async function addVideo(file, day, edit = null, countdown = null) {
  if (state.adding) return;
  setScreen({ adding: true }); render();
  toast("Getting your clip ready…", 120000);
  try {
    const { poster, video } = file instanceof Blob ? await prepareVideo(file) : file;
    toast("Uploading your clip… keep the app open", 300000);
    const extra = await api.uploadVideoExtra({ day, poster, video, edit, countdown });
    imageUrls.set(extra.path, URL.createObjectURL(poster));
    addRow(countdown ? "eventPhotos" : "extras", extra); // through a countdown: with its event only
    toast("Clip added 🎬");
  } catch (e) {
    logFailure("clip: couldn't upload")(e);
    toast(`Couldn't add the clip: ${friendlyError(e)}`, 6000);
  } finally {
    setScreen({ adding: false }); render();
    if (countdown) import("./event-photos.js").then((m) => m.backToEvent(countdown));
  }
}

export async function mediaUrl(path) {
  if (!imageUrls.has(path)) imageUrls.set(path, URL.createObjectURL(await api.loadImage(path)));
  return imageUrls.get(path);
}

export function hydrateVideos(root) {
  root.querySelectorAll("video[data-video-path]").forEach(async (v) => {
    try {
      v.src = await mediaUrl(v.dataset.videoPath);
      if (v.dataset.music) wireClipMusic(v); // waits for a tap so the music can play too
      else v.play?.().catch(() => {}); // the phone blocked autoplay: it stays paused
    } catch { toast("Couldn't load that clip."); }
  });
}
