// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: live changes and reloads (v361, his words: "Find out why the whole app is laggy there's a delay in everything
// especially uploads and taking a picture", "Should there be that many in that short of a window that doesn't seem
// optimized"). The server log showed 4 full reloads in one second after a photo, and 34 in five minutes on her phone:
// every change reloaded all 28 lists, several at once. Now changes close together make one load of just their lists,
// and full loads never run side by side. Through offline.js (?demo&offtest), as on the real phones.
const { section } = require("../lib");

section("live", async ({ ctx, t, base }) => {
  const app = await ctx.browser().newContext({ serviceWorkers: "block", viewport: { width: 400, height: 860 } });
  await app.addInitScript(() => { for (let y = 2024; y < 2100; y++) localStorage.setItem(`daily-us-review-${y}`, "1"); });
  const page = await app.newPage();
  await page.goto(`${base}/?demo&offtest`, { timeout: 30000 }); await page.waitForSelector(".tabbar", { timeout: 15000 });
  await page.waitForTimeout(1500); // the opening load and its follow-ups settle
  // every data call is counted (name, or "list:<table>"), and photo loads side by side are caught
  await page.evaluate(async () => {
    const { api } = await import("/js/app/state.js");
    const inner = api.inner || api;
    window.__calls = []; window.__most = 0; let now = 0;
    for (const m of Object.getOwnPropertyNames(Object.getPrototypeOf(inner))) {
      if (m === "constructor" || typeof inner[m] !== "function" || /^(save|rows|getUserId|subscribe|unsubscribe|onAuthChange|demoMoods)$/.test(m)) continue;
      const f = inner[m].bind(inner);
      inner[m] = async (...a) => {
        window.__calls.push(m === "list" ? `list:${a[0]}` : m);
        if (m !== "listPhotos") return f(...a);
        now++; window.__most = Math.max(window.__most, now);
        try { await new Promise((r) => setTimeout(r, 150)); return await f(...a); } finally { now--; } // a slow phone
      };
    }
  });
  // loads only: the Problem log's own send (logErrors) or a weather share can land in between (seen under load)
  const calls = () => page.evaluate(() => window.__calls.filter((m) => /^(list|get)|^surpriseOwners$/.test(m)));
  const reset = () => page.evaluate(() => { window.__calls = []; window.__most = 0; });
  // done: the wait for more changes is over and no more calls come for half a second
  const settle = async () => { await page.waitForTimeout(1300); for (let n = -1, i = 0; i < 20; i++) { const k = (await calls()).length; if (k === n) return; n = k; await page.waitForTimeout(500); } };

  // a photo on the other phone: ten live changes in a row make one load, of the photos only
  await reset();
  const other = await page.evaluate(async () => {
    const { api } = await import("/js/app/state.js"); const db = (api.inner || api).db;
    const p = db.photos.find((x) => x.user_id !== "demo-me");
    const row = { ...p, id: "live-new", caption: "from the other phone", created_at: new Date().toISOString() };
    db.photos = [row, ...db.photos.filter((x) => !(x.user_id === row.user_id && x.day === row.day))]; (api.inner || api).save();
    const d = await import("/js/app/data.js");
    for (let i = 0; i < 10; i++) d.liveChange("photos");
    return row.id;
  });
  t("a live change waits to put changes together (nothing loads at once)", !(await calls()).length);
  await settle();
  let c = await calls();
  t("ten live changes in a row: one load", c.filter((x) => x === "listPhotos").length === 1, c.join(", "));
  t("…of the photos only (not all 28 lists)", c.every((x) => x === "listPhotos"), c.join(", "));
  t("…and the other phone's photo shows", await page.evaluate(async (id) => (await import("/js/app/state.js")).state.photos.some((p) => p.id === id), other));

  // a Share touches the photo, the extras and the mood: one load of just those three
  await reset();
  await page.evaluate(async () => { const d = await import("/js/app/data.js"); d.liveChange("photos"); d.liveChange("extras"); d.liveChange("moods"); d.liveChange("photos"); });
  await settle();
  c = await calls();
  t("a Share's changes: one load of the photos, extras and moods", ["listPhotos", "listExtras", "listMoods"].every((m) => c.filter((x) => x === m).length === 1)
    && c.length === 3, c.join(", "));

  // each live table loads its own list; the game, pups and chat follow-ups come with it
  await reset();
  await page.evaluate(async () => { const d = await import("/js/app/data.js"); for (const x of ["round_events", "pup_moments", "messages", "couple_settings"]) d.liveChange(x); });
  await settle();
  c = await calls();
  t("games, pups, chat and the shared setting: each its own list", ["listRounds", "listPups", "list:messages", "getCoupleSettings"].every((m) => c.includes(m))
    && c.length === 4, c.join(", "));
  t("every live table has a list to load", await page.evaluate(async () => { const d = await import("/js/app/data.js");
    return ["photos", "extras", "reactions", "notes", "countdowns", "trips", "messages", "day_notes", "letters", "bucket_items", "pup_tags", "pup_moments",
      "game_answers", "game_rounds", "round_events", "round_answers", "moods", "couple_settings"].every((x) => d.LIVE_TABLES.includes(x)); }));

  // lists with no live updates (her weather, covers, settings…) still come along once they're a minute old
  await reset();
  await page.evaluate(async () => { const real = Date.now; window.__realNow = real; Date.now = () => real() + 61000; (await import("/js/app/data.js")).liveChange("reactions"); });
  await settle();
  c = await calls();
  await page.evaluate(() => { Date.now = window.__realNow; }); // back to the real clock
  t("a minute later, a live change brings the lists with no live updates too (weather, covers, settings)",
    ["list:reactions", "listWeather", "listCovers", "getPrefs", "listMembers"].every((m) => c.includes(m)) && !c.includes("listPhotos"), c.join(", "));

  // full loads never run side by side: three at once (back on screen, a notification, a live change) make at most two
  await reset();
  const ok = await page.evaluate(async () => { const d = await import("/js/app/data.js"); return Promise.all([d.refresh(), d.refresh(), d.refresh()]); });
  const most = await page.evaluate(() => window.__most);
  c = await calls();
  const loads = c.filter((x) => x === "listPhotos").length;
  t("three reloads at once: at most two full loads, one after the other", ok.every(Boolean) && loads >= 1 && loads <= 2 && most === 1, `${loads} loads, ${most} at once`);

  // a live change during a full load waits for it, then loads its own list
  await reset();
  await page.evaluate(async () => { const d = await import("/js/app/data.js"); d.refresh(); d.liveChange("notes"); });
  await settle();
  c = await calls();
  t("a live change during a full load: after it, just its list", c.lastIndexOf("list:notes") > c.indexOf("listPhotos") && c.filter((x) => x === "listPhotos").length === 1,
    c.join(", "));

  // a list that fails in a live load keeps what's showing, and never the "couldn't load" screen
  await reset();
  const kept = await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js"); const inner = api.inner || api, was = inner.listPhotos, n = state.photos.length;
    inner.listPhotos = async () => { throw new Error("test: a failed read"); };
    (await import("/js/app/data.js")).liveChange("photos");
    await new Promise((r) => setTimeout(r, 1800));
    inner.listPhotos = was;
    return state.photos.length === n && !state.loadError && !!document.querySelector(".tabbar");
  });
  t("a failed list in a live load keeps what's showing (no 'couldn't load' screen)", kept);
  await app.close();
});
