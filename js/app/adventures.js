// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Our adventures: the events' own story, played like Our <year> (review.js's player): how many, each event with its
// most-loved photos, who took the most, the latest night, the medals, and a collage to keep. Event photos and their
// reactions only; nothing from the rest of the app.
import { api, state } from "./state.js";
import { esc, fmtDay, friendlyError, isHidden, partner, partnerName, toast } from "./helpers.js";
import { blurOn } from "./blur.js";
import { puzzleLocked } from "./puzzles.js";
import { reactionsFor } from "./reactions.js";
import { saveBlob } from "./save-photos.js";
import { playStory } from "./review.js";
import { HEART_SVG } from "./new-hearts.js";
import { badgeArt, emojiArt, icon } from "../features/look.js";
import { html, raw } from "../features/html.js";
import { setHTML } from "./patch.js";

/** Event photos that can be shown (blurred and puzzle-locked ones sit it out, as in Our <year>). */
const shown = () => state.eventPhotos.filter((e) => !isHidden(e) && !blurOn(e) && !puzzleLocked(e));
const ofEvent = (id) => shown().filter((e) => e.countdown_id === id);
const loves = (e) => reactionsFor(e.id).length;
const byLove = (a, b) => loves(b) - loves(a) || (a.created_at || "").localeCompare(b.created_at || "");
const pic = (e) => html`<img alt="" data-path="${esc(e.path)}">`;
/** The events with photos, oldest first, like a book. */
const events = () => state.countdowns.filter((c) => ofEvent(c.id).length).sort((a, b) => a.day.localeCompare(b.day));

/** Memories → Events: the card that plays it (once there's an event with photos). */
export function adventuresCard() {
  if (!events().length) return "";
  return html`<section class="review-cards"><button class="card review-card" data-action="play-adventures">
    <span class="review-heart">${icon("hearts", "💞")}</span><b>Our adventures</b><span class="chev">${icon("chev", "›")}</span></button></section>`;
}

function slides() {
  const evs = events(), all = evs.flatMap((c) => ofEvent(c.id)), videos = all.filter((e) => e.video_path).length;
  const out = [];
  // 1. all of them
  out.push(html`<div class="rv-slide rv-intro">
    <div class="rv-mosaic">${[...all].sort(byLove).slice(0, 9).map(pic).joinHtml("")}</div>
    <div class="rv-words"><div class="rv-heart">${HEART_SVG}</div><h1>Our adventures</h1>
      <p>${evs.length} adventure${evs.length === 1 ? "" : "s"} · ${all.length - videos} photo${all.length - videos === 1 ? "" : "s"}${videos
        ? ` · ${videos} video${videos === 1 ? "" : "s"}` : ""}</p></div></div>`);
  // 2. each adventure, its most-loved photos
  for (const c of evs) {
    const best = ofEvent(c.id).sort(byLove).slice(0, 4);
    out.push(html`<div class="rv-slide rv-months"><h2>${emojiArt(c.emoji)} ${esc(c.title)}</h2><p class="rv-sub">${esc(fmtDay(c.day))}</p>
      <div class="rv-grid">${best.map((e) => html`<figure>${pic(e)}</figure>`).joinHtml("")}</div></div>`);
  }
  // 3. who took the most, and the latest night
  const ppl = [[state.userId, "You"], [partner()?.user_id, partnerName()]].filter(([id]) => id);
  const counts = ppl.map(([id, name]) => [name, all.filter((e) => e.user_id === id).length]).sort((a, b) => b[1] - a[1]);
  const late = [...all].filter((e) => e.created_at).sort((a, b) => lateness(b) - lateness(a))[0];
  out.push(html`<div class="rv-slide rv-list rv-awards"><h2>The awards</h2><ol>
    ${counts.length > 1 ? html`<li><span>${emojiArt("📸")} Most photos</span><b>${counts[0][1] === counts[1][1] ? "You both"
      : esc(counts[0][0])}<small>${counts[0][1]}</small></b></li>` : ""}
    ${late ? html`<li><span>${emojiArt("🌙")} Latest night</span><b>${esc(new Date(late.created_at).toLocaleTimeString([], { hour: "numeric",
      minute: "2-digit" }))}<small>${esc(evs.find((c) => c.id === late.countdown_id)?.title || "")}</small></b></li>` : ""}</ol></div>`);
  // 4. the medals earned
  const medals = medalList().filter((m) => m.got);
  if (medals.length) out.push(html`<div class="rv-slide rv-list"><h2>Adventure medals</h2>
    <div class="ms-row rv-medals">${medals.map((m) => html`<span class="badge"><span>${badgeArt(m.id, m.icon)}</span><small>${esc(m.title)}</small></span>`)
      .joinHtml("")}</div></div>`);
  // 5. the end, with the collage to keep
  out.push(html`<div class="rv-slide rv-intro rv-end">
    <div class="rv-mosaic">${[...all].sort(byLove).slice(9, 18).map(pic).joinHtml("")}</div>
    <div class="rv-words"><div class="rv-heart">${HEART_SVG}</div><h1>Here's to the next one</h1><p>More nights out, more us.</p>
      <button class="btn primary rv-save" data-rv="save">${icon("phone", "📲")} Save our adventures</button></div></div>`);
  return out;
}
// how late in the night: 6 pm counts as 0, so 1 am beats 11 pm
const lateness = (e) => (new Date(e.created_at).getHours() + 6) % 24 * 60 + new Date(e.created_at).getMinutes();
let medalList = () => [];
export function setMedalList(fn) { medalList = fn; } // event-photos.js hands over its medals (no import loop)

// ---------- the collage: one picture per adventure ----------
async function saveAdventures(button) {
  button.disabled = true;
  const label = button.innerHTML;
  button.textContent = "Making your collage…";
  try {
    const blob = await draw();
    await saveBlob(blob, "daily-us-our-adventures.jpg");
  } catch (e) { toast(`Couldn't make the collage: ${friendlyError(e)}`, 5000); }
  button.disabled = false;
  setHTML(button, raw(label));
}
async function draw() {
  const W = 1080, H = 1350, PAD = 60, GAP = 14, COLS = 3, evs = events().slice(-12);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  const font = (w, s) => `${w} ${s}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = "#12060c"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fff"; ctx.font = font(800, 84); ctx.textAlign = "center"; ctx.fillText("Our adventures", W / 2, PAD + 80);
  const top0 = PAD + 140, cell = (W - PAD * 2 - GAP * (COLS - 1)) / COLS, rows = Math.ceil(evs.length / COLS);
  const ch = Math.min(cell, (H - top0 - PAD - 40 - GAP * (rows - 1)) / Math.max(rows, 1));
  await Promise.all(evs.map(async (ev, k) => {
    const best = ofEvent(ev.id).sort(byLove)[0], x = PAD + (k % COLS) * (cell + GAP), y = top0 + Math.floor(k / COLS) * (ch + GAP);
    ctx.save(); ctx.beginPath(); ctx.roundRect?.(x, y, cell, ch, 18) ?? ctx.rect(x, y, cell, ch); ctx.clip();
    try {
      const img = await createImageBitmap(await api.loadImage(best.path));
      const s = Math.max(cell / img.width, ch / img.height);
      ctx.drawImage(img, x + (cell - img.width * s) / 2, y + (ch - img.height * s) / 2, img.width * s, img.height * s);
    } catch { ctx.fillStyle = "#2a0c16"; ctx.fillRect(x, y, cell, ch); } // a photo that won't load leaves its spot blank
    const g = ctx.createLinearGradient(0, y + ch - 70, 0, y + ch); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.7)");
    ctx.fillStyle = g; ctx.fillRect(x, y + ch - 70, cell, 70);
    ctx.fillStyle = "#fff"; ctx.font = font(700, 28); ctx.fillText(ev.title.slice(0, 22), x + cell / 2, y + ch - 20);
    ctx.restore();
  }));
  ctx.fillStyle = "#8a7a80"; ctx.font = font(600, 26); ctx.fillText("Daily Us", W / 2, H - PAD / 2);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("the picture couldn't be made"))), "image/jpeg", 0.9));
}

export function playAdventures() {
  if (events().length) playStory(slides(), saveAdventures);
}
export const actions = { "play-adventures": () => { playAdventures(); } };
