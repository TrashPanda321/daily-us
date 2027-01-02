// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: the home-screen widgets of the Android app (the app itself is stood in for by a fake channel)
const fs = require("fs"), path = require("path");
const { section, SHOTS, VERSION } = require("../lib");

// What the Android app gives the page: one channel; every message gets an "ok" back.
const fakeApp = () => {
  globalThis.__toApp = [];
  window.DailyUsApp = { onmessage: null, postMessage(s) {
    const m = JSON.parse(s); globalThis.__toApp.push(m);
    const list = m.type === "app-log" ? [{ at: 1, kind: "code lock", what: "js/x.js: doesn't match the signed list", app: "1.5" }] : undefined;
    setTimeout(() => this.onmessage?.({ data: JSON.stringify({ id: m.id, ok: true, file: "f1", top: 24, bottom: 48, list,
      version: m.type === "app-version" ? globalThis.__appVer : undefined }) }), 5); // the app's version: only where a check sets it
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
  t("Widget settings on the iPhone too, in their own section", !!(await page.$(".widget-card")) && !(await page.$(".look-card .widget-card")));

  await ctx.addInitScript(fakeApp);
  await page.reload(); await page.waitForSelector(".tabbar", { timeout: 15000 });
  const sent = () => page.evaluate(() => globalThis.__toApp.filter((m) => m.type === "widgets"));
  await page.waitForFunction(() => globalThis.__toApp?.some((m) => m.type === "widgets"), null, { timeout: 15000 });
  const first = (await sent())[0];
  const size = (b64) => { const b = Buffer.from(b64, "base64"); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  t("the widgets are handed to the app", !!first);
  t("notifications: the app has none set up yet, so it says so", await page.evaluate(async () => (await import("/js/app/state.js")).state.push) === "app-none");
  t("wide widget is 960×480", String(size(first.wide)) === "960,480", size(first.wide));
  // queued on the phone, or already sent to the shared Problem log
  const logged = () => page.evaluate(async () => {
    const { api } = await import("/js/app/state.js");
    return [localStorage.getItem("daily-us-errors") || "", ...(api.db?.app_errors || []).map((e) => e.message)].join("\n");
  });
  for (let i = 0; i < 25 && !/android code lock: js\/x\.js/.test(await logged()); i++) await page.waitForTimeout(200);
  t("what went wrong inside the app goes to the Problem log", await page.evaluate(() => globalThis.__toApp.some((m) => m.type === "app-log"))
    && /android code lock: js\/x\.js/.test(await logged()), await logged());
  t("just the one widget", !("small" in first) && !("smallLights" in first), Object.keys(first));
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.writeFileSync(path.join(SHOTS, "widget-wide.png"), Buffer.from(first.wide, "base64"));
  if (first.wideLights[0]) fs.writeFileSync(path.join(SHOTS, "widget-lights.png"), Buffer.from(first.wideLights[0], "base64"));

  const draw = (prefs = {}) => page.evaluate(async (p) => { const w = await import("/js/app/widget.js"); const d = await w.drawWidgets({ ...w.widgetPrefs(), ...p });
    return { tiles: d.tiles, head: d.head, game: d.game, note: d.note, frame: d.frame, lights: d.wideLights.length }; }, prefs);
  // photos on the widget follow the same covers as Today
  await put("only-theirs");
  const tiles = async (extra = {}) => (await draw({ left: "mine", right: "theirs", ...extra })).tiles;
  let d = await draw();
  let tl = await tiles();
  t("their photo is hidden until you post", tl.them !== "photo" && tl.hidden, JSON.stringify(tl));
  t("yours shows 'not yet' before you post", tl.me === "empty", tl.me);
  t("the top shows your partner's name", typeof d.head?.name === "string" && d.head.name.length > 0, JSON.stringify(d.head));
  // a love note waiting: only that it's there (sealed until you post), never its words
  const note = await page.evaluate(async () => { const { api } = await import("/js/app/state.js"), day = (await import("/js/app/helpers.js")).today();
    api.db.notes = [...(api.db.notes || []), { id: "w-note", from_user: "demo-partner", to_user: "demo-me", day, body: "secret words" }];
    await (await import("/js/app/data.js")).refresh(); const w = await import("/js/app/widget.js"); const r = await w.drawWidgets();
    return { note: r.note, words: JSON.stringify(r).includes("secret words") }; });
  t("a sealed love note shows the envelope", note.note === true, JSON.stringify(note));
  t("never the note's words", !note.words);
  await put("post-mine");
  d = await draw();
  t("once you've posted, the note's open, so no envelope", d.note === false, d.note);
  tl = await tiles();
  t("after you post, theirs shows", tl.them === "photo" && tl.me === "photo", JSON.stringify(tl));
  await put("blur-theirs");
  tl = await tiles();
  t("a blurred photo stays covered on the widget", ["cover", "blur"].includes(tl.them) && !tl.hidden, JSON.stringify(tl));
  const locked = await page.evaluate(async () => { localStorage.setItem("daily-us-lock", JSON.stringify({ hash: "x", salt: "y" }));
    const w = await import("/js/app/widget.js"); const r = (await w.drawWidgets({ ...w.widgetPrefs(), left: "mine", right: "theirs" })).tiles; localStorage.removeItem("daily-us-lock"); return r; });
  t("with the app lock on, both photos are covered", locked.me !== "photo" && locked.them !== "photo", JSON.stringify(locked));
  // a game waiting for you
  const game = await page.evaluate(async () => { const st = await import("/js/app/store.js"), { state } = await import("/js/app/state.js");
    const other = state.members.find((m) => m.user_id !== state.userId).user_id, w = await import("/js/app/widget.js");
    st.setRows("rounds", { rounds: [], events: [], answers: [], answered: [] }); const none = w.boardStatus();
    st.setRows("rounds", { rounds: [{ id: "r1", kind: "four", started_by: other, state: {}, finished_at: null, created_at: "2026-12-22T10:00:00Z" }],
      events: [{ id: "e1", round_id: "r1", user_id: other, kind: "move", data: { col: 3 }, created_at: "2026-12-22T10:01:00Z" }], answers: [], answered: [] });
    const mine = w.boardStatus(); st.setRows("rounds", { rounds: [], events: [], answers: [], answered: [] }); return { none, mine }; });
  t("games side: an invitation when nothing's going", game.none.name === "Games" && game.none.status === "" && !game.none.turn, JSON.stringify(game.none));
  t("games side: names the board game that's your move", game.mine.kind === "four" && game.mine.name === "Four in a row" && game.mine.turn, JSON.stringify(game.mine));
  // what goes to the phone: what each side is (so a tap knows what to do); the forecast flip only for app 2.3
  const msg = await page.evaluate(async () => { const w = await import("/js/app/widget.js"); const d = await w.drawWidgets({ ...w.widgetPrefs(), left: "games", right: "weather" });
    const m = w.widgetMessage(d); return { left: m.left, right: m.right, forecast: "forecast" in m }; });
  t("the phone is told what each side is", msg.left === "games" && msg.right === "weather", JSON.stringify(msg));
  t("no forecast picture for an app older than 2.3", !msg.forecast, JSON.stringify(msg));
  // each side shows what was picked, and a bad pick draws nothing odd
  for (const kind of ["weather", "games", "theirs", "mine", "note", "question", "memory", "bucket", "mood", "streak", "countdown", "none"]) {
    const ok = await page.evaluate(async (k) => { const w = await import("/js/app/widget.js"); const r = await w.drawWidgets({ ...w.widgetPrefs(), left: k, right: k }); return !!r.wide; }, kind);
    t(`a side can show ${kind}`, ok);
  }
  await page.evaluate(async () => { (await import("/js/app/state.js")).state.members[1].tz = "Asia/Tokyo"; });
  d = await draw({ time: true }); t("the time is in their account's time zone (theirs, or picked in their Settings)", d.head.tz === "Asia/Tokyo", JSON.stringify(d.head));
  await page.evaluate(async () => { (await import("/js/app/state.js")).state.members[1].tz = "UTC"; });
  d = await draw({ time: true }); t("not set yet: their weather's time zone", d.head.tz === "America/New_York", JSON.stringify(d.head));
  t("the time is 12-hour even where phones use 24-hour", await page.evaluate(async () => { const { clockText } = await import("/js/app/widget.js");
    const at = new Date(Date.UTC(2026, 0, 1, 21, 5)); return ["en-GB", "de-DE", "fr-FR", "en-US"].every((l) => /^9:05\s?[ap]\.?\s?m\.?$/i.test(clockText(at, "UTC", l))); }));
  const only = await page.evaluate(async () => { const w = await import("/js/app/widget.js"); const st = (await import("/js/app/state.js")).state;
    st.members[1].tz = "America/Denver";
    const px = (d) => { const g = d.wide.getContext("2d").getImageData(0, 0, d.wide.width, d.wide.height).data; // the whole picture: a holiday frame moves the name down (St Patrick, v360)
      let n = 0; for (let i = 0; i < g.length; i += 4) n += g[i] + g[i + 1] + g[i + 2]; return n; };
    const base = { ...w.widgetPrefs(), time: true, liveClock: true, lights: "off" };
    const a = await w.drawWidgets({ ...base, liveTimeOnly: true }), b = await w.drawWidgets({ ...base, liveTimeOnly: false });
    st.members[1].tz = "UTC"; return { k: a.head.clock, old: b.head.clock, nameDrawn: px(a) !== px(b) }; });
  t("app 2.6+: the name is drawn into the picture; the phone gets just the time's spot and the room to the date",
    only.k?.timeOnly && only.k.x > 0 && only.k.room > 0 && only.k.size > 0 && !("name" in only.k) && only.nameDrawn && only.old?.name, JSON.stringify(only));
  d = await draw({ time: false }); t("the time can be turned off", d.head.tz === null, JSON.stringify(d.head));
  // app 2.4+: the phone draws the name and a ticking clock itself; the picture says where, and leaves the spot empty
  const live = await page.evaluate(async () => { const w = await import("/js/app/widget.js");
    (await import("/js/app/state.js")).state.members[1].tz = "America/Denver"; // a time zone to show (no saved weather on the GitHub runner)
    const px = async (d) => { const g = d.wide.getContext("2d").getImageData(10, 20, 400, 60).data; let n = 0; for (let i = 0; i < g.length; i += 4) n += g[i] + g[i + 1] + g[i + 2]; return n; };
    const a = await w.drawWidgets({ ...w.widgetPrefs(), time: true, liveClock: true, lights: "off" }), b = await w.drawWidgets({ ...w.widgetPrefs(), time: true, liveClock: false, lights: "off" });
    const m = w.widgetMessage(a);
    (await import("/js/app/state.js")).state.members[1].tz = "UTC";
    return { clock: m.head.clock, inPicB: !b.head.clock, emptier: (await px(a)) !== (await px(b)) }; });
  const k = live.clock || {};
  t("app 2.4+: the phone is told where the name and clock go, in their time zone", k.name && k.tz && k.size > 0 && k.h > 0 && /^#[0-9a-f]{6}$|^rgba/.test(k.color), JSON.stringify(k));
  t("older apps and the preview: the time is still drawn into the picture", live.inPicB);
  // lights and frames
  const dec = await page.evaluate(async () => { const w = await import("/js/app/widget.js"); const p = w.widgetPrefs();
    return [w.lightsOn(p, new Date(2026, 11, 10)), w.lightsOn(p, new Date(2027, 0, 5)), w.lightsOn(p, new Date(2027, 2, 1)), w.widgetFrame(p, new Date(2026, 11, 20))?.id, w.widgetFrame(p, new Date(2027, 2, 1))?.id ?? null]; });
  t("Christmas lights from Dec 1 to Jan 6", dec[0] && dec[1] && !dec[2], dec.slice(0, 3));
  t("the holiday frame follows the holidays", dec[3] === "christmas" && dec[4] === null, dec.slice(3));
  d = await draw({ lights: "on", twinkle: true }); t("twinkling lights: 3 pictures", d.lights === 3, d.lights);
  d = await draw({ lights: "on", twinkle: false }); t("still lights: 1 picture", d.lights === 1, d.lights);
  d = await draw({ lights: "off" }); t("lights off: none", d.lights === 0, d.lights);
  d = await draw({ frame: "none" }); t("no frame", d.frame === null, d.frame);
  // Settings → Look → Widget: the only place to change it
  await page.evaluate(async () => { const { setScreen } = await import("/js/app/store.js"); setScreen({ tab: "settings" }); (await import("/js/app/views.js")).render(); });
  t("Widget settings in the app", !!(await page.$(".widget-card")));
  t("their own section, apart from Look", !(await page.$(".look-card .widget-card")));
  await page.click(".widget-card > h2");
  t("edits and frames are two sections, both folded under the preview", (await page.$$(".widget-card > .card.folded")).length === 2
    && !!(await page.$(".widget-card > .w-stick #widget-preview")));
  for (const h of await page.$$(".widget-card > .card > h2")) { await h.scrollIntoViewIfNeeded(); await h.click(); }
  const pick = async (sel) => { // a real tap, with the button brought to the middle (the pinned preview sits at the top)
    await page.$eval(sel, (e) => e.scrollIntoView({ block: "center", inline: "center" })); await page.click(sel, { timeout: 5000 }); };
  await pick("[data-action=widget-pick][data-k=left][data-v=streak]");
  t("left side choice is saved", await page.evaluate(() => JSON.parse(localStorage.getItem("daily-us-widget")).left === "streak"));
  await pick("[data-action=widget-pick][data-k=right][data-v=countdown]");
  t("right side choice is saved", await page.evaluate(() => JSON.parse(localStorage.getItem("daily-us-widget")).right === "countdown"));
  await pick("input[data-widget=note]");
  t("love note switch is saved", await page.evaluate(() => JSON.parse(localStorage.getItem("daily-us-widget")).note === false));
  await pick("[data-action=widget-pick][data-k=frame][data-v=hearts]");
  t("frame choice is saved", await page.evaluate(() => JSON.parse(localStorage.getItem("daily-us-widget")).frame === "hearts"));
  t("no phone pop-up lists, only the app's own buttons", !(await page.$(".widget-card select")));
  t("one switch for the lights: Twinkle, no Lights choice", !(await page.$("[data-k=lights]")) && !!(await page.$("input[data-widget=twinkle]")));
  await page.evaluate(() => localStorage.setItem("daily-us-widget", JSON.stringify({ ...JSON.parse(localStorage.getItem("daily-us-widget")), lights: "off" })));
  t("an old saved Lights off no longer turns the glow off", await page.evaluate(async () => (await import("/js/app/widget.js")).widgetPrefs().lights === "auto"));
  await page.waitForFunction(() => document.querySelector("#widget-preview")?.naturalWidth > 0, null, { timeout: 8000 });
  t("the preview shows the widget", true);
  // saving files goes through the app
  const parts = await page.evaluate(async () => { globalThis.__toApp.length = 0; await navigator.share({ files: [new File([new Uint8Array(700000)], "a.jpg", { type: "image/jpeg" })] });
    return globalThis.__toApp.map((m) => m.type); });
  t("sharing a file saves it through the app, in pieces", parts.join() === "file-start,file-part,file-part,file-end", parts.join());
});

section("widget-refresh", async ({ ctx, page, t, go, base }) => {
  await go(); // signs the demo in
  // each release's note (release.json) goes into the Problem log once, on each phone
  let note = "";
  for (let i = 0; i < 24 && !note; i++) { // written about 6 s after opening
    note = await page.evaluate(async () => ((await import("/js/app/state.js")).api.db.app_errors || []).find((e) => e.place === "release note")?.message || "");
    if (!note) await page.waitForTimeout(500);
  }
  t("the release note is in the Problem log", note.startsWith(`release v${VERSION}: `) && note.includes(" · last release: "), note);
  await ctx.addInitScript(fakeApp);
  await ctx.addInitScript(() => { globalThis.__appVer = "2.7"; });
  const skip = ["du-tab", "daily-us-errors", "daily-us-widget-noted"]; // the Problem log may change (here and on the account): nothing else
  const before = await page.evaluate((s) => JSON.stringify(Object.entries(localStorage).filter(([k]) => !s.includes(k)).sort().map(([k, v]) => k !== "daily-us-demo" ? [k, v] : [k, JSON.stringify({ ...JSON.parse(v), app_errors: null })])), skip);
  const hidden = await ctx.newPage();
  await hidden.goto(`${base}/widget.html?demo`);
  await hidden.waitForFunction(() => globalThis.__toApp?.some((m) => m.type === "widget-done"), null, { timeout: 15000 });
  const msgs = await hidden.evaluate(() => globalThis.__toApp.filter((m) => m.type !== "app-version").map((m) => m.type === "widget-done" ? `done:${m.result}` : m.type));
  t("the unseen page draws the widgets and says it's done", msgs.join() === "widgets,done:ok", msgs.join());
  // the unseen page asks the app's version first, and draws for that app: the forecast flip and the live clock, as the open app does
  const sent = await hidden.evaluate(() => { const l = globalThis.__toApp, v = l.findIndex((m) => m.type === "app-version"), w = l.findIndex((m) => m.type === "widgets");
    return { asked: v >= 0 && v < w, forecast: !!l[w]?.forecast, clock: l[w]?.head?.clock || null }; });
  t("the unseen page asks the app's version before drawing", sent.asked, JSON.stringify(sent));
  const logged = await hidden.evaluate(async () => ((await import("/js/app/state.js")).api.db.app_errors || []).map((e) => `${e.message} · ${e.device}`));
  t("no forecast: the Problem log says why, where, which app, and calls it the Android app",
    logged.some((m) => m.startsWith("widget: no forecast: their weather has no forecast links (background redraw, android app 2.7)") && m.endsWith("Android app")), logged.join(" | "));
  t("the unseen page leaves the live clock to the phone (app 2.6+: the time alone)", sent.clock?.timeOnly === true, JSON.stringify(sent));
  const after = await hidden.evaluate((s) => JSON.stringify(Object.entries(localStorage).filter(([k]) => !s.includes(k)).sort().map(([k, v]) => k !== "daily-us-demo" ? [k, v] : [k, JSON.stringify({ ...JSON.parse(v), app_errors: null })])), skip);
  t("it changes nothing on the phone or the account", before === after, before === after ? "" : `${before.slice(0, 300)} ≠ ${after.slice(0, 300)}`);
  // their weather with NOAA's forecast links (as a real phone shares it): the unseen page sends the flip side too
  let fc = "https://api.weather.gov/gridpoints/TST/1,1/forecast", hr = `${fc}/hourly`; // the saved answers' links; live NOAA: the test spot's real ones
  if (process.argv.includes("--live")) ({ forecast: fc, forecastHourly: hr } = (await (await fetch("https://api.weather.gov/points/30.4383,-84.2807",
    { headers: { "user-agent": "daily-us-checks" } })).json()).properties);
  await ctx.route("**/js/data/demo-backend.js", async (route) => { const r = await route.fetch(), body = await r.text();
    route.fulfill({ response: r, body: body.replace('town: "Tampa, FL",', `town: "Tampa, FL", fc: "${fc}", hr: "${hr}",`) }); });
  await hidden.evaluate(() => navigator.serviceWorker?.getRegistrations().then((l) => Promise.all(l.map((x) => x.unregister()))));
  await hidden.reload();
  await hidden.waitForFunction(() => globalThis.__toApp?.some((m) => m.type === "widget-done"), null, { timeout: 15000 });
  const flip = await hidden.evaluate(() => !!globalThis.__toApp.find((m) => m.type === "widgets")?.forecast);
  t("the unseen page sends the forecast flip (app 2.3+)", flip);
  await ctx.unroute("**/js/data/demo-backend.js");
  t("nothing shows on it", await hidden.evaluate(() => !document.querySelector("#app").children.length && !document.querySelector("#lock, .lock-screen")));
  // a notification waiting on the server: handed to the app to show, then cleared
  await hidden.evaluate(async () => { const d = JSON.parse(localStorage.getItem("daily-us-demo"));
    d.app_notices = [{ id: 1, title: "Alex posted today's photo 💌", body: "Post yours to see it 🔒", tag: "photo-1", created_at: new Date().toISOString() }];
    { const { api } = await import("/js/app/state.js"); api.db = d; api.save(); } }); // through the guest backend: a save the app makes next keeps it
  await hidden.reload();
  await hidden.waitForFunction(() => globalThis.__toApp?.some((m) => m.type === "widget-done"), null, { timeout: 15000 });
  const got = await hidden.evaluate(() => globalThis.__toApp.filter((m) => m.type === "notices").map((m) => m.list));
  t("a waiting notification is handed to the app", got.length === 1 && got[0][0]?.title === "Alex posted today's photo 💌" && got[0][0].at > 0, JSON.stringify(got));
  t("then cleared, so it shows once", await hidden.evaluate(() => (JSON.parse(localStorage.getItem("daily-us-demo")).app_notices || []).length === 0));
  // signed out: it says so and draws nothing
  // saving off first (v360): a save the page made between the wipe and the reload would bring the guest data back
  await hidden.evaluate(async () => { (await import("/js/app/state.js")).api.save = () => {}; for (const k of Object.keys(localStorage)) if (k.startsWith("daily-us-demo")) localStorage.removeItem(k); });
  await hidden.reload();
  await hidden.waitForFunction(() => globalThis.__toApp?.some((m) => m.type === "widget-done"), null, { timeout: 15000 });
  t("signed out: no widgets, just 'signed out'", (await hidden.evaluate(() => globalThis.__toApp.filter((m) => m.type !== "app-version").map((m) => m.type === "widget-done" ? `done:${m.result}` : m.type).join())) === "done:signed-out");
});
