// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// widget.html: the Android app opens this unseen to redraw its home-screen widgets (when you post,
// or now and then). It only reads: today's photos and covers, the weather, the names. The one thing it
// changes is clearing the notifications it has just handed to the app (app_notices, yours only).
// The words of a notification come from here, never through Google: Firebase only wakes the phone.
import { inApp, toApp } from "./app/native.js";
import { api } from "./app/state.js";
import { setExtrasRows, setRows, setScreen } from "./app/store.js";
import { setWeather } from "./app/weather.js";
import { today } from "./app/helpers.js";
import { drawWidgets, widgetMessage } from "./app/widget.js";
import { applyTheme } from "./features/daily.js";
import { applyLook } from "./features/look.js";


/** Hands waiting notifications to the app to show, then clears them. */
async function notices() {
  const list = await api.listAppNotices().catch(() => []); // none to show: the widget still redraws
  if (!list.length) return;
  const r = await toApp("notices", { list: list.map((n) => ({ title: n.title, body: n.body, tag: n.tag || "", at: Date.parse(n.created_at) })) }, 5000);
  if (r?.ok) await api.clearAppNotices(list.map((n) => n.id)).catch(() => {}); // not cleared: the server drops them after 2 days
}

async function redraw() {
  const userId = await api.getUserId();
  if (!userId) return "signed-out";
  if (await api.needsCode?.()) return "needs-code"; // two-step sign-in not finished: the database would refuse anyway
  setScreen({ userId });
  await notices();
  const [members, photos, extras, weather, covers, notes, games, countdowns, bucket, rounds] = await Promise.all([
    api.listMembers(), api.listPhotos(), api.listExtras(), api.listWeather().catch(() => null), api.listCovers().catch(() => null),
    api.list("notes").catch(() => null), api.listGames(today()).catch(() => null),
    api.list("countdowns").catch(() => null), api.listBucket().catch(() => null), api.listRounds().catch(() => null)]); // any that fail just show nothing
  setRows("members", members);
  setRows("photos", photos);
  setExtrasRows(extras);
  setWeather(weather);
  if (notes) setRows("notes", notes);
  if (countdowns) setRows("countdowns", countdowns);
  if (bucket) setRows("bucket", bucket);
  if (rounds) setRows("rounds", rounds);
  if (games) { setRows("gameAnswers", games.answers); setRows("gamesWaiting", games.waiting); setRows("gameSets", games.sets || {}); }
  if (covers) setRows("covers", Object.fromEntries(covers.filter((r) => r.cover).map((r) => [r.user_id, r.cover])));
  applyTheme(); applyLook(); // her colors, light or dark, and painted or plain emoji, from this phone's settings
  const d = await drawWidgets();
  const r = await toApp("widgets", widgetMessage(d), 30000);
  return r?.ok ? "ok" : "not-taken";
}

if (inApp) {
  redraw().catch(() => "failed").then((result) => toApp("widget-done", { result }, 2000));
}
