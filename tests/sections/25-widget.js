// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: the home-screen widgets of the Android app (the app itself is stood in for by a fake channel)
const fs = require("fs"), path = require("path");
const { section, SHOTS } = require("../lib");

// What the Android app gives the page: one channel; every message gets an "ok" back.
const fakeApp = () => {
  globalThis.__toApp = [];
  window.DailyUsApp = { onmessage: null, postMessage(s) {
    const m = JSON.parse(s); globalThis.__toApp.push(m);
    setTimeout(() => this.onmessage?.({ data: JSON.stringify({ id: m.id, ok: true, file: "f1" }) }), 5);
  } };
};

section("widget", async ({ ctx, page, t, go }) => {
  // changes the demo's data in place (the demo backend keeps it in memory), then loads it again
  const put = async (what) => page.evaluate(async (what) => {
    const { api } = await import("/js/app/state.js"), d = api.db, day = (await import("/js/app/helpers.js")).today();
    const ofDay = (u) => d.photos.find((p) => p.day === day && p.user_id === u), any = (u) => d.photos.find((p) => p.user_id === u && p.day !== day);
    if (what === "only-theirs") { d.photos = d.photos.filter((p) => !(p.day === day && p.user_id === "demo-me"));
      if (!ofDay("demo-partner")) d.photos.push({ ...any("demo-partner"), id: "w-today", day }); }
    if (what === "post-mine") d.photos.push({ ...any("demo-me"), id: "w-mine", day, edit: null });
    if (what === "blur-theirs") ofDay("demo-partner").edit = { blur: true };
    await (await import("/js/app/data.js")).refresh(); }, what);
  await go();
  await page.click(".tab[data-tab=settings], [data-action=tab][data-v=settings], [data-tab=settings]").catch(() => {});
  await page.evaluate(async () => { const { setScreen } = await import("/js/app/store.js"); setScreen({ tab: "settings" }); (await import("/js/app/views.js")).render(); });
  t("no Widget settings in the browser", !(await page.$(".widget-card")));

  await ctx.addInitScript(fakeApp);
  await page.reload(); await page.waitForSelector(".tabbar", { timeout: 15000 });
  const sent = () => page.evaluate(() => globalThis.__toApp.filter((m) => m.type === "widgets"));
  await page.waitForFunction(() => globalThis.__toApp?.some((m) => m.type === "widgets"), null, { timeout: 15000 });
  const first = (await sent())[0];
  const size = (b64) => { const b = Buffer.from(b64, "base64"); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  t("the widgets are handed to the app", !!first);
  t("notifications: the app has none set up yet, so it says so", await page.evaluate(async () => (await import("/js/app/state.js")).state.push) === "app-none");
  t("wide widget is 960×480", String(size(first.wide)) === "960,480", size(first.wide));
  t("just the one widget", !("small" in first) && !("smallLights" in first), Object.keys(first));
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.writeFileSync(path.join(SHOTS, "widget-wide.png"), Buffer.from(first.wide, "base64"));
  if (first.wideLights[0]) fs.writeFileSync(path.join(SHOTS, "widget-lights.png"), Buffer.from(first.wideLights[0], "base64"));

  const draw = (prefs = {}) => page.evaluate(async (p) => { const w = await import("/js/app/widget.js"); const d = await w.drawWidgets({ ...w.widgetPrefs(), ...p });
    return { tiles: d.tiles, frame: d.frame, lights: d.wideLights.length }; }, prefs);
  // their photo: hidden until you post (the demo's partner has posted today, you haven't)
  await put("only-theirs");
  let d = await draw();
  t("their photo is hidden until you post", d.tiles.them !== "photo" && d.tiles.hidden, JSON.stringify(d.tiles));
  t("yours shows 'not yet' before you post", d.tiles.me === "empty", d.tiles.me);
  // once you've posted it shows; blurred ones stay covered
  await put("post-mine");
  d = await draw();
  t("after you post, theirs shows", d.tiles.them === "photo" && d.tiles.me === "photo", JSON.stringify(d.tiles));
  await put("blur-theirs");
  d = await draw();
  t("a blurred photo stays covered on the widget", ["cover", "blur"].includes(d.tiles.them) && !d.tiles.hidden, JSON.stringify(d.tiles));
  // the app lock covers both
  const locked = await page.evaluate(async () => { localStorage.setItem("daily-us-lock", JSON.stringify({ hash: "x", salt: "y" }));
    const w = await import("/js/app/widget.js"); const r = (await w.drawWidgets()).tiles; localStorage.removeItem("daily-us-lock"); return r; });
  t("with the app lock on, both are covered", locked.me !== "photo" && locked.them !== "photo", JSON.stringify(locked));
  // lights and frames
  const dec = await page.evaluate(async () => { const w = await import("/js/app/widget.js"); const p = w.widgetPrefs();
    return [w.lightsOn(p, new Date(2026, 11, 10)), w.lightsOn(p, new Date(2027, 0, 5)), w.lightsOn(p, new Date(2027, 2, 1)), w.widgetFrame(p, new Date(2026, 11, 20))?.id, w.widgetFrame(p, new Date(2027, 2, 1))?.id ?? null]; });
  t("Christmas lights from Dec 1 to Jan 6", dec[0] && dec[1] && !dec[2], dec.slice(0, 3));
  t("the holiday frame follows the holidays", dec[3] === "christmas" && dec[4] === null, dec.slice(3));
  d = await draw({ lights: "on", twinkle: true }); t("twinkling lights: 3 pictures", d.lights === 3, d.lights);
  d = await draw({ lights: "on", twinkle: false }); t("still lights: 1 picture", d.lights === 1, d.lights);
  d = await draw({ lights: "off" }); t("lights off: none", d.lights === 0, d.lights);
  d = await draw({ frame: "none" }); t("no frame", d.frame === null, d.frame);
  // Settings → Widget
  await page.evaluate(async () => { const { setScreen } = await import("/js/app/store.js"); setScreen({ tab: "settings" }); (await import("/js/app/views.js")).render(); });
  t("Widget settings in the app", !!(await page.$(".widget-card")));
  await page.click(".widget-card > h2");
  await page.click(".widget-card .card:has(select[data-widget=frame]) > h2");
  await page.selectOption("select[data-widget=frame]", "hearts");
  t("frame choice is saved", await page.evaluate(() => JSON.parse(localStorage.getItem("daily-us-widget")).frame === "hearts"));
  await page.click(".widget-card .card:has([data-action=widget-lights]) > h2");
  await page.click("[data-action=widget-lights][data-v=off]");
  t("lights choice is saved", await page.evaluate(() => JSON.parse(localStorage.getItem("daily-us-widget")).lights === "off"));
  await page.click(".widget-card .card:has(#widget-preview) > h2");
  await page.waitForFunction(() => document.querySelector("#widget-preview")?.naturalWidth > 0, null, { timeout: 8000 });
  t("the preview shows the widget", true);
  // saving files goes through the app
  const parts = await page.evaluate(async () => { globalThis.__toApp.length = 0; await navigator.share({ files: [new File([new Uint8Array(700000)], "a.jpg", { type: "image/jpeg" })] });
    return globalThis.__toApp.map((m) => m.type); });
  t("sharing a file saves it through the app, in pieces", parts.join() === "file-start,file-part,file-part,file-end", parts.join());
});

section("widget-refresh", async ({ ctx, page, t, go, base }) => {
  await go(); // signs the demo in
  await ctx.addInitScript(fakeApp);
  const before = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k !== "du-tab").sort()));
  const hidden = await ctx.newPage();
  await hidden.goto(`${base}/widget.html?demo`);
  await hidden.waitForFunction(() => globalThis.__toApp?.some((m) => m.type === "widget-done"), null, { timeout: 15000 });
  const msgs = await hidden.evaluate(() => globalThis.__toApp.map((m) => m.type === "widget-done" ? `done:${m.result}` : m.type));
  t("the unseen page draws the widgets and says it's done", msgs.join() === "widgets,done:ok", msgs.join());
  const after = await hidden.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k !== "du-tab").sort()));
  t("it changes nothing on the phone or the account", before === after);
  t("nothing shows on it", await hidden.evaluate(() => !document.querySelector("#app").children.length && !document.querySelector("#lock, .lock-screen")));
  // a notification waiting on the server: handed to the app to show, then cleared
  await hidden.evaluate(() => { const d = JSON.parse(localStorage.getItem("daily-us-demo"));
    d.app_notices = [{ id: 1, title: "Alex posted today's photo 💌", body: "Post yours to see it 🔒", tag: "photo-1", created_at: new Date().toISOString() }];
    localStorage.setItem("daily-us-demo", JSON.stringify(d)); });
  await hidden.reload();
  await hidden.waitForFunction(() => globalThis.__toApp?.some((m) => m.type === "widget-done"), null, { timeout: 15000 });
  const got = await hidden.evaluate(() => globalThis.__toApp.filter((m) => m.type === "notices").map((m) => m.list));
  t("a waiting notification is handed to the app", got.length === 1 && got[0][0]?.title === "Alex posted today's photo 💌" && got[0][0].at > 0, JSON.stringify(got));
  t("then cleared, so it shows once", await hidden.evaluate(() => (JSON.parse(localStorage.getItem("daily-us-demo")).app_notices || []).length === 0));
  // signed out: it says so and draws nothing
  await hidden.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("daily-us-demo")) localStorage.removeItem(k); });
  await hidden.reload();
  await hidden.waitForFunction(() => globalThis.__toApp?.some((m) => m.type === "widget-done"), null, { timeout: 15000 });
  t("signed out: no widgets, just 'signed out'", (await hidden.evaluate(() => globalThis.__toApp.map((m) => m.type === "widget-done" ? `done:${m.result}` : m.type).join())) === "done:signed-out");
});
