// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Slideshows of a day, week or month.
import { MUSIC_STYLES, slidePrefs, startSlideshow } from "../features/slideshow.js";
import { createMusic } from "../features/slide-music.js";
import { api, imageUrls, state } from "./state.js";
import { dayTitle, isHidden, itemsOf, partner, partnerName, toast } from "./helpers.js";
import { blurOn } from "./blur.js";
import { puzzleLocked } from "./puzzles.js";
import { clipMusicOf } from "./music.js";
import { placeName } from "../features/places.js";
import { icon } from "../features/look.js";
import { render, timeOf } from "./views.js";
import { html } from "../features/html.js";

// ---------- slideshow ----------

export const SLIDESHOW_MIN = 6; // offered when there are more than 5 photos

export function slideshowButton(count, attrs) {
  return count >= SLIDESHOW_MIN
    ? html`<button class="btn primary slideshow-btn" ${attrs}>${icon("clapper", "▶")} Play slideshow · ${count} photos</button>`
    : "";
}

export function playSlideshow(items, title) {
  items = items.filter((it) => !blurOn(it) && !puzzleLocked(it)); // blurred photos stay hidden, so they sit slideshows out
  if (!items.length) { toast("Those photos are all blurred 🔒"); return; }
  startSlideshow({
    title,
    items: items.map((it) => ({
      path: it.path,
      audio: it.audio_path || null,
      video: it.video_path || null,
      music: clipMusicOf(it)?.music || null,
      effect: !it.video_path ? it.edit?.effect || null : null,
      sound: it.video_path ? it.edit?.sound !== false : true,
      caption: it.caption,
      who: it.user_id === state.userId ? "You" : partnerName(),
      when: `${dayTitle(it.day)} · ${timeOf(it)}${placeName(it.place) ? ` · ${placeName(it.place)}` : ""}`,
    })),
    loadUrl: async (path) => {
      if (imageUrls.has(path)) return imageUrls.get(path);
      const url = URL.createObjectURL(await api.loadImage(path));
      imageUrls.set(path, url);
      return url;
    },
  });
}

export function dayItems(day) {
  const p = partner();
  const all = [...itemsOf(day, state.userId), ...(p ? itemsOf(day, p.user_id) : [])].filter((i) => !isHidden(i));
  // once someone has arranged their photos, keep each person's order; otherwise go by time
  if (all.some((i) => i.position != null)) return all;
  return all.sort((a, b) => (a.created_at || "").localeCompare(b.created_at || ""));
}

export let preview = null; // { player, timer }
export function stopPreview() {
  if (!preview) return;
  clearTimeout(preview.timer);
  preview.player.stop();
  preview = null;
}
export function togglePreview() {
  if (preview) { stopPreview(); render(); return; }
  const player = createMusic(slidePrefs().music);
  if (!player) return;
  player.start();
  preview = { player, timer: setTimeout(() => { stopPreview(); render(); }, 15000) };
  render();
}

export function slideshowCard() {
  const p = slidePrefs();
  return html`<div class="card notif">
    <h2>${icon("clapper", "🎬")} Slideshow</h2>
    <p class="muted small">Days, weeks and months with more than 5 photos get a ${icon("clapper", "▶")} Play slideshow button.</p>
    <div class="switch-row"><span>Time per photo</span>
      <div class="segmented mini-seg">${[3, 4, 5].map((n) => html`<button
          class="${p.delay === n ? "on" : ""}" data-action="slide-delay"
          data-v="${n}">${n}s</button>`).joinHtml("")}</div>
    </div>
    <div class="switch-row"><span>Sound</span>
      <span class="sound-pick">
        <select data-slide-music>${MUSIC_STYLES.map((m) => html`<option
            value="${m.id}" ${p.music === m.id ? "selected" : ""}>${m.label}</option>`).joinHtml("")}</select>
        ${p.music !== "off"
          ? html`<button class="btn small" data-action="preview-sound">${preview
          ? html`${icon("stop", "■")} Stop`
          : html`${icon("sound", "▶")} Preview`}</button>`
          : ""}
      </span>
    </div>
  </div>`;
}
