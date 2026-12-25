// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: search
const { section } = require("../lib");

section("search", async ({ page, t, go, put }) => {
  await go();
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); state.dayNotes = [...(state.dayNotes || []), { day: state.photos[0].day, body: "Pancakes at the diner" }]; });
  await page.click("[data-tab=memories]"); await page.click("[data-action=search]"); await page.waitForSelector("#search-q");
  await page.fill("#search-q", "walk home");
  t("finds captions, newest first, with the word marked", await page.evaluate(() => { const h = [...document.querySelectorAll("#overlay .search-hit")]; return h.length >= 2 && h.every((x) => /Walk home/i.test(x.textContent)) && !!h[0].querySelector("mark"); }));
  await page.fill("#search-q", "PANCAKES");
  t("finds “What we did”, any letter case", /Pancakes at the diner/.test(await page.textContent("#overlay .search-results")));
  await page.fill("#search-q", await page.evaluate(() => new Date(Date.now() - 864e5).toLocaleString("en-US", { month: "long" }).toLowerCase())); // yesterday's month always has photos
  t("finds by month", (await page.$$("#overlay .search-hit")).length > 0);
  await page.fill("#search-q", "zzzqq");
  t("says when there's nothing", /Nothing found/.test(await page.textContent("#overlay .search-results")));
  // an emoji from the keyboard finds the painted ones: ❤️ (with its hidden style mark) finds a 💗 reaction and a ❤ caption
  const hearts = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { runSearch } = await import("/js/app/search.js"), { isHidden } = await import("/js/app/helpers.js"), { setLook } = await import("/js/features/look.js");
    setLook("all", "pink");
    const days = [...new Set(state.photos.filter((p) => !isHidden(p)).map((p) => p.day))];
    const a = state.photos.find((p) => p.day === days[0]), b = state.photos.find((p) => p.day === days[1]);
    state.reactions = [...state.reactions, { id: "sr1", item_id: a.id, user_id: "demo-partner", emoji: "💗" }];
    b.caption = "Love you \u2764";
    document.querySelector("[data-action=close-overlay]").click();
    document.querySelector("[data-action=search]").click();
    runSearch("\u2764\uFE0F");
    const box = document.querySelector("#overlay .search-results");
    const out = { hits: box.querySelectorAll(".search-hit").length, art: box.querySelectorAll("mark i.em").length, text: box.textContent };
    setLook("all", "plain");
    return out;
  });
  t("❤️ from the keyboard finds any heart: reactions and captions", hearts.hits >= 2 && /Reactions on/.test(hearts.text) && /Love you/.test(hearts.text), JSON.stringify(hearts));
  t("found emoji show as the painted art, marked", hearts.art >= 2, JSON.stringify(hearts));
  await page.fill("#search-q", "walk home"); await page.click("#overlay .search-hit >> nth=0");
  t("a result opens its day", !!(await page.waitForSelector("#overlay .detail").catch(() => null)));
  // your partner's photo today stays hidden until you've posted
  const hidden = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js"), { openSearch, runSearch } = await import("/js/app/search.js");
    state.photos = state.photos.filter((p) => !(p.day === today() && p.user_id === state.userId));
    state.photos.push({ id: "sp-today", user_id: "demo-partner", day: today(), path: state.photos[0].path, caption: "Secret sunset", created_at: new Date().toISOString() });
    openSearch(); runSearch("secret sunset");
    return /Nothing found/.test(document.querySelector("#overlay .search-results").textContent);
  });
  t("your partner's photo today stays hidden until you've posted", hidden);
});
