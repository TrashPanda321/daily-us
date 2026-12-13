// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us: where the app starts. Each part of the app lives in its own file in app/.
import "./app/guard.js"; // first, before anything else runs
import "./app/events.js"; // taps, typing and forms all over the app
import { clearLocalMedia } from "./data/backend.js";
import { applyTheme } from "./features/daily.js";
import { applyLook } from "./features/look.js";
import { startLock } from "./features/lock.js";
import { api, imageUrls, markReloading, setUpdateCheck, state } from "./app/state.js";
import { friendlyError, toast } from "./app/helpers.js";
import { celebrateMilestones } from "./app/cards.js";
import { closeOverlay, draft } from "./app/compose.js";
import { loadAll, refresh } from "./app/data.js";
import { exportJob } from "./app/download.js";
import { clearNotifications } from "./app/events.js";
import { pendingExtras } from "./app/extras.js";
import { showNewDrawings } from "./app/notes.js";
import { checkPush } from "./app/push.js";
import { signOutNow } from "./app/settings.js";
import { closeViewer } from "./app/viewer.js";
import { render } from "./app/views.js";

// ---------- startup ----------

async function onSignedIn() {
  state.userId = await api.getUserId();
  state.email = await api.getEmail();
  try {
    await loadAll();
  } catch (e) {
    toast(friendlyError(e), 5000);
  }
  render();
  celebrateMilestones();
  showNewDrawings();
  api.subscribe(() => refresh(), [...(state.chatEnabled ? ["messages"] : []), ...(state.dayNotesEnabled ? ["day_notes"] : [])]);
  checkPush().then(render);
}

let signingIn = null; // avoid running the sign-in load twice at startup
const ensureSignedIn = () => (signingIn ||= onSignedIn());

api.onAuthChange(async (event) => {
  if (event === "SIGNED_IN" && !state.userId) await ensureSignedIn();
  if (event === "SIGNED_OUT") {
    signingIn = null;
    Object.assign(state, { userId: null, members: [], photos: [], extras: [], reactions: [], notes: [], countdowns: [], trips: [], messages: [], chatDraft: "", tab: "today", loadError: null });
    imageUrls.forEach((u) => URL.revokeObjectURL(u)); imageUrls.clear();
    if (api.mode !== "demo") await clearLocalMedia(); // nothing private left on the phone
    closeViewer(); closeOverlay(); render();
  }
});

applyTheme();
applyLook();

(async function start() {
  // the lock waits while a download is going, and comes on when its screen is closed
  startLock({ onForgot: () => signOutNow(), hold: () => !!exportJob && !!document.getElementById("export-sheet") });
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
      .then((reg) => {
        // Check for a new version whenever the app comes back on screen.
        // New drawings wait for this check (see state.js), so they show in the new version.
        const check = () => reg.update().then(() => {
          if (!reg.installing && !reg.waiting) return;
          return new Promise((done) => { navigator.serviceWorker.addEventListener("controllerchange", done, { once: true }); setTimeout(done, 4000); });
        }).catch(() => {});
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") setUpdateCheck(check()); });
      })
      .catch(() => {});
    // When a new version takes over, reload once so it shows straight away.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      // a drawing being watched doesn't hold it up (nothing to lose); a drawing being made does
      if (!hadController || reloaded || document.querySelector(".editor:not(.draw-view), .slideshow") || draft || pendingExtras || exportJob) return;
      reloaded = true;
      markReloading();
      location.reload();
    });
  }
  clearNotifications();
  // Guest (demo) mode skips sign-in: straight into the sample app.
  if (api.mode === "demo" && !(await api.getUserId())) await api.signUp("guest@example.com", "", "Guest");
  if (await api.getUserId()) await ensureSignedIn();
  else render();
})();
