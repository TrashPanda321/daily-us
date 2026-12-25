// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Blurred until tapped: for photos you don't want popping up when the app opens.
import { HEART_PATH } from "../features/recaps.js";
import { api, state } from "./state.js";
import { friendlyError, toast, today } from "./helpers.js";
import { renderViewer, viewer } from "./viewer.js";
import { render } from "./views.js";
import { icon } from "../features/look.js";
import { mountCover } from "../features/cover.js";
import { puzzlePaths } from "./puzzles.js";
import { html, raw } from "../features/html.js";
import { SPLIT, WIPED, coverKind, coverPicture, coverSaying } from "./cover-kinds.js";

// ---------- blurred until tapped: for photos you don't want popping up when the app opens ----------
// Saved as edit.blur = true next to the photo's other extras, so it's blurred on both phones.
// (Ones from version 76 were saved as edit.snow; they count too.)
export const blurOn = (item) => !!(item?.edit?.blur || item?.edit?.snow);
/** Either of you can blur or unblur any photo. */
export const canToggleBlur = (item) => !!item;
/** The edit with blur turned on or off; null when nothing's left in it. */
export function setBlur(edit, on) {
  const e = { ...(edit || {}) };
  delete e.snow;
  if (on) e.blur = true; else delete e.blur;
  return Object.keys(e).length ? e : null;
}
export const revealed = new Set(); // showing in the viewer right now; blurred again when it closes or the app is put away
export function blurredPaths() {
  const s = new Set();
  for (const it of state.photos) if (blurOn(it)) s.add(it.path);
  for (const it of state.extras) if (blurOn(it)) s.add(it.path);
  for (const path of puzzlePaths()) s.add(path); // your partner's puzzles stay hidden until solved
  return s;
}
// The cover on a hidden photo (locked until you post, or blurred), the same on both phones: the key, the steamy
// glass, or one of the drawn ones (app/cover-kinds.js), picked per person and per day. Which ones each person gets
// is saved on their account (members.cover / members.covers), never guessed from names.
/** The cover's class for someone's photos today ("art-key", "art-curtains"…), or "" when there's none. */
export function lockArt(uid) {
  const kind = coverKind(uid);
  return kind ? `art-${kind}` : "";
}
const kindOfArt = (art) => art.replace(/^art-/, "");
/** A picture's url() for a style variable: written out in full, because a url in a variable is read
 * from the stylesheet that uses it (css/), not from the page. */
export const artUrl = (path) => (path.startsWith("data:") ? `url('${path}')` : `url('${new URL(path, document.baseURI).href}')`);
/** The style that puts a kind's picture of the day on a cover, a lock or a thumbnail. */
const pictureStyle = (kind, day) => {
  const v = kind === "key" ? "--key" : WIPED.includes(kind) ? "--steam" : "--cv";
  return html` style="${v}: ${artUrl(coverPicture(kind, day))}"`;
};
/** The extra classes a kind's cover gets. */
const familyOf = (kind) => (kind === "key" ? "" : WIPED.includes(kind) ? " cv-wipe" : SPLIT.includes(kind) ? " cv-split cv-pic" : " cv-polaroid cv-pic");
/** The classes on Today's "Post yours to see" lock: the key and steam have their own lock pictures. */
export const lockClass = (uid) => { const kind = coverKind(uid); return !kind ? "" : kind === "key" || kind === "steam" ? `art-${kind}` : `art-${kind} cv-pic`; };
/** The style on Today's "Post yours to see" lock. */
export const lockStyle = (uid) => { const kind = coverKind(uid); return kind ? html`${pictureStyle(kind, today())}` : ""; };
const HOW = {
  steam: "Steamy photo. Wipe the steam off to see it", scratch: "Scratch-off photo. Scratch the gold off to see it",
  frost: "Frosted photo. Rub the frost away to see it", lipstick: "Lipstick on the mirror. Wipe it off to see the photo",
  petals: "Covered in petals. Swipe them away to see it", curtains: "Behind the curtains. Swipe them open to see it",
  letter: "A sealed letter. Tap the seal to open it", gift: "A wrapped gift. Pull the ribbon down to open it",
  polaroid: "A polaroid. Rub it or shake the phone to develop it",
};
/**
 * A working cover (the viewer, a Today tile, Try it). front: a Today tile (the photo sits beside it); img: the
 * photo's own <img> markup inside it (the viewer). Opened with mountCover(el, kind, …).
 */
export function coverMarkup(kind, { front = false, img = "", day = today() } = {}) {
  const tag = front ? "span" : "div", cls = `${front ? "blur-cover v-cover t-cover" : "v-cover"} art-${kind}${familyOf(kind)}`;
  const inner = kind === "key"
    ? html`${html`<span class="key-art"></span><video class="key-turn" muted playsinline preload="auto"></video><span
        class="key-glow"></span>`}${html`<span class="cover-key" role="button" tabindex="0"
        aria-label="Locked photo. Drag the key into the keyhole to open it"><img src="art/key.webp" alt="" draggable="false"></span>`}`
    : WIPED.includes(kind)
    ? html`<canvas class="steam-glass" tabindex="0" role="button" aria-label="${HOW[kind]}"></canvas>`
    : kind === "polaroid"
    ? html`<span class="cv-frame"><span class="cv-film"></span><b class="cv-cap">${coverSaying(kind, day)}</b></span><span
        class="cv-pad" role="button" tabindex="0" aria-label="${HOW[kind]}"></span>`
    : html`<span class="cv-half a"></span><span class="cv-half b"></span><span class="cv-pad" role="button" tabindex="0"
        aria-label="${HOW[kind]}"></span>`;
  const art = WIPED.includes(kind) ? html` data-art="${coverPicture(kind, day)}"` : "";
  return html`<${raw(tag)} class="${cls}" data-kind="${kind}"${art}${kind === "polaroid" ? "" : pictureStyle(kind, day)}>${img}${inner}</${raw(tag)}>`;
}
const ownerOf = (path = "") => path.split("/")[0]; // photos are stored under their owner's id
/** The cover over a blurred picture: its owner's picture of the day, or the "Tap to peek" badge when there's none (big: in the viewer). */
export const blurCover = (big = false, uid = null) => (uid && coverKind(uid))
  ? html`<span class="blur-cover ${lockClass(uid)}"${pictureStyle(coverKind(uid), today())} aria-label="Blurred photo"></span>`
  : html`${html`<span class="blur-cover${big ? " big" : ""}"
    aria-label="Blurred photo"><span class="blur-badge">`}${html`<svg
    class="blur-heart" viewBox="0 0 24 24" aria-hidden="true"><path
    d="${HEART_PATH}"/></svg><span class="blur-text">Tap to peek</span></span></span>`}`;
// Peeked at on the front page (the key or the steam, right on the tile): showing until you leave Today or put the app away.
const peeked = new Set();
const frontCovers = new Map(); // a mounted front-page cover → its cleanup
/** Blurs the peeked photos again. True when there were any. */
export function clearPeeks() { const had = peeked.size > 0; peeked.clear(); return had; }
export const peekedAt = (path) => peeked.has(path);
/** Blurs every hidden picture in root: tiles, thumbnails, calendars, trips… */
export function applyBlur(root) {
  const blurred = blurredPaths(), puzzles = puzzlePaths();
  for (const [el, stop] of frontCovers) if (!el.isConnected) { stop(); frontCovers.delete(el); }
  root.querySelectorAll("img[data-path]").forEach((img) => {
    if (img.closest("#viewer")) return; // the viewer covers (and uncovers) its own photo
    const path = img.dataset.path;
    const on = blurred.has(path) && (!peeked.has(path) || puzzles.has(path)) && !img.closest(".tile.locked"); // a locked tile is already hidden (not the passcode screen, which marks the whole page)
    img.classList.toggle("blurred", on);
    const host = img.parentElement;
    let cover = img.nextElementSibling?.classList.contains("blur-cover") ? img.nextElementSibling : null;
    if (cover && cover.classList.contains("puzzle-cover") !== puzzles.has(path)) { cover.remove();
      cover = null; } // solved: its own cover (if blurred) takes over
    if (on && !cover && host.querySelectorAll(":scope > img").length === 1) {
      if (getComputedStyle(host).position === "static") host.classList.add("blur-host");
      const art = img.closest(".pair .tile-btn") && lockArt(ownerOf(path));
      if (puzzles.has(path)) img.insertAdjacentHTML("afterend", html`<span class="blur-cover puzzle-cover" aria-label="Puzzle photo"></span>`);
      else if (art) {
        img.insertAdjacentHTML("afterend", coverMarkup(kindOfArt(art), { front: true }));
        const el = img.nextElementSibling;
        el.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); }); // working the cover doesn't open the photo
        frontCovers.set(el, mountCover(el, kindOfArt(art), () => { peeked.add(path); applyBlur(document); }));
      } else img.insertAdjacentHTML("afterend", blurCover(false, ownerOf(path))); // right after the picture, so badges stay on top
    } else if (!on && cover) cover.remove();
  });
}
export function blurSwitch(on, target, label = "Blur until tapped") {
  return html`<label class="switch-row blur-row"><span><b>${icon("lock", "🔒")} ${label}</b><span
      class="muted small">Stays blurred until it's tapped, so it won't pop up when the app opens.</span></span>
    <input type="checkbox" class="switch" data-blur-for="${target}" ${on ? "checked" : ""}></label>`;
}
/** From the viewer: blur or unblur a photo for both of you, yours or your partner's. */
export async function toggleBlur(id) {
  const list = state.photos.some((p) => p.id === id) ? state.photos : state.extras;
  const item = list.find((x) => x.id === id);
  if (!item || state.posting || !canToggleBlur(item)) return;
  const on = !blurOn(item);
  try {
    const kind = list === state.photos ? "main" : "extra";
    const mine = item.user_id === state.userId;
    const updated = mine ? await api.updateItem(kind, item, { edit: setBlur(item.edit, on) }) : await api.setBlurFor(kind, item, on);
    const i = list.findIndex((x) => x.id === id);
    if (i >= 0) list[i] = updated;
    if (viewer) { const j = viewer.items.findIndex((x) => x.id === id); if (j >= 0) viewer.items[j] = { ...updated, kind: viewer.items[j].kind }; }
    if (on) revealed.add(id); // you're looking at it: keep it showing until you leave
    toast(on ? `Blurred 🔒 It stays hidden until it's tapped${mine ? "" : ", for both of you"}.` : mine ? "Unblurred 💗" : "Unblurred for both of you 💗");
  } catch (e) { toast(`Couldn't save: ${friendlyError(e)}`, 5000); }
  render(); renderViewer();
}
