// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Adding extra photos to a day.
import { openEditor } from "../features/editor.js";
import { fmt as fmtTime } from "../features/recorder.js";
import { $overlay, $toast, api, imageUrls, state } from "./state.js";
import { dayTitle, esc, friendlyError, toast } from "./helpers.js";
import { blurSwitch, setBlur } from "./blur.js";
import { puzzleSwitch, setPuzzle } from "./puzzles.js";
import { closeOverlay, decoratePhrases, openOverlay } from "./compose.js";
import { metaBox } from "./mood-place.js";
import { openDay } from "./day.js";
import { isAndroid, preparePhoto, straightToCamera } from "./media.js";
import { render } from "./views.js";
import { voiceAvailable, recordFor } from "./voice.js";
import { emojiArt, icon } from "../features/look.js";
import { html } from "../features/html.js";
import { logFailure } from "./errors.js";
import { addRow, setScreen } from "./store.js";

// ---------- extras ----------

// Picked extras wait in a review sheet, where each one can be decorated before adding.
export let pendingExtras = null; // { day, returnTo, items: [{ original, blob, url, edit }] }

export async function reviewExtras(files, day, countdown = null) {
  if (!files.length || state.adding) return;
  const returnTo = $overlay.classList.contains("open") ? state.openDayKey : null;
  const items = await readPicked(files);
  if (!items) return;
  pendingExtras = { day, returnTo, items, countdown };
  renderExtrasReview();
}

async function readPicked(files) {
  toast(files.length > 1 ? "Getting your photos ready…" : "Getting your photo ready…", 60000);
  const items = [];
  let unread = 0;
  for (const file of files) {
    try {
      const blob = await preparePhoto(file);
      items.push({ original: blob, blob, url: URL.createObjectURL(blob), edit: null });
    } catch (e) { unread++; logFailure(`extras: read a ${file.type || "file"}`)(e); }
  }
  $toast.classList.remove("show");
  if (!items.length) { toast("Couldn't read those photos."); return null; }
  if (unread) toast(`${unread} of them couldn't be read, so ${unread === 1 ? "it's" : "they're"} left out.`);
  return items;
}

/** "Take another" on an event (v359, his pick "Option a" for "on events I can still only add one photo at a time"):
 *  the camera gives one shot at a time, so each new shot joins the ones waiting here and one Add sends them all. */
export async function takeAnother(files) {
  const p = pendingExtras;
  if (!p || !files.length || state.adding) return; // never into a batch that's already sending (v359 audit)
  const items = await readPicked(files);
  if (!items || pendingExtras !== p || state.adding) { items?.forEach((it) => URL.revokeObjectURL(it.url)); return; }
  p.items.push(...items);
  renderExtrasReview();
}

// only events on the iPhone: there the Add photo button opens the camera straight away, one shot a time
const takeAnotherButton = (p) => (p.countdown && !isAndroid && !state.adding
  ? html`<label class="btn take-another">${icon("camera", "📷")} Take another<input class="file" type="file" accept="image/*"
      ${straightToCamera()} data-take-another></label>`
  : "");

export function renderExtrasReview() {
  const p = pendingExtras;
  if (!p) return;
  const n = p.items.length;
  openOverlay(html`
    <div class="sheet-head">
      <button class="link" data-action="extras-cancel">Cancel</button>
      <b>${n} photo${n === 1 ? "" : "s"}</b>
      <button class="link strong" data-action="extras-add">Add</button>
    </div>
    <p class="muted review-hint">Tap a photo to decorate it${voiceAvailable() ? ", or 🎙️ to add a voice note" : ""}.</p>
    <div class="sheet-scroll"><div class="review-grid ${n === 1 ? "single" : ""}">
      ${p.items.map((it, i) => html`
        <div class="review-item">
          <button class="review-img" data-action="extras-decorate" data-i="${i}"><img src="${it.url}" alt=""></button>
          <span class="review-badge">${it.edit ? html`${icon("check", "✓")} Decorated` : html`${icon("sparkles", "✨")} Decorate`}</span>
          ${voiceAvailable()
            ? html`<button class="review-voice ${it.audio ? "has" : ""}"
              aria-label="Voice note" data-action="extras-voice" data-i="${i}">${it.audio
            ? html`${icon("mic", "🎙️")} ${fmtTime(it.audio.seconds || 0)}`
            : icon("mic", "🎙️")}</button>`
            : ""}
          ${n > 1 ? html`<button class="review-x" data-action="extras-remove" data-i="${i}" aria-label="Remove">${icon("close", "✕")}</button>` : ""}
        </div>`).joinHtml("")}
    </div></div>
    ${metaBox(p, { mood: false })}
    ${blurSwitch(p.blur, "extras", n === 1 ? "Blur until tapped" : "Blur these until tapped")}
    ${puzzleSwitch(p.puzzle, "extras")}
    ${pupPick(p)}
    ${takeAnotherButton(p)}
    <button class="btn primary" data-action="extras-add">Add ${n === 1 ? "photo" : `${n} photos`} to ${esc(dayTitle(p.day))}</button>`);
  setScreen({ openDayKey: p.returnTo });
}

/** His ask: "I should be able to chose pups when uploading the photo" (his picks: extra photos/videos and event photos, a
 * button that lights up). On: each one added goes into the Pups album too. */
const pupPick = (p) => html`<button type="button" class="pup-pick ${p.pups ? "on" : ""}" data-action="extras-pups" aria-pressed="${p.pups ? "true" : "false"}"><b
    class="pup-pick-ic">${emojiArt("🐶")}</b>${p.pups ? (p.items.length === 1 ? "In Pups" : "These go in Pups") : "Pups"}</button>`;

export async function decorateExtra(i) {
  const it = pendingExtras?.items[i];
  if (!it) return;
  const result = await openEditor(it.original, { edit: it.edit, phrases: decoratePhrases() });
  if (!result || !pendingExtras) return;
  URL.revokeObjectURL(it.url);
  it.blob = result.blob; it.edit = result.edit; it.url = URL.createObjectURL(result.blob);
  renderExtrasReview();
}

export function cancelExtras() {
  const p = pendingExtras;
  pendingExtras = null;
  p?.items.forEach((it) => URL.revokeObjectURL(it.url));
  closeOverlay();
  if (p?.returnTo) openDay(p.returnTo);
  else if (p?.countdown) import("./event-photos.js").then((m) => m.backToEvent(p.countdown));
}

export async function addExtras() {
  const p = pendingExtras;
  if (!p || state.adding) return;
  pendingExtras = null;
  closeOverlay();
  const { day, items } = p;
  setScreen({ adding: true });
  render();
  let done = 0;
  try {
    for (const it of items) {
      toast(items.length > 1 ? `Adding ${done + 1} of ${items.length}…` : "Adding photo…", 60000);
      const keep = it.edit && it.blob !== it.original;
      const extra = await api.uploadExtra({ day, blob: it.blob, audio: it.audio,
        original: keep ? it.original : null, edit: setPuzzle(setBlur(keep ? it.edit : null, p.blur), p.puzzle), place: p.place || null, countdown: p.countdown || null });
      imageUrls.set(extra.path, it.url);
      addRow(p.countdown ? "eventPhotos" : "extras", extra); // through a countdown: with its event only
      if (p.pups) { // into the Pups album too; the photo is added even if the tag fails (it can be tagged from the viewer)
        await api.tagPup(extra.id).then(() => addRow("pupTags", { item_id: extra.id, tagged_by: state.userId, created_at: new Date().toISOString() }))
          .catch(logFailure("extras: couldn't put a photo in Pups"));
      }
      done++;
    }
    toast(done > 1 ? `Added ${done} photos 💗` : "Photo added 💗");
  } catch (e) {
    logFailure(p.countdown ? "event: couldn't add a photo" : "extras: couldn't add a photo")(e);
    toast(`${done ? `Added ${done}, then failed: ` : "Couldn't add: "}${friendlyError(e)}. The rest are still here, tap Add to try again.`, 6000);
    pendingExtras = { ...p, items: items.slice(done) }; // the ones that didn't go, ready to try again
  } finally {
    setScreen({ adding: false });
    render();
    if (pendingExtras) renderExtrasReview();
    else if (p.returnTo) openDay(p.returnTo);
    else if (p.countdown) import("./event-photos.js").then((m) => m.backToEvent(p.countdown));
  }
}

// ---------- taps (data-action) ----------
export const actions = {
  "extras-voice": (el) => {
    const it = pendingExtras?.items[Number(el.dataset.i)];
    if (it) recordFor(it, renderExtrasReview);
  },
  "extras-decorate": (el) => { decorateExtra(Number(el.dataset.i)); },
  "extras-remove": (el) => {
    pendingExtras?.items.splice(Number(el.dataset.i), 1); renderExtrasReview();
  },
  "extras-add": () => { addExtras(); },
  "extras-pups": () => { if (pendingExtras) { pendingExtras.pups = !pendingExtras.pups; renderExtrasReview(); } },
  "extras-cancel": () => { cancelExtras(); },
};
