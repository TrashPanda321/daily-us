// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: the widget's game screen (game.html, opened by the Android app over the home screen). Only Tic-tac-toe and
// Four in a row; moves by the same rules as the Games sheet; never the app's lock or anything private; Back goes home.
const { section } = require("../lib");

section("game", async ({ ctx, page, t, go, base }) => {
  await go(); // signs the demo in
  const g = await ctx.newPage();
  const errors = []; g.on("pageerror", (e) => errors.push(e.message));
  await g.goto(`${base}/game.html?demo`);
  await g.waitForSelector("[data-gp=new]", { timeout: 15000 });
  t("it opens on the two board games only", (await g.$$eval("[data-gp=pick]", (b) => b.map((x) => x.textContent.trim()))).join() === "Tic-tac-toe,Four in a row");
  t("nothing private: no lock screen, photos, notes or chat", await g.evaluate(() => !document.querySelector("#lock, img.photo, .thumb, .note, .chat, .tabbar")));
  t("the back arrow is the app's own (painted when icons are)", !!(await g.$("[data-gp=home]")) && /Back/.test(await g.textContent("[data-gp=home]")));
  // their move, as the database would hand it over (the demo keeps its data in the page)
  const theirs = (i) => g.evaluate(async (i) => { const { api } = await import("/js/app/state.js"), d = api.db, r = d.game_rounds.filter((x) => x.kind === "ttt").at(-1);
    const other = d.members.find((m) => m.user_id !== r.started_by).user_id;
    d.round_events.push({ id: `their-${i}`, round_id: r.id, user_id: other, kind: "move", data: { i }, created_at: new Date().toISOString() }); api.save(); }, i);
  // Tic-tac-toe: start, move, can't move twice
  await g.click("[data-gp=new]"); await g.waitForSelector("[data-gp=move]");
  t("Start a game shows a 3 by 3 board", (await g.$$("[data-gp=move]")).length === 9);
  await g.click("[data-gp=move][data-at='4']"); await g.waitForTimeout(500);
  const after = await g.evaluate(() => ({ filled: [...document.querySelectorAll("[data-gp=move]")].filter((b) => b.textContent.trim() || b.querySelector("i,img")).length,
    turn: document.querySelector(".rd-turn")?.textContent }));
  t("a move goes in, and it's their move", after.filled === 1 && /^Waiting for/.test(after.turn), JSON.stringify(after));
  await g.click("[data-gp=move][data-at='0']"); await g.waitForTimeout(500);
  t("no second move out of turn", (await g.evaluate(() => [...document.querySelectorAll("[data-gp=move]")].filter((b) => b.textContent.trim() || b.querySelector("i,img")).length)) === 1);
  // their move arrives (the screen checks every few seconds)
  await theirs(0);
  await g.waitForFunction(() => /Your move/.test(document.querySelector(".rd-turn")?.textContent || ""), null, { timeout: 8000 }).catch(() => {});
  t("their move shows within a few seconds, and it's your move", /Your move/.test(await g.textContent(".rd-turn")));
  // win: 4, then 3 and 5 around their 0 and 1
  const play = async (at) => { await g.click(`[data-gp=move][data-at='${at}']`); await g.waitForTimeout(400); };
  await play(3); await theirs(1); await g.waitForFunction(() => /Your move/.test(document.querySelector(".rd-turn")?.textContent || ""), null, { timeout: 8000 }).catch(() => {});
  await play(5); await g.waitForTimeout(400);
  t("three in a row wins, with a rematch", /You won/.test(await g.textContent(".gp-body")) && !!(await g.$("[data-gp=new]")));
  t("the finished board stays up with the winning row lit", (await g.$$(".rd-ttt .rd-win")).length === 3);
  // Four in a row: a piece drops to the bottom
  await g.click("[data-gp=pick][data-kind=four]"); await g.click("[data-gp=new]"); await g.waitForSelector(".rd-four");
  await g.click("[data-gp=move][data-at='3']"); await g.waitForTimeout(500);
  const four = await g.evaluate(() => [...document.querySelectorAll(".rd-four [data-gp=move]")].map((b, i) => (b.textContent.trim() || b.querySelector("i,img") ? i : -1)).filter((i) => i >= 0));
  t("Four in a row: the piece drops to the bottom of its column", four.join() === "38", four.join());
  t("it remembers which game was played last", await g.evaluate(() => localStorage.getItem("daily-us-widget-game") === '"four"'));
  // Back: asks to leave the page (the app closes the screen, back to the home screen)
  const [nav] = await Promise.all([g.waitForEvent("framenavigated").catch(() => null), g.click("[data-gp=home]")]);
  t("Back leaves the screen (the app takes it home)", /game\.html\?home/.test(nav?.url() || g.url()), g.url());
  t("no page errors", !errors.length, errors.join(" | "));
  // signed out: says so, plays nothing
  // saving off first (v360): a save the page made between the wipe and the reload would bring the guest data back
  await g.evaluate(async () => { try { (await import("/js/app/state.js")).api.save = () => {}; } catch { /* no app on this page: nothing saves */ } for (const k of Object.keys(localStorage)) if (k.startsWith("daily-us-demo")) localStorage.removeItem(k); });
  await g.goto(`${base}/game.html?demo`);
  await g.waitForFunction(() => /sign in first/.test(document.querySelector("#app")?.textContent || ""), null, { timeout: 8000 }).catch(() => {});
  t("signed out: asks to sign in in the app first", /sign in first/.test(await g.textContent("#app")) && !(await g.$("[data-gp=move]")));
});
