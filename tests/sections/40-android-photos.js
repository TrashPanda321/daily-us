// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: android-photos. Her Android app opened only the camera or only the upload screen, and a photo picked in a
// one-photo box came back as nothing (v341, js/app/photo-source.js). Now every photo box offers Camera and Album, the
// photo lands in the box she tapped, nothing coming back is said on screen, and "New from" waits until you've posted.
const { section } = require("../lib");

section("android-photos", async ({ ctx, t, img, base }) => {
  const app = await ctx.browser().newContext({ serviceWorkers: "block", viewport: { width: 400, height: 860 },
    userAgent: "Mozilla/5.0 (Linux; Android 17; SM-S931U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36" });
  await app.addInitScript(() => { window.DailyUsApp = { onmessage: null, postMessage(s) { const m = JSON.parse(s);
    setTimeout(() => this.onmessage?.({ data: JSON.stringify({ id: m.id, ok: true, version: "2.7" }) }), 20); } }; });
  const page = await app.newPage();
  await page.goto(`${base}/?demo`, { timeout: 30000 }); await page.waitForSelector(".tabbar", { timeout: 15000 });
  // her daily photo: tap the box → Camera and Album → the album photo opens the share screen
  await page.evaluate(() => document.querySelector("input[data-pick]:not([capture])").click());
  await page.waitForTimeout(300);
  const choice = await page.$$eval(".pick-src input[type=file]", (a) => a.map((i) => `${i.dataset.src}:${i.hasAttribute("capture")}:${i.multiple}`));
  t("her Android: a photo box offers Camera and Album", choice.join() === "camera:true:false,album:false:true", choice.join());
  await page.setInputFiles(".pick-src input[data-src=album]", [img, img]);
  await page.waitForSelector(".preview", { timeout: 8000 }).catch(() => {});
  t("her Android: the album photo lands in the box she tapped (the share screen opens)", !!(await page.$(".preview")) && !(await page.$(".pick-src")));
  await page.evaluate(async () => (await import("/js/app/compose.js")).closeOverlay?.());
  // the camera, then back with nothing: said on screen
  await page.evaluate(() => document.querySelector("input[data-pick]").click());
  await page.waitForSelector(".pick-src");
  await page.evaluate(() => { const i = document.querySelector(".pick-src input[data-src=camera]"); i.addEventListener("click", (e) => e.preventDefault(), { once: true }); i.click();
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await page.waitForTimeout(4600);
  t("her Android: back from the camera with nothing says so", /No photo came back/.test(await page.$eval("#toast", (e) => e.textContent).catch(() => "")));
  // "New from": nothing of hers for a day you haven't posted
  const shown = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), nh = await import("/js/app/new-hearts.js");
    const them = state.members.find((m) => m.user_id !== state.userId).user_id;
    const mineDays = new Set(state.photos.filter((p) => p.user_id === state.userId).map((p) => p.day));
    return nh.newItems().filter((x) => x.user_id === them && !mineDays.has(x.day)).length;
  });
  t("\"New from\" shows nothing of hers for a day you haven't posted", shown === 0, `${shown} shown`);
  await app.close();
});
