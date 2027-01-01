// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The pups: a Pups view in Memories with an album (any photo either of you tags from the viewer)
// and their funny moments (a few words, a day, a photo if you like).
import { api, state } from "./state.js";
import { esc, fmtDay, friendlyError, isHidden, partnerName, toast, today } from "./helpers.js";
import { closeOverlay, openOverlay } from "./compose.js";
import { preparePhoto } from "./media.js";
import { blurOn } from "./blur.js";
import { puzzleLocked } from "./puzzles.js";
import { openViewer, renderViewer } from "./viewer.js";
import { emojiArt, icon } from "../features/look.js";
import { render } from "./views.js";
import { html } from "../features/html.js";
import { addRow, keepRows, setScreen } from "./store.js";
import { setHTML } from "./patch.js";
import { logFailure, timed } from "./errors.js";

export const isPup = (id) => state.pupTags.some((t) => t.item_id === id);

/** Tagged photos that can be shown, newest day first. */
function album() {
  const all = [...state.photos.map((p) => ({ ...p, kind: "main" })), ...state.extras.map((e) => ({ ...e, kind: "extra" }))];
  return all.filter((i) => isPup(i.id) && !isHidden(i) && !blurOn(i) && !puzzleLocked(i))
    .sort((a, b) => b.day.localeCompare(a.day) || (b.created_at || "").localeCompare(a.created_at || ""));
}

/** The viewer's button: put a photo in the pups album, or take it out. */
export function pupButton(item) {
  const on = isPup(item.id);
  return html`<button class="va ${on ? "pup-on" : ""}" data-action="pup-tag"
      data-id="${item.id}"><b class="va-ic">${emojiArt("🐶")}</b><span
      class="va-tx">${on ? "In Pups" : "Pups"}</span></button>`;
}

export async function togglePup(id, rerender) {
  const on = isPup(id);
  try {
    if (on) { await timed("pups: take out", () => api.untagPup(id)); keepRows("pupTags", (t) => t.item_id !== id); }
    else { await timed("pups: put in", () => api.tagPup(id)); addRow("pupTags", { item_id: id, tagged_by: state.userId, created_at: new Date().toISOString() }); }
    toast(on ? "Taken out of the pups album" : "Added to the pups album 🐶");
    rerender();
  } catch (e) { logFailure(on ? "pups: couldn't take it out" : "pups: couldn't put it in")(e); toast(friendlyError(e)); }
}

export function viewPups() {
  const tabs = [["album", "Album"], ["moments", "Funny moments"]];
  const sub = html`<div class="pup-tabs">${tabs.map(([id, label]) => html`<button
      class="lt-chip ${state.pupView === id ? "on" : ""}"
      data-action="pup-view" data-view="${id}">${label}</button>`).joinHtml("")}</div>`;
  if (state.pupView === "moments") {
    const ms = [...state.pupMoments].sort((a, b) => b.day.localeCompare(a.day) || b.created_at.localeCompare(a.created_at));
    return html`<section class="pups">${sub}
      <button class="btn primary pup-add" data-action="pup-moment-new">${emojiArt("🐶")} Add a funny moment</button>
      ${ms.length ? html`<div class="pup-moments">${ms.map((m) => html`<article class="card pup-moment">
        ${m.path ? html`<button class="pup-moment-pic" data-action="pup-moment-pic" data-id="${m.id}"><img alt="" data-path="${esc(m.path)}"></button>` : ""}
        <p>${esc(m.body)}</p>
        <div class="muted small pup-meta"><span>${esc(fmtDay(m.day))} · ${m.user_id === state.userId ? "You" : esc(partnerName())}</span>
          ${m.user_id === state.userId ? html`<button class="link small" data-action="pup-moment-delete" data-id="${m.id}">Delete</button>` : ""}</div>
      </article>`).joinHtml("")}</div>` : html`<p class="muted pup-none">Nothing yet. Write down the next silly thing they do.</p>`}
    </section>`;
  }
  const items = album();
  return html`<section class="pups">${sub}
    ${items.length ? html`<div class="pup-grid">${items.map((i, n) => html`<button
        class="pup-tile" data-action="pup-open" data-index="${n}"
        aria-label="${esc(fmtDay(i.day))}"><img alt="" data-path="${esc(i.path)}"></button>`).joinHtml("")}</div>`
      : html`<div class="card empty-card pup-none"><div class="empty-pic">${emojiArt("🐶")}</div><b>Your pups' album</b></div>`}
  </section>`;
}

export function openPupPhoto(index) {
  const items = album();
  if (items.length) openViewer(items, Math.min(index, items.length - 1));
}

export function momentForm() {
  openOverlay(html`<div class="sheet-head"><button class="link" data-action="close-overlay">Cancel</button><b>A funny moment</b><span></span></div>
    <div class="pup-form">
      <textarea data-pup-body rows="5" maxlength="1000" placeholder="What did they do this time?"></textarea>
      <label class="pup-when"><span>When</span><input type="date" data-pup-day max="${today()}" value="${today()}"></label>
      <label class="btn pup-pic">${icon("camera", "📷")} <span
          data-pup-pic-label>Add a photo</span><input class="file"
          type="file" accept="image/*" data-pup-pic></label>
      <button class="btn primary" data-action="pup-moment-save">Save it</button>
    </div>`);
}

export function pupPicPicked(input) {
  const label = document.querySelector("[data-pup-pic-label]");
  if (label) setHTML(label, input.files?.[0] ? html`Photo added ${icon("check", "✓")}` : "Add a photo");
}

export async function saveMoment(btn, rerender) {
  const body = document.querySelector("[data-pup-body]").value.trim();
  const day = document.querySelector("[data-pup-day]").value || today();
  const file = document.querySelector("[data-pup-pic]")?.files?.[0];
  if (!body) { toast("Write what happened"); return; }
  btn.disabled = true;
  try {
    const path = file ? await api.uploadPupPhoto(day, await preparePhoto(file)) : null;
    const row = { id: crypto.randomUUID(), day, body, path };
    await api.addPupMoment(row);
    addRow("pupMoments", { ...row, user_id: state.userId, created_at: new Date().toISOString() });
    closeOverlay();
    toast("Saved 🐶");
    rerender();
  } catch (e) { btn.disabled = false; toast(friendlyError(e), 6000); } // what you wrote stays in the box
}

export async function deleteMoment(id, rerender) {
  if (!confirm("Delete this moment?")) return;
  try {
    await api.deletePupMoment(id);
    keepRows("pupMoments", (m) => m.id !== id);
    rerender();
  } catch (e) { toast(friendlyError(e)); }
}

export function momentPhoto(id) {
  const m = state.pupMoments.find((x) => x.id === id);
  if (!m?.path) return;
  openOverlay(html`<div class="sheet-head"><span></span><b>${esc(fmtDay(m.day))}</b><button class="link strong" data-action="close-overlay">Done</button></div>
    <div class="pup-big"><img alt="" data-path="${esc(m.path)}"><p>${esc(m.body)}</p></div>`);
}

// ---------- taps (data-action) ----------
export const actions = {
  "pup-view": (el) => {
    setScreen({ pupView: el.dataset.view }); render();
  },
  "pup-open": (el) => { openPupPhoto(Number(el.dataset.index) || 0); },
  "pup-tag": (el) => {
    togglePup(el.dataset.id, () => { renderViewer(); render(); });
  },
  "pup-moment-new": () => { momentForm(); },
  "pup-moment-save": (el) => { saveMoment(el, render); },
  "pup-moment-delete": (el) => { deleteMoment(el.dataset.id, render); },
  "pup-moment-pic": (el) => { momentPhoto(el.dataset.id); },
  "search-pups": () => {
    closeOverlay(); setScreen({ memView: "pups" }); render();
  },
};
