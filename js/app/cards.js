// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Today's cards: question of the day, on this day, countdowns and milestones.
import { bestStreak, daysUntil, eventMilestones, milestones, onThisDay } from "../features/daily.js";
import { api, imageUrls, state } from "./state.js";
import { entries, extrasOf, esc, fmtDay, parseDay, partner, partnerName, streak, toast, today, friendlyError } from "./helpers.js";
import { dayKey } from "../data/backend.js";
import { moodsOf } from "./checkin.js";
import { HOLIDAYS } from "../features/frames.js";
import { openOverlay } from "./compose.js";
import { todaysQuestion } from "./weather.js";
import { badgeArt, emojiArt, icon } from "../features/look.js";
import { NEXT_CD_KEY } from "../features/lock.js";
import { render } from "./views.js";
import { eventPart, eventStats } from "./event-photos.js";
import { html } from "../features/html.js";
import { saveLocal } from "../features/storage.js";
import { logFailure } from "./errors.js";
import { setHTML } from "./patch.js";
import { addRow, keepRows, setRows } from "./store.js";

// ---------- question of the day ----------
/** A question with its emoji at the end shown as art. */
function questionArt(q) {
  const m = /^(.*\S)\s+(\S+)$/.exec(q);
  return m ? html`${esc(m[1])} ${emojiArt(m[2])}` : esc(q);
}

export function questionCard() {
  return html`<section class="card question"><div class="eyebrow">Today's question</div><b>${questionArt(todaysQuestion())}</b></section>`;
}

// ---------- on this day ----------
export function onThisDayCard() {
  // photos added to a day count too, not only the main ones (v345, his ask: "I went back and added photos")
  const shown = (d, uid) => entries(d)[uid === state.userId ? "mine" : "theirs"] || extrasOf(d, uid).find((e) => e.path && !e.video_path);
  const hits = onThisDay(today(), (d) => state.photos.some((p) => p.day === d) || state.extras.some((e) => e.day === d && e.path && !e.video_path));
  if (!hits.length) return "";
  hits.reverse(); // newest first: A week ago on the left, then A month ago (v347, his ask: "Switch sides with a month ago and a week ago")
  return html`<section class="card otd"><b>On this day</b>
    <div class="otd-row">${hits.map((h) => {
      const pics = [shown(h.day, state.userId), shown(h.day, partner()?.user_id)].filter(Boolean); // a photo from each of you, side by side
      return html`<button class="otd-item${pics.length > 1 ? " two" : ""}" data-action="open-day" data-day="${h.day}">
        <div class="otd-pics">${pics.map((ph) => html`<div class="otd-img"><img
            alt="" data-path="${esc(ph.path)}" ${imageUrls.get(ph.path) ? html`src="${imageUrls.get(ph.path)}"` : ""}></div>`).joinHtml("")}</div>
        <span>${h.label}</span></button>`;
    }).joinHtml("")}</div></section>`;
}

// ---------- countdowns ----------
/** Cards stacked as usual; past a few, they sit in a box you scroll up and down so Today stays short. */
export function scrollBox(itemsHtml, count, kind) {
  const limit = kind === "notes" ? 2 : 3;
  if (count <= limit) return html`<div class="stack-box">${itemsHtml}</div>`;
  return html`<div class="stack-box scroll ${kind}" aria-label="${count} ${kind}, scroll for more">${itemsHtml}</div>
    <div class="scroll-more muted">${icon("scroll", "↕️")} Scroll for all ${count}</div>`;
}

/** When a countdown ends, on this phone's clock: its day at its time, or midnight with no time. */
const cdTarget = (c) => new Date(`${c.day}T${(c.at_time || "00:00").slice(0, 5)}:00`).getTime();
const cdKey = (c) => `${c.day} ${c.at_time || ""}`;
/** The day for countdowns: an event runs on past midnight, so yesterday's stays up until 4 am. */
const EVENT_DAY_HOURS = 4;
export const eventToday = () => dayKey(new Date(Date.now() - EVENT_DAY_HOURS * 3600e3));
const fmtTime = (at) => new Date(`2000-01-01T${at.slice(0, 5)}:00`).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** The days left, then hours, minutes and seconds, or "Today!" once it's reached. */
function cdLeft(target) {
  const ms = target - Date.now();
  if (ms <= 0) return html`<b>${new Date(target).toDateString() === new Date().toDateString() ? "Today! 🎉" : "Happening now 🎉"}</b>`;
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  const pad = (n) => String(n).padStart(2, "0");
  const hms = `${h}h ${pad(m)}m ${pad(s % 60)}s`;
  if (!d) return html`<b class="cd-hms-only">${hms}</b>`; // under a day: just the hours, minutes and seconds
  return html`<b>${d}</b><span>day${d === 1 ? "" : "s"}</span><span class="cd-hms">${hms}</span>`;
}

// Ticks every second while a countdown is on screen; only the numbers change. Each tick is timed for just
// after the clock's next second (not every 1000 ms from whenever it started), so a busy moment can't make
// a second show twice or get skipped.
let ticking = 0;
const nextTick = () => { ticking = setTimeout(tickCountdowns, 1020 - (Date.now() % 1000)); };
function tickCountdowns() {
  const els = document.querySelectorAll(".cd-n[data-at]");
  if (!els.length) { ticking = 0; return; }
  for (const el of els) setHTML(el, cdLeft(Number(el.dataset.at))); // through patch, so a background redraw knows these numbers are ours
  celebrate();
  nextTick();
}

// ---------- when a countdown hits zero ----------
// A burst of hearts with its name, once for each of you (kept with your settings, prefs.js);
// and its hidden message, if one was left, opens now.
export const CELEBRATED_KEY = "daily-us-cd-celebrated";
const celebrated = () => { try { return JSON.parse(localStorage.getItem(CELEBRATED_KEY)) || []; } catch { return []; } };
export const cdReached = (c) => cdTarget(c) <= Date.now();
/** Who has hidden a surprise in a countdown: [you?, your partner?]. */
const surpriseFrom = (c) => [...new Set([...state.cdSurprises, ...state.cdSecrets].filter((s) => s.countdown_id === c.id).map((s) => s.user_id))];
const hasSecret = (c) => surpriseFrom(c).length > 0;
export const mySecret = (c) => state.cdSecrets.find((s) => s.countdown_id === c?.id && s.user_id === state.userId);
const fromWho = (ids) => ids.length > 1 ? "you both" : ids[0] === state.userId ? "you" : partnerName();
function celebrate() {
  if (document.querySelector(".cd-party, #xmas") || document.body.classList.contains("locked")) return; // one at a time; not over the passcode or a gift
  const t = eventToday(), done = celebrated();
  // remembered with its day and time: one moved to a new time goes off again then (and its surprise with it)
  const seen = (x) => `${x.id}@${cdKey(x)}`;
  // its day is today, or yesterday until 4 am (a midnight countdown, like New Year's, goes off at midnight, v338)
  const c = state.countdowns.find((x) => (daysUntil(x.day, today()) === 0 || daysUntil(x.day, t) === 0) && cdReached(x) && !done.includes(seen(x)));
  if (!c) return;
  saveLocal(CELEBRATED_KEY, JSON.stringify([...done, seen(c)].slice(-200)));
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const bits = ["💖", "💕", "🎉", "✨", "💗", c.emoji];
  const el = document.createElement("div");
  el.className = "cd-party";
  el.innerHTML = html`${calm
    ? ""
    : Array.from({ length: 36 }, (_, i) => html`<span
      class="cd-bit" style="left:${(i * 37) % 100}%;animation-delay:${(i % 9) * 0.25}s;animation-duration:${3 + (i % 5) * 0.6}s">${esc(bits[i % bits.length])}</span>`).joinHtml("")}
    <div class="cd-party-card" role="dialog" aria-label="${esc(c.title)} is here">
      <div class="cd-party-emoji">${emojiArt(c.emoji)}</div>
      <b class="cd-party-title">${esc(c.title)}</b>
      <span class="cd-party-sub">It's here! 🎉</span>
      ${hasSecret(c) ? html`<button class="btn primary" data-action="cd-surprise" data-id="${c.id}">${icon("letter", "💌")} Open your surprise</button>` : ""}
      <button class="btn" data-action="cd-party-close">Yay! ${emojiArt("💗")}</button>
    </div>`;
  document.body.appendChild(el);
  navigator.vibrate?.([30, 60, 30]);
}
export const closeParty = () => document.querySelector(".cd-party")?.remove();
/** The surprises on a countdown that has hit zero: yours and your partner's. */
export async function openSurprise(id, fromList = false) {
  const c = state.countdowns.find((x) => x.id === id);
  if (!c || !cdReached(c)) return;
  surpriseFromList = fromList;
  closeParty();
  setRows("cdSecrets", await api.listSecrets().catch((e) => { logFailure("countdown: load surprises")(e);
    return state.cdSecrets; })); // your partner's comes down once its day has come
  const rows = state.cdSecrets.filter((s) => s.countdown_id === id).sort((a, b) => (a.user_id === state.userId) - (b.user_id === state.userId)); // theirs first
  // From Countdowns it opens locked: what was said shows, and changing it takes the Edit button on top.
  const head = fromList ? viewHead(c, fromList) : html`<div class="sheet-head"><span></span><b>${emojiArt(c.emoji)} ${esc(c.title)}</b><button
    class="link" data-action="close-overlay">Done</button></div>`;
  openOverlay(html`
    ${head}
    <div class="sheet-scroll cd-surprise">
      ${fromList ? html`<p class="muted cd-when">${esc(fmtDay(c.day))}${c.at_time ? html` · ${esc(fmtTime(c.at_time))}` : ""}</p>` : ""}
      ${eventPart(c)}
      ${rows.length ? rows.map((s) => html`<div class="cd-surprise-one">
        <span class="muted">${icon("letter", "💌")} ${s.user_id === state.userId ? "Your surprise" : html`A surprise from ${esc(partnerName())}`}</span>
        ${s.path
          ? html`<img class="cd-secret-img" alt="" data-path="${esc(s.path)}"
            ${imageUrls.get(s.path) ? html`src="${imageUrls.get(s.path)}"` : ""}>`
          : ""}
        ${s.body ? html`<p class="cd-secret-text">${esc(s.body)}</p>` : ""}
        ${replyPart(c, s)}</div>`).joinHtml("") : html`<p
            class="muted">${fromList && !hasSecret(c) ? "No surprises were hidden in this one." : "Couldn't open it right now. Try again in a moment."}</p>`}
    </div>`);
}

let surpriseFromList = false; // reopened the same way after an answer is sent
/** A countdown opened to look at: Back to the list (or Done, from Today), Edit on the right. */
const viewHead = (c, from) => html`<div class="sheet-head">${from === "today"
  ? html`<button class="link" data-action="close-overlay">Done</button>`
  : html`<button class="link" data-action="manage-countdowns">${icon("back", "‹")} Back</button>`}<b>${emojiArt(c.emoji)} ${esc(c.title)}</b><button
    class="link" data-action="edit-countdown" data-id="${c.id}">Edit</button></div>`;
/** Tapping a countdown opens it to look at first; changing it takes the Edit button on top. */
export function viewCountdown(id, from = "list") {
  const c = state.countdowns.find((x) => x.id === id);
  if (!c) return;
  if (cdReached(c)) { openSurprise(id, from); return; }
  const mine = mySecret(c), theirs = surpriseFrom(c).some((u) => u !== state.userId);
  openOverlay(html`${viewHead(c, from)}
    <div class="sheet-scroll cd-surprise cd-view">
      <div class="cd-hero">${emojiArt(c.emoji)}</div>
      <p class="muted cd-when">${esc(fmtDay(c.day))}${c.at_time ? html` · ${esc(fmtTime(c.at_time))}` : ""}</p>
      <div class="cd-n cd-big" data-at="${cdTarget(c)}">${cdLeft(cdTarget(c))}</div>
      ${theirs ? html`<p class="muted">${icon("lock", "🔒")} ${esc(partnerName())} hid a surprise in this one. It opens when it hits zero.</p>` : ""}
      ${mine ? html`<div class="cd-surprise-one"><span class="muted">${icon("letter", "💌")} Your surprise (only you see it until then)</span>
        ${mine.path ? html`<img class="cd-secret-img" alt="" data-path="${esc(mine.path)}" ${imageUrls.get(mine.path) ? html`src="${imageUrls.get(mine.path)}"` : ""}>` : ""}
        ${mine.body ? html`<p class="cd-secret-text">${esc(mine.body)}</p>` : ""}</div>` : ""}
    </div>`);
  if (!ticking) nextTick();
}
/** Under a surprise: theirs to you gets your answer (write it, or change it); yours shows their answer. */
function replyPart(c, s) {
  if (!state.cdReplies) return ""; // the database can't keep answers yet
  const theirs = s.user_id !== state.userId;
  const r = state.cdReplies.find((x) => x.countdown_id === c.id && x.to_user === s.user_id && x.user_id !== s.user_id);
  if (!theirs) return r
    ? html`<div class="cd-reply"><span class="muted">${icon("letter", "💌")} ${esc(partnerName())} answered</span><p class="cd-secret-text">${esc(r.body)}</p></div>`
    : html`<p class="muted small cd-reply">No answer from ${esc(partnerName())} yet.</p>`;
  return html`<form class="cd-reply" data-cd-reply="${c.id}" data-to="${s.user_id}">
    <label><span class="muted">${r ? "Your answer" : html`Answer ${esc(partnerName())}`}</span><textarea name="reply" rows="3" maxlength="1000"
      placeholder="Write back…">${r ? esc(r.body) : ""}</textarea></label>
    <button class="btn primary" type="button" data-action="cd-reply">${r ? "Change my answer" : "Send"}</button></form>`;
}
/** The hidden-photo button says when a photo's been picked (the browser's own "No file chosen" is hidden). */
export function cdPicPicked(input) {
  const label = input.closest("label")?.querySelector("[data-cd-pic-label]");
  if (label) setHTML(label, input.files?.[0] ? html`Hidden photo added ${icon("check", "✓")}` : "Add a hidden photo");
}
/** Sends your answer to your partner's surprise. */
async function sendReply(btn) {
  const f = btn.closest("form[data-cd-reply]"), body = f?.reply.value.trim();
  if (!f || !body) return;
  btn.disabled = true;
  try {
    const row = await api.saveReply(f.dataset.cdReply, f.dataset.to, body);
    setRows("cdReplies", [...(state.cdReplies || []).filter((x) => !(x.countdown_id === row.countdown_id && x.user_id === row.user_id)), row]);
    toast("Sent 💌");
    openSurprise(f.dataset.cdReply, surpriseFromList);
  } catch (e) { toast(friendlyError(e)); } finally { btn.disabled = false; } // kept in the box to try again
}

/** Keep the next countdown on this phone so the lock screen can show it before the app loads. */
function saveNextCountdown(up) {
  const c = up.find((x) => cdTarget(x) > Date.now());
  try {
    if (c) localStorage.setItem(NEXT_CD_KEY, JSON.stringify({ title: c.title, emoji: c.emoji, at: cdTarget(c) }));
    else localStorage.removeItem(NEXT_CD_KEY);
  } catch {} // storage full or off: the lock screen just won't show it
}

export function countdownsCard() {
  const t = eventToday();
  const up = state.countdowns.filter((c) => daysUntil(c.day, t) >= 0).sort((a, b) => cdKey(a).localeCompare(cdKey(b)));
  if (up.length && !ticking) nextTick();
  if (up.length) setTimeout(celebrate, 0);
  saveNextCountdown(up);
  const row = (c) => {
    const at = cdTarget(c);
    const secret = hasSecret(c)
      ? (cdReached(c)
      ? html`<button class="link cd-open" data-action="cd-surprise"
        data-id="${c.id}">${icon("letter", "💌")} Open the surprise</button>`
      : html`<span class="muted"> · ${icon("lock", "🔒")} surprise from ${esc(fromWho(surpriseFrom(c)))}</span>`)
      : "";
    return html`<div class="cd" role="button" tabindex="0" data-action="view-countdown" data-from="today"
        data-id="${c.id}" aria-label="Open ${esc(c.title)}"><span
        class="cd-emoji">${emojiArt(c.emoji)}</span>
      <div class="cd-text"><b>${esc(c.title)}</b><span class="muted">${esc(fmtDay(c.day))}${c.at_time ? html`
        · ${esc(fmtTime(c.at_time))}` : ""}${cdReached(c) ? "" : secret}</span>${cdReached(c) ? secret : ""}</div>
      <div class="cd-n" data-at="${at}">${cdLeft(at)}</div></div>`;
  };
  if (!up.length) return html`<section class="card card-tap countdowns">
    <button class="link cd-manage" data-action="manage-countdowns">${icon("hourglass", "⏳")} Add a countdown:
      your next date, a trip, an anniversary…</button></section>`;
  // Like the bucket list: the heading opens them all (and New countdown); under it, the next two show
  // and the rest scroll up into view in the same box.
  if (up.length > 2) setTimeout(fitTwo, 0);
  return html`<section class="card countdowns">
    <button class="link cd-manage cd-head" data-action="manage-countdowns">${icon("hourglass", "⏳")} Countdowns <span
      class="muted">· ${up.length} coming up</span></button>
    <div class="stack-box${up.length > 2 ? " scroll cd-scroll" : ""}">${up.map(row).joinHtml("")}</div>
  </section>`;
}
/** The countdown box on Today is as tall as its first two. */
function fitTwo() {
  const box = document.querySelector(".cd-scroll"), second = box?.children[1];
  if (second) box.style.maxHeight = `${second.offsetTop - box.firstElementChild.offsetTop + second.offsetHeight + 4}px`;
}

export const CD_EMOJI = ["💕", "✈️", "💍", "🎂", "🏖️", "🎄", "🎉", "🍷", "🏡", "🎟️", "📅"];
/** The countdowns list; with an id the form edits that countdown, with "new" it adds one. */
export function manageCountdowns(editId) {
  const t = today();
  const ed = state.countdowns.find((c) => c.id === editId);
  const emojis = ed && !CD_EMOJI.includes(ed.emoji) ? [...CD_EMOJI, ed.emoji] : CD_EMOJI;
  const pick = ed ? ed.emoji : CD_EMOJI[0];
  const all = state.countdowns.slice().sort((a, b) => cdKey(a).localeCompare(cdKey(b)));
  const coming = all.filter((c) => !cdReached(c)), past = all.filter(cdReached).reverse(); // newest past date first
  const when = (c) => html`${esc(fmtDay(c.day))}${c.at_time ? html` ${esc(fmtTime(c.at_time))}` : ""}`;
  const comingRow = (c) => {
    const n = daysUntil(c.day, t);
    return html`<div class="row"><span class="cd-tap" role="button"
        tabindex="0" data-action="view-countdown" data-id="${c.id}">${emojiArt(c.emoji)} ${esc(c.title)}<small
        class="muted cd-sub">${when(c)}${n === 0 ? " · today" : ` · ${n}d`}</small></span>
      <span class="cd-acts"><button class="link" data-action="edit-countdown" data-id="${c.id}">Edit</button>
      <button class="link danger-link" data-action="delete-countdown" data-id="${c.id}">Delete</button></span></div>`;
  };
  // A date that's been and gone opens locked (its surprises and answers); Edit is inside, on top.
  const pastRow = (c) => html`<div class="row"><span class="cd-tap" role="button"
      tabindex="0" data-action="view-countdown" data-id="${c.id}">${emojiArt(c.emoji)} ${esc(c.title)}<small
      class="muted cd-sub">${when(c)}</small></span>
    <span class="cd-acts"><button class="link danger-link" data-action="delete-countdown" data-id="${c.id}">Delete</button></span></div>`;
  // Two screens: the list (a New countdown button, then the coming and past dates, each folding away),
  // and the form, opened by New countdown or Edit (or straight away when there are none yet).
  if (ed || editId === "new" || !all.length) {
    openOverlay(html`
      <div class="sheet-head">${all.length
        ? html`<button class="link" data-action="manage-countdowns">${icon("back", "‹")} Back</button>`
        : html`<span></span>`}<b>${ed ? "Edit countdown" : "New countdown"}</b><button class="link" data-action="close-overlay">Done</button></div>
      <div class="sheet-scroll">${formPart()}</div>`);
    return;
  }
  openOverlay(html`
    <div class="sheet-head"><span></span><b>Countdowns</b><button class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll">
      <button class="btn primary cd-new" data-action="new-countdown">${icon("plus", "➕")} New countdown</button>
      ${coming.length ? html`<details class="card list cd-fold cd-coming" open>
        <summary>${icon("hourglass", "⏳")} Coming up <span class="muted">(${coming.length})</span></summary>
        ${coming.map(comingRow).joinHtml("")}</details>` : ""}
      ${past.length ? html`<details class="card list cd-fold cd-past">
        <summary>${emojiArt("💕")} Our past dates <span class="muted">(${past.length})</span></summary>
        ${past.map(pastRow).joinHtml("")}</details>` : ""}
    </div>`);
  function formPart() {
    return html`
      <form class="card form" data-countdown-form ${ed ? html`data-id="${ed.id}"` : ""}>
        ${ed ? html`<b>Editing ${esc(ed.title)}</b>` : ""}
        <label>What are you counting down to?<input name="title"
            maxlength="80" placeholder="Seeing each other" value="${ed ? esc(ed.title) : ""}"
            required></label>
        <label>Date<input name="day" type="date" ${ed ? html`value="${esc(ed.day)}"` : html`min="${t}"`} required></label>
        <label>Time <span class="muted">(optional, blank is midnight)</span><input
            name="at_time" type="time" value="${ed?.at_time ? esc(ed.at_time.slice(0, 5)) : ""}"></label>
        <div class="emoji-pick">${emojis.map((e) => html`<label><input
            type="radio" name="emoji" value="${esc(e)}" ${e === pick ? "checked" : ""}><span>${emojiArt(e)}</span></label>`).joinHtml("")}</div>
        ${(() => {
          const mine = mySecret(ed), theirs = ed && surpriseFrom(ed).some((u) => u !== state.userId);
          return html`${theirs
            ? html`<p class="muted small">${icon("lock", "🔒")} ${esc(partnerName())} hid a surprise in this one too. It opens when it hits zero.</p>`
            : ""}
            <label>${icon("letter", "💌")} Your hidden message <span
                class="muted">(optional, only you see it until it hits zero)</span><textarea
                name="secret" rows="3" maxlength="1000" placeholder="Something sweet for when it's here…">${mine?.body ? esc(mine.body) : ""}</textarea></label>
            <label class="btn cd-secret-pick">${icon("camera", "📷")} <span data-cd-pic-label>${mine?.path
                ? "Change your hidden photo" : "Add a hidden photo"}</span><input class="file" name="secret_photo" data-cd-pic
                type="file" accept="image/*"></label>
            ${mine?.path ? html`<label class="check-row"><input type="checkbox" name="secret_remove"> Remove your hidden photo</label>` : ""}`;
        })()}
        <button class="btn primary" type="submit">${ed ? "Save changes" : "Add countdown"}</button>
      </form>`;
  }
}

// ---------- milestones ----------
/** The days you both posted a main photo, in order. */
function bothDays() {
  const byDay = {};
  for (const p of state.photos) (byDay[p.day] ||= new Set()).add(p.user_id);
  return Object.keys(byDay).filter((d) => byDay[d].size >= 2).sort();
}
const dayKeyOf = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
/** Of the days you both posted, the ones that were a holiday's main day (Christmas, Valentine's…). */
const holidayDays = (both) => both.filter((d) => HOLIDAYS.some((h) => h.date && dayKeyOf(h.date(Number(d.slice(0, 4)))) === d));
/** Reactions on the home side: those on event photos stay with the event (they count in its own medals). */
const homeReactions = () => { const ev = new Set(state.eventPhotos.map((e) => e.id)); return state.reactions.filter((r) => !ev.has(r.item_id)); };
/** Everything a milestone counts, each kind as a list (sorted by when), so a badge can say the day it was earned. */
function milestoneLists() {
  const both = bothDays(), all = [...state.photos, ...state.extras];
  const at = (x) => x.created_at || (x.day ? `${x.day}T12:00` : "");
  const sorted = (list, key = at) => list.map(key).filter(Boolean).sort();
  const moods = [state.userId, partner()?.user_id].filter(Boolean).flatMap((u) => moodsOf(u).map((m) => m.day));
  return {
    together: both, photos: sorted(all), voice: sorted(all.filter((x) => x.audio_path)), trips: sorted(state.trips),
    reactions: sorted(homeReactions()), notes: sorted(state.notes), dayNotes: sorted(state.dayNotes), moods: moods.sort(),
    letters: sorted(state.letters || []), bucket: sorted((state.bucket || []).filter((b) => b.done_on), (b) => b.done_on),
    games: sorted(state.gameAnswers || []), holidays: holidayDays(both), pups: sorted(state.pupTags || []),
  };
}
export function milestoneStats() {
  const L = milestoneLists(), first = L.together[0];
  const counts = Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v.length]));
  return { ...counts, streak: streak(), best: bestStreak(L.together),
    months: first ? Math.max(0, Math.round((parseDay(today()) - parseDay(first)) / 864e5)) : 0 };
}

/** Every milestone, and whether you have it: once earned it stays earned (on the account, MS_KEY), even if a
 *  count goes back down later (a mood taken off, a photo deleted, a streak broken). */
function milestonesNow() {
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(MS_KEY)) || []; } catch {} // unreadable: only what the counts say
  return milestones(milestoneStats()).map((m) => (m.got || !seen.includes(m.id) ? m : { ...m, got: true }));
}

export function milestonesCard() {
  const ms = milestonesNow();
  const got = ms.filter((m) => m.got);
  const left = ms.filter((m) => !m.got); // the ones you don't have yet: scroll along to see them all
  if (!got.length && !left.length) return "";
  return html`<section class="card milestones"><div class="ms-head"><b>Milestones</b><span class="muted">${got.length} / ${ms.length}</span></div>
    <div class="ms-row">${got.map((m) => html`<button class="badge"
        data-action="milestone" data-id="${m.id}"><span>${badgeArt(m.id, m.icon)}</span><small>${esc(m.title)}</small></button>`).joinHtml("")}
    ${left.map((m, i) => html`<button class="badge next" data-action="milestone"
        data-id="${m.id}"><span>${badgeArt(m.id, m.icon)}</span><small>${i ? "" : "Next: "}${esc(m.title)}</small></button>`).joinHtml("")}</div></section>`;
}

/** A badge's own page: what it is, and how close you are. */
// the day a milestone was reached: the goal-th day, photo, reaction… in order
function earnedOn(m) {
  const L = milestoneLists(), both = L.together;
  let when;
  if (m.kind === "best") {
    let run = 0, prev = null;
    for (const d of both) {
      const n = Math.round(parseDay(d) / 864e5);
      run = prev !== null && n === prev + 1 ? run + 1 : 1; prev = n;
      if (run >= m.goal) { when = d; break; }
    }
  } else if (m.kind === "months") {
    if (both[0]) { const d = parseDay(both[0]); d.setDate(d.getDate() + m.goal); when = dayKeyOf(d); }
  } else when = L[m.kind]?.[m.goal - 1];
  if (!when) return "";
  const d = /^\d{4}-\d\d-\d\d$/.test(when) ? parseDay(when) : new Date(when);
  return isNaN(d) ? "" : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function openMilestone(id) {
  const m = milestonesNow().find((x) => x.id === id);
  if (!m) return;
  const have = m.got ? m.goal : Math.min(m.have, m.goal), pct = Math.round((have / m.goal) * 100);
  const on = m.got ? earnedOn(m) : "";
  openOverlay(html`
    <div class="sheet-head"><span></span><b>Milestone</b><button class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll"><div class="card ms-page ${m.got ? "got" : ""}">
      <span class="ms-big">${badgeArt(m.id, m.icon)}</span>
      <h2>${esc(m.title)}</h2>
      <p class="ms-status">${m.got ? html`Earned 🎉${on ? html` on ${esc(on)}` : ""}` : "Not yet"}</p>
      <div class="ms-bar"><i style="width:${pct}%"></i></div>
      <p class="muted">${esc(m.how)}: <b>${m.have.toLocaleString()}</b> of ${m.goal.toLocaleString()}</p>
    </div></div>`);
}

export const MS_KEY = "daily-us-milestones-seen";
export function celebrateMilestones() {
  if (!state.members.length) return;
  const got = [...milestones(milestoneStats()), ...eventMilestones(eventStats())].filter((m) => m.got); // the events' own medals too
  const seenRaw = localStorage.getItem(MS_KEY);
  let seen = [];
  try { seen = JSON.parse(seenRaw) || []; } catch {} // unreadable: start fresh
  // once seen, always seen: a streak that breaks, or a load that comes back short, doesn't celebrate it again
  localStorage.setItem(MS_KEY, JSON.stringify([...new Set([...seen, ...got.map((m) => m.id)])]));
  if (seenRaw === null) return; // first time: don't celebrate old ones
  const fresh = got.filter((m) => !seen.includes(m.id));
  if (!fresh.length) return;
  toast(`${fresh[0].icon} New milestone: ${fresh[0].title}!`, 5000);
  confetti();
}

export function confetti() {
  const box = document.createElement("div");
  box.className = "confetti";
  box.innerHTML = Array.from({ length: 36 }, (_, i) =>
    html`<i style="left:${Math.random() * 100}%;animation-delay:${Math.random() * 0.6}s;background:${["#f4577e", "#ffd23f", "#4fc3f7", "#7ed957", "#b388ff"][i % 5]}"></i>`).joinHtml("");
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3500);
}

// ---------- taps (data-action) ----------
export const actions = {
  "milestone": (el) => { openMilestone(el.dataset.id); },
  "manage-countdowns": () => { manageCountdowns(); },
  "edit-countdown": (el) => { manageCountdowns(el.dataset.id); },
  "new-countdown": () => { manageCountdowns("new"); },
  "cd-surprise": (el) => { openSurprise(el.dataset.id); },
  "view-countdown": (el) => { viewCountdown(el.dataset.id, el.dataset.from || "list"); },
  "cd-reply": (el) => { sendReply(el); },
  "cd-party-close": () => {
    closeParty(); render();
  },
  "delete-countdown": async (el) => {
    const c = state.countdowns.find((x) => x.id === el.dataset.id);
    if (!c || !confirm(`Delete "${c.title}"?`)) return;
    keepRows("countdowns", (x) => x.id !== c.id);
    try {
      await api.remove("countdowns", c);
      const mine = mySecret(c);
      if (mine?.path) api.removeFiles?.([mine.path])?.catch(logFailure("countdown: remove the old picture"));
      keepRows("cdSecrets", (s) => s.countdown_id !== c.id);
    } catch (e) { addRow("countdowns", c); toast(friendlyError(e)); }
    manageCountdowns(); render();
  },
};
