// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// The phone's back button (her Android app, and a browser's back): it closes what's open on top (a drawing, the photo
// editor, the year in review, the viewer, a sheet; a day opened from a month goes back to the month) instead of leaving
// the app. While anything is open there's one history entry for it; closing the last thing any other way takes it off.
import { closeOverlay } from "./compose.js";
import { closeViewer } from "./viewer.js";
import { closeReview } from "./review.js";
import { closeChristmas } from "./xmas-tree.js";

const OPEN = "#overlay.open, #viewer.open, #review, #xmas, .editor";
let pushed = false, ours = 0; // ours: history.back() calls of our own, whose popstate is ignored
let leaving = false; // the page is reloading or going: a history.back() now would cancel that

const anyOpen = () => !!document.querySelector(OPEN);
const locked = () => document.body.classList.contains("locked") || !!document.querySelector("#lock:not(.lk-gone)");
const tap = (sel) => { const b = document.querySelector(sel); if (b) b.click(); return !!b; };

/** One history entry while something's open, none when nothing is. */
function sync() {
  if (anyOpen() && !pushed) { history.pushState({ dailyUsLayer: true }, ""); pushed = true; }
  else if (!anyOpen() && pushed && !leaving) { pushed = false; ours++; history.back(); }
}

/** Closes the top thing, the way its own Close / Cancel / Back would. */
function closeTop() {
  if (document.querySelector(".editor")) {
    tap(".draw-view [data-dv=close]") || tap(".draw-pad [data-dp=cancel]") || tap(".editor [data-ed=cancel]");
  } else if (document.getElementById("review")) closeReview();
  else if (document.getElementById("xmas")) closeChristmas();
  else if (document.querySelector("#viewer.open")) closeViewer();
  else if (document.querySelector("#overlay.open")) { if (!tap("#overlay [data-action=day-back]")) closeOverlay(); }
}

export function watchBack() {
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; sync(); });
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  addEventListener("beforeunload", () => { leaving = true; });
  addEventListener("pagehide", () => { leaving = true; });
  addEventListener("pageshow", () => { leaving = false; });
  addEventListener("popstate", () => {
    if (ours) { ours--; return; }
    pushed = false;
    if (!locked()) closeTop(); // under the passcode screen nothing closes; the entry comes back below
    requestAnimationFrame(sync); // still something open (a sheet under the viewer): a new entry for it
  });
}
