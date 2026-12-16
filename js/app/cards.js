// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Today's cards: question of the day, on this day, countdowns and milestones.
import { bestStreak, daysUntil, milestones, onThisDay, questionFor } from "../features/daily.js";
import { imageUrls, state } from "./state.js";
import { entries, esc, fmtDay, streak, toast, today } from "./helpers.js";
import { openOverlay } from "./compose.js";
import { badgeArt, icon } from "../features/look.js";
import { NEXT_CD_KEY } from "../features/lock.js";

// ---------- question of the day ----------
export function questionCard() {
  return `<section class="card question"><div class="eyebrow">Today's question</div><b>${esc(questionFor(today()))}</b></section>`;
}

// ---------- on this day ----------
export function onThisDayCard() {
  const hits = onThisDay(today(), (d) => state.photos.some((p) => p.day === d));
  if (!hits.length) return "";
  return `<section class="card otd"><b>On this day</b>
    <div class="otd-row">${hits.map((h) => {
      const { mine, theirs } = entries(h.day);
      const pics = [mine, theirs].filter(Boolean); // a photo from each of you, side by side
      return `<button class="otd-item${pics.length > 1 ? " two" : ""}" data-action="open-day" data-day="${h.day}">
        <div class="otd-pics">${pics.map((ph) => `<div class="otd-img"><img alt="" data-path="${esc(ph.path)}" ${imageUrls.get(ph.path) ? `src="${imageUrls.get(ph.path)}"` : ""}></div>`).join("")}</div>
        <span>${h.label}</span></button>`;
    }).join("")}</div></section>`;
}

// ---------- countdowns ----------
/** Cards stacked as usual; past a few, they sit in a box you scroll up and down so Today stays short. */
export function scrollBox(itemsHtml, count, kind) {
  const limit = kind === "notes" ? 2 : 3;
  if (count <= limit) return `<div class="stack-box">${itemsHtml}</div>`;
  return `<div class="stack-box scroll ${kind}" aria-label="${count} ${kind}, scroll for more">${itemsHtml}</div>
    <div class="scroll-more muted">${icon("scroll", "↕️")} Scroll for all ${count}</div>`;
}

/** When a countdown ends, on this phone's clock: its day at its time, or midnight with no time. */
const cdTarget = (c) => new Date(`${c.day}T${(c.at_time || "00:00").slice(0, 5)}:00`).getTime();
const cdKey = (c) => `${c.day} ${c.at_time || ""}`;
const fmtTime = (at) => new Date(`2000-01-01T${at.slice(0, 5)}:00`).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** The days left, then hours, minutes and seconds, or "Today!" once it's reached. */
function cdLeft(target) {
  const ms = target - Date.now();
  if (ms <= 0) return "<b>Today! 🎉</b>";
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  const pad = (n) => String(n).padStart(2, "0");
  const hms = `${h}h ${pad(m)}m ${pad(s % 60)}s`;
  if (!d) return `<b class="cd-hms-only">${hms}</b>`; // under a day: just the hours, minutes and seconds
  return `<b>${d}</b><span>day${d === 1 ? "" : "s"}</span><span class="cd-hms">${hms}</span>`;
}

// Ticks every second while a countdown is on screen; only the numbers change.
let ticking = 0;
function tickCountdowns() {
  const els = document.querySelectorAll(".cd-n[data-at]");
  if (!els.length) { clearInterval(ticking); ticking = 0; return; }
  for (const el of els) el.innerHTML = cdLeft(Number(el.dataset.at));
}

/** Keep the next countdown on this phone so the lock screen can show it before the app loads. */
function saveNextCountdown(up) {
  const c = up.find((x) => cdTarget(x) > Date.now());
  try {
    if (c) localStorage.setItem(NEXT_CD_KEY, JSON.stringify({ title: c.title, emoji: c.emoji, at: cdTarget(c) }));
    else localStorage.removeItem(NEXT_CD_KEY);
  } catch {}
}

export function countdownsCard() {
  if (!state.mods) return "";
  const t = today();
  const up = state.countdowns.filter((c) => daysUntil(c.day, t) >= 0).sort((a, b) => cdKey(a).localeCompare(cdKey(b)));
  if (up.length && !ticking) ticking = setInterval(tickCountdowns, 1000);
  saveNextCountdown(up);
  const row = (c) => {
    const at = cdTarget(c);
    return `<div class="cd"><span class="cd-emoji">${esc(c.emoji)}</span>
      <div class="cd-text"><b>${esc(c.title)}</b><span class="muted">${esc(fmtDay(c.day))}${c.at_time ? ` · ${esc(fmtTime(c.at_time))}` : ""}</span></div>
      <div class="cd-n" data-at="${at}">${cdLeft(at)}</div></div>`;
  };
  if (!up.length) return `<section class="card countdowns">
    <button class="link cd-manage" data-action="manage-countdowns">${icon("hourglass", "⏳")} Add a countdown: your next date, a trip, an anniversary…</button></section>`;
  const more = up.length - 1;
  // the next one stays out; the rest fold into one button
  return `<section class="card countdowns">
    <div class="stack-box">${row(up[0])}</div>
    <details class="add-menu cd-menu">
      <summary class="btn">${icon("hourglass", "⏳")} ${more ? `${more} more countdown${more === 1 ? "" : "s"}` : "Countdowns"}</summary>
      <div class="add-list">${up.slice(1).map((c) => `<div class="add-item cd-item">${row(c)}</div>`).join("")}
        <button class="add-item" data-action="manage-countdowns">${icon("pencil", "✏️")} Manage countdowns</button></div>
    </details>
  </section>`;
}

export const CD_EMOJI = ["💕", "✈️", "💍", "🎂", "🏖️", "🎄", "🎉", "🍷", "🏡", "🎟️", "📅"];
/** The countdowns list and form; with an id, the form edits that countdown instead of adding one. */
export function manageCountdowns(editId) {
  const t = today();
  const ed = state.countdowns.find((c) => c.id === editId);
  const emojis = ed && !CD_EMOJI.includes(ed.emoji) ? [...CD_EMOJI, ed.emoji] : CD_EMOJI;
  const pick = ed ? ed.emoji : CD_EMOJI[0];
  const all = state.countdowns.slice().sort((a, b) => cdKey(a).localeCompare(cdKey(b)));
  openOverlay(`
    <div class="sheet-head"><span></span><b>Countdowns</b><button class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll">
      ${all.length ? `<div class="card list">${all.map((c) => {
        const n = daysUntil(c.day, t);
        return `<div class="row"><span class="cd-tap" role="button" tabindex="0" data-action="edit-countdown" data-id="${c.id}">${esc(c.emoji)} ${esc(c.title)} <span class="muted">· ${esc(fmtDay(c.day))}${c.at_time ? ` ${esc(fmtTime(c.at_time))}` : ""}${n < 0 ? " (past)" : n === 0 ? " · today" : ` · ${n}d`}</span></span>
          <span class="cd-acts"><button class="link" data-action="edit-countdown" data-id="${c.id}">Edit</button>
          <button class="link danger-link" data-action="delete-countdown" data-id="${c.id}">Delete</button></span></div>`;
      }).join("")}</div>` : ""}
      <form class="card form" data-countdown-form ${ed ? `data-id="${ed.id}"` : ""}>
        ${ed ? `<b>Editing ${esc(ed.title)}</b>` : ""}
        <label>What are you counting down to?<input name="title" maxlength="80" placeholder="Seeing each other" value="${ed ? esc(ed.title) : ""}" required></label>
        <label>Date<input name="day" type="date" ${ed ? `value="${esc(ed.day)}"` : `min="${t}"`} required></label>
        ${state.cdTime ? `<label>Time <span class="muted">(optional, blank is midnight)</span><input name="at_time" type="time" value="${ed?.at_time ? esc(ed.at_time.slice(0, 5)) : ""}"></label>` : ""}
        <div class="emoji-pick">${emojis.map((e) => `<label><input type="radio" name="emoji" value="${esc(e)}" ${e === pick ? "checked" : ""}><span>${esc(e)}</span></label>`).join("")}</div>
        <button class="btn primary" type="submit">${ed ? "Save changes" : "Add countdown"}</button>
        ${ed ? `<button class="link" type="button" data-action="manage-countdowns">Cancel</button>` : ""}
      </form>
    </div>`);
}

// ---------- milestones ----------
export function milestoneStats() {
  const byDay = {};
  for (const p of state.photos) (byDay[p.day] ||= new Set()).add(p.user_id);
  const both = Object.keys(byDay).filter((d) => byDay[d].size >= 2);
  const all = [...state.photos, ...state.extras];
  return {
    streak: streak(), best: bestStreak(both), together: both.length, photos: all.length,
    voice: all.filter((x) => x.audio_path).length, trips: state.trips.length, reactions: state.reactions.length,
  };
}

export function milestonesCard() {
  const ms = milestones(milestoneStats());
  const got = ms.filter((m) => m.got);
  const left = ms.filter((m) => !m.got); // the ones you don't have yet: scroll along to see them all
  if (!got.length && !left.length) return "";
  return `<section class="card milestones"><div class="ms-head"><b>Milestones</b><span class="muted">${got.length} / ${ms.length}</span></div>
    <div class="ms-row">${got.map((m) => `<button class="badge" data-action="milestone" data-id="${m.id}"><span>${badgeArt(m.id, m.icon)}</span><small>${esc(m.title)}</small></button>`).join("")}
    ${left.map((m, i) => `<button class="badge next" data-action="milestone" data-id="${m.id}"><span>${badgeArt(m.id, m.icon)}</span><small>${i ? "" : "Next: "}${esc(m.title)}</small></button>`).join("")}</div></section>`;
}

/** A badge's own page: what it is, and how close you are. */
export function openMilestone(id) {
  const m = milestones(milestoneStats()).find((x) => x.id === id);
  if (!m) return;
  const have = Math.min(m.have, m.goal), pct = Math.round((have / m.goal) * 100);
  openOverlay(`
    <div class="sheet-head"><span></span><b>Milestone</b><button class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll"><div class="card ms-page ${m.got ? "got" : ""}">
      <span class="ms-big">${badgeArt(m.id, m.icon)}</span>
      <h2>${esc(m.title)}</h2>
      <p class="ms-status">${m.got ? "Earned 🎉" : "Not yet"}</p>
      <div class="ms-bar"><i style="width:${pct}%"></i></div>
      <p class="muted">${esc(m.how)}: <b>${m.have.toLocaleString()}</b> of ${m.goal.toLocaleString()}</p>
    </div></div>`);
}

export const MS_KEY = "daily-us-milestones-seen";
export function celebrateMilestones() {
  if (!state.members.length) return;
  const got = milestones(milestoneStats()).filter((m) => m.got);
  const seenRaw = localStorage.getItem(MS_KEY);
  let seen = [];
  try { seen = JSON.parse(seenRaw) || []; } catch {}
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
    `<i style="left:${Math.random() * 100}%;animation-delay:${Math.random() * 0.6}s;background:${["#f4577e", "#ffd23f", "#4fc3f7", "#7ed957", "#b388ff"][i % 5]}"></i>`).join("");
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 3500);
}
