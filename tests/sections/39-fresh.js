// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: fresh. A phone on older code meets a round or dare from a newer phone (v337: her Android app kept old code,
// so the new Steamy and plain-words cards showed blank True/False and blank dares). Now it shows that it's getting
// the newest version, and reloads for it; and her app reloads when it comes back after a while (js/app/fresh.js).
const { section } = require("../lib");

section("fresh", async ({ ctx, page, t, go, base }) => {
  await ctx.addInitScript(() => localStorage.setItem("daily-us-naughty", "1"));
  await go();
  let loads = 0; page.on("load", () => loads++);
  const pin = async (s) => { for (const d of s) { await page.tap(`#lock .lk-key[data-lk-key='${d}']`); await page.waitForTimeout(80); } };
  await page.evaluate(async () => (await import("/js/app/games.js")).showGames());
  await page.click("#overlay .gm-naughty"); await page.waitForSelector("#lock .lk-key[data-lk-key='1']"); await page.waitForTimeout(300);
  await pin("2468"); await page.waitForTimeout(400); await pin("2468"); await page.waitForSelector("#overlay.open [data-naughty]");
  // a Quick-fire round and a dare on cards this phone doesn't have (a newer phone's)
  const shown = await page.evaluate(async () => {
    const { state, api } = await import("/js/app/state.js"), st = await import("/js/app/store.js"), rounds = await import("/js/app/rounds.js");
    const them = state.members.find((m) => m.user_id !== state.userId).user_id, now = new Date().toISOString();
    api.db.game_rounds.push({ id: crypto.randomUUID(), kind: "thisthat", started_by: them, state: { naughty: "steamy", qs: [9990, 9991] }, finished_at: null, created_at: now },
      { id: crypto.randomUUID(), kind: "trivia", started_by: them, state: { naughty: "steamy", quick: [9990, 9991, 9992] }, finished_at: null, created_at: now },
      { id: crypto.randomUUID(), kind: "dare", started_by: them, state: { naughty: "a-newer-deck", d: 3 }, finished_at: null, created_at: now });
    st.setRows("rounds", await api.listRounds());
    rounds.showRound("n-thisthat"); await new Promise((res) => setTimeout(res, 400));
    const pair = { q: document.querySelector("#overlay .tt-q")?.textContent || "", a: [...document.querySelectorAll("#overlay [data-action=tt-pick] b")].map((b) => b.textContent) };
    rounds.showRound("n-trivia"); await new Promise((res) => setTimeout(res, 400));
    const quick = document.querySelector("#overlay .qf-q")?.textContent || "";
    document.querySelector("#overlay [data-action=naughty-home]")?.click(); await new Promise((res) => setTimeout(res, 300));
    document.querySelector("#overlay [data-action=nt-dares]")?.click(); await new Promise((res) => setTimeout(res, 400));
    return { pair, quick, dare: document.querySelector("#overlay .nt-dare b")?.textContent || "" };
  });
  t("This or that on cards this phone doesn't have: never blank, says it's getting the newest version",
    /newest version/.test(shown.pair.q) && shown.pair.a.length === 2 && shown.pair.a.every((x) => x.trim()), JSON.stringify(shown.pair));
  t("Quick-fire on cards this phone doesn't have: never blank, says it's getting the newest version", /newest version/.test(shown.quick), JSON.stringify(shown));
  t("a dare on cards this phone doesn't have: never blank, says it's getting the newest version", /newest version/.test(shown.dare), JSON.stringify(shown));
  t("no newer version out: no reload", loads === 0, `loads ${loads}`);

  // a newer version is out: the phone reloads for it, once, and says so in the Problem log
  await ctx.route(/release\.json/, (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ version: 99999, changed: "test" }) }));
  await page.evaluate(async () => { (await import("/js/app/fresh.js")).updateIfNewer("a check"); });
  // wait up to 10 s for the reload: it takes ~0.6 s alone, ~1 s with two runs at once, and passed the old fixed 1.5 s
  // with three at once in a ship (flaky in v352 and v353, "loads 0"); then a moment more to see it happens only once
  for (let i = 0; i < 50 && loads < 1; i++) await page.waitForTimeout(200);
  await page.waitForTimeout(500);
  t("a newer version is out: the phone reloads for it", loads === 1, `loads ${loads}`);
  let noted = false; // the Problem log line is sent a moment after the reload
  for (let i = 0; i < 12 && !noted; i++) {
    noted = await page.evaluate(async () => [...((await import("/js/app/state.js")).api.db.app_errors || []), ...JSON.parse(localStorage.getItem("daily-us-errors") || "[]")]
      .some((e) => e.place === "app update" && /reloading/.test(e.message)));
    if (!noted) await page.waitForTimeout(300);
  }
  t("and the Problem log says why", noted);
  await page.evaluate(async () => { (await import("/js/app/fresh.js")).updateIfNewer("again"); });
  await page.waitForTimeout(1000);
  t("not twice within 10 minutes", loads === 1, `loads ${loads}`);
  await ctx.unroute(/release\.json/);

  // her app (a pretend one): reloads when it comes back after a while, not after a minute
  const app = await ctx.browser().newContext({ serviceWorkers: "block" });
  await app.addInitScript(() => { window.DailyUsApp = { onmessage: null, postMessage(s) { const m = JSON.parse(s);
    setTimeout(() => this.onmessage?.({ data: JSON.stringify({ id: m.id, ok: true, version: "2.7" }) }), 20); } }; });
  await app.clock.install({ time: new Date("2027-01-05T10:00:00") });
  const p2 = await app.newPage(); let appLoads = 0; p2.on("load", () => appLoads++);
  await p2.goto(`${base}/?demo`, { timeout: 30000 }); await p2.waitForSelector(".tabbar", { timeout: 15000 });
  const away = async (ms) => {
    await p2.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    await p2.clock.fastForward(ms);
    await p2.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
    await p2.waitForTimeout(800);
  };
  // a reload can take a few seconds on a busy computer: wait for it (up to 10 s), not a fixed 0.8 s (v345: failed twice that way)
  const loadsBy = async (n) => { for (let i = 0; i < 50 && appLoads < n; i++) await p2.waitForTimeout(200); return appLoads; };
  await away(60e3);
  t("her app: back after a minute, no reload", appLoads === 1, `loads ${appLoads}`);
  // the page gets old with its timers running (steps under 5 minutes, so no gap)
  const age = async () => { for (let i = 0; i < 8; i++) await p2.clock.fastForward(4 * 60e3); };
  await age(); await away(6 * 60e3);
  t("her app: back after a while, reloads for the newest version", await loadsBy(2) === 2, `loads ${appLoads}`);
  // and if the page never hears it was hidden: a gap in its 30-second tick means it was away
  const before = appLoads;
  await p2.waitForSelector(".tabbar", { timeout: 15000 }); await age();
  await p2.clock.fastForward(6 * 60e3); await p2.waitForTimeout(800);
  t("her app: away without the page being told, still reloads (the tick sees the gap)", await loadsBy(before + 1) === before + 1, `loads ${appLoads - before}`);
  await app.close();
});
