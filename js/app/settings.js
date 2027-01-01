// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Settings cards: app lock, privacy, sign out, themes and appearance.
import { setArrangeMode } from "./arrange.js";
import { showWidgetPreview } from "./widget-settings.js";
import { coverCard } from "./cover-settings.js";
import {
  THEMES,
  activeHoliday,
  currentTheme,
  holidayAutoOn,
  holidayOn,
  shownTheme,
  skippedHolidays,
  upcomingHolidays,
  THEME_KEY,
  applyTheme,
  pauseHoliday,
  toggleHolidaySkip
} from "../features/daily.js";
import { bioOn, bioReady, clearLock, lockEnabled, lockSupported, changeLock, disableLock, previewLock, setBio, setupLock } from "../features/lock.js";
import { appHas, inApp } from "./native.js";
import { LOCK_ARTS, lockArt, setLockArt } from "../features/lock-art.js";
import { LOOK_PARTS, LOOK_STYLES, emojiArt, icon, look, lookAll, setLook } from "../features/look.js";
import { api, state } from "./state.js";
import { esc, friendlyError, toast } from "./helpers.js";
import { appPushOff, swRegistration, disablePush, enablePush } from "./push.js";
import { render } from "./views.js";
import { saveZip } from "../features/export.js";
import { setSlidePrefs } from "../features/slideshow.js";
import { closeOverlay } from "./compose.js";
import { exportJob, runExport, startExport } from "./download.js";
import { backupEntries, runBackup } from "./backup.js";
import { openForecast, openWeather, pingWeather } from "./weather.js";
import { shareReactLook } from "./reactions.js";
import { KB_STYLES, kbStyle, setKbStyle } from "./keyboard.js";
import { togglePreview } from "./slideshow.js";
import { logCycleStart, removeCycleStart } from "./cycle.js";
import { html } from "../features/html.js";
import { clearProblemLog, logFailure, note, showProblemLog } from "./errors.js";
import { setScreen, updateRow } from "./store.js";
import { signOutWarning } from "./offline-ui.js";

// ---------- app lock and privacy cards ----------
export function lockCard() {
  if (!lockSupported()) return "";
  const on = lockEnabled();
  return html`<div class="card notif"><h2>${icon("lock", "🔒")} App lock</h2>
    <p class="muted small">${on
      ? "On. Daily Us asks for your passcode when you open it, or come back after a minute away."
      : "Ask for a 4-digit passcode when Daily Us opens. It's saved on this phone only, so you each set your own."}</p>
    ${on
      ? html`<button class="btn primary wide" data-action="lock-change">${icon("key", "🔑")} Change passcode</button>
         <button class="link danger lock-off" data-action="lock-off">Turn off app lock</button>`
      : html`<button class="btn primary" data-action="lock-on">Set a passcode</button>`}
    ${on && appHas("fingerprint") ? html`<label class="switch-row lock-bio"><span><b>Fingerprint unlock</b><span class="muted small">Opens with your
      fingerprint. The passcode still works, and adding a new fingerprint to the phone turns this off.</span></span>
      <input type="checkbox" class="switch" data-action="lock-bio" ${bioOn() ? "checked" : ""}></label>` : ""}
    <p class="muted small lock-note">Pick the lock screen picture under ${icon("sparkles", "✨")} Look.</p>
  </div>`;
}

/** forgotPasscode: from "Forgot passcode?" on the lock: the passcode is removed from the account too, so it
 *  never comes back. Otherwise it stays on the account and comes back when you sign in again. */
export async function signOutNow({ forgotPasscode = false } = {}) {
  if (forgotPasscode) await api.mergePrefs({ "daily-us-lock": null }).catch(logFailure("sign out: forget the passcode"));
  clearLock({ keepFingerprint: !forgotPasscode }); // the passcode comes back with the account's settings on signing in
  (await import("./prefs.js")).stopPrefs(["daily-us-lock"]); // (loaded here: prefs.js imports this file) signing out isn't a settings change: nothing goes up, and signing in brings them back
  try {
    if (inApp) await appPushOff(); // the app's own address (v360 audit: the iPhone app's words came after signing out)
    else {
      const sub = await (await swRegistration()).pushManager.getSubscription();
      if (sub) { await api.removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
    }
  } catch (e) { logFailure("sign out: turn off push")(e); }
  await api.signOut();
}

export function privacyCard() {
  const n = [...state.photos, ...state.extras].filter((x) => x.user_id === state.userId && x.place).length;
  return html`<div class="card notif"><h2>${icon("pin", "📍")} Location privacy</h2>
    <p class="muted small">Places are only added when you tap ${icon("pin", "📍")}, and only you two
      can see them. They're saved to about 1 km (the town, not your street). Hidden GPS data is
      removed from every photo and video before it's sent.</p>
    ${n
      ? html`<button class="btn" data-action="clear-places">Remove my locations (${n})</button>`
      : html`<p class="muted small">None of your photos have a location.</p>`}
  </div>`;
}

export async function clearPlaces() {
  if (!confirm("Remove the location from all of your photos and clips? This can't be undone.")) return;
  try {
    await api.clearMyPlaces();
    for (const x of [...state.photos, ...state.extras]) if (x.user_id === state.userId) updateRow(x, { place: null });
    toast("Locations removed 🔒");
  } catch (e) { toast(`Couldn't remove them: ${friendlyError(e)}`, 6000); }
  render();
}

// ---------- look: pink heart or red satin pictures, like the lock screen ----------
// A tiny preview of one part in one style, for the picker.
function lookPreview(part, style) {
  if (style === "plain") return html`<span class="look-plain">Plain</span>`;
  if (part === "icons") return html`<i class="sprite look-sprite icons-${style}" data-i="1"></i>`;
  if (part === "reacts") return html`<i class="sprite look-sprite reacts-${style}" data-i="1"></i>`;
  if (part === "badges") return html`<i class="sprite look-sprite badges-${style}" data-i="0"></i>`;
  if (part === "notes") return html`<img src="./art/env-${style}.webp" alt="" class="look-env">`;
  return html`<img src="./art/${part}-${style}-thumb.webp" alt="">`;
}

/** Settings → Look: the lock screen art, covers, and backgrounds & icons (the group itself is built in views.js). */
export function lookParts() {
  const all = lookAll();
  const big = {};
  LOCK_ARTS.forEach((a) => { if (a.thumb) big[a.id] = html`<img src="${a.thumb}" alt="">`; });
  return html`${lockSupported() ? html`<div class="card"><h2>${icon("lock", "🔒")} Lock screen</h2>
    <div class="lock-arts">${LOCK_ARTS.map((a) => html`<button
        class="lock-art ${a.id === lockArt().id ? "on" : ""}"
        data-action="lock-art" data-v="${a.id}" aria-pressed="${a.id === lockArt().id}">
      ${a.thumb
        ? html`<img src="${a.thumb}" alt="">`
        : html`<span class="lock-art-drawn">${emojiArt("💗")}${icon("lock", "🔒")}</span>`}<span>${esc(a.label)}</span></button>`).joinHtml("")}</div>
    <button class="btn small lock-preview" data-action="lock-preview">${icon("lock", "👀")} Preview</button></div>` : ""}
    ${coverCard()}
    <div class="card"><h2>${icon("sparkles", "✨")} Backgrounds &amp; icons</h2>
    <p class="muted small">Pictures to match the lock screen. Buttons take the colour of the app background you pick.</p>
    <div class="look-rows"><div class="look-row look-row-all"><b>All</b><span class="look-opts">${LOOK_STYLES.map((s) =>
      html`<button class="look-opt ${all === s.id ? "on" : ""}"
          data-action="look" data-part="all" data-v="${s.id}"
          aria-pressed="${all === s.id}" aria-label="${esc(`Every part: ${s.label}`)}"
          title="${esc(s.label)}">${s.id === "plain" ? lookPreview("all", "plain") : big[s.id]}</button>`).joinHtml("")}</span></div>${LOOK_PARTS.map((p) => html`<div
          class="look-row"><span>${esc(p.label)}</span><span
          class="look-opts">${LOOK_STYLES.map((s) =>
      html`<button class="look-opt ${look(p.id) === s.id ? "on" : ""}"
          data-action="look" data-part="${p.id}" data-v="${s.id}"
          aria-pressed="${look(p.id) === s.id}" aria-label="${esc(`${p.label}: ${s.label}`)}"
          title="${esc(s.label)}">${lookPreview(p.id, s.id)}</button>`).joinHtml("")}</span></div>`).joinHtml("")}</div></div>`;
}

// ---------- themes ----------
export const themeSwatch = (t, cur) => html`<button class="theme-swatch ${t.id === cur ? "on" : ""}" data-action="theme" data-v="${t.id}">
      <i style="background:${t.swatch}">${t.icon ? emojiArt(t.icon) : ""}</i><span>${t.label}</span></button>`;
// Light or dark: mode.js applies it in the page's head so nothing flashes; this just saves the choice.
export const MODE_KEY = "daily-us-mode";
export const MODES = [["auto", "🌗 Auto", "auto"], ["light", "☀️ Light", "sun"], ["dark", "🌙 Dark", "moon"]];
export const currentMode = () => { const m = localStorage.getItem(MODE_KEY); return MODES.some(([id]) => id === m) ? m : "auto"; };
export function setMode(v) {
  if (v === "auto") localStorage.removeItem(MODE_KEY); else localStorage.setItem(MODE_KEY, v);
  window.dailyUsApplyMode?.();
}

/** Settings → Look: the app's own keyboard (v348), or the phone's. */
export function keyboardCard() {
  const cur = kbStyle();
  return html`<div class="card kb-card"><h2>${icon("pencil", "⌨️")} Keyboard</h2>
    <div class="kb-picks">${KB_STYLES.map(([id, label]) => html`<button class="kb-pick kb-pick-${id} ${cur === id ? "on" : ""}" data-action="kb-style"
        data-v="${id}"><span class="kb-swatch">${id === "phone" ? "Aa" : "abc"}</span><small>${label}</small></button>`).joinHtml("")}</div>
    <p class="muted small">${cur === "phone"
      ? "Your phone's own keyboard."
      : html`The app's keyboard, in script. ${icon("globe", "🌐")} on it switches to your phone's keyboard for one box (voice, swipe). Passwords always use the phone's.`}</p>
    <button class="btn small kb-preview-btn" data-action="kb-preview">${icon("sparkles", "✨")} Preview</button></div>`;
}

/** Settings → Look: appearance, colors and holidays. */
export function themeParts() {
  const cur = shownTheme();
  const mode = currentMode();
  const alwaysDark = ["midnight", "halloween", "newyear"].includes(cur);
  const auto = holidayAutoOn(), skip = skippedHolidays(), active = activeHoliday();
  const themeOf = (id) => THEMES.find((t) => t.id === id);
  const md = (d) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const usual = themeOf(currentTheme()) || THEMES[0];
  const paused = auto && !active && holidayOn();
  return html`<div class="card"><h2>${icon("moon", "🌙")} Appearance</h2>
    <div class="segmented mode-seg" role="radiogroup" aria-label="Appearance">${MODES.map(([id, label, ic]) =>
      html`<button class="${mode === id ? "on" : ""}" role="radio"
          aria-checked="${mode === id}" data-action="mode" data-v="${id}">${icon(ic, label.split(" ")[0])} ${label.split(" ")[1]}</button>`).joinHtml("")}</div>
    <p class="muted small mode-note">${mode === "auto"
      ? "Matches your phone's light or dark setting."
      : mode === "dark"
      ? "Dark all the time, easy on the eyes at night."
      : "Light all the time."}${alwaysDark
      ? html` ${esc(THEMES.find((t) => t.id === cur)?.label || "This theme")} is always dark.`
      : ""}</p></div>
    <div class="card"><h2>${icon("marker", "🎨")} Colors & holidays</h2>
    <div class="themes">${THEMES.filter((t) => !t.holiday).map((t) => themeSwatch(t, cur)).joinHtml("")}</div>
    <h3 class="themes-sub">${icon("calendar", "🗓️")} Holidays</h3>
    <div class="themes">${THEMES.filter((t) => t.holiday).map((t) => themeSwatch(t, cur)).joinHtml("")}</div>
    <label class="switch-row holiday-auto"><span><b>Switch for holidays</b><span
        class="muted small">Changes to the holiday theme by itself, then back to ${esc(usual.label)}.</span></span>
      <input type="checkbox" class="switch" data-holiday-auto ${auto ? "checked" : ""}></label>
    ${active
      ? html`<p class="holiday-now">${emojiArt(themeOf(active.id)?.icon || "🎉")} It's ${esc(themeOf(active.id)?.label || "holiday")}
        time, back to ${esc(usual.label)} after ${md(active.end)}. Tap any theme to keep that one
        instead.</p>`
      : ""}
    ${paused ? html`<p class="holiday-now">You picked your own theme, so ${esc(themeOf(paused.id)?.label || "this holiday")} is off until next time.</p>` : ""}
    ${auto ? html`<div class="holiday-list"><div class="muted small">Tap to leave a holiday out:</div>
      ${upcomingHolidays().map((h) => html`<button class="holiday-chip ${skip.includes(h.id) ? "off" : ""}"
          data-action="holiday-skip" data-v="${h.id}" aria-pressed="${!skip.includes(h.id)}">
        <span>${themeOf(h.id)?.icon ? emojiArt(themeOf(h.id).icon) : ""} ${esc(themeOf(h.id)?.label || h.id)}</span><span
            class="muted">${md(h.start)} – ${md(h.end)}</span><b>${skip.includes(h.id) ? "Off" : "On"}</b></button>`).joinHtml("")}</div>` : ""}</div>`;
}

// ---------- folding: each group opens and closes by tapping its title ----------
const openFolds = new Set(); // the groups open right now, by title; all start closed
/** Makes every titled card in root foldable. */
export function foldCards(root) {
  root.querySelectorAll(".card > h2:first-child").forEach((h) => {
    const key = h.textContent.trim(), open = openFolds.has(key);
    h.parentElement.classList.add("fold");
    h.parentElement.classList.toggle("folded", !open);
    Object.assign(h.dataset, { action: "fold", fold: key });
    h.setAttribute("role", "button"); h.tabIndex = 0; h.setAttribute("aria-expanded", String(open));
  });
}
export function toggleFold(h) {
  const key = h.dataset.fold;
  if (openFolds.has(key)) openFolds.delete(key); else openFolds.add(key);
  foldCards(h.parentElement.parentElement);
  showWidgetPreview(h.closest(".widget-card") || document.createElement("div")); // opening the widget's preview draws it
}

// ---------- taps (data-action) ----------
export const actions = {
  "fold": (el) => { toggleFold(el); },
  "theme": (el) => {
    localStorage.setItem(THEME_KEY, el.dataset.v); pauseHoliday(); applyTheme(); render();
  },
  "holiday-skip": (el) => {
    toggleHolidaySkip(el.dataset.v); applyTheme(); render();
  },
  "arrange-mode": (el) => { setArrangeMode(el.dataset.v); render(); },
  "kb-style": (el) => { setKbStyle(el.dataset.v); render({ quiet: true }); },
  "kb-preview": async () => { // a box to try the keyboard picked (his ask: "there should be a preview button in settings")
    const { openOverlay } = await import("./compose.js");
    openOverlay(html`<div class="sheet-head"><span></span><b>Keyboard preview</b><button class="link strong" data-action="close-overlay">Done</button></div>
      <div class="sheet-scroll"><p class="muted small">Type anything to try it. Nothing here is sent or saved.</p>
      <textarea class="kb-try" rows="3" placeholder="Try your keyboard…"></textarea></div>`);
    setTimeout(() => document.querySelector("#overlay .kb-try")?.focus(), 80);
  },
  "mode": (el) => {
    setMode(el.dataset.v); render();
  },
  "lock-on": async () => {
    if (await setupLock()) { render(); toast("App lock is on 🔒"); }
  },
  "lock-change": async () => {
    if (await changeLock()) { render(); toast("Passcode changed 🔒"); }
  },
  "lock-bio": async (el) => {
    const want = el.checked;
    if (want && !(await bioReady())) { el.checked = false; toast("Add a fingerprint in your phone's settings first"); return; }
    const ok = await setBio(want);
    el.checked = want && ok;
    if (want) toast(ok ? "Fingerprint unlock is on 🔒" : "Fingerprint didn't go through, so it's still off");
  },
  "lock-off": async () => {
    if (await disableLock()) { render(); toast("App lock is off"); }
  },
  "lock-art": (el) => {
    setLockArt(el.dataset.v); render();
  },
  "look": (el) => {
    setLook(el.dataset.part, el.dataset.v); shareReactLook(); render();
  },
  "lock-preview": () => { previewLock(); },
  "push-on": () => { enablePush(); },
  "push-off": () => { disablePush(); },
  "push-test": async () => {
    try {
      const r = await api.sendTestPush();
      toast(r?.sent ? "Test sent. It should arrive in a moment." : "No phone is registered yet. Try turning notifications off and on.", 5000);
    } catch (e) { toast(`Test failed: ${friendlyError(e)}`, 5000); }
  },
  "problem-log": () => { showProblemLog(); },
  "problem-log-clear": () => { clearProblemLog(); },
  "signout": async (el) => { // two taps: the first only asks
    if (el && !el.classList.contains("confirming")) {
      const was = el.textContent, warn = signOutWarning(); // offline mode: what's waiting goes with it (v358)
      el.classList.add("confirming", "danger"); el.textContent = warn ? `${warn} Tap again to sign out anyway` : "Tap again to sign out";
      setTimeout(() => { if (el.isConnected) { el.classList.remove("confirming", "danger"); el.textContent = was; } }, warn ? 7000 : 4000);
      if (warn) note("sign out: asked first", warn.replace(/^\d+/, "some"));
      return;
    }
    await signOutNow();
  },
  "export-start": () => { startExport(); },
  "backup-now": () => { runBackup(); render({ quiet: true }); },
  "backup-save": async () => { startExport(await backupEntries(), "daily-us-backup"); },
  "export-save": async () => {
    const j = exportJob;
    if (!j?.ready) return;
    const how = await saveZip(j.ready.blob, j.ready.name);
    if (how === "cancelled" || exportJob !== j) return;
    j.ready = null;
    runExport();
  },
  "export-cancel": () => { closeOverlay(); },
  "clear-places": () => { clearPlaces(); },
  "slide-delay": (el) => {
    setSlidePrefs({ delay: Number(el.dataset.v) }); render();
  },
  "slide-music": (el) => {
    setSlidePrefs({ music: el.dataset.v }); render();
  },
  "preview-sound": () => { togglePreview(); },
  "cycle-add": () => { logCycleStart(document.querySelector("[data-cycle-date]")?.value, render); },
  "cycle-remove": (el) => { removeCycleStart(el.dataset.day, render); },
  "reset-demo": async () => {
    await api.resetDemo(); location.reload();
  },
  "install": () => {
    state.installPrompt?.prompt(); setScreen({ installPrompt: null }); render();
  },
  "ping-weather": (el) => { pingWeather(el); },
  "open-weather": () => { openWeather(); },
  "weather-forecast": (el) => { openForecast(el.dataset.who).catch(logFailure("weather forecast")); },
};
