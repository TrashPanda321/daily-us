// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The full-screen photo viewer.
import { overlayEffect } from "../features/effects.js";
import { imageUrls, state, api } from "./state.js";
import { dayTitle, esc, partnerName, friendlyError, isHidden, itemsOf, toast } from "./helpers.js";
import { blurCover, blurOn, canToggleBlur, keyFor, lockArt, peekedAt, revealed, steamFor, toggleBlur, artUrl } from "./blur.js";
import { mountCover } from "../features/cover.js";
import { hydrateImages, hydrateVideos } from "./media.js";
import { placeLine } from "./mood-place.js";
import { clipMusicOf, musicLabel, photoMusicOf, stopViewerMusic, tuneButtonText } from "./music.js";
import { isNew, markItemSeen } from "./new-hearts.js";
import { commentsOpen, reactionsPanel, whoReacted } from "./reactions.js";
import { isSaved, mediaPath } from "./save-photos.js";
import { timeOf, render } from "./views.js";
import { stopVoiceNote, voiceLabel } from "./voice.js";
import { emojiArt, icon } from "../features/look.js";
import { pupButton } from "./pups.js";
import { canTogglePuzzle, puzzleButton, puzzleLockButton, puzzleLocked, puzzleOn, startPuzzle, togglePuzzle } from "./puzzles.js";
import { openDay } from "./day.js";
import { html } from "../features/html.js";
import { keepRows } from "./store.js";

// ---------- photo viewer ----------

export let viewer = null; // { items, index }
export const $viewer = document.createElement("div");
$viewer.id = "viewer";
document.body.appendChild($viewer);

/** reveal: you tapped this photo itself, so a blurred one shows. Off for a "+3 more" button. */
export function openViewer(items, index, reveal = true) {
  viewer = { items, index };
  revealed.clear();
  if (reveal && items[index] && !lockArt(items[index].user_id)) revealed.add(items[index].id); // you tapped this one to see it (a cover opens by wiping it or with the key)
  if (items[index] && peekedAt(items[index].path)) revealed.add(items[index].id); // already opened on the front page
  renderViewer();
}

export let removeViewerEffect = () => {};
let removeCover = () => {};
let shownId = null; // hidden comments blur again once you leave the photo they're on
export function renderViewer() {
  removeViewerEffect(); removeViewerEffect = () => {};
  removeCover(); removeCover = () => {};
  stopVoiceNote();
  stopViewerMusic();
  if (!viewer) { shownId = null; commentsOpen.clear(); $viewer.className = ""; $viewer.innerHTML = ""; return; }
  const item = viewer.items[viewer.index];
  if (item.id !== shownId) { commentsOpen.clear(); shownId = item.id; }
  if (isNew(item)) setTimeout(() => markItemSeen(item.id), 0);
  const who = item.user_id === state.userId ? "You" : partnerName();
  const mineItem = item.user_id === state.userId;
  const puzzle = puzzleLocked(item) || (mineItem && puzzleOn(item) && !revealed.has(item.id)); // your own: the cover shows it's locked; a tap opens it
  const covered = puzzle || (blurOn(item) && !revealed.has(item.id));
  const art = covered && !puzzle ? lockArt(item.user_id) : "";
  const src = imageUrls.get(item.path) ? html`src="${imageUrls.get(item.path)}"` : "";
  $viewer.className = "open";
  const more = [
    puzzle || item.video_path ? "" : puzzleButton(item),
    canTogglePuzzle(item) ? puzzleLockButton(item) : "",
    canToggleBlur(item)
      ? html`<button class="va" data-action="toggle-blur" data-id="${item.id}">${blurOn(item)
      ? html`<b class="va-ic">${icon("sparkles", "✨")}</b><span class="va-tx">Unblur</span>`
      : html`<b class="va-ic">${icon("lock", "🔒")}</b><span class="va-tx">Blur</span>`}</button>`
      : "",
    mineItem && item.kind === "extra"
      ? html`<button class="va danger" data-action="delete-extra"
        data-id="${item.id}"><b class="va-ic">${icon("trash", "🗑️")}</b><span class="va-tx">Delete</span></button>`
      : "",
  ].joinHtml("").trim();
  $viewer.innerHTML = html`
    <div class="v-top">
      <button class="v-btn" data-action="viewer-close" aria-label="Close">${icon("close", "✕")}</button>
      <span>${viewer.index + 1} / ${viewer.items.length}</span>
      ${photoMusicOf(item)
        ? html`<button class="photo-play" data-action="photo-play"
          data-music="${esc(photoMusicOf(item))}" aria-label="Play ${esc(musicLabel(photoMusicOf(item)))}">${tuneButtonText(photoMusicOf(item), false)}</button>`
        : html`<span class="v-spacer"></span>`}
    </div>
    <div class="v-stage">
      ${viewer.index > 0 ? html`<button class="v-nav prev" data-action="viewer-prev" aria-label="Previous">${icon("back", "‹")}</button>` : ""}
      ${puzzle
        ? html`<button class="v-blurred v-puzzle" data-action="${mineItem ? "unblur" : "puzzle"}" data-id="${item.id}" aria-label="${mineItem
          ? "Puzzle-locked photo. Tap to see it"
          : "Puzzle photo. Solve it to see it"}">
             <img class="blurred" alt="" data-path="${esc(item.path)}" ${src}>
             <span class="blur-cover puzzle-cover big"></span></button>`
        : art === "art-steam"
        ? html`<div class="v-cover art-steam" data-art="${steamFor(item.path)}"
            style="--steam: ${artUrl(steamFor(item.path))}"><img
            class="blurred" alt="" data-path="${esc(item.path)}"
            ${src}>
             <canvas class="steam-glass" tabindex="0" role="button" aria-label="Steamy photo. Wipe the steam off to see it"></canvas></div>`
        : art === "art-key"
        ? html`<div class="v-cover art-key" style="--key: ${artUrl(keyFor(item.path))}"><img class="blurred" alt="" data-path="${esc(item.path)}" ${src}>
             <span class="key-art"></span><video class="key-turn" muted playsinline preload="auto"></video><span class="key-glow"></span>
             <button class="cover-key" aria-label="Locked photo. Drag the key into the keyhole to open it"><img
                 src="art/key.webp" alt="" draggable="false"></button></div>`
        : covered
        ? html`<button class="v-blurred" data-action="unblur" data-id="${item.id}" aria-label="Blurred photo. Tap to see it">
             <img class="blurred" alt="" data-path="${esc(item.path)}" ${imageUrls.get(item.path) ? html`src="${imageUrls.get(item.path)}"` : ""}>
             ${blurCover(true, item.user_id)}</button>`
        : item.video_path
        ? html`<video class="v-video" controls playsinline data-video-path="${esc(item.video_path)}"
            poster="${imageUrls.get(item.path) || ""}" ${clipMusicOf(item)
          ? html`data-music="${esc(item.edit.music)}" data-sound="${clipMusicOf(item).sound ? "on" : "off"}"`
          : ""}></video>
           ${clipMusicOf(item)
             ? html`<button class="clip-play" data-action="clip-play">${icon("play", "▶")} Play with ${esc(musicLabel(item.edit.music))}</button>`
             : ""}`
        : html`<img alt="" data-path="${esc(item.path)}" ${imageUrls.get(item.path) ? html`src="${imageUrls.get(item.path)}"` : ""}>`}
      ${viewer.index < viewer.items.length - 1
        ? html`<button class="v-nav next" data-action="viewer-next" aria-label="Next">${icon("chev", "›")}</button>`
        : ""}
    </div>
    <div class="v-bottom">
      ${covered ? "" : whoReacted(item)}
      <div><b>${esc(who)} ${emojiArt(item.mood)}</b> · ${esc(dayTitle(item.day))} · ${esc(timeOf(item))}${item.kind === "main"
        ? " · main photo"
        : item.video_path ? " · clip" : ""}</div>
      ${item.caption ? html`<p>${esc(item.caption)}</p>` : ""}
      ${placeLine(item)}
      <div class="v-actions">
        ${item.audio_path ? html`<button class="va voice-play" data-action="play-voice" data-path="${esc(item.audio_path)}">${voiceLabel()}</button>` : ""}
        ${covered
          ? ""
          : html`<button class="va" data-action="save-photo"
            data-path="${esc(mediaPath(item))}" data-day="${item.day}">${isSaved(mediaPath(item))
          ? html`<b class="va-ic">${icon("check", "✓")}</b><span class="va-tx">Saved</span>`
          : html`<b class="va-ic">${icon("phone", "📲")}</b><span
            class="va-tx">Save</span>`}</button>`}
        ${covered || puzzle ? "" : pupButton(item)}
        ${mineItem && !item.video_path
          ? html`<button class="va" data-action="edit-item"
            data-id="${item.id}" data-kind="${item.kind}"><b class="va-ic">${icon("pencil", "✏️")}</b><span class="va-tx">Edit</span></button>`
          : ""}
        ${mineItem && item.video_path
          ? html`<button class="va" data-action="clip-change-music"
            data-id="${item.id}"><b class="va-ic">${icon("music", "🎵")}</b><span class="va-tx">Music</span></button>`
          : ""}
        ${more
          ? html`<button class="va ${moreFor === item.id ? "on" : ""}"
            data-action="viewer-more" aria-expanded="${moreFor === item.id}"><b
            class="va-ic">⋯</b><span class="va-tx">More</span></button>`
          : ""}
      </div>
      ${more ? html`<div class="v-actions v-more" ${moreFor === item.id ? "" : "hidden"}>${more}</div>` : ""}
      ${reactionsPanel(item, { counts: false })}
    </div>`;
  hydrateImages($viewer);
  hydrateVideos($viewer);
  if (art) removeCover = mountCover($viewer.querySelector(".v-cover"), art === "art-key" ? "key" : "steam", () => { revealed.add(item.id); renderViewer(); });
  if (item.edit?.effect && !item.video_path && !covered) removeViewerEffect = overlayEffect($viewer.querySelector(".v-stage img"), item.edit.effect);
}

// The ⋯ More row under a photo stays open for that photo while you use it.
let moreFor = null;
export function toggleViewerMore() {
  const item = viewer?.items[viewer.index];
  moreFor = moreFor === item?.id ? null : item?.id;
  renderViewer();
}

export function closeViewer() { viewer = null; revealed.clear(); renderViewer(); }

export let touchX = null, touchY = null;
$viewer.addEventListener("touchstart", (e) => {
  // swipes on the reactions, comments or typing box scroll those, not the photos
  if (e.target.closest(".reactions, .react-row, .comments, .comment-form, .steam-glass, .cover-key, input, textarea, select")) { touchX = null; return; }
  touchX = e.touches[0].clientX; touchY = e.touches[0].clientY;
}, { passive: true });
$viewer.addEventListener("touchend", (e) => {
  if (touchX === null || !viewer) return;
  const dx = e.changedTouches[0].clientX - touchX, dy = e.changedTouches[0].clientY - touchY;
  touchX = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return; // clearly sideways only
  const next = viewer.index + (dx < 0 ? 1 : -1);
  if (next >= 0 && next < viewer.items.length) { viewer.index = next; renderViewer(); }
});

// ---------- taps (data-action) ----------
export const actions = {
  "open-viewer": (el) => {
    const items = itemsOf(el.dataset.day, el.dataset.user).filter((i) => !isHidden(i));
    openViewer(items, Math.max(0, items.findIndex((i) => i.id === el.dataset.id)));
  },
  "open-recap-photo": (el) => { openViewer(state.recapItems || [], Number(el.dataset.index)); },
  "viewer-more": () => { toggleViewerMore(); },
  "viewer-close": () => { closeViewer(); },
  "viewer-prev": () => {
    viewer.index--; renderViewer();
  },
  "viewer-next": () => {
    viewer.index++; renderViewer();
  },
  "unblur": (el) => {
    revealed.add(el.dataset.id); renderViewer();
  },
  "toggle-blur": (el) => { toggleBlur(el.dataset.id); },
  "toggle-puzzle": (el) => { togglePuzzle(el.dataset.id); },
  "puzzle": (el) => {
    const item = viewer?.items.find((x) => x.id === el.dataset.id);
    startPuzzle(item, () => { revealed.add(item.id); render(); renderViewer(); });
  },
  "delete-extra": async (el) => {
    const extra = state.extras.find((x) => x.id === el.dataset.id);
    if (!extra || !confirm("Delete this photo?")) return;
    try {
      await api.deleteExtra(extra);
      keepRows("extras", (x) => x.id !== extra.id);
      if (viewer) {
        viewer.items = viewer.items.filter((i) => i.id !== extra.id);
        viewer.index = Math.min(viewer.index, viewer.items.length - 1);
        if (!viewer.items.length) closeViewer(); else renderViewer();
      }
      render();
      if (state.openDayKey) openDay(state.openDayKey);
      toast("Deleted");
    } catch (e) { toast(friendlyError(e)); }
  },
};
