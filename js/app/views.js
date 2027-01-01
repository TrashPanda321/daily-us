// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The main screens: Today, Memories and Settings, the tab bar, and render().
import { updateWidgets } from "./widget.js";
import { showWidgetPreview, widgetCard } from "./widget-settings.js";
import { appLabel, appVersion, inApp } from "./native.js";
import { patchHTML, setHTML } from "./patch.js";
import { bucketButton } from "./bucket.js";
import { viewPups } from "./pups.js";
import { viewEvents } from "./event-photos.js";
import { gamesButton } from "./games.js";
import { cycleMarks, cycleStarts, cycleSettingsCard } from "./cycle.js";
import { explicitSwitch, naughtyOn } from "./naughty.js";
import { tileLine } from "./daily-lines.js";
import { effectHTML } from "../features/effects.js";
import { monthGrid, periodDays, periodStats, periodTitle, periods, weekdayLetters } from "../features/recaps.js";
import { $app, $overlay, APP_VERSION, api, imageUrls, state } from "./state.js";
import { dayLocked, days, dayTitle, entries, esc, extrasOf, isHidden, isMember, me, partner, partnerName, partnerNick, partnerOwnName, streak, today } from "./helpers.js";
import { countdownsCard, milestonesCard, onThisDayCard, questionCard } from "./cards.js";
import { giftCards } from "./xmas-tree.js";
import { afterChatRender, unreadChat, viewChat } from "./chat.js";
import { dayNote, dayQuestionLine } from "./day.js";
import { exportCard } from "./download.js";
import { applyBlur, lockClass, lockStyle } from "./blur.js";
import { askPhotoOrVideo, extraAccept, hydrateImages, pickSeveral } from "./media.js";
import { placeLine } from "./mood-place.js";
import { weatherLine } from "./weather.js";
import { photoMusicOf } from "./music.js";
import { HEART_SVG, dayHasNew, isNew, itemHeart, newCard, newHeart, newItems } from "./new-hearts.js";
import { hydrateDrawings, notesCard, notesOnDay, notesTile } from "./notes.js";
import { notificationsCard, timeZoneCard } from "./push.js";
import { reactionSummary } from "./reactions.js";
import { foldCards, keyboardCard, lockCard, lookParts, privacyCard, themeParts } from "./settings.js";
import { offlineBar, waitingBadge, waitingCard, waitingMark } from "./offline-ui.js";
import { slideshowCard } from "./slideshow.js";
import { activeTripBanner, viewTrips } from "./trips.js";
import { emojiArt, icon } from "../features/look.js";
import { reviewCard } from "./review.js";
import { moodOf, moodPicker } from "./checkin.js";
import { arrangeCard, arrangeLink, holdAttr } from "./arrange.js";
import { html, raw } from "../features/html.js";
import { reportError } from "./errors.js";
import { backupCard, backupLink } from "./backup.js";
import { accountCard, viewCode } from "./account.js";
import { setScreen } from "./store.js";

// ---------- views ----------

export function tile(photo, { locked = false, empty = "Nothing yet", emptyIcon = "", big = false, more = 0, fresh = null } = {}) {
  if (!photo) {
    return html`<div class="tile empty"><div class="empty-inner">${emptyIcon ? html`<span
        class="empty-icon">${emptyIcon}</span>` : ""}<span>${esc(empty)}</span></div>
      ${more && !locked ? html`<span class="more-badge">+${more}</span>` : ""}</div>`;
  }
  const src = imageUrls.get(photo.path) || "";
  return html`<div class="tile ${locked ? "locked" : ""} ${big ? "big" : ""}">
      <img alt="" data-path="${esc(photo.path)}" ${src ? html`src="${src}"` : ""}>
      ${!locked && photo.edit?.effect ? effectHTML(photo.edit.effect) : ""}
      ${locked ? html`<div class="lock ${lockClass(photo.user_id)}"${lockStyle(photo.user_id)}><span>${icon("lock", "🔒")}</span><b>${tileLine("locked", partnerName())}</b></div>` : ""}
      ${photo.audio_path && !locked ? html`<span class="voice-badge" title="Has a voice note">${icon("mic", "🎙️")}</span>` : ""}
      ${photoMusicOf(photo) && !locked ? html`<span class="music-badge" title="Has a tune">${icon("music", "🎵")}</span>` : ""}
      ${more && !locked ? html`<span class="more-badge">+${more}</span>` : ""}
      ${waitingMark(photo)}
      ${!locked && (fresh ?? isNew(photo)) ? (fresh ? newHeart(html`data-new-day="${photo.day}" data-new-user="${photo.user_id}"`) : itemHeart(photo)) : ""}
    </div>`;
}

export function thumb(item, attrs = "") {
  const src = imageUrls.get(item.path) || "";
  return html`<button class="thumb" ${attrs}><img alt="" data-path="${esc(item.path)}"
      ${src ? html`src="${src}"` : ""}>${item.audio_path
    ? html`<span class="voice-badge small">${icon("mic", "🎙️")}</span>`
    : ""}${photoMusicOf(item)
    ? html`<span class="music-badge small">${icon("music", "🎵")}</span>`
    : ""}${item.video_path
    ? html`<span class="play-badge">${icon("play", "▶")}</span>`
    : ""}${isNew(item) ? itemHeart(item) : ""}${waitingBadge(item)}</button>`;
}

/** Small row of extra photos under a main tile on Today. */
export function extrasStrip(day, userId, locked) {
  const ex = extrasOf(day, userId);
  if (!ex.length) return "";
  if (locked) return html`<div class="strip-note muted">+${ex.length} more ${icon("lock", "🔒")}</div>`;
  // every one, in a row that scrolls sideways (his ask: "make it scrollable on the extra photos instead of the +1", v357)
  return scrollStrip(ex.map((e) => thumb(e, html`data-action="open-viewer" data-day="${day}" data-user="${userId}" data-id="${e.id}"${userId === state.userId
    ? holdAttr(day)
    : ""}`)));
}

/** A row of small photos, 3 across and none cut off, that swipes sideways, with a dot per 3 under it (v359, his pick
 *  "B" for "The smaller one on the scroll" being cut off; also on events: "Fix the +1 shit on the events too"). */
export function scrollStrip(thumbs) {
  const pages = Math.ceil(thumbs.length / 3);
  return html`<div class="strip strip-scroll" data-pages="${String(pages)}">${thumbs.joinHtml("")}</div>${pages > 1
    ? html`<div class="strip-dots" aria-hidden="true">${Array.from({ length: pages }, (_, i) => html`<i class="${i ? "" : "on"}"></i>`).joinHtml("")}</div>`
    : ""}`;
}
/** The dot for the 3 on screen lights up. At the end of the row the last one does: the row can't scroll a whole page
 *  past its last whole row, so a count by width alone would never reach it (v359 audit). */
export function markStripDots(s) {
  const dots = s.nextElementSibling?.classList.contains("strip-dots") ? [...s.nextElementSibling.children] : [];
  if (!dots.length) return;
  const end = s.scrollLeft >= s.scrollWidth - s.clientWidth - 2 && s.scrollLeft > 0;
  const at = end ? dots.length - 1 : Math.min(Math.round(s.scrollLeft / Math.max(1, s.clientWidth)), dots.length - 1);
  dots.forEach((d, i) => d.classList.toggle("on", i === at));
}
// as the row is swiped (scroll doesn't bubble: listened for on the way down)
document.addEventListener("scroll", (ev) => { if (ev.target?.classList?.contains("strip-scroll")) markStripDots(ev.target); }, true);

export function timeOf(photo) {
  return new Date(photo.created_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function viewAuth() {
  const signup = state.authMode === "signup" && api.mode === "demo"; // new accounts are off on the real one
  return html`<main class="auth">
    <div class="logo">💗</div>
    <h1>Daily Us</h1>
    <p class="muted">One photo a day, each.<br>Just the two of you.</p>
    ${api.mode === "demo" ? html`<p class="demo-note">Demo mode: nothing leaves this phone. Type anything to look around.</p>` : ""}
    <form id="auth-form" class="card form">
      ${signup ? html`<label>Your name<input name="name" autocomplete="given-name" required maxlength="40"></label>` : ""}
      <label>Email<input name="email" type="email" autocomplete="email" required></label>
      <label>Password<input name="password" type="password" autocomplete="${signup ? "new-password" : "current-password"}" required minlength="6"></label>
      <button class="btn primary" type="submit">${signup ? "Create account" : "Sign in"}</button>
    </form>
    ${api.mode === "demo"
      ? html`<button class="link" data-action="toggle-auth">${signup ? "Already have an account? Sign in" : "New here? Create an account"}</button>`
      : ""}
  </main>`;
}

export function viewLoadError() {
  return html`<main class="auth">
    <div class="logo">⚠️</div>
    <h1>Couldn't load</h1>
    <p class="muted">${esc(state.loadError)}</p>
    <button class="btn primary" data-action="retry">Try again</button>
    <button class="link" data-action="signout">Sign out</button>
    ${backupLink()}
  </main>`;
}

export function viewNotMember() {
  return html`<main class="auth">
    <div class="logo">${icon("lock", "🔒")}</div>
    <h1>This album is full</h1>
    <p class="muted">Daily Us is for two people, and both spots are already taken. If this is a mistake, sign in with the account you used before.</p>
    <button class="btn" data-action="signout">Sign out</button>
  </main>`;
}

export function viewToday() {
  const t = today();
  const { mine, theirs } = entries(t);
  const s = streak();
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  return html`<header class="top">
      <div><div class="eyebrow">${esc(dateLabel)}</div><h1>Today</h1></div>
      ${s > 0 ? html`<div class="chip">${icon("fire", "🔥")} ${s} day${s === 1 ? "" : "s"}</div>` : ""}
    </header>
    ${activeTripBanner()}
    ${questionCard()}
    ${weatherLine()}
    <section class="pair">
      <figure>
        ${mine ? html`<button class="tile-btn" data-action="open-viewer"
            data-day="${t}" data-user="${state.userId}" data-id="${mine.id}"
            aria-label="Open your photo">${tile(mine)}</button>` : html`<label
            class="tile empty tile-add tile-take ${state.posting ? "disabled" : ""}"><span
            class="empty-inner"><span class="empty-icon">${icon("camera", "📷")}</span><b>${tileLine("take", partnerName())}</b></span>
            <input class="file" type="file" accept="image/*" capture="environment" data-pick></label>`}
        <figcaption><div class="fig-head"><b>You ${moodPicker()}</b>${extrasOf(t, state.userId).length ? arrangeLink(t) : ""}</div>${mine?.caption
          ? html`<span>${esc(mine.caption)}</span>`
          : ""}${placeLine(mine)}${reactionSummary(mine)}</figcaption>
        ${extrasStrip(t, state.userId, false)}
      </figure>
      <figure>
        ${theirs && mine
          ? html`<button class="tile-btn" data-action="open-viewer"
            data-day="${t}" data-user="${theirs.user_id}" data-id="${theirs.id}"
            aria-label="Open the photo from ${esc(partnerName())}">${tile(theirs)}</button>`
          : tile(theirs, { locked: !mine, empty: tileLine("waiting", partnerName()), emptyIcon: icon("hourglass", "⏳") })}
        <figcaption><b>${esc(partnerName())} ${emojiArt(moodOf(partner()?.user_id, t))}</b>${mine && theirs?.caption
          ? html`<span>${esc(theirs.caption)}</span>`
          : ""}${mine ? html`${placeLine(theirs)}${reactionSummary(theirs)}` : ""}</figcaption>
        ${partner() ? extrasStrip(t, partner().user_id, !mine) : ""}
      </figure>
    </section>
    ${newCard()}
    ${mine ? html`
    <section class="actions">
      <details class="add-menu">
        <summary class="btn primary ${state.adding || state.posting ? "disabled" : ""}">${icon("plus", "➕")} Add</summary>
        <div class="add-list">
          <label class="add-item ${state.adding ? "disabled" : ""}">${icon("library", "🖼️")} More photos or videos
            <input class="file" type="file" accept="${extraAccept()}" ${pickSeveral() ? "multiple" : ""} data-pick-extra data-day="${t}"></label>
          ${askPhotoOrVideo()
            ? html`<button class="add-item ${state.adding ? "disabled" : ""}"
                data-action="take-choice" data-day="${t}">${icon("camera", "📷")} Take another</button>`
            : html`<label class="add-item ${state.adding ? "disabled" : ""}">${icon("camera", "📷")} Take another
            <input class="file" type="file" accept="${extraAccept()}" capture="environment" data-pick-extra data-day="${t}"></label>`}
          <label class="add-item ${state.posting ? "disabled" : ""}">${icon("camera", "📷")} Retake today's main photo<input
              class="file" type="file" accept="image/*" capture="environment"
              data-pick></label>
          <label class="add-item ${state.posting ? "disabled" : ""}">${icon("library", "🖼️")} Change main photo from library<input
              class="file" type="file" accept="image/*" data-pick></label>
        </div>
      </details>
    </section>` : html`
    <section class="actions">
      ${mine ? html`<label class="btn ${state.posting ? "disabled" : ""}">
        ${icon("camera", "📷")} Retake
        <input class="file" type="file" accept="image/*" capture="environment" data-pick>
      </label>` : ""}
      <label class="btn ${state.posting ? "disabled" : ""}">
        ${icon("library", "🖼️")} Choose from library
        <input class="file" type="file" accept="image/*" data-pick>
      </label>
    </section>`}
    ${notesCard()}
    <section class="today-tiles">${notesTile()}${bucketButton()}${gamesButton()}</section>
    ${!partner()
      ? html`<div class="card hint"><span>👋 Send ${api.mode === "demo" ? "" : "this app's link to "}your
        partner so they can create their account. You'll see their photos here once they post.</span></div>`
      : ""}
    ${countdownsCard()}
    ${onThisDayCard()}
    ${installHint()}`;
}

export function memoriesSwitcher() {
  const opts = [["days", "Days"], ["weeks", "Weeks"], ["months", "Months"], ["trips", "Trips"], ["pups", "Pups"], ["events", "Events"]];
  return html`<div class="segmented mem-tabs" role="tablist">${opts.map(([id, label]) =>
    html`<button role="tab" aria-selected="${state.memView === id}"
        class="${state.memView === id ? "on" : ""}" data-action="mem-view"
        data-view="${id}">${label}</button>`).joinHtml("")}</div>`;
}

export function statsLine(st) {
  return html`${st.together} of ${st.elapsed} day${st.elapsed === 1 ? "" : "s"} together · ${st.photoCount}
    photo${st.photoCount === 1 ? "" : "s"}${st.best > 1 ? html`
    · ${icon("fire", "🔥")} ${st.best}` : ""}`;
}

/** The two photos of one day for recap grids, respecting today's lock. */
export function dayPair(day) {
  const { mine, theirs } = entries(day);
  return { mine, theirs: theirs && !isHidden(theirs) ? theirs : null, lockedTheirs: !!theirs && isHidden(theirs) };
}

export function miniTile(photo, locked = false) {
  if (locked) return html`<div class="mini locked-mini">${icon("lock", "🔒")}</div>`;
  if (!photo) return html`<div class="mini"></div>`;
  const src = imageUrls.get(photo.path) || "";
  return html`<div class="mini"><img alt="" data-path="${esc(photo.path)}"
      ${src ? html`src="${src}"` : ""}>${dayHasNew(photo.day, photo.user_id)
    ? newHeart(html`data-new-day="${photo.day}" data-new-user="${photo.user_id}"`)
    : ""}</div>`;
}

export function weekGrid(key, tappable = false) {
  const ds = periodDays("week", key);
  const letters = weekdayLetters();
  const pairs = ds.map(dayPair);
  const t = today();
  // Inside a week's page each tile opens its day (not in the Memories list, where the whole card is a button).
  const tap = (inner, d) => tappable && d <= t
    ? html`<button class="mini-btn" data-action="open-day" data-day="${d}" data-back="week:${key}" aria-label="${esc(dayTitle(d))}">${inner}</button>` : inner;
  return html`<div class="week-grid">
    ${letters.map((l) => html`<div class="wk-letter">${esc(l)}</div>`).joinHtml("")}
    ${pairs.map((p, i) => tap(miniTile(p.mine), ds[i])).joinHtml("")}
    ${pairs.map((p, i) => tap(miniTile(p.theirs, p.lockedTheirs), ds[i])).joinHtml("")}
  </div>`;
}

// Both moods side by side; a faint dot only stands in for a missing one when the other is there.
export function moodPair(a, b, two) {
  if (!a && !b) return "";
  const one = (m) => m ? emojiArt(m) : html`<span class="mood-none">·</span>`;
  return two ? html`${one(a)}${one(b)}` : one(a);
}

export function moodCalendar(key) {
  const cells = monthGrid(key);
  const t = today();
  const pid = partner()?.user_id;
  const back = `month:${key}`;
  return html`<div class="card"><div class="ms-head"><b>Moods & what we did</b><span class="muted">you · ${esc(partnerName())}</span></div>
    <p class="muted small-text mood-hint">Tap a day to see it or write what you did ${icon("memo", "📝")}</p>
    <div class="month-grid mood-grid">
    ${weekdayLetters().map((l) => html`<div class="wk-letter">${esc(l)}</div>`).joinHtml("")}
    ${cells.map((d) => {
      if (!d) return html`<div></div>`;
      const inner = html`<span class="cal-num">${Number(d.slice(8))}</span>
        <span class="mood-pair">${moodPair(moodOf(state.userId, d), pid ? moodOf(pid, d) : "", !!pid)}</span>
        ${dayNote(d) ? html`<span class="mood-note" aria-label="has a note">${icon("memo", "📝")}</span>` : ""}`;
      return d > t ? html`<div class="mood-cell future">${inner}</div>`
        : html`<button class="mood-cell" data-action="open-day" data-day="${d}" data-back="${back}" aria-label="${esc(dayTitle(d))}">${inner}</button>`;
    }).joinHtml("")}
  </div></div>`;
}

export function monthCalendar(key, tappable = false) {
  const cells = monthGrid(key);
  const t = today();
  const cy = cycleMarks(), cyStart = cycleStarts(); // her cycle, when it's switched on
  return html`<div class="month-grid">
    ${weekdayLetters().map((l) => html`<div class="wk-letter">${esc(l)}</div>`).joinHtml("")}
    ${cells.map((d) => {
      if (!d) return html`<div></div>`;
      const p = dayPair(d);
      const imgs = [p.mine, p.theirs].filter(Boolean);
      const inner = html`${imgs.map((ph) => html`<img alt="" data-path="${esc(ph.path)}"
          ${imageUrls.get(ph.path) ? html`src="${imageUrls.get(ph.path)}"` : ""}>`).joinHtml("")}
        <span class="cal-num ${imgs.length ? "on-photo" : ""}">${Number(d.slice(8))}</span>
        ${dayHasNew(d) ? newHeart(html`data-new-day="${d}"`) : ""}
        ${cy[d] === "period"
          ? html`<span class="cy-mark${cyStart.has(d) ? " start" : ""}">${icon("flower", "🌸")}</span>`
          : cy[d] === "ovulation"
          ? html`<span class="cy-mark">${emojiArt("💗")}</span>`
          : ""}`;
      const cls = `cal-cell ${d > t ? "future" : ""} ${imgs.length === 2 ? "two" : ""} ${cy[d] ? `cy-${cy[d]}` : ""}`;
      return tappable && d <= t
        ? html`<button class="${cls}" data-action="open-day" data-day="${d}" data-back="month:${key}" aria-label="${esc(dayTitle(d))}">${inner}</button>`
        : html`<div class="${cls}">${inner}</div>`;
    }).joinHtml("")}
  </div>`;
}

export function viewMemories() {
  const ds = days();
  if (!ds.length) {
    return html`<header class="top"><h1>Memories</h1></header>
      <div class="empty-state"><div class="big-emoji">📸</div><p>Every day you post shows up here.</p></div>`;
  }
  const together = new Set(state.photos.map((p) => p.day)).size;
  let body;
  if (state.memView === "trips") {
    body = viewTrips();
  } else if (state.memView === "pups") {
    body = viewPups();
  } else if (state.memView === "events") {
    body = viewEvents();
  } else if (state.memView === "weeks" || state.memView === "months") {
    const kind = state.memView === "weeks" ? "week" : "month";
    // Weeks: the last 4, the newest 2 open with their calendars, the 2 before folded (tap to open); older ones are in
    // Months. Months: this year's, this month open and the rest folded; each earlier year is one line that opens its
    // months under it. Saving is inside each one.
    const all = periods(kind, state.photos, state.extras), year = String(new Date().getFullYear());
    const card = (key, open) => {
      const st = periodStats(periodDays(kind, key), state.photos, state.extras, state.userId);
      return html`<div class="day-row-wrap"><button class="recap-card card ${open ? "" : "folded"}" data-action="open-recap" data-kind="${kind}" data-key="${key}">
        <div class="recap-head"><b>${esc(periodTitle(kind, key))}</b><span class="chev">${icon("chev", "›")}</span></div>
        <div class="muted recap-stats">${statsLine(st)}</div>
        ${!open ? "" : kind === "week" ? weekGrid(key) : monthCalendar(key)}
      </button></div>`;
    };
    if (kind === "week") {
      body = html`<section class="recaps">${all.slice(0, 4).map((key, i) => card(key, i < 2)).joinHtml("")}
        ${all.length > 4 ? html`<button class="link older-days" data-action="mem-view" data-view="months">See older weeks in Months ›</button>` : ""}</section>`;
    } else {
      const years = [...new Set(all.map((k) => k.slice(0, 4)))].filter((y) => y !== year);
      const thisYear = all.filter((k) => k.slice(0, 4) === year);
      body = html`<section class="recaps">${thisYear.map((key, i) => card(key, i === 0)).joinHtml("")}
        ${years.map((y) => {
          const ms = all.filter((k) => k.slice(0, 4) === y), open = state.memYear === y;
          return html`<button class="link older-days older-year" data-action="mem-year" data-year="${y}" aria-expanded="${open}">${open
            ? `${y} ⌄` : `${thisYear.length ? "Earlier: " : ""}${y} (${ms.length} month${ms.length === 1 ? "" : "s"}) ›`}</button>
            ${open ? ms.map((key, i) => card(key, !thisYear.length && i === 0)).joinHtml("") : ""}`;
        }).joinHtml("")}</section>`;
    }
  } else {
    // the last seven days; older ones are in Weeks and Months
    body = html`<section class="days">
      ${ds.slice(0, 7).map((d) => {
        const { mine, theirs } = entries(d);
        const locked = dayLocked(d);
        const p = partner()?.user_id;
        return html`<div class="day-row-wrap"><button class="day-row" data-action="open-day" data-day="${d}">
          <div class="day-title">${esc(dayTitle(d))}${notesOnDay(d).length
            ? html` <span class="day-notes-chip">${icon("letter", "💌")} ${notesOnDay(d).length}</span>`
            : ""}</div>
          <div class="day-q muted">${esc(dayQuestionLine(d))}</div>
          <div class="pair small">
            ${tile(mine, { empty: "You skipped", more: extrasOf(d, state.userId).length })}
            ${tile(theirs, { locked, empty: `${partnerName()} skipped`, more: p ? extrasOf(d, p).length : 0, fresh: theirs ? dayHasNew(d) : null })}
          </div>
        </button></div>`;
      }).joinHtml("")}
      ${ds.length > 7 ? html`<button class="link older-days" data-action="mem-view" data-view="weeks">See older days in Weeks / Months ›</button>` : ""}
    </section>`;
  }
  return html`<header class="top"><div><div class="eyebrow">${together} day${together === 1 ? "" : "s"} of photos</div><h1>Memories</h1></div>
    <button class="search-btn" data-action="search" aria-label="Search">${emojiArt("🔍")}</button></header>
    ${memoriesSwitcher()}
    ${body}
    ${state.memView === "days" ? html`${reviewCard()}${milestonesCard()}` : ""}
    ${state.memView === "days" ? giftCards() : ""}`;
}

export function viewSettings() {
  const photos = state.photos.length + state.extras.length, run = streak();
  return html`<header class="top settings-top"><h1>Settings</h1><span
      class="for-love">For My Love<br>${esc(state.members[1]?.display_name || "")}</span></header>
    <section class="card us-head">
      <div class="us-names"><span>${esc(me()?.display_name || "You")}</span><span
          class="us-heart">${HEART_SVG}</span><span>${partner() ? esc(partnerName()) : "…"}</span></div>
      <div class="us-stats">${run ? html`<span>${icon("fire", "🔥")} ${run}-day streak</span>` : ""}<span>${icon("camera", "📷")} ${photos}
        photo${photos === 1 ? "" : "s"}</span></div>
    </section>
    ${group("Us", icon("hearts", "💞"), html`<form id="name-form" class="card form names-form">
      <h2>${icon("pencil", "✏️")} Names</h2>
      <label>Your name<input name="name" maxlength="40" required value="${esc(me()?.display_name || "")}"></label>
      ${partner() ? html`<p class="muted small">${esc(partnerOwnName())} sees this unless they give you a different name on their phone.</p>
      <label>What you call ${esc(partnerOwnName())} on this phone<input
          name="nick" maxlength="40" placeholder="${esc(partnerOwnName())}"
          value="${esc(partnerNick())}"></label>
      <p class="muted small">Only changes it here. Leave it empty to use the name ${esc(partnerOwnName())} picked.</p>` : ""}
      <button class="btn" type="submit">Save names</button>
    </form>
    ${cycleSettingsCard()}
    <div class="card notif naughty-settings"><h2>${icon("fire", "🔥")} Naughty games</h2>
      <label class="switch-row holiday-auto"><span><b>Show naughty games</b><span
          class="muted small">A Naughty section in Games, opened only with your passcode. Only changes it for you.</span></span>
        <input type="checkbox" class="switch" data-naughty-on ${naughtyOn() ? "checked" : ""}></label>${explicitSwitch()}</div>
    ${timeZoneCard()}`)}
    ${notificationsCard()}
    ${group("Look", icon("sparkles", "✨"), html`${themeParts()}${keyboardCard()}${lookParts()}${slideshowCard()}${arrangeCard()}
      <p class="muted small group-note">Appearance, colors, backgrounds and the lock screen are just for this phone, so you can each pick your own.</p>`,
      "look-card")}
    ${widgetCard()}
    ${group("Privacy & security", icon("lock", "🔒"), html`${lockCard()}${accountCard()}${privacyCard()}`)}
    ${group("Backups & app", icon("box", "📦"), html`${waitingCard()}${exportCard()}${backupCard()}
    <div class="card list">
      ${installHint(true, true)}
      <button class="row btn-row" data-action="refresh">↻ Sync now</button>
      <button class="row btn-row" data-action="problem-log">Problem log</button>
      <button class="row btn-row danger" data-action="signout">Sign out</button>
      ${api.mode === "demo" ? html`<button class="row btn-row danger" data-action="reset-demo">Reset demo</button>` : ""}
    </div>`)}
    <p class="footnote muted">Version ${APP_VERSION}${inApp ? html`<br>${appLabel()} <span id="app-version">${appVersion() || "…"}</span>` : ""}<br>Signed in as ${esc(state.email)}<br>Daily Us
      · your photos are private to the two of you.<br>© 2026 The Daily Us Authors. All rights reserved.</p>`;
}

/** A Settings group: one card that folds open, with its parts inside (each folds too). */
const group = (title, pic, inner, cls = "") => html`<div class="card notif group-card ${cls}"><h2>${pic} ${title}</h2>${inner}</div>`;

export function isStandalone() {
  return inApp || matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}

/** row: a row in a list instead of its own card. */
export function installHint(always = false, row = false) {
  if (isStandalone()) return "";
  const card = (code) => (row ? raw(String(code).replace('class="card hint"', 'class="row hint-row"')) : code); // a hint as a Settings row instead of a card
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (state.installPrompt) {
    return card(html`<div class="card hint"><span>${icon("phone", "📲")} Put Daily Us on your home screen.</span><button
        class="btn small primary" data-action="install">Install</button></div>`);
  }
  if (ios) return card(html`<div class="card hint"><span>${icon("phone", "📲")} To get the app icon, tap <b>Share</b> <span
      class="share-glyph">⬆︎</span> then <b>Add to Home Screen</b>.</span></div>`);
  if (always) return card(html`<div class="card hint"><span>${icon("phone", "📲")} To get the app icon,
    open your browser menu <b>⋮</b> and tap <b>Add to Home screen</b> or <b>Install app</b>.</span></div>`);
  return "";
}

export function tabBar() {
  const tabs = [["today", icon("camera", "📷"), "Today"], ["memories", icon("hearts", "💞"), "Memories"],
    ...(partner() ? [["chat", icon("chat", "💬"), "Chat"]] : []), ["settings", icon("gear", "⚙️"), "Settings"]];
  const unread = unreadChat();
  const fresh = newItems(), t = today();
  const count = { chat: unread, today: fresh.filter((i) => i.day === t).length, memories: fresh.filter((i) => i.day !== t).length };
  const badge = (id) => {
    const n = count[id] || 0;
    if (!n) return "";
    if (id === "chat") return html`<i class="tab-badge">${n > 9 ? "9+" : n}</i>`;
    return html`<i class="tab-heart">${HEART_SVG}<b>${n > 9 ? "9+" : n}</b></i>`;
  };
  return html`<nav class="tabbar">${tabs.map(([id, tabIcon, label]) =>
    html`<button data-action="tab" data-tab="${id}" class="${state.tab === id ? "active" : ""}" aria-label="${label}${count[id] ? `, ${count[id]} new` : ""}">
      <span class="tab-icon">${tabIcon}${badge(id)}</span><span>${label}</span></button>`).joinHtml("")}</nav>`;
}

let drawnTab = null; // the tab now on screen (another tab is always drawn fresh)

/** Draw the app. quiet: a background update (new data, the weather), so only what changed is redrawn. */
/** The open tab's page. If it fails to draw, it says so and the tab bar still works (and it's logged). */
function screenBody() {
  try {
    return state.tab === "memories" ? viewMemories() : state.tab === "settings" ? viewSettings() : state.tab === "chat" ? viewChat() : viewToday();
  } catch (e) {
    reportError("crash", e, `drawing ${state.tab}`);
    return html`<div class="card hint"><span>Something went wrong showing this. Try another tab, or close and reopen the app.</span></div>`;
  }
}

export function render({ quiet = false } = {}) {
  if (!state.userId) {
    setHTML($app, state.codeNeeded ? viewCode() : viewAuth()); drawnTab = null;
  } else if (state.loadError) {
    setHTML($app, viewLoadError()); drawnTab = null;
  } else if (!isMember()) {
    setHTML($app, viewNotMember()); drawnTab = null;
  } else {
    if (state.tab === "chat" && !partner()) setScreen({ tab: "today" });
    const chatFocused = document.activeElement?.id === "chat-input", opened = drawnTab !== state.tab;
    const body = screenBody();
    const page = html`${api.mode === "demo" ? html`<div class="demo-banner">Demo mode: photos stay on this device</div>` : ""}${offlineBar()}
      <main class="screen ${state.tab === "chat" ? "chat-screen" : ""}">${body}</main>${tabBar()}`;
    const fromBoot = !!$app.querySelector(":scope > .boot"), newTab = opened && drawnTab != null;
    if (quiet && drawnTab === state.tab) patchHTML($app, page); else setHTML($app, page);
    drawnTab = state.tab;
    if (fromBoot) $app.classList.add("app-in"); // the loading outline gives way to the real screen
    else if (newTab) $app.querySelector(":scope > .screen")?.classList.add("tab-in"); // another tab: it fades up
    document.body.classList.toggle("chat-mode", state.tab === "chat");
    if (state.tab === "chat") afterChatRender(chatFocused && document.activeElement?.id !== "chat-input", { opened }); // put the cursor back only if it was lost
    if (state.tab === "settings") { foldCards($app); showWidgetPreview($app); }
    $app.querySelectorAll(".strip-scroll").forEach(markStripDots); // a refresh keeps the row where it was: so do its dots
    updateWidgets(); // the home-screen widgets keep up (Android app only; nothing if nothing changed)
  }
  hydrateImages($app);
  hydrateDrawings($app);
  applyBlur($overlay); // an open sheet (a day, a week…) keeps up when a photo is blurred or unblurred
}
