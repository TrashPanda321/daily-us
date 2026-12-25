// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: christmas — the hidden gift. Nothing of it shows before its day (no countdown, no card); on the day it plays
// when the app opens: the present shakes, tapping opens onto the picture with photo ornaments, the presents under it shake
// until one opens the message, then Today. It plays by itself once; Memories keeps a card to watch it again, for good.
// Setting one up is at …/#gift, which nothing in the app points to.
const { section } = require("../lib");
const shut = (page) => page.evaluate(async () => (await import("/js/app/compose.js")).closeOverlay()); // the "new photos" sheet

section("christmas", async ({ page, t, go, img }) => {
  await page.clock.install({ time: new Date("2026-12-20T15:00:00") });
  await go();
  // your partner sets a gift for Dec 25
  await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js");
    const them = state.members.find((m) => m.user_id !== state.userId).user_id;
    const pic = state.photos.find((p) => p.path && !p.video_path).path;
    for (const p of state.photos.filter((x) => x.path && !x.video_path).slice(-2)) (api.db.pup_tags ||= []).push({ item_id: p.id, tagged_by: them, created_at: new Date().toISOString() });
    (api.db.gifts ||= []).push({ id: "gift-1", from_user: them, day: "2026-12-25", title: "Merry Christmas Alex", body: "Every day with you is a gift.", path: pic, created_at: new Date().toISOString() });
    api.save();
  });
  await go();
  await shut(page);
  const before = await page.evaluate(() => document.body.innerText);
  t("before the day: nothing shows, no present, no card, no countdown", !(await page.$("#xmas")) && !/Merry Christmas Alex/.test(before));
  await page.click("[data-tab=memories]");
  t("before the day: no card in Memories either", !(await page.$(".xm-card")));
  t("before the day: the gift isn't even on the phone", await page.evaluate(async () => (await import("/js/app/state.js")).state.gifts.length === 0));

  // the same day also has a countdown with a surprise from your partner, and photos they added to earlier days you haven't seen
  await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js");
    const them = state.members.find((m) => m.user_id !== state.userId).user_id, pic = state.photos.find((p) => p.path && !p.video_path).path;
    (api.db.countdowns ||= []).push({ id: "cd-xmas", title: "Christmas", emoji: "🎄", day: "2026-12-25", created_by: them, created_at: new Date().toISOString() });
    (api.db.countdown_secrets ||= []).push({ countdown_id: "cd-xmas", user_id: them, body: "Surprise!", path: null, created_at: new Date().toISOString() });
    for (const d of ["2026-12-22", "2026-12-23"]) api.db.photos.push({ id: `xm-new-${d}`, user_id: them, day: d, path: pic, caption: "new", created_at: new Date().toISOString() });
    api.save();
  });
  await page.clock.setSystemTime(new Date("2026-12-25T09:00:00"));
  await go();
  await page.waitForSelector("#xmas .xm-gift", { timeout: 5000 });
  await page.evaluate(async () => { (await import("/js/app/store.js")).setScreen({ tab: "today" }); (await import("/js/app/views.js")).render(); }); // Today under it, as on opening: its countdown card is what celebrates
  await page.clock.runFor(3000);
  t("nothing pops up over or under the present (the countdown's party, new photos)", !(await page.$(".cd-party")) && !(await page.$("#overlay.open")));
  t("the present is what a tap reaches", await page.$eval("#xmas .xm-gift", (g) => { const r = g.getBoundingClientRect(); return g.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }));
  t("on the day: the present plays when the app opens, shaking", await page.$eval("#xmas .xm-gift", (g) => getComputedStyle(g).animationName === "xm-wiggle"));
  t("the heading is the one they set", (await page.textContent("#xmas .xm-title")).trim() === "Merry Christmas Alex");
  await page.click("#xmas .xm-gift", { force: true });
  t("tapped: it unwraps and the lid comes off", await page.$eval("#xmas", (x) => x.classList.contains("xm-opening")) && await page.$eval("#xmas .xm-lid", (l) => getComputedStyle(l).animationName === "xm-lid"));
  await page.clock.runFor(1800);
  await page.waitForSelector("#xmas.xm-tree-on .xm-scene", { state: "visible" });
  t("the tree shows: the picture, with photo ornaments", await page.$eval("#xmas .xm-tree", (i) => !!i.getAttribute("data-path")) && (await page.$$("#xmas .xm-orn img")).length > 0);
  t("some of the ornaments are the dogs", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), dogs = new Set(state.pupTags.map((x) => x.item_id));
    const paths = new Set([...state.photos, ...state.extras].filter((x) => dogs.has(x.id)).map((x) => x.path));
    return [...document.querySelectorAll("#xmas .xm-orn img")].some((i) => paths.has(i.dataset.path));
  }));
  t("the picture sits at its own shape, ornaments over it", await page.$eval("#xmas .xm-pic", (b) => parseFloat(b.style.width) > 50 && parseFloat(b.style.height) > 50));
  await page.$eval("#xmas .xm-orn", (b) => b.click()); // (the pop-in waits on the paused test clock)
  t("an ornament tapped shows its photo big", !(await page.$eval("#xmas .xm-zoom", (z) => z.hidden)));
  await page.click("#xmas .xm-zoom");
  let opened = false;
  for (const p of await page.$$("#xmas .xm-present")) {
    await p.click({ force: true });
    t("a present tapped shakes", await p.evaluate((b) => b.classList.contains("shake")));
    await page.clock.runFor(800);
    if (!(await page.$eval("#xmas .xm-letter", (l) => l.hidden))) { opened = true; break; }
  }
  t("one of the presents opens the message", opened);
  t("the message reads as a love note, signed only as they wrote it", /Every day with you is a gift\./.test(await page.textContent("#xmas .xm-body")) && !(await page.$("#xmas .xm-sign")));
  t("still nothing popped up while it played", !(await page.$(".cd-party")) && !(await page.$("#overlay.open")));
  await page.click("#xmas [data-xm=done]");
  t("then it opens Today", !(await page.$("#xmas")) && !!(await page.$(".pair")));
  await page.clock.runFor(3000);
  t("then the countdown's party comes, with its surprise", !!(await page.$(".cd-party")) && /Open your surprise/.test(await page.textContent(".cd-party")));
  await page.click(".cd-party [data-action=cd-party-close]");
  t("and after it, the photos they added", /added .*photos/.test(await page.textContent("#overlay.open")));
  await shut(page); await page.waitForTimeout(300); // the back button's history step goes first (js/app/back.js), then the reload

  await go();
  t("it plays by itself only once", !(await page.$("#xmas")));
  await shut(page);
  await page.click("[data-tab=memories]");
  t("Memories keeps a card to watch it again", (await page.textContent(".xm-card")).includes("Merry Christmas Alex"));
  t("it sits at the bottom under Our gifts, after the days", !!(await page.$(".days ~ .gifts-row .xm-card"))
    && (await page.textContent(".gifts-row .day-title")) === "Our gifts");
  await page.$eval(".xm-card", (b) => b.click());
  t("the card plays it again", !!(await page.$("#xmas .xm-gift")));
  await page.evaluate(async () => (await import("/js/app/xmas-tree.js")).closeChristmas());
  await page.clock.setSystemTime(new Date("2027-03-01T09:00:00"));
  await go();
  await shut(page);
  await page.click("[data-tab=memories]");
  t("months later the card is still there", !!(await page.$(".xm-card")));

  // setting one up: …/#gift
  await page.goto(page.url().replace(/#.*$/, "") + "#gift");
  await page.reload();
  await page.waitForSelector("#overlay [data-gift-form]");
  t("…/#gift opens the setup", true);
  await page.fill("#overlay [name=title]", "Merry Christmas Sam");
  await page.fill("#overlay [name=body]", "Love you.");
  await page.setInputFiles("#overlay [data-gift-pic]:not([data-gift-photos])", img);
  await page.setInputFiles("#overlay [data-gift-photos]", [img, { ...img, name: "two.jpg" }]);
  await page.click("#overlay [data-gift-form] [type=submit]");
  await page.waitForSelector("#overlay [data-action=play-gift]");
  const mine = await page.evaluate(async () => { const { api, state } = await import("/js/app/state.js"); return api.db.gifts.find((g) => g.from_user === state.userId); });
  t("your gift is saved with its picture, heading and message", mine?.title === "Merry Christmas Sam" && mine.body === "Love you." && !!mine.path, JSON.stringify(mine));
  t("and with the ornament photos you picked", mine?.photos?.length === 2, JSON.stringify(mine?.photos));
  await page.click("#overlay [data-action=play-gift]");
  t("Preview plays it", !!(await page.$("#xmas .xm-gift")));
  const hung = await page.$$eval("#xmas .xm-orn img", (is) => is.map((i) => i.dataset.path));
  t("your ornament photos hang on the tree, and loved photos fill the rest",
    mine.photos.every((p) => hung.includes(p)) && hung.length > mine.photos.length, JSON.stringify(hung));
});
