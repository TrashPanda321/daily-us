// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: extras — more photos for a day. A file that can't be read is left out, and you're told.
const { section } = require("../lib");

section("extras", async ({ page, t, go, db }) => {
  await go();
  const before = (await db()).extras.length;
  await page.evaluate(async () => {
    const make = async (color) => {
      const c = document.createElement("canvas"); c.width = 600; c.height = 400;
      const g = c.getContext("2d"); g.fillStyle = color; g.fillRect(0, 0, 600, 400);
      return new File([await new Promise((r) => c.toBlob(r, "image/jpeg"))], `${color.slice(1)}.jpg`, { type: "image/jpeg" });
    };
    const broken = new File([new Uint8Array([1, 2, 3, 4])], "broken.jpg", { type: "image/jpeg" });
    const { reviewExtras } = await import("/js/app/extras.js"), { today } = await import("/js/app/helpers.js");
    window.__reviewing = reviewExtras([await make("#e9a"), broken, await make("#9ae")], today());
  });
  await page.waitForSelector("#overlay .review-item", { timeout: 15000 });
  t("the two good photos wait to be added", (await page.$$("#overlay .review-item")).length === 2);
  t("you're told one was left out", /1 of them couldn't be read/.test(await page.textContent("#toast")), await page.textContent("#toast"));
  await page.click("[data-action=extras-add]");
  await page.waitForFunction((n) => JSON.parse(localStorage.getItem("daily-us-demo")).extras.length >= n + 2, before, { timeout: 15000 }).catch(() => {});
  t("both are added", (await db()).extras.length === before + 2, `${before} → ${(await db()).extras.length}`);
  const logged = await page.evaluate(() => JSON.parse(localStorage.getItem("daily-us-errors") || "[]").some((r) => /extras: read/.test(r.place || "")));
  t("the unreadable one goes in the problem log", logged);

  // arranging: a small ⠿ by your name (the default), or hold one of your small photos (Settings → Look)
  await page.waitForSelector(".pair figure:first-child .strip .thumb");
  t("the ⠿ by your name, no word", await page.$eval(".pair figure:first-child .fig-head .arrange-link", (b) => b.getAttribute("aria-label") === "Arrange" && !/Arrange/.test(b.textContent)));
  await page.click(".pair figure:first-child .fig-head .arrange-link"); await page.waitForSelector("#overlay .arr-thumb");
  t("⠿ opens Arrange", true);
  await page.evaluate(async () => { (await import("/js/app/compose.js")).closeOverlay(); });
  await page.click("[data-tab=settings]"); await page.click("[data-fold$=Look]"); await page.click("[data-fold$='Arranging photos']");
  await page.click("[data-action=arrange-mode][data-v=hold]");
  t("Settings: hold a photo instead", await page.$eval("[data-action=arrange-mode][data-v=hold]", (b) => b.classList.contains("on")));
  await page.click("[data-tab=today]"); await page.waitForSelector(".pair figure:first-child .strip .thumb");
  t("then no button, and your small photos can be held", !(await page.$(".pair figure:first-child .fig-head .arrange-link"))
    && !!(await page.$(".pair figure:first-child .strip .thumb[data-hold-day]")) && !(await page.$(".pair figure:last-child [data-hold-day]")));
  const box = await (await page.$(".pair figure:first-child .strip .thumb")).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up();
  await page.waitForSelector("#overlay .arr-thumb");
  t("holding one opens Arrange, not the photo", !(await page.$("#viewer.open")));
  await page.evaluate(async () => { (await import("/js/app/compose.js")).closeOverlay(); });
  await page.click(".pair figure:first-child .strip .thumb"); await page.waitForSelector("#viewer.open");
  t("a quick tap still opens the photo", true);
});
