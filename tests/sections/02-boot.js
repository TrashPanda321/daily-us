// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: boot
const { section } = require("../lib");

// Opening the app: one load, no swap, and it comes back on the same tab.
section("boot", async ({ ctx, page, t, go, base }) => {
  let loads = 0; page.on("load", () => loads++);
  await go();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => new Promise((r) => setTimeout(r, 400)))); // a second load would come right after the worker takes over
  t("one load on open", loads === 1, `loads ${loads}`);
  t("tab bar", !!(await page.$(".tabbar")));
  await page.click("[data-tab=memories]");
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { get: () => "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  const p2 = await ctx.newPage(); await page.close();
  await p2.goto(`${base}/?demo`); await p2.waitForSelector(".tabbar");
  t("reopens on the same tab", (await p2.$eval("[data-tab].active", (e) => e.dataset.tab).catch(() => "")) === "memories");
  await p2.close();
}, { sw: true });
