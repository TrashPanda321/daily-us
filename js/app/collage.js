// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Week and month recaps, and saving them as a collage picture.
import { drawCollage, monthGrid, periodDays, periodKeyFor, periodLabel, periodStats, periodTitle, shiftPeriod } from "../features/recaps.js";
import { api, state } from "./state.js";
import { esc, fmtDay, friendlyError, isHidden, itemsOf, me, parseDay, partner, partnerName, toast, today } from "./helpers.js";
import { blurredPaths } from "./blur.js";
import { openOverlay } from "./compose.js";
import { saveBlob, saveSetButton } from "./save-photos.js";
import { SLIDESHOW_MIN, slideshowButton, playSlideshow } from "./slideshow.js";
import { dayPair, monthCalendar, moodCalendar, thumb, weekGrid } from "./views.js";
import { icon } from "../features/look.js";
import { cycleKey, cycleMarks, cycleMonthsAhead } from "./cycle.js";
import { html } from "../features/html.js";
import { setRows } from "./store.js";
import { setHTML } from "./patch.js";

// ---------- recaps ----------

export function openRecap(kind, key) {
  const ds = periodDays(kind, key);
  const st = periodStats(ds, state.photos, state.extras, state.userId);
  const p = partner();
  const all = ds.flatMap((d) => [...itemsOf(d, state.userId), ...(p ? itemsOf(d, p.user_id) : [])])
    .filter((i) => !isHidden(i))
    .sort((a, b) => a.day.localeCompare(b.day) || a.created_at.localeCompare(b.created_at));
  setRows("recapItems", all);
  openOverlay(html`
    <div class="sheet-head"><span></span><b>${esc(periodTitle(kind, key))}</b><button class="link" data-action="close-overlay">Done</button></div>
    <div class="sheet-scroll">
      ${periodNav(kind, key)}
      <div class="stat-tiles">
        <div class="stat"><b>${st.together}</b><span>day${st.together === 1 ? "" : "s"} together</span></div>
        ${all.length ? html`<button class="stat stat-link" data-action="recap-all"><b>${st.photoCount}</b><span>photo${st.photoCount === 1 ? "" : "s"} ${icon("chev", "›")}</span></button>`
          : html`<div class="stat"><b>${st.photoCount}</b><span>photo${st.photoCount === 1 ? "" : "s"}</span></div>`}
        <div class="stat"><b>${st.best}</b><span>best streak</span></div>
        <div class="stat"><b>${st.mineDays} · ${st.theirDays}</b><span>you · ${esc(partnerName())}</span></div>
      </div>
      <div class="card">${kind === "week" ? weekGrid(key, true) : monthCalendar(key, true)}
        ${kind === "month" && Object.keys(cycleMarks()).some((d) => d.startsWith(key)) ? cycleKey() : ""}
        <p class="muted small-text tap-hint">Tap a day to open it or add photos ${icon("camera", "📷")}</p></div>
      ${kind === "month" ? moodCalendar(key) : ""}
      ${slideshowButton(all.length, html`data-action="play-recap" data-title="${esc(periodTitle(kind, key))}"`)}
      ${all.length ? html`<button class="btn ${all.length >= SLIDESHOW_MIN ? "" : "primary"}"
          data-action="save-recap" data-kind="${kind}" data-key="${key}">${icon("phone", "📲")} Save collage to Photos</button>
      ${saveSetButton(`${kind}:${key}`)}` : ""}
      ${all.length ? html`<div class="extras-head muted recap-all">All ${all.length} photo${all.length === 1 ? "" : "s"}</div>
        <div class="extras-grid">${all.map((it, i) => thumb(it, html`data-action="open-recap-photo" data-index="${i}"`)).joinHtml("")}</div>` : ""}
    </div>`);
}

/** ‹ previous · next › for a week or month page. Goes back as far as you like, forward up to now. */
export function periodNav(kind, key) {
  const prev = shiftPeriod(kind, key, -1), next = shiftPeriod(kind, key, 1);
  // the month pages go a few months ahead while her cycle shows, so the next ones can be seen
  const ahead = kind === "month" ? cycleMonthsAhead() : 0;
  const atNow = key >= (ahead ? shiftPeriod(kind, periodKeyFor(kind, today()), ahead) : periodKeyFor(kind, today()));
  const short = (k) => kind === "month"
    ? parseDay(`${k}-01`).toLocaleDateString(undefined, { month: "short", year: k.slice(0, 4) === today().slice(0, 4) ? undefined : "numeric" })
    : fmtDay(k);
  return html`<div class="period-nav">
    <button class="btn small" data-action="period-go" data-kind="${kind}" data-key="${prev}">${icon("back", "‹")} ${esc(short(prev))}</button>
    ${atNow
      ? html`<span class="period-nav-gap"></span>`
      : html`<button class="btn small" data-action="period-go"
        data-kind="${kind}" data-key="${next}">${esc(short(next))} ${icon("chev", "›")}</button>`}
  </div>`;
}

export let readyCollage = null; // a finished collage waiting for a tap, if the phone wouldn't share it straight away

export async function saveRecap(kind, key, button) {
  const name = `daily-us-${kind}-${key}.jpg`;
  if (readyCollage?.name === name) {
    const how = await saveBlob(readyCollage.blob, name);
    if (how !== "blocked") { readyCollage = null; setHTML(button, html`${icon("phone", "📲")} Save collage to Photos`); }
    return;
  }
  button.disabled = true;
  const label = button.innerHTML;
  button.textContent = "Making your collage…";
  try {
    const ds = periodDays(kind, key);
    const st = periodStats(ds, state.photos, state.extras, state.userId);
    const cells = (kind === "week" ? ds : monthGrid(key)).map((d) => {
      if (!d) return null;
      const pr = dayPair(d);
      return { day: d, mine: pr.mine?.path || null, theirs: pr.theirs?.path || null };
    });
    const blurred = blurredPaths();
    cells.forEach((c) => { if (c) { c.mineBlur = blurred.has(c.mine); c.theirsBlur = blurred.has(c.theirs); } });
    const { blob, missing } = await drawCollage({
      kind,
      title: kind === "week" ? "Our week" : "Our month",
      subtitle: periodLabel(kind, key),
      stats: st,
      cells,
      myName: me()?.display_name || "You",
      partnerName: partnerName(),
      loadBlob: (path, attempt) => attempt ? api.reloadImage(path) : api.loadImage(path),
    });
    if (missing) toast(`${missing} photo${missing === 1 ? "" : "s"} couldn't load, so ${missing === 1 ? "its spot is" : "their spots are"} blank. Try again on better signal.`, 6000);
    if (await saveBlob(blob, name) === "blocked") {
      readyCollage = { name, blob };
      button.disabled = false;
      setHTML(button, html`${icon("phone", "📲")} Tap to save collage`);
      return;
    }
  } catch (e) {
    toast(`Couldn't make the collage: ${friendlyError(e)}`, 5000);
  }
  button.disabled = false;
  setHTML(button, label);
}

// ---------- taps (data-action) ----------
export const actions = {
  "open-recap": (el) => { openRecap(el.dataset.kind, el.dataset.key); },
  "period-go": (el) => {
    const scroller = document.querySelector("#overlay .sheet-scroll");
    openRecap(el.dataset.kind, el.dataset.key);
    if (scroller) document.querySelector("#overlay .sheet-scroll")?.scrollTo(0, 0);
  },
  "save-recap": (el) => { saveRecap(el.dataset.kind, el.dataset.key, el); },
  "recap-all": () => { document.querySelector("#overlay .recap-all")?.scrollIntoView({ behavior: "smooth", block: "start" }); },
  "play-recap": (el) => { playSlideshow(state.recapItems || [], el.dataset.title); },
};
