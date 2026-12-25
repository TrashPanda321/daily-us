// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Settings → Look → Covers on my photos: tick the covers your hidden photos get (one a day, from your picks),
// and Try it on a sample picture. Saved on your account (members.covers), so your partner's phone shows them.
import { api, state } from "./state.js";
import { setKey } from "./store.js";
import { friendlyError, partnerName, toast } from "./helpers.js";
import { render } from "./views.js";
import { html } from "../features/html.js";
import { icon } from "../features/look.js";
import { mountCover } from "../features/cover.js";
import { COVER_KINDS, HOLIDAY_COVERS, coverPicture, howOf, myPicks, openOf } from "./cover-kinds.js";
import { artUrl, coverMarkup } from "./blur.js";
import { openOverlay } from "./compose.js";

export function coverCard() {
  const picks = myPicks(), saved = !!state.coverPicks; // null: the covers update (SQL) isn't in yet
  return html`<div class="card"><h2>${icon("lock", "🔒")} Covers on my photos</h2>
    <p class="muted small">What ${partnerName() || "your partner"} sees on your hidden photos. Tick the ones you like: each day gets one of them.</p>
    <div class="cover-picks">${COVER_KINDS.map((k) => html`<label class="cover-pick"><span class="cp-pic"
        style="--cv: ${artUrl(coverPicture(k.id))}"></span><span><b>${k.name}</b><span
        class="muted small">${k.how}</span></span><button class="btn small cp-try" data-action="cover-try" data-v="${k.id}">Try it</button><input
        type="checkbox" class="switch" data-action="cover-pick" data-v="${k.id}" ${picks.includes(k.id) ? "checked" : ""}
        ${saved ? "" : "disabled"}></label>`).joinHtml("")}</div>
    <p class="muted small">Near a holiday, each one has its own:</p>
    <div class="cover-holidays">${HOLIDAY_COVERS.map((h) => html`<button class="btn small cp-hol" data-action="cover-try"
        data-v="h-${h.id}"><span class="cp-pic" style="--cv: ${artUrl(coverPicture(`h-${h.id}`))}"></span>${h.name}</button>`).joinHtml("")}</div>
    ${saved ? "" : html`<p class="muted small">Picking turns on once the covers update is run. Try it works now.</p>`}</div>`;
}

let stopTry = null;
/** A cover over a sample picture, to see how it opens. */
function tryCover(kind) {
  stopTry?.();
  openOverlay(html`<div class="sheet-head"><b>Try it</b><button class="link strong" data-action="close-overlay">Done</button></div>
    <div class="cover-try">${coverMarkup(kind, { img: html`<img class="blurred" alt="" src="art/widget-hearts.webp">` })}</div>
    <p class="muted small center">${howOf(kind)}</p>`);
  const el = document.querySelector("#overlay .cover-try .v-cover");
  stopTry = mountCover(el, openOf(kind), () => {
    el.closest(".cover-try").insertAdjacentHTML("beforeend", html`<span class="try-done">Opened 💕</span>`);
  });
}

async function togglePick(el) {
  const kind = el.dataset.v, before = myPicks();
  const next = el.checked ? [...new Set([...before, kind])] : before.filter((k) => k !== kind);
  if (!next.length) { el.checked = true; toast("Keep at least one"); return; }
  setKey("coverPicks", state.userId, next);
  try { await api.setCoverPicks(next); } catch (e) {
    setKey("coverPicks", state.userId, before); toast(`Couldn't save: ${friendlyError(e)}`, 5000);
  }
  render();
}

export const actions = {
  "cover-try": (el, ev) => { ev?.preventDefault(); tryCover(el.dataset.v); },
  "cover-pick": (el) => togglePick(el),
};
