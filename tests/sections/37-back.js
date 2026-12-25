// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: the phone's back button (js/app/back.js) closes what's open on top instead of leaving the app;
// a day opened from a month goes back to the month; with nothing open, back is the page's own again.
const { section } = require("../lib");

section("back", async ({ page, t, go }) => {
  await go();
  await page.evaluate(async () => (await import("/js/app/compose.js")).closeOverlay()); // the "new photos" sheet, if any
  await page.waitForTimeout(200);
  const depth = () => page.evaluate(() => history.length);
  const start = await depth();
  // a sheet
  await page.click("[data-action=bucket]"); await page.waitForSelector("#overlay.open"); await page.waitForTimeout(100);
  await page.goBack({ waitUntil: "commit" }).catch(() => {}); await page.waitForTimeout(300);
  t("back closes an open sheet", !(await page.$("#overlay.open")) && !!(await page.$(".tabbar")));
  // the viewer over a day over a month
  await page.click("[data-tab=memories]"); await page.click("[data-action=mem-view][data-view=months]");
  await page.click("[data-action=open-recap] >> nth=0"); await page.waitForSelector(".sheet .mood-grid");
  const cell = await page.$$(".sheet button.mood-cell");
  await cell[cell.length - 1].click(); await page.waitForSelector("#overlay [data-action=day-back]");
  await page.goBack({ waitUntil: "commit" }).catch(() => {}); await page.waitForTimeout(300);
  t("back from a day opened from a month goes back to the month", !!(await page.$("#overlay.open .mood-grid")));
  await page.goBack({ waitUntil: "commit" }).catch(() => {}); await page.waitForTimeout(300);
  t("back again closes the month", !(await page.$("#overlay.open")));
  await page.click(".days .day-row >> nth=1").catch(async () => { await page.click("[data-action=mem-view][data-view=days]"); await page.click(".days .day-row >> nth=1"); });
  await page.waitForSelector("#overlay .tile-btn[data-action=open-viewer]");
  await page.click("#overlay .tile-btn[data-action=open-viewer] >> nth=0"); await page.waitForSelector("#viewer.open");
  await page.goBack({ waitUntil: "commit" }).catch(() => {}); await page.waitForTimeout(300);
  t("back closes the viewer and leaves the day under it", !(await page.$("#viewer.open")) && !!(await page.$("#overlay.open")));
  await page.goBack({ waitUntil: "commit" }).catch(() => {}); await page.waitForTimeout(300);
  t("then the day", !(await page.$("#overlay.open")));
  // closing with its own button takes the entry off, so nothing piles up
  await page.click("[data-tab=today]"); await page.click("[data-action=bucket]"); await page.waitForSelector("#overlay.open"); await page.waitForTimeout(100);
  await page.click("#overlay .sheet-head [data-action=close-overlay]"); await page.waitForTimeout(400);
  t("closing a sheet its own way leaves no extra step behind", await page.evaluate(() => !history.state?.dailyUsLayer));
  t("the app is still there after all that", !!(await page.$(".tabbar")) && (await depth()) >= start);
});
