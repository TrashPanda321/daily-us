// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: christmas — a Dec 25 countdown with a hidden picture from your partner plays as an unveiling on the day:
// the present shakes, tapping it opens onto the picture with photo ornaments, the presents under it shake until one
// opens the message, then Today. It plays by itself once; Today has a card to watch it again. Nothing before the day.
const { section } = require("../lib");

section("christmas", async ({ page, t, go }) => {
  await page.clock.install({ time: new Date("2026-12-24T15:00:00") });
  await go();
  // hide a surprise in a Dec 25 countdown, as your partner, with a picture and a message
  const id = await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js");
    const them = state.members.find((m) => m.user_id !== state.userId).user_id;
    const pic = state.photos.find((p) => p.path && !p.video_path).path;
    const c = await api.insert("countdowns", { title: "Christmas", emoji: "🎄", day: "2026-12-25" });
    (api.db.countdown_secrets ||= []).push({ countdown_id: c.id, user_id: them, body: "Merry Christmas Alex\nEvery day with you is a gift.", path: pic, created_at: new Date().toISOString() });
    api.save();
    return c.id;
  });
  await go();
  t("the day before: no present, no card", !(await page.$("#xmas")) && !(await page.$(".xm-card")));

  await page.clock.setSystemTime(new Date("2026-12-25T09:00:00"));
  await go();
  await page.waitForSelector("#xmas .xm-gift", { timeout: 5000 });
  t("Christmas Day: the present is waiting, shaking", await page.$eval("#xmas .xm-gift", (g) => getComputedStyle(g).animationName === "xm-wiggle"));
  t("the heading comes from the hidden message, not the code", (await page.textContent("#xmas .xm-title")).trim() === "Merry Christmas Alex");
  await page.click("#xmas .xm-gift", { force: true });
  t("tapped: it unwraps and the lid comes off", await page.$eval("#xmas", (x) => x.classList.contains("xm-opening")) && await page.$eval("#xmas .xm-lid", (l) => getComputedStyle(l).animationName === "xm-lid"));
  await page.clock.runFor(1800);
  await page.waitForSelector("#xmas.xm-tree-on .xm-scene", { state: "visible" });
  t("the tree shows: the picture, with photo ornaments", await page.$eval("#xmas .xm-tree", (i) => !!i.getAttribute("data-path")) && (await page.$$("#xmas .xm-orn img")).length > 0);
  t("the picture sits at its own shape, ornaments over it", await page.$eval("#xmas .xm-pic", (b) => parseFloat(b.style.width) > 50 && parseFloat(b.style.height) > 50));
  await page.$eval("#xmas .xm-orn", (b) => b.click()); // (the pop-in waits on the paused test clock)
  t("an ornament tapped shows its photo big", !(await page.$eval("#xmas .xm-zoom", (z) => z.hidden)));
  await page.click("#xmas .xm-zoom");
  // tap presents until the right one opens
  let opened = false;
  for (const p of await page.$$("#xmas .xm-present")) {
    await p.click({ force: true });
    t("a present tapped shakes", await p.evaluate((b) => b.classList.contains("shake")));
    await page.clock.runFor(800);
    if (!(await page.$eval("#xmas .xm-letter", (l) => l.hidden))) { opened = true; break; }
  }
  t("one of the presents opens the message", opened);
  t("the message reads as a love note: heading, words, signed", /Every day with you is a gift\./.test(await page.textContent("#xmas .xm-body")) && /—/.test(await page.textContent("#xmas .xm-sign")));
  await page.click("#xmas [data-xm=done]");
  t("then it opens Today", !(await page.$("#xmas")) && !!(await page.$("[data-tab=today].on, [data-tab=today][aria-current], .tab.on[data-tab=today]")) || !!(await page.$(".pair")));

  await go();
  t("it plays by itself only once", !(await page.$("#xmas")));
  t("Today has a card to watch it again", (await page.textContent(".xm-card")).includes("Merry Christmas Alex"));
  await page.$eval(".xm-card", (b) => b.click());
  t("Today's card plays it again", !!(await page.$("#xmas .xm-gift")));
  await page.evaluate(async () => (await import("/js/app/xmas-tree.js")).closeChristmas());
  await page.evaluate(async (cid) => (await import("/js/app/cards.js")).openSurprise(cid, true), id);
  t("the countdown's surprise plays it again too", !!(await page.$("#xmas .xm-gift")));
});
