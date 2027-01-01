// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: looks — the loading outline, fades between tabs and sheet steps, and the screen-by-screen fixes (v308):
// a countdown's own page, its list, the hidden-photo button, empty past games, top bars, the bucket date, notes spacing.
const { section } = require("../lib");

section("looks", async ({ page, t, go, img }) => {
  // the page as it arrives, before any code: an outline of Today, not a blank page
  const index = require("fs").readFileSync(require("path").join(__dirname, "../../index.html"), "utf8");
  t("loading shows an outline of Today, not a spinner", /<div id="app"><div class="boot"[\s\S]*boot-photo[\s\S]*boot-tabs/.test(index) && !/<div id="app">[^\n]*spinner/.test(index));
  await go();
  t("once drawn, the outline is gone and the screen fades in", !(await page.$("#app .boot")) && await page.$eval("#app", (a) => a.classList.contains("app-in")));
  await page.click("[data-tab=memories]");
  t("another tab fades in", await page.$eval("#app > .screen", (s) => s.classList.contains("tab-in") && getComputedStyle(s).animationName === "fade"));

  // countdowns: the list's date sits on its own line; a countdown's page shows the number big
  const later = await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js"), d = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
    const c = await api.insert("countdowns", { title: "A long countdown title here", emoji: "🎄", day: d });
    state.countdowns.push(c); (await import("/js/app/cards.js")).manageCountdowns(); return c.id;
  });
  await page.waitForSelector("#overlay .cd-tap .cd-sub"); // the list's own row (a background redraw can land between; flaked under load, v358)
  t("countdown list: the date is its own line under the title", await page.$eval("#overlay .cd-tap .cd-sub", (s) => getComputedStyle(s).display === "block" && /5d/.test(s.textContent)));
  await page.click(`#overlay [data-action=view-countdown][data-id="${later}"]`);
  await page.waitForSelector("#overlay .cd-view .cd-hero");
  // read in one go: the countdown's tick replaces this number every second (with $eval a tick could land between finding
  // it and reading it, under load: "reading 'className'" of a number already gone, v360)
  { const r = await page.evaluate(() => { const b = document.querySelector("#overlay .cd-big b"); return [parseFloat(getComputedStyle(b).fontSize) >= 80, b.className + "|" + b.textContent + "|" + getComputedStyle(b).fontSize + "|" + [...document.styleSheets].length + "|" + b.parentElement.className + "|" + b.closest("#overlay > *")?.className]; });
  t("countdown page: picture on top and the days big", r[0], r[1]); }
  t("from the list to a countdown, the sheet stays and its content fades", await page.evaluate(() => document.querySelector("#overlay").classList.contains("stepping")
    && !!document.querySelector("#overlay .sheet > .step-in")));
  // the hidden-photo picker is a button, and says when a photo's picked
  await page.click("#overlay .sheet-head [data-action=edit-countdown]");
  await page.waitForSelector("#overlay [data-cd-pic]", { state: "attached" });
  t("hidden photo: a button, not the browser's file box", await page.$eval("#overlay [data-cd-pic]", (i) => i.classList.contains("file") && i.closest("label").classList.contains("btn")));
  await page.setInputFiles("#overlay [data-cd-pic]", img);
  t("hidden photo: the button says it's added", /Hidden photo added/.test(await page.textContent("#overlay [data-cd-pic-label]")));
  await page.evaluate(async () => (await import("/js/app/compose.js")).closeOverlay());

  // empty past games say so; top bars: Done on the right, a form's Cancel on the left
  await page.evaluate(async () => (await import("/js/app/games.js")).showWyrLog());
  t("Would you rather: empty past games say so", /show here/.test(await page.textContent("#overlay .gm-log")));
  await page.evaluate(async () => (await import("/js/app/notes.js")).allNotes("all"));
  await page.waitForSelector("#overlay .notes-history");
  t("Love notes: Done on the right", await page.$eval("#overlay .sheet-head > :last-child", (b) => b.dataset.action === "close-overlay" && /Done/.test(b.textContent)));
  t("Love notes: the notes sit close under the switch", await page.evaluate(() => {
    const f = document.querySelector("#overlay .notes-filter"); if (!f) return true; // one kind only: no switch
    return f.nextElementSibling.getBoundingClientRect().top - f.getBoundingClientRect().bottom <= 16;
  }));
  await page.evaluate(async () => (await import("/js/app/pups.js")).momentForm());
  t("A funny moment: Cancel on the left", await page.$eval("#overlay .sheet-head > :first-child", (b) => b.dataset.action === "close-overlay" && /Cancel/.test(b.textContent)));
  // the bucket list's date: "We did it on" on one line
  const bid = await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js"), b = await api.addBucket({ id: crypto.randomUUID(), title: "Go skating", emoji: "⛸️" });
    state.bucket.push(b || { id: "bk-x", title: "Go skating", emoji: "⛸️", created_by: state.userId, created_at: new Date().toISOString() });
    const id = (b || state.bucket.at(-1)).id; (await import("/js/app/bucket.js")).openBucket(id); return id;
  });
  await page.waitForSelector("#overlay .bk-when > span");
  t("bucket: 'We did it on' stays on one line", await page.$eval("#overlay .bk-when > span", (s) => s.getBoundingClientRect().height < 40), bid);
});
