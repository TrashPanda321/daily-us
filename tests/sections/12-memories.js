// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: memories
const { section } = require("../lib");

section("memories", async ({ page, t, go, db }) => {
  await go();
  // your partner adds to an earlier day: a pop-up on opening, and the notification opens it
  const earlier = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js");
    const day = state.photos.filter((p) => p.user_id === "demo-partner" && p.day < today()).map((p) => p.day).sort().pop();
    const src = state.photos.find((p) => p.user_id === "demo-partner" && p.day === day);
    state.extras.push({ id: "late-1", user_id: "demo-partner", day, caption: "", path: src.path, created_at: new Date(Date.now() + 2000).toISOString() });
    return day;
  });
  await page.evaluate(async () => (await import("/js/app/earlier-new.js")).showEarlierNew());
  await page.waitForSelector("#overlay .earlier-new");
  t("pop-up names the earlier day", await page.$eval("#overlay .earlier-new h2", (h) => /added a photo to \w+ \d+/.test(h.textContent)));
  await page.click("#overlay .earlier-new .btn.primary"); await page.waitForSelector("#viewer");
  t("See it opens the photo", !(await page.$("#overlay .earlier-new")));
  await page.click("[data-action=viewer-close]");
  t("pops up only once", await page.evaluate(async () => { await (await import("/js/app/earlier-new.js")).showEarlierNew(); return !document.querySelector("#overlay .earlier-new"); }));
  await page.evaluate(async (day) => (await import("/js/app/earlier-new.js")).openNewOn(day), earlier);
  await page.waitForSelector("#overlay.open, #viewer");
  t("tapping the notification opens that day", true);
  await page.evaluate(async () => { const v = document.querySelector("[data-action=viewer-close]"); if (v) v.click(); (await import("/js/app/compose.js")).closeOverlay(); });
  await page.click("[data-tab=memories]"); await page.waitForSelector("[data-action=open-day]");
  t("milestones", !!(await page.$(".ms-head")));
  await page.click(".review-card"); await page.waitForSelector("#review .rv-slide.on");
  t("each day in the list shows the question asked that day", (await page.$$(".days .day-row .day-q")).length > 3
    && !!(await page.textContent(".days .day-row .day-q")).trim());
  t("older days keep the question they were asked with", await page.evaluate(async () => {
    const { questionFor, questionOf, QUESTIONS } = await import("/js/features/daily.js");
    const { QUESTIONS_TILL_DEC_17: old } = await import("/js/features/old-questions.js");
    return old.includes(questionFor("2026-12-10")) && QUESTIONS.slice(0, 60).includes(questionFor("2026-12-20"))
      && questionOf({ day: "2026-12-10", question: "Saved one" }) === "Saved one" && questionOf({ day: "2026-12-10" }) === questionFor("2026-12-10");
  }));
  t("year in review plays: the year, loved photos, months, moods", await page.evaluate(() => !!document.querySelector("#review .rv-intro") && !!document.querySelector("#review .rv-photo") && !!document.querySelector("#review .rv-months figure") && !!document.querySelector("#review .rv-moods")));
  await page.click("#review [data-rv=close]");
  t("year in review closes", !(await page.$("#review")));
  t("milestones you don't have yet show too", await page.$$eval(".ms-row .badge", (b) => b.length) === 16 && await page.$$eval(".ms-row .badge.next", (b) => b.length) > 1);
  await page.evaluate(() => document.querySelector(".ms-row .badge.next").click());
  t("tapping a badge shows how close you are", /of \d/.test(await page.$eval(".ms-page", (e) => e.innerText).catch(() => "")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  await page.evaluate(() => document.querySelector(".ms-row .badge:not(.next)").click());
  t("an earned badge shows the day it was earned", /Earned 🎉 on \w+ \d+, \d{4}/.test(await page.$eval(".ms-status", (e) => { const c = e.cloneNode(true); c.querySelectorAll(".em").forEach((i) => i.replaceWith(i.getAttribute("aria-label"))); return c.innerText; }).catch(() => "")), await page.$eval(".ms-status", (e) => e.innerText).catch(() => ""));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  // her cycle: logged in Settings, shown on the month when switched on
  await page.click("[data-tab=settings]"); await page.waitForSelector(".cycle-settings");
  await page.evaluate(() => document.querySelector(".cycle-settings h2").click());
  const ago = (n) => page.evaluate((k) => { const d = new Date(); d.setDate(d.getDate() - k); return d.toLocaleDateString("en-CA"); }, n); // the phone's day, not this computer's
  await page.fill("[data-cycle-date]", await ago(30)); await page.click("[data-action=cycle-add]"); await page.waitForSelector(".cy-chip");
  await page.fill("[data-cycle-date]", await ago(2)); await page.click("[data-action=cycle-add]"); await page.waitForFunction(() => document.querySelectorAll(".cy-chip").length === 2);
  t("cycle logged", (await db()).cycle_starts?.length === 2);
  const thisMonth = () => page.evaluate(() => { const d = new Date(Date.now() - 864e5), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; document.querySelector(`.recaps [data-action=open-recap][data-key="${k}"]`).click(); }); // yesterday's month: on the 1st this month has no photos yet; later months show while the cycle does
  await page.click("[data-tab=memories]"); await page.click("[data-action=mem-view][data-view=months]"); await thisMonth();
  t("cycle hidden until switched on", !(await page.$("#overlay .cal-cell[class*=cy-]")));
  await page.click("#overlay [data-action=recap-all]"); await page.waitForTimeout(700);
  t("the photo count jumps to all the photos", await page.$eval("#overlay .recap-all", (h) => { const r = h.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight / 2; }));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  await page.click("[data-tab=settings]"); await page.waitForSelector("[data-cycle-show]");
  await page.check("[data-cycle-show]", { force: true });
  await page.click("[data-tab=memories]"); await thisMonth(); await page.waitForSelector("#overlay .month-grid .cal-cell.cy-period");
  t("the month starts on Sunday", await page.evaluate(() => { const cells = [...document.querySelectorAll("#overlay .month-grid > *")].filter((c) => !c.classList.contains("wk-letter")); const blanks = cells.findIndex((c) => c.innerHTML.trim()); const n = new Date(Date.now() - 864e5); return document.querySelector("#overlay .month-grid .wk-letter")?.textContent === "S" && blanks === new Date(n.getFullYear(), n.getMonth(), 1).getDay(); }));
  t("the photo month itself shows period days, with what the marks mean", await page.evaluate(() => !!document.querySelector("#overlay .month-grid .cal-cell.cy-period .cy-mark") && !!document.querySelector("#overlay .cy-key")));
  t("no separate cycle card", !(await page.$("#overlay .cycle-card")));
  await page.evaluate(() => document.querySelector(".period-nav [data-action=period-go]:last-child").click()); await page.waitForSelector("#overlay .month-grid .cal-cell.cy-ovulation .cy-mark", { state: "attached" });
  t("next month shows fertile days and ovulation", !!(await page.$("#overlay .month-grid .cal-cell.cy-fertile")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  t("only she can log it", await page.evaluate(async () => { const { api } = await import("/js/app/state.js"); const d = JSON.parse(localStorage.getItem("daily-us-demo")); d.cycle_starts.forEach((r) => { r.user_id = "demo-partner"; }); localStorage.setItem("daily-us-demo", JSON.stringify(d)); api.db = d; try { await api.addCycleStart("2026-01-01"); return false; } catch { return true; } }));
  // month → mood calendar → day note
  await page.click("[data-action=mem-view][data-view=months]");
  await thisMonth();
  await page.waitForSelector(".sheet .mood-grid");
  const tappedAt = await page.$eval(".sheet .mood-grid", (g) => { g.scrollIntoView(); return g.closest(".sheet-scroll").scrollTop; });
  await page.click(".sheet button.mood-cell >> nth=0"); // the 1st: always a day that has come, even on the 1st or 2nd await page.waitForSelector("[data-action=day-note-edit]");
  await page.click("[data-action=day-note-edit]"); await page.fill("#day-note-text", "Ramen at our spot 🍜");
  await page.click("[data-action=day-note-draw]"); await page.waitForSelector(".draw-pad canvas");
  t("pad says Done", (await page.textContent("[data-dp=send]")).trim() === "Done");
  { const box = await (await page.$(".draw-pad canvas")).boundingBox();
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3); await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.6, { steps: 8 }); await page.mouse.up(); }
  await page.click("[data-dp=send]"); await page.waitForSelector("#day-note.editing .day-note-drawing canvas");
  t("typing kept after drawing", (await page.inputValue("#day-note-text")) === "Ramen at our spot 🍜");
  await page.click("[data-action=day-note-save]");
  await page.waitForFunction(() => /Ramen/.test(document.getElementById("day-note")?.textContent));
  t("day note saved", true);
  await page.waitForSelector("#day-note:not(.editing) .day-note-drawing canvas");
  t("drawing on the day note", true);
  await page.click("#day-note [data-action=day-note-view-drawing]"); await page.waitForSelector(".draw-view canvas");
  t("drawing opens", true); await page.click("[data-dv=close]"); await page.waitForSelector(".draw-view", { state: "detached" });
  t("the day shows the question asked that day", await page.evaluate(async () => {
    const day = document.querySelector("#overlay [data-day]")?.dataset.day; const { dayQuestion } = await import("/js/app/day.js");
    return !!day && document.querySelector("#overlay .day-question").textContent.includes(dayQuestion(day).replace(/\s\S+$/, ""));
  }));
  await page.click("[data-action=day-back]"); await page.waitForSelector(".sheet .mood-grid");
  t("note marker on calendar", (await page.$$(".sheet .mood-note")).length === 1);
  t("Back lands on the same spot, not the top", tappedAt > 50
    && Math.abs((await page.$eval("#overlay .sheet-scroll", (e) => e.scrollTop)) - tappedAt) < 30);
  await page.click(".sheet-head [data-action=close-overlay]");
  // trips
  await page.click("[data-action=mem-view][data-view=trips]"); await page.waitForSelector(".trip-card");
  t("Portugal trip", /Portugal/.test(await page.textContent(".trip-card")));
  await page.click("[data-action=new-trip]");
  const day = await page.evaluate(() => new Date().toLocaleDateString("en-CA")); // the phone's day
  await page.fill("[data-trip-form] input[name=name]", "Weekend away");
  await page.fill("[data-trip-form] input[name=start_day]", day); await page.fill("[data-trip-form] input[name=end_day]", day);
  await page.click("[data-trip-form] button[type=submit]");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).trips.some((x) => x.name === "Weekend away"));
  t("new trip", true);
  await page.click(".sheet-head [data-action=close-overlay]").catch(() => {});
  // day sheet opens the viewer
  await page.click("[data-action=mem-view][data-view=days]"); await page.click("[data-action=open-day] >> nth=1");
  await page.waitForSelector("#overlay.open .tile-btn, #overlay.open .thumb");
  await page.click("#overlay.open .tile-btn, #overlay.open .thumb >> nth=0"); await page.waitForSelector("#viewer.open");
  t("day opens the viewer", true);
  // pups: tag the photo from the viewer, it joins the album; a funny moment saves
  await page.click("#viewer [data-action=pup-tag]"); await page.waitForSelector("#viewer .va.pup-on");
  const tagged = await page.evaluate(async () => (await import("/js/app/state.js")).state.pupTags[0]?.item_id);
  t("tagging a photo saves it", !!tagged && (await db()).pup_tags?.[0]?.item_id === tagged);
  await page.evaluate(async () => (await import("/js/app/viewer.js")).closeViewer());
  await page.click("#overlay.open .sheet-head [data-action=close-overlay]").catch(() => {});
  await page.click("[data-action=mem-view][data-view=pups]"); await page.waitForSelector(".pup-grid .pup-tile");
  t("it shows in the pups album", (await page.$$(".pup-tile")).length === 1);
  await page.click(".pup-tile"); await page.waitForSelector("#viewer.open");
  await page.evaluate(async () => (await import("/js/app/viewer.js")).closeViewer());
  await page.click("[data-action=pup-view][data-view=moments]"); await page.click("[data-action=pup-moment-new]");
  await page.fill("#overlay [data-pup-body]", "Stole a whole sock and ran laps with it");
  await page.click("#overlay [data-action=pup-moment-save]"); await page.waitForSelector(".pup-moment");
  t("a funny moment saves", /whole sock/.test(await page.textContent(".pup-moment")) && (await db()).pup_moments?.length === 1);
});
