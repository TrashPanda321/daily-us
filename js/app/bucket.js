// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The shared bucket list: things to do together. Either of you adds and ticks off;
// a ticked-off one shows that day's photos. "Surprise me" picks one still to do.
import { api, state } from "./state.js";
import { entries, esc, fmtDay, friendlyError, isHidden, partnerName, toast, today } from "./helpers.js";
import { openOverlay } from "./compose.js";
import { emojiArt, icon } from "../features/look.js";
import { blurOn } from "./blur.js";
import { puzzleLocked } from "./puzzles.js";
import { html } from "../features/html.js";
import { addRow, keepRows, updateRow } from "./store.js";

export const STARTERS = [
  ["🌅", "Watch the sunrise together"], ["⭐", "Stargaze somewhere dark"], ["🚗", "Take a road trip with no plan"],
  ["🏕️", "Go camping"], ["🎢", "Ride a roller coaster"], ["🍳", "Cook a fancy dinner together"],
  ["🎈", "Hot air balloon ride"], ["🏝️", "Beach day, all day"], ["🎤", "Sing karaoke"],
  ["🏞️", "Hike to a waterfall"], ["🎨", "Paint each other"], ["🎡", "Go to a county fair"],
  ["🐬", "See dolphins"], ["🍷", "Wine tasting"], ["🎬", "Drive-in movie"],
  ["🛶", "Go kayaking"], ["💃", "Take a dance class"], ["✈️", "Travel somewhere new"],
  ["🧺", "Picnic in the park"], ["🌌", "See the northern lights"],
];
const EMOJI = ["✨", "💕", "✈️", "🏝️", "🌅", "🎢", "🍳", "🏕️", "🎬", "🍷", "🎤", "🗺️", "🚗", "🎈", "🐬", "🎡"];

const todo = () => state.bucket.filter((b) => !b.done_on).sort((a, b) => a.created_at.localeCompare(b.created_at));
const done = () => state.bucket.filter((b) => b.done_on).sort((a, b) => b.done_on.localeCompare(a.done_on));
const byWho = (id) => (id === state.userId ? "You" : partnerName());

/** The button on Today. */
/** The Bucket list tile on Today, beside Love notes and Games. */
export function bucketButton() {
  const n = todo().length, d = done().length;
  return html`<button class="card today-tile bucket-card" data-action="bucket">${emojiArt("🪣")}<b>Bucket list</b>${state.bucket.length
    ? html`<small class="muted">${n} to go${d ? `, ${d} done` : ""}</small>`
    : ""}</button>`;
}

const head = (title, back = false) => html`<div class="sheet-head">
  ${back ? html`<button class="link" data-action="bucket">${icon("back", "‹")} Back</button>` : html`<span></span>`}<b>${title}</b>
  <button class="link strong" data-action="close-overlay">Done</button></div>`;

/** A photo from that day to show on a ticked-off one (blurred, puzzle-locked and still-hidden ones sit it out). */
function dayPhotos(day) {
  const { mine, theirs } = entries(day);
  return [mine, theirs].filter((p) => p && !isHidden(p) && !blurOn(p) && !puzzleLocked(p));
}

export function showBucket() {
  const left = todo(), did = done();
  const have = new Set(state.bucket.map((b) => b.title.toLowerCase()));
  const starters = STARTERS.filter(([, t]) => !have.has(t.toLowerCase()));
  openOverlay(html`${head("Bucket list")}
    <div class="bucket">
      <div class="bk-top">
        <button class="btn primary" data-action="bucket-add">${icon("plus", "＋")} Add something</button>
        ${left.length ? html`<button class="btn" data-action="bucket-surprise">${icon("sparkles", "🎲")} Surprise me</button>` : ""}
      </div>
      <h3>To do <span class="muted">${left.length}</span></h3>
      ${left.length ? html`<div class="bk-list">${left.map((b) => html`<div class="bk-row">
        <button class="bk-tick" data-action="bucket-tick" data-id="${b.id}" aria-label="Tick off ${esc(b.title)}"></button>
        <button class="bk-item" data-action="bucket-open" data-id="${b.id}"><span
            class="bk-emoji">${emojiArt(b.emoji)}</span><b>${esc(b.title)}</b></button></div>`).joinHtml("")}</div>`
        : html`<p class="muted">Nothing on it yet. Add your own, or tap an idea below.</p>`}
      ${did.length ? html`<h3>Done <span class="muted">${did.length}</span></h3>
      <div class="bk-done">${did.map((b) => {
        const pics = dayPhotos(b.done_on);
        return html`<button class="bk-card" data-action="bucket-open" data-id="${b.id}">
          ${pics.length
            ? html`<span class="bk-pics">${pics.map((p) => html`<img
              alt="" data-path="${esc(p.path)}">`).joinHtml("")}</span>`
            : html`<span class="bk-pics bk-noPic">${emojiArt(b.emoji)}</span>`}
          <b>${emojiArt("✅")} ${esc(b.title)}</b><small>${esc(fmtDay(b.done_on))}</small></button>`;
      }).joinHtml("")}</div>` : ""}
      ${starters.length ? html`<h3>Ideas</h3>
      <div class="bk-ideas">${starters.map(([e, t]) => html`<button
          class="lt-chip" data-action="bucket-starter" data-e="${esc(e)}"
          data-t="${esc(t)}">${emojiArt(e)} ${esc(t)}</button>`).joinHtml("")}</div>` : ""}
    </div>`);
}

/** Add something new, or change one. */
export function bucketForm(id = null) {
  const b = id ? state.bucket.find((x) => x.id === id) : null;
  const pick = b?.emoji || EMOJI[0];
  openOverlay(html`${head(b ? "Change it" : "Add to the list", true)}
    <div class="bucket bk-form" data-id="${b ? b.id : ""}">
      <div class="bk-emojis">${EMOJI.map((e) => html`<button class="bk-emo ${e === pick ? "on" : ""}"
          data-action="bucket-emoji" data-e="${e}">${emojiArt(e)}</button>`).joinHtml("")}</div>
      <input data-bucket-title maxlength="120" placeholder="Something to do together…" value="${esc(b?.title || "")}">
      <button class="btn primary" data-action="bucket-save">${b ? "Save" : "Add it"}</button>
    </div>`);
}

export function pickBucketEmoji(el) {
  document.querySelectorAll(".bk-emo").forEach((x) => x.classList.toggle("on", x === el));
}

async function add(title, emoji) {
  const row = { id: crypto.randomUUID(), title, emoji };
  await api.addBucket(row);
  addRow("bucket", { ...row, created_by: state.userId, done_on: null, done_by: null, created_at: new Date().toISOString() });
}

export async function saveBucket(btn) {
  const form = document.querySelector(".bk-form");
  const title = form.querySelector("[data-bucket-title]").value.trim();
  const emoji = form.querySelector(".bk-emo.on")?.dataset.e || EMOJI[0];
  if (!title) { toast("Write what you want to do"); return; }
  btn.disabled = true;
  try {
    const id = form.dataset.id;
    if (id) {
      await api.updateBucket(id, { title, emoji });
      updateRow(state.bucket.find((x) => x.id === id) || {}, { title, emoji });
    } else await add(title, emoji);
    showBucket();
  } catch (e) { btn.disabled = false; toast(friendlyError(e)); }
}

export async function addStarter(el) {
  el.disabled = true;
  try { await add(el.dataset.t, el.dataset.e); showBucket(); } catch (e) { el.disabled = false; toast(friendlyError(e)); }
}

/** One item: tick it off (on a day you pick), un-tick it, change it or take it off. */
export function openBucket(id) {
  const b = state.bucket.find((x) => x.id === id);
  if (!b) return;
  const pics = b.done_on ? dayPhotos(b.done_on) : [];
  openOverlay(html`${head(b.done_on ? "Done" : "Bucket list", true)}
    <div class="bucket bk-one" data-id="${b.id}">
      <div class="bk-big">${emojiArt(b.emoji)}</div><h2>${esc(b.title)}</h2>
      ${b.done_on ? html`
        <p class="muted">${esc(byWho(b.done_by))} ticked it off · ${esc(fmtDay(b.done_on))}</p>
        ${pics.length
          ? html`<button class="bk-pics big" data-action="open-day"
            data-day="${b.done_on}">${pics.map((p) => html`<img
            alt="" data-path="${esc(p.path)}">`).joinHtml("")}</button>`
          : html`<p class="muted small">No photos that day.</p>`}
        <button class="btn" data-action="bucket-undo" data-id="${b.id}">Not done after all</button>`
      : html`
        <label class="bk-when"><span>We did it on</span><input type="date" data-bucket-day max="${today()}" value="${today()}"></label>
        <p class="muted small">That day's photos go with it.</p>
        <button class="btn primary" data-action="bucket-done" data-id="${b.id}">${emojiArt("✅")} We did it!</button>`}
      <div class="row-btns"><button class="link small" data-action="bucket-edit" data-id="${b.id}">Change</button>
        <button class="link small" data-action="bucket-delete" data-id="${b.id}">Take it off the list</button></div>
    </div>`);
}

export async function markBucket(id, btn, on) {
  const b = state.bucket.find((x) => x.id === id);
  if (!b) return;
  const day = on ? (document.querySelector("[data-bucket-day]")?.value || today()) : null;
  if (btn) btn.disabled = true;
  try {
    await api.updateBucket(id, { done_on: day });
    Object.assign(b, { done_on: day, done_by: day ? state.userId : null });
    if (day) toast("Ticked off!");
    if (day && document.querySelector(".bk-one")) openBucket(id); else showBucket();
  } catch (e) { if (btn) btn.disabled = false; toast(friendlyError(e)); }
}

export async function deleteBucket(id) {
  if (!confirm("Take this off the bucket list?")) return;
  try {
    await api.deleteBucket(id);
    keepRows("bucket", (x) => x.id !== id);
    showBucket();
  } catch (e) { toast(friendlyError(e)); }
}

/** A random one still to do. */
export function surpriseBucket(lastId = "") {
  const left = todo();
  if (!left.length) return;
  const pool = left.length > 1 ? left.filter((b) => b.id !== lastId) : left;
  const b = pool[Math.floor(Math.random() * pool.length)];
  openOverlay(html`${head("Surprise me", true)}
    <div class="bucket bk-one bk-surprise">
      <p class="muted">How about…</p>
      <div class="bk-big">${emojiArt(b.emoji)}</div><h2>${esc(b.title)}</h2>
      <div class="row-btns">${left.length > 1
        ? html`<button class="btn" data-action="bucket-surprise"
          data-last="${b.id}">${icon("sparkles", "🎲")} Another</button>`
        : ""}
        <button class="btn primary" data-action="bucket-open" data-id="${b.id}">Let's do it</button></div>
    </div>`);
}

// ---------- taps (data-action) ----------
export const actions = {
  "bucket": () => { showBucket(); },
  "bucket-add": () => { bucketForm(); },
  "bucket-edit": (el) => { bucketForm(el.dataset.id); },
  "bucket-emoji": (el) => { pickBucketEmoji(el); },
  "bucket-save": (el) => { saveBucket(el); },
  "bucket-starter": (el) => { addStarter(el); },
  "bucket-open": (el) => { openBucket(el.dataset.id); },
  "bucket-tick": (el) => { openBucket(el.dataset.id); },
  "bucket-done": (el) => { markBucket(el.dataset.id, el, true); },
  "bucket-undo": (el) => { markBucket(el.dataset.id, el, false); },
  "bucket-delete": (el) => { deleteBucket(el.dataset.id); },
  "bucket-surprise": (el) => { surpriseBucket(el.dataset.last || ""); },
};
