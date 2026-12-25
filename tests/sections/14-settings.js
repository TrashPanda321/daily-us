// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: settings
const { section, VERSION } = require("../lib");

section("settings", async ({ page, t, go }) => {
  await go();
  await page.click("[data-tab=settings]"); await page.waitForSelector("[data-fold$=Look]");
  t("both names at the top", /Guest[\s\S]*Sam/.test(await page.textContent(".us-names")));
  t("settings groups start closed", !(await page.isVisible("[data-fold$=holidays]")) && (await page.$$(".card.fold.folded")).length >= 5);
  await page.click("[data-fold$=Look]"); await page.click("[data-fold$=holidays]");
  t("tapping a title opens it, and each part inside", await page.isVisible("[data-action=theme][data-v=snowy]"));
  t("colors and holidays in one section", await page.evaluate(() => { const c = document.querySelector("[data-action=theme][data-v=snowy]").closest(".card");
    return c === document.querySelector("[data-action=theme][data-v=christmas]").closest(".card") && !!c.querySelector("[data-holiday-auto]"); }));
  { const y = await page.evaluate(() => { window.scrollTo(0, 300); return window.scrollY; });
    await page.click("[data-tab=today]"); await page.click("[data-tab=settings]");
    t("coming back to a tab keeps your place", y > 100 && Math.abs((await page.evaluate(() => window.scrollY)) - y) < 2, `${y}`);
    await page.click("[data-tab=settings]");
    t("tapping the tab you're on goes to the top", (await page.evaluate(() => window.scrollY)) === 0); }
  await page.click("[data-action=theme][data-v=snowy]");
  t("snowy theme", (await page.evaluate(() => document.documentElement.dataset.theme)) === "snowy" && !!(await page.$("#snow")));
  t("the falling snow passes behind the cards and words", await page.evaluate(() => {
    const snow = document.getElementById("snow"), card = document.querySelector(".card");
    return getComputedStyle(snow).zIndex === "-1" && getComputedStyle(document.body).backgroundColor === "rgba(0, 0, 0, 0)" && !!card;
  }));
  await page.click("[data-action=theme][data-v=midnight]");
  t("midnight theme", (await page.evaluate(() => document.documentElement.dataset.theme)) === "midnight");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo-prefs") || "{}")["daily-us-theme"] === "midnight", null, { timeout: 8000 });
  t("theme kept on your account", true);
  t("a setting changed on another phone comes over", await page.evaluate(async () => {
    const { applyPrefs } = await import("/js/app/prefs.js");
    applyPrefs({ "daily-us-theme": "snowy", "daily-us-lock-tries": "x" });
    return localStorage.getItem("daily-us-theme") === "snowy" && document.documentElement.dataset.theme === "snowy" && localStorage.getItem("daily-us-lock-tries") !== "x";
  }));
  t("stays open while you change it", await page.isVisible("[data-action=theme][data-v=snowy]"));
  await page.click("[data-fold$=Look]");
  t("tapping it again closes it", !(await page.isVisible("[data-action=theme]")));
  await page.evaluate(() => localStorage.setItem("daily-us-milestones-seen", "[]"));
  await page.click("[data-fold$='Backups & app']");
  t("Sync now, Problem log and Sign out are in Backups & app", await page.isVisible("[data-action=refresh]") && await page.isVisible("[data-action=signout]"));
  t("the six groups, in order", JSON.stringify(await page.$$eval(".screen > .card.fold > h2", (hs) => hs.map((h) => h.textContent.trim().replace(/^[^A-Za-z]+/, ""))))
    === JSON.stringify(["Us", "Notifications", "Look", "Widget", "Privacy & security", "Backups & app"]),
    JSON.stringify(await page.$$eval(".card.fold > h2", (hs) => hs.map((h) => `${h.parentElement.parentElement.id || h.parentElement.parentElement.className}:${h.textContent.trim()}`))));
  await page.click("[data-action=refresh]"); await page.waitForSelector(".confetti", { timeout: 5000 }).catch(() => {});
  t("milestone celebration", !!(await page.$(".confetti")));
  t("version shown", (await page.textContent("main")).includes(VERSION));
  // the problem log: a crash shows up there (with the phone and version), a dropped connection doesn't
  await page.evaluate(async () => { const { reportError } = await import("/js/app/errors.js"); reportError("crash", new Error("test boom")); reportError("crash", new TypeError("Failed to fetch")); });
  await page.click("[data-action=problem-log]"); await page.waitForSelector("#overlay .pl-row");
  const log = await page.textContent("#overlay .problem-log");
  t("problem log shows a crash, with where and the phone", /Crash\s+test boom/.test(log) && /iPhone|Android/.test(log) && /v\d+/.test(log));
  t("a dropped connection isn't logged", !/Failed to fetch/.test(log));
  await page.click("[data-action=problem-log-clear]"); // the runner says yes to "Clear the problem log?"
  await page.waitForSelector("#overlay .pl-empty:not(:empty)");
  t("the log can be cleared", /Nothing has gone wrong/.test(await page.textContent("#overlay")) && !(await page.$("#overlay .pl-row")));
});
