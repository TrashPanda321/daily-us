// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Settings → Look → Covers on my photos: tick the covers your hidden photos get (one a day, from your picks),
// and Try it on a sample picture. Saved on your account (members.covers), so your partner's phone shows them.
// Below it, "Covers I see": switch off a cover you don't like on your partner's photos, for you only (members.covers_hidden);
// they see a note on it in their own list, so they can tell.
import { api, state } from "./state.js";
import { setKey } from "./store.js";
import { friendlyError, partner, partnerName, toast } from "./helpers.js";
import { render } from "./views.js";
import { html } from "../features/html.js";
import { icon } from "../features/look.js";
import { mountCover } from "../features/cover.js";
import { COVER_KINDS, HOLIDAY_COVERS, PICKABLE, coverPicture, hiddenBy, howOf, myPicks, openOf, theirPicks } from "./cover-kinds.js";
import { artUrl, coverMarkup } from "./blur.js";
import { openOverlay } from "./compose.js";

export function coverCard() {
  const picks = myPicks(), saved = !!state.coverPicks; // null: the covers update (SQL) isn't in yet
  const pid = partner()?.user_id, theyHid = pid ? hiddenBy(pid) : [], who = partnerName() || "your partner";
  const offNote = (id) => (theyHid.includes(id) ? html`<span class="cp-off">${who} turned this off</span>` : "");
  return html`<div class="card"><h2>${icon("lock", "🔒")} Covers on my photos</h2>
    <p class="muted small">What ${who} sees on your hidden photos. Tick the ones you like: each day gets one of them.</p>
    <div class="cover-picks">${COVER_KINDS.map((k) => html`<label class="cover-pick"><span class="cp-pic"
        style="--cv: ${artUrl(coverPicture(k.id))}"></span><span><b>${k.name}</b><span
        class="muted small">${k.how}</span>${offNote(k.id)}</span><button class="btn small cp-try" data-action="cover-try" data-v="${k.id}">Try it</button><input
        type="checkbox" class="switch" data-action="cover-pick" data-v="${k.id}" ${picks.includes(k.id) ? "checked" : ""}
        ${saved ? "" : "disabled"}></label>`).joinHtml("")}</div>
    <p class="muted small">Near a holiday, each one has its own:</p>
    <div class="cover-holidays">${HOLIDAY_COVERS.map((h) => html`<button class="btn small cp-hol" data-action="cover-try"
        data-v="h-${h.id}"><span class="cp-pic" style="--cv: ${artUrl(coverPicture(`h-${h.id}`))}"></span>${h.name}${offNote(`h-${h.id}`)}</button>`).joinHtml("")}</div>
    ${saved ? "" : html`<p class="muted small">Picking turns on once the covers update is run. Try it works now.</p>`}
    ${pid && state.coversHidden ? seenPart(pid, who) : ""}</div>`;
}

/** "Covers I see": the covers on your partner's photos, each with a Show me switch. Off hides it for you only. */
function seenPart(pid, who) {
  const off = hiddenBy(state.userId);
  const kinds = [...theirPicks(pid).map((id) => COVER_KINDS.find((k) => k.id === id)).filter(Boolean),
    ...HOLIDAY_COVERS.map((h) => ({ id: `h-${h.id}`, name: h.name, how: h.how }))];
  return html`<h3 class="cover-seen-head">Covers I see</h3>
    <p class="muted small">On photos from ${who}. Switch off one you don't like and you won't get it; ${who} sees that you turned it off.</p>
    <div class="cover-picks cover-seen">${kinds.map((k) => html`<label class="cover-pick"><span class="cp-pic"
        style="--cv: ${artUrl(coverPicture(k.id))}"></span><span><b>${k.name}</b><span
        class="muted small">${off.includes(k.id) ? "Off for you" : "Show me"}</span></span><input type="checkbox" class="switch"
        data-action="cover-seen" data-v="${k.id}" aria-label="Show me ${k.name}" ${off.includes(k.id) ? "" : "checked"}></label>`).joinHtml("")}</div>`;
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

async function toggleSeen(el) {
  const kind = el.dataset.v, before = hiddenBy(state.userId);
  const next = el.checked ? before.filter((k) => k !== kind) : [...new Set([...before, kind])];
  if (PICKABLE.every((k) => next.includes(k))) { el.checked = true; toast("Keep at least one"); return; }
  setKey("coversHidden", state.userId, next);
  try { await api.setCoversHidden(next); } catch (e) {
    setKey("coversHidden", state.userId, before); toast(`Couldn't save: ${friendlyError(e)}`, 5000);
  }
  render();
}

export const actions = {
  "cover-try": (el, ev) => { ev?.preventDefault(); tryCover(el.dataset.v); },
  "cover-pick": (el) => togglePick(el),
  "cover-seen": (el) => toggleSeen(el),
};
