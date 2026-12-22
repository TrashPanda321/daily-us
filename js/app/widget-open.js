// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Tapping a half of the Android widget opens what that half shows: her forecast, the game waiting, or the photos.
// Never around the app lock: nothing opens until it has been unlocked.
import { inApp, toApp } from "./native.js";
import { gameOfDay, widgetPrefs } from "./widget.js";
import { openForecast } from "./weather.js";
import { showGames, showKnow, showWyr } from "./games.js";
import { setScreen } from "./store.js";
import { render } from "./views.js";
import { whenUnlocked } from "../features/lock.js";

/** Opens what that half of the widget shows, once the app lock (if on) has been opened: never around it. */
export async function openSide(side) {
  if (side !== "left" && side !== "right") return;
  const kind = widgetPrefs()[side];
  if (!(await whenUnlocked(600000))) return; // still locked after 10 minutes: she's gone, open nothing
  if (kind === "weather") return openForecast("them"); // their full forecast, like a weather widget
  if (kind === "games") { // the game that's waiting for her, or all the games
    const g = gameOfDay();
    return g?.key === "know" ? showKnow() : g?.key === "wyr" ? showWyr() : showGames();
  }
  setScreen({ tab: kind === "memory" ? "memories" : "today" }); render();
}
if (inApp && !location.pathname.endsWith("widget.html")) {
  const ask = () => toApp("app-open", {}, 3000).then((r) => { if (r?.ok && r.open) openSide(r.open); }).catch(() => {}); // an older app: nothing to open
  setTimeout(ask, 1500); // opened from the widget: after the page has its data
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") setTimeout(ask, 400); });
}
