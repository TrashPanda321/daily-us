// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The daily mood check-in: tap the mood by your name on Today, one mood per person per day, photo or not
// (supabase moods table, checkin-covers-question.sql). Until that's run, the mood comes from the day's main photo, as before.
import { api, state } from "./state.js";
import { dayLocked, friendlyError, toast, today } from "./helpers.js";
import { MOODS } from "../features/daily.js";
import { emojiArt } from "../features/look.js";
import { html } from "../features/html.js";
import { keepRows, putRow } from "./store.js";
import { logFailure } from "./errors.js";
import { render } from "./views.js";

export const moodsReady = () => Array.isArray(state.moods);

/** Someone's mood for a day. Your partner's stays shut while their day is (today, until you've posted), like their photo. */
export function moodOf(uid, day) {
  if (!uid || (uid !== state.userId && dayLocked(day))) return "";
  if (moodsReady()) return state.moods.find((m) => m.user_id === uid && m.day === day)?.mood || "";
  return state.photos.find((p) => p.user_id === uid && p.day === day)?.mood || "";
}

/** Every mood of one person ({ day, mood }), for the year review and search. */
export function moodsOf(uid) {
  const list = moodsReady() ? state.moods : state.photos;
  return list.filter((m) => m.user_id === uid && m.mood && !(uid !== state.userId && dayLocked(m.day))).map((m) => ({ day: m.day, mood: m.mood }));
}

/** Your mood for today, by your name under your photo: tap it (or the faded face with a +) and a small box of the 12 moods opens under it.
 *  Picking one sets it and closes the box; picking another changes it; tapping the one you have takes it off. Until the moods table is there, just the photo's mood shows. */
export function moodPicker() {
  const mine = moodOf(state.userId, today());
  const blank = html`<span class="mood-blank">${emojiArt(MOODS[0])}</span><b class="mood-plus">+</b>`; // no mood yet: a faded face and a +
  if (!moodsReady()) return emojiArt(mine);
  return html`<details class="mood-pick" id="checkin"><summary class="${mine ? "mood-now" : "mood-add"}"
      aria-label="${mine ? "Your mood today: change it" : "Add your mood for today"}">${mine ? emojiArt(mine) : blank}</summary>
    <div class="mood-row mood-pop" role="group" aria-label="How are you feeling?">${MOODS.map((m) => html`<button
      class="mood ${mine === m ? "on" : ""}" data-action="check-in" data-v="${m}" aria-pressed="${mine === m}">${emojiArt(m)}</button>`).joinHtml("")}</div>
  </details>`;
}

/** A tap anywhere outside an open little box (your mood, the Add and Love notes menus) closes it. */
export function closeBoxesOnTapOutside() {
  document.addEventListener("pointerdown", (e) => {
    for (const d of document.querySelectorAll("details.mood-pick[open], details.add-menu[open]")) if (!d.contains(e.target)) d.open = false;
  }, true);
}

const sameMood = (a, b) => a.user_id === b.user_id && a.day === b.day;

async function checkIn(mood) {
  const day = today(), was = state.moods.find((m) => m.user_id === state.userId && m.day === day) || null;
  const next = was?.mood === mood ? null : mood; // the one you already have: tapping it again takes it off
  const put = (row) => { keepRows("moods", (m) => !(m.user_id === state.userId && m.day === day)); if (row) putRow("moods", row, sameMood); };
  put(next && { user_id: state.userId, day, mood: next, updated_at: new Date().toISOString() }); // shows at once
  render();
  try {
    const row = await api.setMood(day, next);
    put(row);
  } catch (e) {
    put(was);
    toast(`Couldn't save your mood: ${friendlyError(e)}`, 5000);
    logFailure("mood check-in")(e);
  }
  render();
}

// ---------- taps (data-action) ----------
export const actions = {
  "check-in": (el) => { if (moodsReady()) checkIn(el.dataset.v); },
};
