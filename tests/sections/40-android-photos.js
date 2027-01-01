// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: android-photos. Her Android app opened only the camera or only the upload screen, and a photo picked in a
// one-photo box came back as nothing (v341, js/app/photo-source.js). Now every photo box offers Camera and Album, the
// photo lands in the box she tapped, nothing coming back is said on screen, and "New from" waits until you've posted.
const { section } = require("../lib");

section("android-photos", async ({ ctx, t, img, base }) => {
  const app = await ctx.browser().newContext({ serviceWorkers: "block", viewport: { width: 400, height: 860 },
    userAgent: "Mozilla/5.0 (Linux; Android 17; SM-S931U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36" });
  // in January last year's story plays by itself and covers every tap: played already, as in check.js
  await app.addInitScript(() => { for (let y = 2024; y < 2100; y++) localStorage.setItem(`daily-us-review-${y}`, "1"); });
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
  await page.waitForFunction(() => /No photo came back/.test(document.querySelector("#toast")?.textContent || ""), null, { timeout: 10000 }).catch(() => {}); // waits for it (up to 10 s) instead of a fixed time, which a busy machine can overrun (v356 audit)
  t("her Android: back from the camera with nothing says so", /No photo came back/.test(await page.$eval("#toast", (e) => e.textContent).catch(() => "")));
  // "New from": nothing of hers for today until you've posted (the post-first rule)
  const shown = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), nh = await import("/js/app/new-hearts.js"), h = await import("/js/app/helpers.js");
    return nh.newItems().filter((x) => h.isHidden(x)).length;
  });
  t("\"New from\" shows nothing of hers for today before you've posted", shown === 0, `${shown} shown`);
  await app.close();

  // app 2.8 (its own Camera + Gallery sheet): the photo reaches the page; the screen it's for must still take it
  const app8 = await ctx.browser().newContext({ serviceWorkers: "block", viewport: { width: 400, height: 860 }, hasTouch: true,
    userAgent: "Mozilla/5.0 (Linux; Android 17; SM-S931U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36" });
  // in January last year's story plays by itself and covers every tap: played already, as in check.js
  await app8.addInitScript(() => { for (let y = 2024; y < 2100; y++) localStorage.setItem(`daily-us-review-${y}`, "1"); });
  await app8.addInitScript(() => { localStorage.setItem("daily-us-naughty", "1"); window.DailyUsApp = { onmessage: null, postMessage(s) { const m = JSON.parse(s);
    setTimeout(() => this.onmessage?.({ data: JSON.stringify({ id: m.id, ok: true, version: "2.8" }) }), 20); } }; });
  const p8 = await app8.newPage();
  await p8.goto(`${base}/?demo`, { timeout: 30000 }); await p8.waitForSelector(".tabbar", { timeout: 15000 });
  const away = () => p8.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); Object.defineProperty(document, "hidden", { value: false, configurable: true });
    document.dispatchEvent(new Event("visibilitychange")); });
  // the camera/gallery's photo arriving the way the app hands it over (on the box she tapped, wherever it is now)
  const handBack = (sel) => p8.evaluate(async (q) => {
    const box = window.__tapped; const r = await fetch("/art/puzzle-bg.webp"); const b = await r.blob();
    const c = document.createElement("canvas"); c.width = 40; c.height = 40; const blob = await new Promise((res) => c.toBlob(res, "image/jpeg"));
    const dt = new DataTransfer(); dt.items.add(new File([blob], "shot.jpg", { type: "image/jpeg" })); box.files = dt.files;
    box.dispatchEvent(new Event("change", { bubbles: true })); return !!q; }, sel);
  const tap = (sel) => p8.evaluate((q) => { const i = document.querySelector(q); window.__tapped = i; i.addEventListener("click", (e) => e.preventDefault(), { once: true }); i.click(); }, sel);
  // photo dare
  const pin8 = async (s) => { for (const d of s) { await p8.tap(`#lock .lk-key[data-lk-key='${d}']`); await p8.waitForTimeout(80); } };
  await p8.evaluate(async () => (await import("/js/app/games.js")).showGames());
  await p8.click("#overlay .gm-naughty"); await p8.waitForSelector("#lock .lk-key[data-lk-key='1']"); await p8.waitForTimeout(300);
  await pin8("2468"); await p8.waitForTimeout(400); await pin8("2468"); await p8.waitForSelector("#overlay.open [data-naughty]");
  await p8.evaluate(async () => { const { state, api } = await import("/js/app/state.js");
    const them = state.members.find((m) => m.user_id !== state.userId).user_id;
    api.db.game_rounds.push({ id: crypto.randomUUID(), kind: "dare", started_by: them, state: { naughty: "flirty", d: 1 }, finished_at: null, created_at: new Date().toISOString() });
    await (await import("/js/app/data.js")).refresh(); });
  await p8.click("#overlay [data-action=nt-dares]"); await p8.waitForSelector("#overlay input[data-dare-pic]");
  await tap("#overlay input[data-dare-pic]"); await away(); await p8.waitForTimeout(300);
  t("app 2.8, photo dare: the dare screen stays open while she's in the camera/gallery", !!(await p8.$("#overlay.open [data-nt=dares]")));
  await handBack(); await p8.waitForFunction(() => /Sent/.test(document.getElementById("toast")?.textContent || ""), null, { timeout: 8000 }).catch(() => {});
  t("app 2.8, photo dare: her photo is sent", await p8.evaluate(async () => { const { api } = await import("/js/app/state.js"); return api.db.round_events.some((e) => e.kind === "found" && /naughty-/.test(e.data?.path || "")); }));
  await p8.evaluate(async () => (await import("/js/app/compose.js")).closeOverlay());
  // daily photo, its box redrawn away meanwhile: still opens the share screen
  await tap("input[data-pick]:not([capture])");
  await p8.evaluate(() => window.__tapped.closest("label").remove());
  await handBack(); await p8.waitForSelector(".preview", { timeout: 8000 }).catch(() => {});
  t("app 2.8, daily photo: a box redrawn away meanwhile still gets her photo (share screen opens)", !!(await p8.$(".preview")));
  await app8.close();
});
