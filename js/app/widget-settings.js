// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Settings → Widget: the choices (just for this phone) and the live preview. Both phones see it; only the Android app has the widget.
import { inApp } from "./native.js";
import { paintedSrc } from "./widget-art.js";
import { partnerName } from "./helpers.js";
import { DEFAULTS, GLOW_MS, SLOTS, TITLES, WIDGET_FRAMES, drawWidgets, setWidgetPrefs, widgetFrame, widgetPrefs } from "./widget.js";
import { icon } from "../features/look.js";
import { esc, html } from "../features/html.js";
import { render } from "./views.js";

const LIGHTS = [["auto", "Dec 1 – Jan 6"], ["on", "Always"], ["off", "Off"]];
export function widgetCard() {
  const p = widgetPrefs(), frame = widgetFrame(p);
  // choices as buttons in the app's own style (no phone pop-up list)
  // laid out like Backgrounds & icons: one line a choice, the options scroll sideways, the preview stays in view
  const chips = (key, label, list, action = "widget-pick") => html`<div class="look-row w-row"><span>${label}</span><span
      class="w-chips" role="radiogroup" aria-label="${label}">${list.map(([id, name]) => html`<button
        class="look-opt w-chip ${p[key] === id ? "on" : ""}" role="radio" aria-checked="${p[key] === id}" data-action="${action}"
        data-k="${key}" data-v="${id}">${name}</button>`).joinHtml("")}</span></div>`;
  const sw = (key, label) => html`<label class="look-row w-row"><span>${label}</span>
        <input type="checkbox" class="switch" data-widget="${key}" ${p[key] ? "checked" : ""}></label>`;
  const now = widgetFrame({ ...p, frame: "auto" });
  const tile = (id, name, src) => html`<button class="look-opt w-frame ${p.frame === id ? "on" : ""}" role="radio"
        aria-checked="${p.frame === id}" data-action="widget-pick" data-k="frame" data-v="${id}">${src
        ? html`<img src="${src}" alt="" loading="lazy">` : html`<span class="w-frame-none"></span>`}<span>${name}</span></button>`;
  // its own section: the preview on top, the choices folded under it
  return html`<div class="card notif widget-card group-card"><h2>${icon("star", "⭐")} Widget</h2>
      <div class="w-stick"><img id="widget-preview" class="widget-preview" alt="How the widget looks right now"></div>
      <p class="muted small">${inApp ? "Long-press the home screen, tap Widgets and find Daily Us to add it." : "The widget is on the Android app. This shows how it looks with these choices."}</p>
      <div class="card"><h2>${icon("pencil", "✏️")} Edit the widget</h2>
      <div class="look-rows">
      ${chips("left", "Left side", SLOTS)}
      ${chips("right", "Right side", SLOTS)}
      ${chips("title", "Top left", TITLES)}
      ${sw("time", `${partnerName()}'s time`)}
      ${sw("note", "Love note")}
      ${sw("date", "Date")}
      </div>
      <p class="muted small">Photos stay covered like on Today, and all of it is covered while your app lock is on. Tap a side of the widget to open it.</p></div>
      <div class="card"><h2>${icon("sparkles", "✨")} Frame</h2>
      <div class="w-frames" role="radiogroup" aria-label="Frame">${tile("auto", "Holidays", now ? paintedSrc(now.id) : null)}${tile("none", "None", null)}${
        WIDGET_FRAMES.map((f) => tile(f.id, f.label, paintedSrc(f.id))).joinHtml("")}</div>
      <p class="muted small">${p.frame === "auto" ? (frame ? html`${esc(frame.label)} right now, the Christmas garland in December` : "Plain until the next holiday") : "The same one all year"}</p>
      <div class="look-rows">
      ${chips("lights", "Lights", LIGHTS, "widget-lights")}
      ${sw("twinkle", "Twinkle")}
      </div></div>
      <p class="muted small group-note">Just for this phone, so you can each pick your own.</p></div>`;
}
export function widgetChange(el) {
  const key = el.dataset.widget;
  if (!(key in DEFAULTS)) return;
  if ((key === "left" || key === "right") && !SLOTS.some(([id]) => id === el.value)) return; // only the listed choices
  if (key === "title" && !TITLES.some(([id]) => id === el.value)) return;
  setWidgetPrefs({ [key]: el.type === "checkbox" ? el.checked : el.value });
}
export const actions = {
  "widget-pick": (el) => {
    const key = el.dataset.k, v = el.dataset.v;
    const ok = key === "left" || key === "right" ? SLOTS.some(([id]) => id === v) : key === "title" ? TITLES.some(([id]) => id === v)
      : key === "frame" ? v === "auto" || v === "none" || WIDGET_FRAMES.some((f) => f.id === v) : false;
    if (ok) { setWidgetPrefs({ [key]: v }); render({ quiet: true }); }
  },
  "widget-lights": (el) => { if (LIGHTS.some(([id]) => id === el.dataset.v)) { setWidgetPrefs({ lights: el.dataset.v }); render({ quiet: true }); } },
};

let previewUrls = [], previewTimer = null;
/** Fills the preview in Settings with the wide widget as it looks now. */
export async function showWidgetPreview(root) {
  const img = root.querySelector("#widget-preview");
  if (!img || img.closest(".folded")) return;
  const d = await drawWidgets({ ...widgetPrefs(), clockInPicture: true });
  const cv = document.createElement("canvas");
  cv.width = d.wide.width; cv.height = d.wide.height;
  const ctx = cv.getContext("2d"), urls = [];
  for (const light of d.wideLights.length ? d.wideLights : [null]) { // each twinkle picture, as the phone flips them
    ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(d.wide, 0, 0);
    if (light) ctx.drawImage(light, 0, 0, cv.width, cv.height);
    const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
    if (blob) urls.push(URL.createObjectURL(blob));
  }
  if (!urls.length || !img.isConnected) { urls.forEach((u) => URL.revokeObjectURL(u)); return; }
  clearInterval(previewTimer); previewUrls.forEach((u) => URL.revokeObjectURL(u)); previewUrls = urls;
  let i = 0; img.src = urls[0];
  if (urls.length > 1) previewTimer = setInterval(() => {
    if (!img.isConnected) { clearInterval(previewTimer); return; }
    i = (i + 1) % urls.length; img.src = urls[i];
  }, urls.length > 3 ? GLOW_MS : 650);
}
