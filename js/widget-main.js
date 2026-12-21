// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// widget.html: the Android app opens this unseen to redraw its home-screen widgets (when you post,
// or now and then). It only reads: today's photos and covers, the weather, the names. It never writes
// anything (no marks, no weather, no settings), and nothing shows, so opening it changes nothing.
import { inApp, toApp } from "./app/native.js";
import { api } from "./app/state.js";
import { setRows, setScreen } from "./app/store.js";
import { setWeather } from "./app/weather.js";
import { drawWidgets } from "./app/widget.js";
import { applyTheme } from "./features/daily.js";
import { applyLook } from "./features/look.js";

const png = (cv) => cv.toDataURL("image/png").split(",")[1];

async function redraw() {
  const userId = await api.getUserId();
  if (!userId) return "signed-out";
  if (await api.needsCode?.()) return "needs-code"; // two-step sign-in not finished: the database would refuse anyway
  setScreen({ userId });
  const [members, photos, extras, weather, covers] = await Promise.all([
    api.listMembers(), api.listPhotos(), api.listExtras(), api.listWeather().catch(() => null), api.listCovers().catch(() => null)]);
  setRows("members", members);
  setRows("photos", photos);
  setRows("extras", extras);
  setWeather(weather);
  if (covers) setRows("covers", Object.fromEntries(covers.filter((r) => r.cover).map((r) => [r.user_id, r.cover])));
  applyTheme(); applyLook(); // her colors, light or dark, and painted or plain emoji, from this phone's settings
  const d = await drawWidgets();
  const r = await toApp("widgets", { wide: png(d.wide), small: png(d.small), wideLights: d.wideLights.map(png), smallLights: d.smallLights.map(png) }, 30000);
  return r?.ok ? "ok" : "not-taken";
}

if (inApp) {
  redraw().catch(() => "failed").then((result) => toApp("widget-done", { result }, 2000));
}
