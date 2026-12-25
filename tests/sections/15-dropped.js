// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: dropped
const { section } = require("../lib");

// A dropped connection never loses anything: the bugs that carried through versions 1–108.
section("dropped", async ({ page, t, go, img }) => {
  await go();
  const app = (fn, arg) => page.evaluate(fn, arg);
  // a list that can't be read keeps what's showing
  const kept = await app(async () => {
    const { api, state } = await import("/js/app/state.js"); const { refresh } = await import("/js/app/data.js");
    const before = state.notes.length, real = api.list; api.list = async () => { throw new Error("Load failed"); };
    await refresh(); api.list = real; return [before, state.notes.length, state.countdowns.length];
  });
  t("notes and countdowns stay when a refresh drops", kept[0] > 0 && kept[1] === kept[0] && kept[2] > 0, kept.join("/"));
  // Refresh doesn't say "Up to date" when it failed
  await page.click("[data-tab=settings]");
  await app(async () => { const { api } = await import("/js/app/state.js"); window.__members = api.listMembers; api.listMembers = async () => { throw new Error("Load failed"); }; });
  await page.click("[data-fold$='Backups & app']"); await page.click("[data-action=refresh]"); await page.waitForTimeout(150);
  t("failed refresh isn't 'Up to date'", !/Up to date/.test(await page.textContent("#toast")), await page.textContent("#toast"));
  await app(async () => { const { api } = await import("/js/app/state.js"); api.listMembers = window.__members; });
  // old milestones never celebrate twice
  const seen = await app(async () => { localStorage.setItem("daily-us-milestones-seen", '["old-one"]'); (await import("/js/app/cards.js")).celebrateMilestones(); return JSON.parse(localStorage.getItem("daily-us-milestones-seen")); });
  t("seen milestones stay seen", seen.includes("old-one"), JSON.stringify(seen));
  // a post that fails keeps the photo and caption
  await page.click("[data-tab=today]");
  await app(async () => { const { api } = await import("/js/app/state.js"); const real = api.uploadPhoto.bind(api); api.uploadPhoto = async () => { api.uploadPhoto = real; throw new Error("Load failed"); }; });
  await page.setInputFiles("input[data-pick]:not([capture])", img); await page.waitForSelector(".preview");
  await page.fill("#caption", "Sunset walk"); await page.check("[data-blur-for=draft]");
  await page.click("[data-action=post]");
  await page.waitForFunction(() => document.querySelector("#overlay.open #caption")?.value === "Sunset walk");
  t("failed post keeps photo, caption, blur", await page.isChecked("[data-blur-for=draft]"));
  await page.click("[data-action=post]"); await page.waitForSelector(".pair .tile-btn");
  t("second try shares it", true);
  // an edit that fails keeps the changes
  await app(async () => { const { api } = await import("/js/app/state.js"); const real = api.updateItem.bind(api); api.updateItem = async () => { api.updateItem = real; throw new Error("Load failed"); }; });
  await page.evaluate(() => document.querySelector(".pair .tile-btn").click()); await page.waitForSelector("#viewer.open");
  await page.click("#viewer [data-action=edit-item]"); // tapping it to open already shows a blurred photo
  await page.waitForSelector("#edit-caption"); await page.fill("#edit-caption", "Sunset walk 🌅");
  await page.click("[data-action=edit-save]");
  await page.waitForFunction(() => document.querySelector("#overlay.open #edit-caption")?.value === "Sunset walk 🌅");
  t("failed edit keeps the changes", true);
  await page.click("[data-action=edit-cancel]");
  // added photos that fail stay in the review sheet
  await app(async () => { const { api } = await import("/js/app/state.js"); const real = api.uploadExtra.bind(api); let n = 0; api.uploadExtra = async (x) => { if (++n === 2) { api.uploadExtra = real; throw new Error("Load failed"); } return real(x); }; });
  await page.setInputFiles("input[data-pick-extra]:not([capture])", [img, img, img]); await page.waitForSelector("#overlay .review-grid");
  await page.click("#overlay .btn.primary[data-action=extras-add]");
  await page.waitForFunction(() => /2 photos/.test(document.querySelector("#overlay.open .sheet-head b")?.textContent || ""));
  t("failed add keeps the rest", true);
  // a trip delete that fails keeps the trip
  await app(async () => { const { api } = await import("/js/app/state.js"); const real = api.remove.bind(api); api.remove = async () => { api.remove = real; throw new Error("Load failed"); }; });
  await page.click("#overlay [data-action=extras-cancel]");
  await page.click("[data-tab=memories]"); await page.click("[data-action=mem-view][data-view=trips]"); await page.click(".trip-card");
  await page.click("#overlay [data-action=delete-trip]");
  t("failed delete keeps the trip", await app(async () => (await import("/js/app/state.js")).state.trips.length === 1));
});
