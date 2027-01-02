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
  t("Days shows only the last 7 days, no Save lines, and a link to older days", await page.evaluate(async () => {
    const { setScreen } = await import("/js/app/store.js"), views = await import("/js/app/views.js");
    setScreen({ memView: "days" }); views.render(); await new Promise((r) => setTimeout(r, 200));
    const rows = document.querySelectorAll(".days .day-row").length;
    return rows > 0 && rows <= 7 && !document.querySelector(".days .save-day-btn") && (rows < 7 || !!document.querySelector(".older-days")); }));
  t("Weeks: the last 4 at most, the newest 2 open, the rest folded, no Save lines", await page.evaluate(async () => {
    const { setScreen } = await import("/js/app/store.js"), views = await import("/js/app/views.js");
    setScreen({ memView: "weeks" }); views.render(); await new Promise((r) => setTimeout(r, 200));
    const cards = [...document.querySelectorAll(".recaps .recap-card")];
    const ok = cards.length > 2 && cards.length <= 4 && cards.slice(0, 2).every((c) => !c.classList.contains("folded"))
      && cards.slice(2).every((c) => c.classList.contains("folded") && c.children.length === 2)
      && !document.querySelector(".recaps .save-day-btn") && cards[2].getBoundingClientRect().width >= cards[0].getBoundingClientRect().width - 2;
    setScreen({ memView: "days" }); views.render(); return ok; }));
  t("Months: this year's listed (this one open), an earlier year is one line that opens its months", await page.evaluate(async () => {
    const { setScreen } = await import("/js/app/store.js"), views = await import("/js/app/views.js"), { state } = await import("/js/app/state.js");
    const y = new Date().getFullYear() - 3, old = { ...state.photos[0], id: "old-year", day: `${y}-05-04` }; // 3 back: in January last year still has the demo's December
    state.photos.push(old); setScreen({ memView: "months", memYear: null }); views.render(); await new Promise((r) => setTimeout(r, 200));
    const keyOf = (c) => c.dataset.key, cards = () => [...document.querySelectorAll(".recaps .recap-card")];
    const line = document.querySelector(`.recaps .older-year[data-year="${y}"]`);
    const shut = !!line && /\(1 month\)/.test(line.textContent) && !cards().some((c) => keyOf(c).startsWith(String(y)))
      && !cards()[0].classList.contains("folded") && cards().slice(1).every((c) => c.classList.contains("folded"));
    line.click(); await new Promise((r) => setTimeout(r, 200));
    const opened = cards().some((c) => keyOf(c) === `${y}-05`);
    state.photos.splice(state.photos.indexOf(old), 1); setScreen({ memView: "days", memYear: null }); views.render(); return shut && opened; }));
  t("Days: each day a short row with both photos beside it; Our 2026 and Milestones below the days", await page.evaluate(async () => {
    const r = document.querySelector(".days .day-row"), pr = r?.querySelector(".pair")?.getBoundingClientRect(), tr = r?.querySelector(".day-title")?.getBoundingClientRect();
    const days = document.querySelector("section.days"), after = (sel) => { const e = document.querySelector(sel); return !e || !!(days.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING); };
    return !!pr && pr.left > tr.left && r.getBoundingClientRect().height < 220 && after(".review-card") && after(".milestones"); }));
  t("a day has its Add button at the top", await page.evaluate(async () => {
    const { today } = await import("/js/app/helpers.js"); (await import("/js/app/day.js")).openDay(today());
    await new Promise((r) => setTimeout(r, 300));
    const first = document.querySelector("#overlay .sheet-scroll")?.firstElementChild;
    const ok = !!first && first.classList.contains("day-add") && document.querySelectorAll("#overlay .add-more").length === 1;
    (await import("/js/app/compose.js")).closeOverlay(); return ok; }));
  // his ask: "I can't upload multiple photos" / "It just doesn't show videos" (a past day he hadn't posted on: only the one-photo box)
  const noPost = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js");
    let d = new Date(); d.setDate(d.getDate() - 40);
    const day = d.toLocaleDateString("en-CA");
    const had = state.photos.some((p) => p.day === day && p.user_id === state.userId);
    (await import("/js/app/day.js")).openDay(day); await new Promise((r) => setTimeout(r, 300));
    const add = document.querySelector("#overlay .day-add input[type=file]"), { isAndroid } = await import("/js/app/media.js");
    // his ask (v357): on the iPhone the button opens the camera; "From library" under it picks several
    const lib = document.querySelector("#overlay .lib-link input[data-pick-extra]");
    const out = { had, past: day < today(), mainBox: !!document.querySelector("#overlay .tile-add input[data-pick]"), add: !!add,
      several: isAndroid ? !!add?.multiple && !lib : lib?.multiple && !lib.hasAttribute("capture") && lib.dataset.day === day,
      camera: isAndroid ? !add?.hasAttribute("capture") : add?.getAttribute("capture") === "environment",
      video: /video/.test(add?.accept || "") && (isAndroid || /video/.test(lib?.accept || "")),
      // its hidden box stays inside the link (once it spread over the whole sheet and ate every tap)
      inLink: isAndroid || (() => { const a = lib.getBoundingClientRect(), b = lib.closest(".lib-link").getBoundingClientRect();
        return a.height > 0 && a.height < 60 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1 && a.width <= b.width + 1; })() };
    (await import("/js/app/compose.js")).closeOverlay(); return out;
  });
  const otd = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { addRow } = await import("/js/app/store.js"), { onThisDayCard } = await import("/js/app/cards.js");
    const d = new Date(); d.setDate(d.getDate() - 28); const day = d.toLocaleDateString("en-CA");
    state.photos = state.photos.filter((p) => p.day !== day); state.extras = state.extras.filter((e) => e.day !== day);
    const before = String(onThisDayCard());
    addRow("extras", { id: "otd-x", user_id: state.userId, day, path: `${state.userId}/otd-x.jpg`, created_at: d.toISOString() });
    const after = String(onThisDayCard());
    return { before: before.includes("A month ago"), after: after.includes("A month ago") && after.includes("otd-x.jpg") };
  });
  t("On this day: A week ago on the left, A month ago on the right (his ask)", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { addRow } = await import("/js/app/store.js"), { onThisDayCard } = await import("/js/app/cards.js");
    for (const n of [7, 28]) { const d = new Date(); d.setDate(d.getDate() - n);
      addRow("photos", { id: `otd-${n}`, user_id: state.userId, day: d.toLocaleDateString("en-CA"), path: `${state.userId}/otd-${n}.jpg`, created_at: d.toISOString() }); }
    const c = String(onThisDayCard()); return c.indexOf("A week ago") >= 0 && c.indexOf("A week ago") < c.indexOf("A month ago"); }));
  t("On this day: photos added to a day count (\"I went back and added photos\")", !otd.before && otd.after, JSON.stringify(otd));
  t("a past day you haven't posted on: the main-photo box and \"Add photos or videos to this day\" (iPhone: the camera straight away, From library for several; videos too)",
    !noPost.had && noPost.past && noPost.mainBox && noPost.add && noPost.several && noPost.camera && noPost.video && noPost.inLink, JSON.stringify(noPost));
  await page.evaluate(async () => { // a few chat messages and a love note from earlier this year, for the review
    const { addRow } = await import("/js/app/store.js"); const { state } = await import("/js/app/state.js");
    const y = Number(document.querySelector(".review-card")?.dataset.year) || new Date().getFullYear(); // in January the card is last year's
    const them = state.members.find((m) => m.user_id !== state.userId).user_id;
    for (const [i, body] of ["Morning love 😘", "Miss you 😘", "Dinner? 🍜"].entries()) {
      addRow("messages", { id: `rv-m${i}`, from_user: i ? state.userId : them, to_user: i ? them : state.userId, body, created_at: `${y}-03-0${i + 1}T10:00:00Z` });
    }
    // and two photos each in that year: the demo's photos are the last few days, so on Jan 2 only one of yours was still
    // in last year and "then & now" (2 of each) didn't show (v360 audit: it failed on any run dated Jan 2)
    for (const who of [state.userId, them]) {
      const like = state.photos.find((p) => p.user_id === who && p.path);
      for (const day of [`${y}-05-01`, `${y}-06-01`]) addRow("photos", { ...like, id: `rv-p-${who}-${day}`, day, created_at: `${day}T12:00:00Z` });
    }
    addRow("notes", { id: "rv-n", from_user: them, to_user: state.userId, day: `${y}-02-14`, body: "Every day with you is my favorite day, thank you for being mine.",
      created_at: `${y}-02-14T09:00:00Z` });
  });
  await page.click(".review-card"); await page.waitForSelector("#review .rv-slide.on");
  t("each day in the list shows the question asked that day", (await page.$$(".days .day-row .day-q")).length > 3
    && !!(await page.textContent(".days .day-row .day-q")).trim());
  t("older days keep the question they were asked with", await page.evaluate(async () => {
    const { questionFor, questionOf, QUESTIONS } = await import("/js/features/daily.js");
    const { QUESTIONS_TILL_DEC_17: old } = await import("/js/features/old-questions.js");
    return old.includes(questionFor("2026-12-10")) && QUESTIONS.slice(0, 60).includes(questionFor("2026-12-20"))
      && questionOf({ day: "2026-12-10", question: "Saved one" }) === "Saved one" && questionOf({ day: "2026-12-10" }) === questionFor("2026-12-10");
  }));
  const wq = await page.evaluate(async () => {
    const { questionFor, WEATHER_QUESTIONS, onThisDay } = await import("/js/features/daily.js");
    const days = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2026, 11, 31 + i)).toISOString().slice(0, 10));
    const umbrellaDay = days.find((d) => questionFor(d, new Set(["rain", "snow", "sun"])) === "An umbrella or rain boots ☔");
    return { dec31: questionFor("2026-12-31"), dec30: questionFor("2026-12-30"),
      noneWithout: days.every((d) => !WEATHER_QUESTIONS[questionFor(d)]),
      rainy: !!umbrellaDay && questionFor(umbrellaDay, new Set(["rain"])) === "An umbrella or rain boots ☔",
      sunnyOnly: !!umbrellaDay && questionFor(umbrellaDay, new Set(["sun"])) !== "An umbrella or rain boots ☔",
      weeks: onThisDay("2027-01-01", (d) => d === "2026-12-04").map((h) => h.label).join() };
  });
  t("today's question: no umbrella on Dec 31 unless it's raining for both (his ask: \"it's not raining out\")", wq.dec31 !== "An umbrella or rain boots ☔", wq.dec31);
  t("days before the weather match keep their question", wq.dec30 === (await page.evaluate(async () => {
    const { QUESTIONS } = await import("/js/features/daily.js"); return QUESTIONS[((Math.floor(Date.UTC(2026, 11, 30) / 864e5) * 7) % QUESTIONS.length)]; })));
  t("no rain, snow or sun question without the weather to match, over 400 days", wq.noneWithout);
  t("a rain question comes up when it's raining for both, not when it's only sunny", wq.rainy && wq.sunnyOnly);
  // his ask: "Add them" (holiday questions), "it's New Year's Eve and didn't get a question"
  const hq = await page.evaluate(async () => {
    const { questionFor, holidayQuestion } = await import("/js/features/daily.js"), q = (d) => questionFor(d, new Set(), new Date(`${d}T20:00`));
    return { nye: q("2026-12-31"), nyd: q("2027-01-01"), yearEnd: q("2027-12-28"), vday: q("2027-02-14"), vweek: q("2027-02-10"), pat: q("2027-03-17"),
      easter: q("2027-03-28"), july4: q("2027-07-04"), halloween: q("2027-10-31"), thanks: q("2027-11-25"), xmasEve: q("2027-12-24"), xmas: q("2027-12-25"),
      plain: ["2027-03-03", "2027-06-10", "2027-09-15", "2027-12-10"].map(holidayQuestion), before: questionFor("2026-12-30") };
  });
  t("New Year's Eve has a New Year's Eve question", /New Year's Eve|ringing in|midnight/.test(hq.nye), hq.nye);
  t("New Year's Day, Valentine's, St. Patrick's, Easter, July 4th, Halloween, Thanksgiving, Christmas Eve and Day each have their own",
    /new year|New Year's/.test(hq.nyd) && /Valentine|I love you/.test(hq.vday) && /St\. Patrick|lucky/.test(hq.pat) && /Easter/.test(hq.easter)
    && /Fourth of July|Fireworks/.test(hq.july4) && /Halloween|spookiest/.test(hq.halloween) && /Thanksgiving|thankful/.test(hq.thanks)
    && /Christmas Eve|tree tonight/.test(hq.xmasEve) && /Christmas|gift/.test(hq.xmas), JSON.stringify(hq));
  t("the days around a holiday (its theme's dates) get its questions too", /red or pink|us|sweet|heart|Flowers|cutest/.test(hq.vweek) && /year/.test(hq.yearEnd), `${hq.vweek} · ${hq.yearEnd}`);
  t("ordinary days get no holiday question, and days before keep theirs", hq.plain.every((x) => x === null) && !!hq.before, JSON.stringify(hq.plain));
  t("a question already shown today is picked again under the new rules (so New Year's Eve shows tonight)", await page.evaluate(async () => {
    const { todaysQuestion } = await import("/js/app/weather.js"), { today } = await import("/js/app/helpers.js");
    const now = new Date(), d = today();
    const part = (await import("/js/features/daily.js")).phaseOf(now.getHours()) + (now.getHours() >= 12 ? "12" : "");
    localStorage.setItem("daily-us-question", JSON.stringify({ day: d, part, q: "An old one" }));
    const got = todaysQuestion(now); localStorage.removeItem("daily-us-question"); return got !== "An old one"; }));
  // his ask: "Something cozy to wear tonight ... kinda leaves the whole day open", his pick "Match the time"
  const tq = await page.evaluate(async () => {
    const { questionFor, TIMED_QUESTIONS } = await import("/js/features/daily.js");
    const all = new Set(["rain", "snow", "sun"]), at = (d, h) => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd, h); };
    const days = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2026, 11, 31 + i)).toISOString().slice(0, 10));
    const find = (q, h) => days.find((d) => questionFor(d, all, at(d, h)) === q);
    const cozy = find("Something cozy to wear tonight 🧣", 20), coffee = find("Your coffee or tea this morning ☕", 8),
      dog = find("A dog you saw today 🐶", 13), smile = find("Something that made you smile today 😊", 20);
    const decor = days.filter((d) => questionFor(d, all, at(d, 20)) === "Your holiday decor 🎄");
    return {
      cozy: !!cozy && questionFor(cozy, all, at(cozy, 9)) !== "Something cozy to wear tonight 🧣",
      coffee: !!coffee && questionFor(coffee, all, at(coffee, 15)) !== "Your coffee or tea this morning ☕",
      dog: !!dog && questionFor(dog, all, at(dog, 9)) !== "A dog you saw today 🐶",
      smile: !!smile && questionFor(smile, all, at(smile, 10)) !== "Something that made you smile today 😊",
      decor: decor.every((d) => d.slice(5) >= "11-15" || d.slice(5) <= "01-06"),
      noneWithout: days.every((d) => !TIMED_QUESTIONS[questionFor(d, all)] || TIMED_QUESTIONS[questionFor(d, all)] === "season"),
    };
  });
  t("tonight questions only in the evening (\"Something cozy to wear tonight\" at 8 PM, not 9 AM)", tq.cozy, JSON.stringify(tq));
  t("morning questions only in the morning, look-backs only in the evening, luck and going out from noon", tq.coffee && tq.smile && tq.dog, JSON.stringify(tq));
  t("holiday questions only around the holidays", tq.decor);
  t("no time question for a day with no time to match (Memories)", tq.noneWithout);
  // his ask: "make it stay with the photo in memories" (you can each answer a different question now)
  const two = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { addRow } = await import("/js/app/store.js"), h = await import("/js/app/helpers.js");
    const d = new Date(); d.setDate(d.getDate() - 50); const day = d.toLocaleDateString("en-CA"), them = h.partner().user_id;
    state.photos = state.photos.filter((p) => p.day !== day);
    addRow("photos", { id: "q-me", user_id: state.userId, day, path: `${state.userId}/q-me.jpg`, question: "Your coffee or tea this morning ☕", created_at: d.toISOString() });
    addRow("photos", { id: "q-them", user_id: them, day, path: `${them}/q-them.jpg`, question: "The moon tonight 🌙", created_at: d.toISOString() });
    const { dayQuestionLine, openDay } = await import("/js/app/day.js");
    openDay(day); await new Promise((r) => setTimeout(r, 300));
    const parts = [...document.querySelectorAll("#overlay .detail")].map((s) => s.querySelector(".day-question")?.textContent.trim() || "");
    (await import("/js/app/compose.js")).closeOverlay();
    return { line: dayQuestionLine(day), parts };
  });
  t("Memories: each photo shows the question it was posted with", two.parts.length >= 2 && /coffee or tea/.test(two.parts[0]) && /moon tonight/.test(two.parts[1]), JSON.stringify(two));
  t("and the day in the list shows both", /You: Your coffee or tea.*moon tonight/.test(two.line), two.line);
  t("On this day: \"A month ago\" means 4 weeks back (his ask)", wq.weeks === "A month ago", wq.weeks);
  t("year in review plays: the year, then vs now, our questions, months, awards, love notes", await page.evaluate(() => ["rv-intro", "rv-then", "rv-questions",
    "rv-months", "rv-awards", "rv-notes"].every((c) => document.querySelector(`#review .${c}`))), await page.evaluate(() => [...document.querySelectorAll("#review .rv-slide")].map((s) => s.className).join(" | ")));
  t("the year's questions show both photos", await page.evaluate(() => document.querySelectorAll("#review .rv-q .rv-two img").length >= 2));
  t("the awards name a winner", await page.evaluate(() => /Early bird|Reaction royalty|Chatterbox|Voice of the year|Mood of the year/.test(document.querySelector("#review .rv-awards").textContent)));
  t("music plays with it, and the sound button turns it off", await page.evaluate(() => { const r = document.getElementById("review"); const was = !r.classList.contains("muted");
    r.querySelector("[data-rv=sound]").click(); return was && r.classList.contains("muted"); }));
  t("the last slide stays, with Save our year", await page.evaluate(() => { const r = document.getElementById("review"); const s = [...r.querySelectorAll(".rv-slide")];
    for (let i = 0; i < s.length - 1; i++) r.querySelector(".rv-stage").dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: innerWidth - 5 }));
    return !!document.getElementById("review") && s.at(-1).classList.contains("on") && !!r.querySelector(".rv-end.on [data-rv=save]"); }));
  t("the year story is called Our <year> (not \"in review\")", await page.evaluate(async () => { const c = String((await import("/js/app/review.js")).reviewCard());
    return /Our \d{4}/.test(c) && !/in review/.test(c); }));
  t("Save our year makes the collage", await page.evaluate(async () => {
    window.__saved = null; const save = (await import("/js/app/save-photos.js")); // saveBlob downloads in a test browser: catch the link
    const orig = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { window.__saved = this.download; };
    document.querySelector("#review [data-rv=save]").click();
    for (let i = 0; i < 60 && !window.__saved; i++) await new Promise((r) => setTimeout(r, 100));
    HTMLAnchorElement.prototype.click = orig; return !!save && /our-\d{4}\.jpg$/.test(window.__saved || "");
  }));
  await page.click("#review [data-rv=close]");
  t("year in review closes", !(await page.$("#review")));
  await page.click(".days .day-row >> nth=1"); await page.waitForSelector("#overlay .tile-btn[data-action=open-viewer]");
  await page.click("#overlay .tile-btn[data-action=open-viewer] >> nth=0"); await page.waitForSelector("#viewer.open");
  t("the viewer shows the question under a main photo", !!(await page.textContent("#viewer .v-question")).trim());
  await page.click("[data-action=viewer-close]"); await page.evaluate(async () => (await import("/js/app/compose.js")).closeOverlay());
  t("milestones you don't have yet show too", await page.$$eval(".ms-row .badge", (b) => b.length) === 43 && await page.$$eval(".ms-row .badge.next", (b) => b.length) > 1);
  t("the new milestones count love notes, check-ins, notes and more", await page.evaluate(async () => {
    const { milestoneStats } = await import("/js/app/cards.js"); const { state } = await import("/js/app/state.js");
    const s = milestoneStats();
    return s.notes === state.notes.length && s.moods > 0 && s.dayNotes === state.dayNotes.length && s.months >= 0 && typeof s.holidays === "number";
  }));
  await page.evaluate(() => document.querySelector(".ms-row .badge.next").click());
  t("tapping a badge shows how close you are", /of \d/.test(await page.$eval(".ms-page", (e) => e.innerText).catch(() => "")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  await page.evaluate(() => document.querySelector(".ms-row .badge:not(.next)").click());
  t("an earned badge shows the day it was earned", /Earned 🎉 on \w+ \d+, \d{4}/.test(await page.$eval(".ms-status", (e) => { const c = e.cloneNode(true); c.querySelectorAll(".em").forEach((i) => i.replaceWith(i.getAttribute("aria-label"))); return c.innerText; }).catch(() => "")), await page.$eval(".ms-status", (e) => e.innerText).catch(() => ""));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  t("a medal once earned stays, even if its count goes back down", await page.evaluate(async () => {
    const { milestonesCard, MS_KEY } = await import("/js/app/cards.js");
    const had = localStorage.getItem(MS_KEY);
    localStorage.setItem(MS_KEY, JSON.stringify([...(JSON.parse(had) || []), "mood100"])); // earned once, 100 moods then
    const box = document.createElement("div"); box.innerHTML = String(milestonesCard());
    localStorage.setItem(MS_KEY, had);
    return !!box.querySelector('.badge:not(.next)[data-id="mood100"]');
  }));
  // her cycle: logged in Settings, shown on the month when switched on
  await page.click("[data-tab=settings]"); await page.click("[data-fold$=Us]"); await page.waitForSelector(".cycle-settings");
  await page.evaluate(() => document.querySelector(".cycle-settings h2").click());
  const ago = (n) => page.evaluate((k) => { const d = new Date(); d.setDate(d.getDate() - k); return d.toLocaleDateString("en-CA"); }, n); // the phone's day, not this computer's
  await page.fill("[data-cycle-date]", await ago(30)); await page.click("[data-action=cycle-add]"); await page.waitForSelector(".cy-chip");
  await page.fill("[data-cycle-date]", await ago(2)); await page.click("[data-action=cycle-add]"); await page.waitForFunction(() => document.querySelectorAll(".cy-chip").length === 2);
  t("cycle logged", (await db()).cycle_starts?.length === 2);
  const thisMonth = () => page.evaluate(async () => { const d = new Date(Date.now() - 864e5), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const card = () => document.querySelector(`.recaps [data-action=open-recap][data-key="${k}"]`);
    if (!card()) { document.querySelector(`.recaps .older-year[data-year="${d.getFullYear()}"]`)?.click(); await new Promise((r) => setTimeout(r, 300)); } // January: last year is folded
    card().click(); }); // yesterday's month: on the 1st this month has no photos yet; later months show while the cycle does
  await page.click("[data-tab=memories]"); await page.click("[data-action=mem-view][data-view=months]"); await thisMonth();
  t("cycle hidden until switched on", !(await page.$("#overlay .cal-cell[class*=cy-]")));
  await page.click("#overlay [data-action=recap-all]"); await page.waitForTimeout(700);
  // at the top half, or on screen when the page can't scroll that far (a short month: Jan 2 on her phone's screen size)
  t("the photo count jumps to all the photos", await page.$eval("#overlay .recap-all", (h) => { const r = h.getBoundingClientRect(), s = h.closest(".sheet");
    const atEnd = !s || s.scrollTop + s.clientHeight >= s.scrollHeight - 2;
    return r.top >= 0 && (r.top < innerHeight / 2 || (atEnd && r.bottom <= innerHeight)); }));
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
  t("only she can log it", await page.evaluate(async () => { const { api } = await import("/js/app/state.js"); api.db.cycle_starts.forEach((r) => { r.user_id = "demo-partner"; }); api.save(); try { await api.addCycleStart("2026-01-01"); return false; } catch { return true; } }));
  // month → mood calendar → day note
  await page.click("[data-action=mem-view][data-view=months]");
  await thisMonth();
  await page.waitForSelector(".sheet .mood-grid");
  // the spot is read and the day tapped in one step: a click from outside can scroll the sheet again first on a slow
  // machine, and then the app (rightly) comes back to where the tap really was, not to what was read
  const tappedAt = await page.$eval(".sheet .mood-grid", (g) => { g.scrollIntoView(); const at = g.closest(".sheet-scroll").scrollTop;
    g.querySelector("button.mood-cell").click(); return at; }); // the 1st: always a day that has come, even on the 1st or 2nd await page.waitForSelector("[data-action=day-note-edit]");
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
  // (the sheet's pictures load after it's drawn, so the spot can take a moment to be reachable on a busy phone)
  const landed = await page.waitForFunction((at) => Math.abs(document.querySelector("#overlay .sheet-scroll").scrollTop - at) < 30, tappedAt, { timeout: 10000 })
    .then(() => true, () => false);
  t("Back lands on the same spot, not the top", tappedAt > 50 && landed, `landed at ${await page.$eval("#overlay .sheet-scroll", (e) => e.scrollTop)}, tapped at ${tappedAt}`);
  // both writing the same day's note: the second save doesn't write over the first, it keeps both
  await page.click(".sheet button.mood-cell >> nth=1"); await page.waitForSelector("[data-action=day-note-edit]");
  await page.click("[data-action=day-note-edit]"); await page.fill("#day-note-text", "Movie night");
  await page.evaluate(async () => { const { api } = await import("/js/app/state.js"); const d = document.getElementById("day-note").dataset.day;
    (api.db.day_notes ||= []).push({ id: "dn-them", day: d, body: "Tacos and a walk", drawing: null, updated_by: "demo-partner",
      created_at: new Date().toISOString(), updated_at: new Date().toISOString() }); api.save(); });
  await page.click("[data-action=day-note-save]"); await page.waitForTimeout(300);
  t("a note they saved meanwhile isn't written over", await page.evaluate(() => JSON.parse(localStorage.getItem("daily-us-demo")).day_notes.some((n) => n.body === "Tacos and a walk")));
  t("both versions are in the box to tidy up", /Tacos and a walk[\s\S]*Movie night/.test(await page.inputValue("#day-note-text")));
  await page.click("[data-action=day-note-save]");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).day_notes.some((n) => /Tacos and a walk\s+Movie night/.test(n.body)));
  t("saving again keeps both", true);
  await page.click("[data-action=day-back]"); await page.waitForSelector(".sheet .mood-grid");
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
  // a day's own row before today (by nth it counted the On this day cards too, which come and go with the date: on some
  // days it opened Today, with nothing of yours to tap yet; v360 audit)
  await page.click("[data-action=mem-view][data-view=days]");
  const before = await page.evaluate(async () => (await import("/js/app/helpers.js")).today());
  await page.click(`.day-row[data-action=open-day]:not([data-day="${before}"]) >> nth=0`);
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
