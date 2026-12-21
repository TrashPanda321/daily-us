// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: editor
const { section } = require("../lib");

section("editor", async ({ page, t, go, db, img }) => {
  await go();
  await page.setInputFiles("input[data-pick]:not([capture])", img); await page.waitForSelector(".preview");
  await page.click("[data-action=decorate]"); await page.waitForSelector(".editor canvas");
  await page.click("[data-ed-tab=filters]"); await page.click("[data-ed-filter=vintage]");
  await page.click("[data-ed-tab=frame]"); await page.click("[data-ed-frame=polaroid]"); await page.click("[data-ed-frame=polaroid]");
  t("frame taps off again", !(await page.$("[data-ed-frame=polaroid].on")) && !!(await page.$("[data-ed-frame=none].on")));
  await page.click("[data-ed=done]"); await page.waitForSelector(".editor", { state: "detached" });
  await page.click("[data-action=post]"); await page.waitForSelector(".pair .tile-btn");
  const mine = (await db()).photos.find((p) => p.user_id === "demo-me" && p.edit);
  t("filter saved", mine?.edit?.filter === "vintage", JSON.stringify(mine?.edit));
});
