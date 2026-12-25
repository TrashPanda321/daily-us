// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: places
const { section } = require("../lib");

section("places", async ({ page, t, go, db, img }) => {
  await go();
  await page.setInputFiles("input[data-pick]:not([capture])", img); await page.waitForSelector(".preview");
  t("pin button", !!(await page.$("[data-action=locate]")));
  await page.fill("[data-place-form] input", "Movie night");
  await page.click("[data-action=locate]"); await page.waitForSelector(".place-at");
  const tag = await page.$eval(".place-at .place-tag", (e) => [e.textContent.trim(), e.getAttribute("href") || ""]);
  const TOWN = process.argv.includes("--live") ? /[A-Z][\w .'-]+, FL/ : /Maple Grove, FL/; // real NOAA names the test spot's real town
  t("town from NOAA", TOWN.test(tag[0]), tag[0]);
  t("town opens Maps", /maps/.test(tag[1]), tag[1]);
  t("typed note kept", (await page.inputValue("[data-place-form] input")) === "Movie night");
  await page.click("[data-action=clear-place]");
  t("Remove keeps the note", (await page.inputValue("[data-place-form] input")) === "Movie night" && !!(await page.$("[data-action=locate]")));
  await page.click("[data-action=locate]"); await page.waitForSelector(".place-at");
  await page.click("[data-action=post]"); await page.waitForSelector(".pair .tile-btn");
  const p = (await db()).photos.find((x) => x.user_id === "demo-me" && x.place?.lat != null);
  t("saved: note + spot", p?.place?.name === "Movie night" && p.place.lat != null, JSON.stringify(p?.place));
  t("Today shows town + note", TOWN.test(await page.textContent(".pair")) && /Movie night/.test(await page.textContent(".pair")));
  // extras share one place row
  await page.setInputFiles("input[data-pick-extra]:not([capture])", [img]); await page.waitForSelector("#overlay [data-place-form]");
  t("place row on Add screen", !!(await page.$("#overlay [data-action=locate]")));
  await page.click("#overlay [data-action=locate]"); await page.waitForSelector("#overlay .place-at");
  await page.click("#overlay .btn.primary[data-action=extras-add]");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).extras.some((e) => e.user_id === "demo-me" && e.place?.lat != null));
  t("extra saved with spot", true);
  // the phone says no: the message shows, and the Problem log keeps the phone's own reason and how the app was opened
  await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (ok, no) => no({ code: 1, message: "User denied Geolocation" }); });
  await page.setInputFiles("input[data-pick-extra]:not([capture])", [img]); await page.waitForSelector("#overlay [data-place-form]");
  await page.click("#overlay [data-action=locate]"); await page.waitForTimeout(300);
  t("location refused: says so", /Location is turned off/.test(await page.textContent("#toast")));
  t("and it's in the Problem log, with the phone's reason", await page.evaluate(() => {
    const q = JSON.parse(localStorage.getItem("daily-us-errors") || "[]"), sent = (JSON.parse(localStorage.getItem("daily-us-demo")).app_errors || []);
    return [...q, ...sent].some((r) => /code 1 · phone said "User denied Geolocation" · (browser|home-screen app)/.test(r.place || ""));
  }));
});
