// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Tapping a half of the Android widget opens what that half shows: her forecast, the game waiting, or the photos.
// (App 2.3 does weather and games on the home screen itself; this is for the other sides and older apps.)
// Never around the app lock: nothing opens until it has been unlocked.
import { appVersion, inApp, toApp } from "./native.js";
import { boardStatus, widgetPrefs } from "./widget.js";
import { openForecast } from "./weather.js";
import { showGames } from "./games.js";
import { showRound } from "./rounds.js";
import { setScreen } from "./store.js";
import { render } from "./views.js";
import { whenUnlocked } from "../features/lock.js";
import { reportError } from "./errors.js";
import { readJSON, saveLocal } from "../features/storage.js";

const TAP_OK_KEY = "daily-us-widget-tap-ok"; // the app version a widget tap last worked on (one Working line each)
/** One green line in the Problem log the first time a widget tap opens something on this app version. */
function noteWorked(side, kind) {
  const v = appVersion() || "?";
  if (readJSON(TAP_OK_KEY, "") === v) return;
  reportError("ok", `widget tap: the ${side} side opened ${kind} (android app ${v})`, "widget tap");
  saveLocal(TAP_OK_KEY, JSON.stringify(v));
}

/** Opens what that half of the widget shows, once the app lock (if on) has been opened: never around it. */
export async function openSide(side) {
  if (side !== "left" && side !== "right") return;
  const kind = widgetPrefs()[side];
  if (!(await whenUnlocked(600000))) return; // still locked after 10 minutes: she's gone, open nothing
  noteWorked(side, kind);
  if (kind === "weather") return openForecast("them"); // their full forecast, like a weather widget
  if (kind === "games") { // the board game waiting for her, or all the games (app 2.3 plays them on the widget's own game screen)
    const g = boardStatus();
    return g.kind ? showRound(g.kind) : showGames();
  }
  setScreen({ tab: kind === "memory" ? "memories" : "today" }); render();
}
if (inApp && !location.pathname.endsWith("widget.html")) {
  const ask = () => toApp("app-open", {}, 3000).then((r) => { if (r?.ok && r.open) openSide(r.open); }).catch(() => {}); // an older app: nothing to open
  setTimeout(ask, 1500); // opened from the widget: after the page has its data
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") setTimeout(ask, 400); });
  addEventListener("dailyus-open", () => setTimeout(ask, 100)); // the app says a widget tap brought it forward
}
