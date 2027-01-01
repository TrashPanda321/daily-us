// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us: where the app starts. Each part of the app lives in its own file in app/.
import { watchArrangeHold } from "./app/arrange.js";
import { closeBoxesOnTapOutside } from "./app/checkin.js";
import "./app/guard.js"; // first, before anything else runs
import { setBusyCheck, watchForNewVersion } from "./app/fresh.js";
import { isPicking } from "./app/photo-source.js";
import { inApp, inIosApp, toApp } from "./app/native.js"; // inside the Android app: saving files goes through the app
import { clearNotifications } from "./app/events.js"; // taps, typing and forms all over the app (wired up when it loads)
import "./app/widget-open.js"; // a tap on a half of the Android widget opens that thing, after the lock
import "./app/health.js"; // her app: one "Working" line in the Problem log after each update
import { clearLocalMedia } from "./data/backend.js";
import { applyTheme } from "./features/daily.js";
import { applyLook, watchEmoji } from "./features/look.js";
import { appUpdating } from "./app/update.js";
import { startLock } from "./features/lock.js"; // already on: js/lock-start.js shows it before the rest of the app loads
import { watchTowns } from "./features/places.js";
import { APP_VERSION, api, imageUrls, markReloading, setUpdateCheck, state } from "./app/state.js";
import { friendlyError, toast } from "./app/helpers.js";
import { celebrateMilestones } from "./app/cards.js";
import { closeOverlay, draft } from "./app/compose.js";
import { loadAll, refresh } from "./app/data.js";
import { flushErrors, logFailure, offlineNote } from "./app/errors.js";
import { exportJob } from "./app/download.js";
import { pendingExtras } from "./app/extras.js";
import { showNewDrawings } from "./app/notes.js";
import { updateMyWeather } from "./app/weather.js";
import { checkPush } from "./app/push.js";
import { signOutNow } from "./app/settings.js";
import { closeViewer } from "./app/viewer.js";
import { render } from "./app/views.js";
import { openNewOn } from "./app/earlier-new.js";
import { reviewOnNewYear } from "./app/review.js";
import { giftOnOpen, openGiftSetup } from "./app/xmas-tree.js";
import { clearAccount, setScreen } from "./app/store.js";
import { backupOnOpen, watchBackup } from "./app/backup.js";
import { watchBack } from "./app/back.js";
import { checkHandovers } from "./app/restore.js";
import { askForCode } from "./app/account.js";
import { startKeyboard } from "./app/keyboard.js";

// ---------- startup ----------

// Offline mode (js/data/offline.js): this page is the one that sends what's waiting; its steps go in the Problem log.
if (api.isDown) {
  api.sender = true;
  api.log = offlineNote;
  api.onChange = () => { if (state.userId) render({ quiet: true }); };
  api.lookup = (table, id) => (table === "extras" ? [...state.extras, ...state.eventPhotos] : state[table] || []).find((r) => r.id === id) || null;
  api.onSent = () => { if (state.userId) refresh(); flushErrors(); }; // everything's there: the real copy, and the log
  // ask the phone not to clear the last copy and the photos kept for offline when it runs low on space
  navigator.storage?.persist?.().then((kept) => { if (!kept) offlineNote("offline: phone may clear the last copy", "storage not kept for good"); })
    .catch(logFailure("offline: keep storage"));
}
// kept from before (the app was closed while they waited): sent once it's open, if there's service
api.ready?.then(() => { if (api.waiting?.length) api.probe("app opened"); });

async function onSignedIn() {
  if (await askForCode()) return; // two-step sign-in: the code first (the code screen carries on from here)
  setScreen({ userId: await api.getUserId() });
  setScreen({ email: await api.getEmail() });
  try {
    await loadAll();
  } catch (e) {
    toast(friendlyError(e), 5000);
  }
  render();
  if (api.isDown && !api.isDown()) api.sealedForMe().catch(logFailure("offline: keep sealed letters")); // kept for opening on time offline
  flushErrors(); // problems logged while signed out or offline
  celebrateMilestones();
  // opened from a notification about a photo on an earlier day: show it
  const opening = new URLSearchParams(location.search).get("new");
  if (opening) {
    history.replaceState(null, "", location.pathname + location.search.replace(/[?&]new=[^&]*/, "").replace(/^&/, "?") + location.hash);
    openNewOn(opening);
  }
  if (location.hash === "#gift") { history.replaceState(null, "", location.pathname + location.search); openGiftSetup(); } // setting up a gift: nothing in the app points here
  else if (!giftOnOpen() && !reviewOnNewYear()) showNewDrawings(); // last year plays by itself the first time you open the app in January
  updateMyWeather(() => render({ quiet: true }));
  api.subscribe(() => refresh(), [
    "messages",
    "day_notes",
    "letters",
    "bucket_items",
    "pup_tags",
    "pup_moments",
    "game_answers",
    "game_rounds",
    "round_events",
    "round_answers",
    "moods", // a mood check-in shows on the other phone at once
    "couple_settings" // the Steamy wording, changed on either phone
  ]);
  checkPush().then(render);
  setTimeout(() => { backupOnOpen(); checkHandovers(); }, 15000); // the weekly backup on this phone, once the app has settled
}

// A gift on screen holds back the pop-ups that come on opening (drawings, then photos added to earlier days); they come once it's done.
document.addEventListener("daily-us-gift-closed", () => { showNewDrawings(); });

let signingIn = null; // avoid running the sign-in load twice at startup
const ensureSignedIn = () => (signingIn ||= onSignedIn());
document.addEventListener("daily-us-code-ok", () => { signingIn = null; ensureSignedIn(); });

api.onAuthChange(async (event) => {
  if (event === "SIGNED_IN" && !state.userId) await ensureSignedIn();
  if (event === "SIGNED_OUT") {
    signingIn = null;
    await api.signedOutElsewhere?.().catch(logFailure("offline: clear after signing out")); // what offline mode kept goes too (v359)
    clearAccount();
    imageUrls.forEach((u) => URL.revokeObjectURL(u)); imageUrls.clear();
    if (api.mode !== "demo") await clearLocalMedia(); // nothing private left on the phone
    toApp("widget-signed-out"); // nor on its home screen (Android app)
    closeViewer(); closeOverlay(); render();
  }
});

applyTheme();
applyLook();
watchEmoji(); // any emoji that has a picture shows as the picture, wherever it appears
closeBoxesOnTapOutside(); // your mood box and the menus close when you tap elsewhere
watchArrangeHold(); // press and hold a small photo to arrange (when Settings says so)
watchBack(); // the phone's back button closes what's open instead of leaving the app
watchBackup(() => { if (state.tab === "settings" && state.userId) render({ quiet: true }); }); // Settings shows how far it's got
watchTowns();

let swapped = Promise.resolve(); // settles once a new version has decided whether to reload
if (sessionStorage.getItem("du-reloaded")) { sessionStorage.removeItem("du-reloaded"); document.documentElement.classList.add("fade-in"); }

(async function start() {
  // the lock waits while a download is going, and comes on when its screen is closed
  startKeyboard(); // the app's own keyboard, when one is picked in Settings → Look (v348)
  startLock({ onForgot: () => signOutNow({ forgotPasscode: true }), hold: () => (!!exportJob && !!document.getElementById("export-sheet")) || appUpdating() });
  // The Android app checks every file itself (its code lock), so no offline copy there. The iPhone app keeps the
  // service worker like the home-screen web app (App-Bound Domains), so it goes the web way below (v360).
  if (inApp && !inIosApp) {
    navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {}); // none to remove
    // no service worker in the app: it reloads for the newest version when it comes back after a while (fresh.js)
    setBusyCheck(() => !!(document.querySelector(".editor:not(.draw-view), .slideshow, .pick-src") || draft || pendingExtras || exportJob || isPicking()
      || api.sending));
    watchForNewVersion();
  }
  else if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
      .then((reg) => {
        // Check for a new version whenever the app comes back on screen.
        // New drawings wait for this check (see state.js), so they show in the new version.
        const check = () => reg.update().then(() => {
          if (!reg.installing && !reg.waiting) return;
          return new Promise((done) => { navigator.serviceWorker.addEventListener("controllerchange", () => swapped.then(done), { once: true });
            setTimeout(done, 4000); });
        }).catch(logFailure("update check"));
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") setUpdateCheck(check()); });
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && state.userId) { backupOnOpen(); checkHandovers(); } });
      })
      .catch(logFailure("offline setup"));
    // When a new version takes over, reload once so it shows straight away, but only if this page
    // is running older files. Opened fresh, the page already has the newest ones, so no second load.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    // a drawing being watched has nothing to lose; saves being sent finish first (offline mode)
    const busy = () => document.querySelector(".editor:not(.draw-view), .slideshow") || draft || pendingExtras || exportJob || api.sending;
    const workerVersion = () => new Promise((done) => {
      const worker = navigator.serviceWorker.controller;
      if (!worker) return done(null);
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => done(e.data);
      worker.postMessage("version", [ch.port2]);
      setTimeout(() => done(null), 1000);
    });
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      swapped = (async () => {
        if (!hadController || reloaded || busy()) return;
        if ((await workerVersion()) === `daily-us-v${APP_VERSION}`) return; // already up to date
        if (reloaded || busy()) return;
        reloaded = true;
        markReloading();
        sessionStorage.setItem("du-reloaded", "1");
        document.documentElement.classList.add("reloading"); // fade out, then in, so the swap isn't a jump
        setTimeout(() => location.reload(), 150);
      })();
    });
  }
  clearNotifications();
  // Guest (demo) mode skips sign-in: straight into the sample app.
  if (api.mode === "demo" && !(await api.getUserId())) await api.signUp("guest@example.com", "", "Guest");
  if (await api.getUserId()) await ensureSignedIn();
  else render();
})();
