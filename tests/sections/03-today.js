// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: today
const { section } = require("../lib");

section("today", async ({ ctx, page, t, go, db, img, base }) => {
  await go();
  t("question of the day", !!(await page.$(".question b")));
  t("on this day shows a photo from each of you", (await page.$$eval(".otd-item", (a) => a.map((x) => x.querySelectorAll("img").length)).catch(() => [])).some((n) => n === 2));
  t("countdown", /See each other/.test(await page.$eval(".cd", (e) => e.innerText).catch(() => "")));
  const hms = () => page.$eval(".cd-hms, .cd-hms-only", (e) => e.textContent).catch(() => "");
  const h1 = await hms();
  const moved = await page.waitForFunction((was) => document.querySelector(".cd-hms, .cd-hms-only")?.textContent !== was, h1, { timeout: 4000 })
    .then(() => true, () => false); // the next second, however busy the phone is
  t("countdown ticks hours, minutes and seconds", /^\d+h \d\dm \d\ds$/.test(h1) && moved, h1);
  t("leaving without today's photo puts the heart on the app icon; with it, not", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js");
    let set = 0; navigator.setAppBadge = async () => { set++; };
    const hide = () => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); };
    const mine = state.photos.filter((p) => p.day === today() && p.user_id === state.userId);
    state.photos = state.photos.filter((p) => !mine.includes(p)); hide(); const without = set;
    state.photos.push(...mine, ...(mine.length ? [] : [{ id: "x", day: today(), user_id: state.userId, path: "x" }])); set = 0; hide();
    state.photos = state.photos.filter((p) => p.id !== "x");
    return without === 1 && set === 0;
  }));
  t("opening the app keeps the reminder until today's photo is in", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js"), { clearNotifications } = await import("/js/app/events.js");
    const closed = []; const fake = (tag) => ({ tag, close: () => closed.push(tag) });
    const reg = { getNotifications: async (o) => [fake("reminder"), fake("posted")].filter((n) => !o?.tag || n.tag === o.tag) };
    Object.defineProperty(navigator, "serviceWorker", { value: { getRegistration: async () => reg, addEventListener() {} }, configurable: true });
    const mine = state.photos.filter((p) => p.day === today() && p.user_id === state.userId);
    state.photos = state.photos.filter((p) => !mine.includes(p)); await clearNotifications(); const before = closed.join();
    state.photos.push(...mine, ...(mine.length ? [] : [{ id: "x", day: today(), user_id: state.userId, path: "x" }])); closed.length = 0; await clearNotifications();
    state.photos = state.photos.filter((p) => p.id !== "x");
    return before === "posted" && closed.includes("reminder");
  }));
  t("question, mood and sticker emoji use the Look's art; other text stays text", await page.evaluate(async () => {
    const { emojiArt, setLook, look } = await import("/js/features/look.js"), { render } = await import("/js/app/views.js");
    const was = look("icons"); setLook("icons", "satin"); render();
    const ok = !!document.querySelector(".question b .em") && /emoji-satin/.test(emojiArt("😊")) && /icons-satin/.test(emojiArt("📸"))
      && String(emojiArt("<b>")) === "&lt;b&gt;";
    setLook("icons", was); render();
    return ok;
  }));
  t("countdowns: a heading like the bucket list, the next two show, the rest scroll into view", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { render } = await import("/js/app/views.js");
    const extra = [{ id: "cd-a", title: "Trip", emoji: "✈️", day: "2099-01-01" }, { id: "cd-b", title: "Party", emoji: "🎉", day: "2099-02-01" },
      { id: "cd-c", title: "Beach", emoji: "🏖️", day: "2099-03-01" }];
    state.countdowns.push(...extra); render();
    await new Promise((r) => setTimeout(r, 50));
    const card = document.querySelector(".countdowns"), box = card.querySelector(".cd-scroll"), rows = box?.querySelectorAll(".cd") || [];
    const shown = [...rows].filter((r) => r.getBoundingClientRect().bottom <= box.getBoundingClientRect().bottom + 1).length;
    const ok = rows.length === 4 && shown === 2 && getComputedStyle(box).overflowY === "auto" && box.scrollHeight > box.clientHeight
      && card.querySelector(".cd-head[data-action=manage-countdowns]") && /4 coming up/.test(card.querySelector(".cd-head").textContent)
      && !card.querySelector(".scroll-more") && card.querySelector(".cd-head").getBoundingClientRect().width >= card.getBoundingClientRect().width - 1;
    state.countdowns = state.countdowns.filter((c) => !extra.includes(c)); render();
    return ok;
  }));
  t("painted lock loads its unlock clip and still opens", await page.evaluate(async () => {
    const lock = await import("/js/features/lock.js"), was = localStorage.getItem("daily-us-lock-art");
    (await import("/js/features/lock-art.js")).setLockArt("satin"); lock.previewLock();
    let clip = null;
    for (let i = 0; i < 40 && !(clip = document.querySelector("#lock .lk-clip"))?.src; i++) await new Promise((r) => setTimeout(r, 100));
    const loaded = /^blob:/.test(clip?.src || "");
    document.querySelector("#lock .lk-photo").click();
    for (let i = 0; i < 80 && document.getElementById("lock"); i++) await new Promise((r) => setTimeout(r, 100));
    const gone = !document.getElementById("lock") && !document.body.classList.contains("locked");
    if (was) localStorage.setItem("daily-us-lock-art", was); else localStorage.removeItem("daily-us-lock-art");
    return loaded && gone;
  }));
  t("lock screen shows the next countdown, ticking", await page.evaluate(async () => {
    (await import("/js/features/lock.js")).previewLock();
    await new Promise((r) => setTimeout(r, 300));
    const cd = document.querySelector("#lock .lk-cd"); const a = cd?.querySelector("b").textContent;
    await new Promise((r) => setTimeout(r, 1100));
    const jan1 = new Date().getMonth() === 0 && new Date().getDate() === 1; // New Year's Day: the greeting instead (checked below)
    const ok = cd && !cd.hidden && (jan1 ? /Happy New Year!/.test(cd.textContent) : /See each other in/.test(cd.textContent) && /^\d+d \d+h \d+m$/.test(a));
    document.getElementById("lock").remove(); document.body.classList.remove("locked");
    return ok;
  }));
  await page.evaluate(() => document.querySelector("[data-action=manage-countdowns]").click());
  t("under a day shows no '0 days'", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { render } = await import("/js/app/views.js");
    // two hours from now (the next day's date if that's past midnight), so it's under a day whatever the time
    const at = new Date(Date.now() + 2 * 3600e3), p2 = (n) => String(n).padStart(2, "0");
    const c = { id: "soon", title: "Soon", emoji: "💕", day: `${at.getFullYear()}-${p2(at.getMonth() + 1)}-${p2(at.getDate())}`, at_time: `${p2(at.getHours())}:${p2(at.getMinutes())}:00` };
    state.countdowns.push(c); render();
    const txt = [...document.querySelectorAll(".cd")].find((e) => /Soon/.test(e.innerText))?.innerText || "";
    state.countdowns = state.countdowns.filter((x) => x !== c); render();
    return /\dh \d\dm/.test(txt) && !/0\s*days/.test(txt);
  }));
  await page.evaluate(() => document.querySelector("[data-action=new-countdown]").click());
  t("countdown form has a time", !!(await page.$("[data-countdown-form] input[name=at_time]")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=manage-countdowns]").click());
  await page.evaluate(() => document.querySelector(".cd-acts [data-action=edit-countdown]").click());
  t("countdown edit form has one way back (Back at the top, no Cancel)", await page.evaluate(() => document.querySelectorAll("#overlay [data-action=manage-countdowns]").length === 1
    && !!document.querySelector(".sheet-head [data-action=manage-countdowns]")));
  await page.fill("[data-countdown-form] input[name=title]", "Date night");
  await page.fill("[data-countdown-form] input[name=at_time]", "19:30");
  await page.evaluate(() => document.querySelector("[data-countdown-form] [type=submit]").click());
  await page.waitForTimeout(400);
  t("countdown can be edited", await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); return state.countdowns.length === 1 && state.countdowns[0].title === "Date night" && state.countdowns[0].at_time?.startsWith("19:30"); }));
  await page.evaluate(() => document.querySelector(".cd-acts [data-action=edit-countdown]").click());
  await page.fill("[data-countdown-form] input[name=at_time]", "20:15");
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  await page.waitForTimeout(400);
  t("Done saves a changed countdown", await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); return state.countdowns[0].at_time?.startsWith("20:15") && !document.querySelector("[data-countdown-form]"); }));
  await page.evaluate(async () => (await import("/js/app/cards.js")).manageCountdowns());
  t("the list has a New countdown button and no form", !!(await page.$("[data-action=new-countdown]")) && !(await page.$("[data-countdown-form]"))
    && await page.evaluate(() => document.querySelector("details.cd-coming")?.open && /Coming up/.test(document.querySelector(".cd-coming summary").textContent)));
  await page.evaluate(() => document.querySelector("[data-action=new-countdown]").click());
  t("New countdown opens the form on its own screen, with Back", !!(await page.$("[data-countdown-form]:not([data-id])")) && !(await page.$("details.cd-coming"))
    && !!(await page.$(".sheet-head [data-action=manage-countdowns]")));
  t("countdown form has a hidden message", !!(await page.$("[data-countdown-form] textarea[name=secret]")) && !!(await page.$("[data-countdown-form] input[name=secret_photo]")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js");
    state.countdowns.push({ id: "now", title: "Christmas", emoji: "🎄", day: today(), at_time: "00:00:00", created_by: "demo-partner" });
    const { api } = await import("/js/app/state.js");
    api.db.countdown_secrets = [{ countdown_id: "now", user_id: "demo-partner", body: "Merry Christmas my love" }, { countdown_id: "now", user_id: "demo-me", body: "Love you more" }];
    state.cdSurprises = await api.surpriseOwners();
    state.countdowns.push({ id: "theirs", title: "Trip", emoji: "✈️", day: "2099-01-01", created_by: "demo-partner" });
    (await import("/js/app/state.js")).api.db.countdowns.push({ id: "theirs", title: "Trip", emoji: "✈️", day: "2099-01-01", created_by: "demo-partner" });
    (await import("/js/app/views.js")).render();
  });
  await page.waitForSelector(".cd-party", { timeout: 8000 }).catch(() => {});
  t("a countdown hitting zero celebrates", /Christmas/.test(await page.textContent(".cd-party").catch(() => "")));
  // at 12:30 am whatever the time now: a countdown set for midnight goes off at midnight, not at 4 am (v338: the events
  // rule "yesterday's stays up until 4 am" kept it waiting, so New Year's would have celebrated at 4 am)
  { const c2 = await ctx.browser().newContext({ serviceWorkers: "block" }); await c2.clock.install({ time: new Date("2027-01-01T00:30:00") });
    const p2 = await c2.newPage(); await p2.goto(`${base}/?demo`, { timeout: 30000 }); await p2.waitForSelector(".tabbar", { timeout: 15000 });
    await p2.evaluate(async () => { const { state } = await import("/js/app/state.js");
      state.countdowns.push({ id: "ny", title: "New Year", emoji: "🎉", day: "2027-01-01", at_time: "00:00:00", created_by: "demo-partner" });
      (await import("/js/app/views.js")).render(); });
    await p2.clock.runFor(3000);
    t("a midnight countdown celebrates at midnight (checked at 12:30 am)", /New Year/.test(await p2.textContent(".cd-party").catch(() => "")));
    await c2.close(); }
  await page.click(".cd-party [data-action=cd-surprise]");
  await page.waitForSelector(".cd-surprise");
  // his photo (v357): Apple's "Photo Library / Take Photo / Choose Files" menu; his ask: "just lets you take a picture to
  // match the rest of the app". So on the iPhone both open the camera, and "From library" (several) sits under them
  t("a finished countdown: Add photo and Add video open the camera (iPhone), From library under them, all tagged to the event", await page.evaluate(async () => {
    const { today } = await import("/js/app/helpers.js"), { isAndroid } = await import("/js/app/media.js");
    const labels = [...document.querySelectorAll(".cd-photos .event-adds .add-more")].map((l) => l.textContent.trim());
    const named = /Add photo/.test(labels[0]) && /Add video/.test(labels[1]);
    if (isAndroid) { // buttons that ask Camera or Album first
      const bs = [...document.querySelectorAll(".cd-photos [data-action=event-source]")];
      return named && bs.length === 2 && bs.every((x) => x.dataset.countdown === "now" && x.dataset.day === today())
        && bs[0].dataset.kind === "photo" && bs[1].dataset.kind === "video";
    }
    const ins = [...document.querySelectorAll(".cd-photos input[data-pick-extra]")];
    const [ph, vd] = [ins.find((x) => x.accept === "image/*"), ins.find((x) => x.accept === "video/*")];
    const lib = document.querySelector(".cd-photos .lib-link input[data-pick-extra]");
    return named && !!ph && !!vd && [ph, vd].every((x) => x.getAttribute("capture") === "environment" && x.dataset.countdown === "now")
      && ph.dataset.day === today() && !!lib && lib.multiple && !lib.hasAttribute("capture") && /image/.test(lib.accept) && /video/.test(lib.accept)
      && lib.dataset.countdown === "now" && lib.dataset.day === today(); }));
  t("on Android, Add photo asks Camera or Album (both tagged to the event), and Cancel goes back to it", await page.evaluate(async () => {
    (await import("/js/app/media.js")).openEventSource("photo", "2026-01-01", "now");
    await new Promise((r) => setTimeout(r, 300));
    const ins = [...document.querySelectorAll(".take-choice input")];
    const ok = ins.length === 2 && ins.every((x) => x.dataset.countdown === "now" && x.accept === "image/*") && ins.some((x) => x.hasAttribute("capture"));
    document.querySelector("[data-action=event-back]").click();
    await new Promise((r) => setTimeout(r, 400));
    return ok && !!document.querySelector(".cd-photos"); }));
  t("a video added through a countdown stays with the event", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), m = await import("/js/app/media.js");
    const cv = document.createElement("canvas"); cv.width = cv.height = 8; const poster = await new Promise((r) => cv.toBlob(r, "image/jpeg"));
    await m.addVideo({ poster, video: { blob: new Blob(["x"], { type: "video/mp4" }), type: "video/mp4", ext: "mp4" } }, (await import("/js/app/helpers.js")).today(), null, "now");
    const v = state.eventPhotos.find((e) => e.video_path && e.countdown_id === "now");
    return !!v && !state.extras.some((e) => e.id === v.id); }));
  t("an event still shows until 4 am the next day", await page.evaluate(async () => {
    const cards = await import("/js/app/cards.js"), real = Date.now;
    const at = (h) => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(h, 0, 0, 0); return d.getTime(); };
    Date.now = () => at(3) - 60000; const before = cards.eventToday();
    Date.now = () => at(4); const after = cards.eventToday();
    Date.now = real;
    const { today } = await import("/js/app/helpers.js");
    return before === today() && after !== today(); }));
  const ev = await page.evaluate(async () => {
    const { state, api } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js"), store = await import("/js/app/store.js");
    const views = await import("/js/app/views.js"), ep = await import("/js/app/event-photos.js");
    const mine = state.photos.find((p) => p.user_id === state.userId), dayOf = mine?.day || today();
    const row = (id, cd, home = false) => ({ id, day: dayOf, user_id: state.userId, path: `${id}.jpg`, created_at: new Date().toISOString(),
      countdown_id: cd, on_home: home });
    const was = store.allExtras(), photosWas = state.photos;
    // on a day whose own photo is up, picked event photos go straight on (waiting is checked below)
    api.db.extras = [...(api.db.extras || []), row("ev-1", "now"), row("ev-2", "now", true)];
    store.setExtrasRows([...was, row("ev-1", "now"), row("ev-2", "now", true)]);
    const onDay = state.extras.map((e) => e.id), inEvent = state.eventPhotos.map((e) => e.id);
    const part = String(ep.eventPart(state.countdowns.find((c) => c.id === "now")));
    const btnMine = String(ep.dayButton({ ...row("ev-1", "now") })), btnTheirs = String(ep.dayButton({ ...row("ev-1", "now"), user_id: "demo-partner" }));
    const btnNormal = String(ep.dayButton({ ...row("n-1", null) }));
    await ep.actions["event-day"]({ dataset: { id: "ev-1" } });
    const savedNow = state.extras.some((e) => e.id === "ev-1") && state.eventPhotos.some((e) => e.id === "ev-1" && e.on_home);
    await ep.actions["event-day"]({ dataset: { id: "ev-1" } });
    const offAgain = !state.extras.some((e) => e.id === "ev-1") && state.eventPhotos.some((e) => e.id === "ev-1");
    const tabs = String(views.memoriesSwitcher()), list = String(ep.viewEvents());
    // after midnight the event's photos belong to the new day: a picked one waits for that day's first photo
    state.photos = photosWas.filter((p) => !(p.user_id === state.userId && p.day === "2099-02-02"));
    store.setExtrasRows([...was, { ...row("ev-3", "now", true), day: "2099-02-02" }]);
    const waits = !state.extras.some((e) => e.id === "ev-3") && /Waiting for the day/.test(String(ep.dayButton(state.eventPhotos.find((e) => e.id === "ev-3"))));
    state.photos = [...state.photos, { id: "main-2099", user_id: state.userId, day: "2099-02-02", path: "y.jpg" }];
    store.resplitExtras();
    const thenShows = state.extras.some((e) => e.id === "ev-3") && state.eventPhotos.some((e) => e.id === "ev-3");
    const vw = await import("/js/app/viewer.js");
    vw.openViewer([{ ...row("ev-1", "now"), path: photosWas[0]?.path, kind: "extra" }], 0);
    await new Promise((r) => setTimeout(r, 300));
    const acts = document.querySelector(".v-actions");
    const noPups = !!acts && !acts.querySelector("[data-action=pup-tag]") && acts.querySelector(".va")?.dataset.action === "event-day";
    vw.closeViewer();
    state.photos = photosWas;
    store.setExtrasRows(was);
    return { onDay, inEvent, part, btnMine, btnTheirs, btnNormal, savedNow, offAgain, tabs, list, waits, thenShows, noPups };
  });
  t("event photos stay off the day unless saved to it", !ev.onDay.includes("ev-1") && ev.onDay.includes("ev-2") && ev.inEvent.includes("ev-1") && ev.inEvent.includes("ev-2"));
  t("the countdown shows its event photos, Add and See all", /ev-1/.test(ev.part) && /ev-2/.test(ev.part) && /data-countdown="now"/.test(ev.part) && /event-open/.test(ev.part));
  t("Save to home: only on your own event photos", /Save to home/.test(ev.btnMine) && !ev.btnTheirs && !ev.btnNormal);
  t("Save to home puts it on home (still in the event), and back off", ev.savedNow && ev.offAgain);
  t("event photos have no Pups button, and Save to home comes first", ev.noPups);
  t("a picked event photo from after midnight waits for that day's first photo, then shows as an extra", ev.waits && ev.thenShows);
  const adv = await page.evaluate(async () => {
    const { state, api } = await import("/js/app/state.js"), store = await import("/js/app/store.js"), ep = await import("/js/app/event-photos.js");
    const helpers = await import("/js/app/helpers.js"), cards = await import("/js/app/cards.js"), review = await import("/js/app/review.js");
    const mine = state.photos.find((p) => p.user_id === state.userId);
    const row = { id: "ev-r", day: mine.day, user_id: state.userId, path: mine.path, created_at: new Date().toISOString(), countdown_id: "now", on_home: false };
    const was = store.allExtras(), rxWas = state.reactions;
    api.db.extras = [...(api.db.extras || []), row]; store.setExtrasRows([...was, row]);
    const found = !!helpers.findItem("ev-r", "extra") && !!store.findExtra("ev-r");
    const before = cards.milestoneStats().reactions;
    store.addRow("reactions", { id: "rx-ev", item_id: "ev-r", user_id: state.userId, emoji: "❤️", created_at: new Date().toISOString() });
    const notCounted = cards.milestoneStats().reactions === before && ep.eventStats().reactions >= 1;
    const medals = ep.eventMedals(), firstAdv = medals.find((m) => m.id === "x-balloons")?.got && medals.find((m) => m.id === "x-cheers")?.got;
    const list = String(ep.viewEvents()), card = /Our adventures/.test(list) && /Adventure medals/.test(list);
    (await import("/js/app/adventures.js")).playAdventures();
    await new Promise((r) => setTimeout(r, 300));
    const plays = !!document.querySelector("#review .rv-slide.on") && /Our adventures/.test(document.querySelector("#review").textContent);
    review.closeReview();
    const our = /Our \d{4}/.test(String(review.reviewCard())) && !/in review/.test(String(review.reviewCard()));
    state.reactions = rxWas; store.setExtrasRows(was);
    return { found, notCounted, firstAdv, card, plays, our };
  });
  t("hearts and comments find an event-only photo (they stay on it)", adv.found);
  t("event reactions count in the event medals, not the regular milestones", adv.notCounted);
  t("event medals are earned from event photos", adv.firstAdv);
  t("Memories → Events has Our adventures and the Adventure medals", adv.card);
  t("Our adventures plays like the year story", adv.plays);
  t("Memories has an Events tab listing the event", /data-view="events"/.test(ev.tabs) && /Christmas/.test(ev.list));
  t("both of your surprises open", /Merry Christmas my love[\s\S]*Love you more/.test(await page.textContent(".cd-surprise").catch(() => "")) && !(await page.$(".cd-party")));
  // answering their surprise: a box under theirs, none under yours (which waits for their answer)
  t("you can answer their surprise", (await page.$$(".cd-surprise form[data-cd-reply] textarea")).length === 1);
  t("yours waits for their answer", /No answer from .* yet/.test(await page.textContent(".cd-surprise")));
  await page.fill(".cd-surprise form[data-cd-reply] textarea", "Best surprise ever 🥰");
  await page.click(".cd-surprise [data-action=cd-reply]");
  await page.waitForFunction(() => /Change my answer/.test(document.querySelector(".cd-surprise")?.textContent || ""), null, { timeout: 5000 }).catch(() => {});
  t("your answer is sent and kept (you can change it)", await page.evaluate(() => /Change my answer/.test(document.querySelector(".cd-surprise").textContent)
    && document.querySelector(".cd-surprise textarea").value === "Best surprise ever 🥰"
    && JSON.parse(localStorage.getItem("daily-us-demo")).countdown_replies?.some((r) => r.body === "Best surprise ever 🥰" && r.user_id === "demo-me" && r.to_user !== "demo-me")));
  t("no answer box before the database can keep them", await page.evaluate(async () => {
    const st = await import("/js/app/store.js"), { state } = await import("/js/app/state.js"), id = document.querySelector("form[data-cd-reply]").dataset.cdReply;
    const was = state.cdReplies; st.setRows("cdReplies", null); await (await import("/js/app/cards.js")).openSurprise(id);
    const none = !document.querySelector(".cd-reply"); st.setRows("cdReplies", was); await (await import("/js/app/cards.js")).openSurprise(id); return none; }));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  t("celebrates only once", await page.evaluate(async () => { (await import("/js/app/views.js")).render(); await new Promise((r) => setTimeout(r, 1200)); return !document.querySelector(".cd-party"); }));
  t("the surprise stays on the countdown", !!(await page.$(".cd [data-action=cd-surprise]")));
  t("moved to a new time, it goes off again then", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), c = state.countdowns.find((x) => x.id === "now");
    c.at_time = "00:01:00"; (await import("/js/app/views.js")).render();
    for (let i = 0; i < 40 && !document.querySelector(".cd-party"); i++) await new Promise((r) => setTimeout(r, 100));
    const ok = /Christmas/.test(document.querySelector(".cd-party")?.textContent || "");
    document.querySelector(".cd-party [data-action=cd-party-close]")?.click(); return ok; }));
  await page.evaluate(() => document.querySelector(".countdowns .cd[data-id=theirs]").click());
  t("tapping a countdown on Today opens it to look at first, Edit on top", !(await page.$("[data-countdown-form]"))
    && await page.evaluate(() => !!document.querySelector(".cd-view .cd-n[data-at]") && /Trip/.test(document.querySelector(".sheet-head b").textContent)
      && !!document.querySelector(".sheet-head [data-action=edit-countdown][data-id=theirs]")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=edit-countdown]").click());
  t("Edit opens it to change", !!(await page.$("[data-countdown-form][data-id=theirs]")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  // a countdown that's been reached opens locked: what was said shows, Edit is on top
  const locked = async () => page.evaluate(() => !!document.querySelector(".cd-surprise") && !document.querySelector("[data-countdown-form]")
    && /Merry Christmas my love/.test(document.querySelector(".cd-surprise").textContent) && !!document.querySelector(".sheet-head [data-action=edit-countdown][data-id=now]"));
  await page.evaluate(() => document.querySelector(".countdowns .cd[data-id=now]").click());
  await page.waitForSelector(".cd-surprise", { timeout: 5000 }).catch(() => {});
  t("a reached countdown on Today opens locked, Edit on top", await locked());
  await page.evaluate(async () => (await import("/js/app/cards.js")).manageCountdowns());
  t("past dates sit at the bottom, folded in Our past dates", await page.evaluate(() => {
    const past = document.querySelector("details.cd-past"), coming = document.querySelector("details.cd-coming");
    return !!past && !past.open && /Our past dates/.test(past.querySelector("summary").textContent) && !!past.querySelector("[data-action=view-countdown][data-id=now]")
      && !coming.querySelector("[data-id=now]") && !!(coming.compareDocumentPosition(past) & Node.DOCUMENT_POSITION_FOLLOWING);
  }));
  await page.evaluate(() => { document.querySelector("details.cd-past").open = true; document.querySelector(".cd-past [data-action=view-countdown]").click(); });
  await page.waitForSelector(".cd-surprise", { timeout: 5000 }).catch(() => {});
  t("a past date opens locked, with the surprises and the answer", await locked()
    && await page.evaluate(() => document.querySelector(".cd-surprise textarea")?.value === "Best surprise ever 🥰" && !!document.querySelector(".sheet-head [data-action=manage-countdowns]")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=edit-countdown]").click());
  t("Edit on top opens it to change", !!(await page.$("[data-countdown-form][data-id=now]")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  t("you can hide a message in a countdown your partner made", await page.evaluate(async () => { (await import("/js/app/cards.js")).manageCountdowns("theirs"); return !!document.querySelector("[data-countdown-form] textarea[name=secret]"); }));
  await page.fill("[data-countdown-form] textarea[name=secret]", "See you soon 💕");
  await page.evaluate(() => document.querySelector("[data-countdown-form] [type=submit]").click());
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).countdown_secrets?.some((x) => x.countdown_id === "theirs" && x.body === "See you soon 💕"), null, { timeout: 5000 }).catch(() => {});
  t("your surprise is saved as yours", await page.evaluate(() => JSON.parse(localStorage.getItem("daily-us-demo")).countdown_secrets?.some((x) => x.countdown_id === "theirs" && x.user_id === "demo-me")));
  t("it shows as a surprise from you", /surprise from you/.test(await page.textContent(".countdowns").catch(() => "")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); state.countdowns = state.countdowns.filter((x) => x.id !== "now" && x.id !== "theirs"); (await import("/js/app/views.js")).render(); });
  t("sealed love note", !!(await page.$(".note.sealed, .note.locked")));
  t("Sam's photo locked", !!(await page.$(".pair .tile.locked")));
  t("lock art: steam on Sam's", await page.$eval(".pair .lock", (e) => e.classList.contains("art-steam")).catch(() => false));
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); state.members.forEach((m) => { m.display_name = "Alex"; }); (await import("/js/app/views.js")).render(); });
  t("renaming doesn't change the art", await page.$eval(".pair .lock", (e) => e.classList.contains("art-steam")).catch(() => false));
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); state.covers = { "demo-partner": "key" }; (await import("/js/app/views.js")).render(); });
  t("art follows the account's cover", await page.$eval(".pair .lock", (e) => e.classList.contains("art-key")).catch(() => false));
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); state.covers = { "demo-me": "key", "demo-partner": "steam" }; });
  // weather line → sheet → ping
  t("weather line", !!(await page.$(".wx-line")));
  // the weather line's sayings: every weather, together and apart, day and night, every season
  const wx = await page.evaluate(async () => {
    const W = await import("/js/app/weather.js"), S = await import("/js/app/weather-sayings.js");
    const n = (await import("/js/app/helpers.js")).partnerName();
    const at = (town, sky, temp = 60, rain = 0, day = true) => ({ town, sky, temp, rain, day });
    const here = (...x) => at("Maple Grove, FL", ...x), there = (...x) => at("Far Away, CA", ...x);
    const say = (a, b) => W.weatherWords(a, b);
    const fill = (l, d = 0) => l.replaceAll("{n}", n).replaceAll("{d}", String(d));
    const { today } = await import("/js/app/helpers.js"), season = S.SEASONS[S.seasonOf(today())];
    const from = (kind, side, w, d = 0) => [...(side === "together" || side === "apart" ? [...S.SAYINGS[kind][side], ...(season.kinds.includes(kind) ? season[side] : [])]
      : kind === "warmer" || kind === "cooler" ? S.SAYINGS[kind] : S.SAYINGS[kind][side])].map((l) => fill(l, d)).includes(w.text);
    const out = {};
    const kinds = [["storm", "Thunderstorms"], ["snow", "Light Snow"], ["fog", "Patchy Fog"], ["wind", "Breezy"], ["sun", "Sunny"], ["calm", "Partly Cloudy"]];
    out.together = kinds.every(([k, sky]) => from(k, "together", say(here(sky), here(sky))));
    out.apart = kinds.every(([k, sky]) => from(k, "apart", say(here(sky), there(sky))));
    out.rain = from("rain", "together", say(here("Rain", 60, 90), here("Rain", 60, 90))) && from("rain", "apart", say(here("Rain", 60, 90), there("Rain", 60, 90)));
    out.oneSide = from("storm", "them", say(here("Sunny"), there("Thunderstorms"))) && from("storm", "you", say(here("Thunderstorms"), there("Sunny")))
      && from("snow", "them", say(here("Sunny"), there("Snow"))) && from("snow", "you", say(here("Snow"), there("Sunny")))
      && from("rain", "them", say(here("Sunny"), there("Rain", 60, 90))) && from("rain", "you", say(here("Rain", 60, 90), there("Sunny")))
      && [say(here("Sunny"), there("Thunderstorms")), say(here("Sunny"), there("Rain", 60, 90))].every((w) => w.text.includes(n));
    out.noDryWhenWet = from("rain", "apart", say(here("Thunderstorms", 60, 90), there("Rain", 60, 90)));
    out.heat = from("hot", "together", say(here("Sunny", 95), here("Sunny", 95))) && from("hot", "apart", say(here("Sunny", 95), there("Sunny", 93)))
      && from("cold", "together", say(here("Cloudy", 30), here("Cloudy", 30))) && from("cold", "apart", say(here("Cloudy", 30), there("Cloudy", 35)));
    out.diff = from("warmer", null, say(here("Cloudy", 60), there("Cloudy", 70)), 10) && from("cooler", null, say(here("Cloudy", 60), there("Cloudy", 50)), 10);
    out.togetherNoDiff = from("calm", "together", say(here("Cloudy", 60), here("Cloudy", 70)));
    const night = here("Clear", 60, 0, false);
    out.night = from("night", "together", say(night, night)) && say(night, night).emoji === "🌙"
      && from("night", "apart", say(night, there("Clear", 60, 0, false))) && !/sun/i.test(say(night, there("Clear", 60, 0, false)).text);
    out.pictures = say(here("Thunderstorms"), here("Thunderstorms")).emoji === "⛈️" && say(here("Sunny"), there("Snow")).emoji === "🌨️" && say(here("Sunny"), here("Sunny")).emoji === "☀️";
    out.sameAllDay = say(here("Sunny"), there("Sunny")).text === say(here("Sunny"), there("Sunny")).text;
    // every line in every list: no "'s" after the name, and no "apart" words in a together line
    const lists = [...Object.values(S.SAYINGS).flatMap((v) => (Array.isArray(v) ? [v] : Object.values(v))), ...Object.values(S.SEASONS).flatMap((v) => [v.together, v.apart])];
    out.noNameS = lists.flat().every((l) => !l.includes("{n}'s"));
    const togetherLines = [...Object.values(S.SAYINGS).filter((v) => v.together).flatMap((v) => v.together), ...Object.values(S.SEASONS).flatMap((v) => v.together)];
    out.togetherReadsTogether = togetherLines.every((l) => !/miles|both places|two places|both sides|missing|wish you were/i.test(l));
    out.seasons = ["2027-01-10", "2027-04-10", "2027-07-10", "2027-10-10"].map((d) => S.seasonOf(d)).join() === "winter,spring,summer,fall";
    return out;
  });
  for (const [k, v] of Object.entries(wx)) t(`weather line: ${k}`, v);
  // every day of a year (the saying changes daily, and each season adds its own): a clear night never mentions the sun,
  // and a sunny day never says "nights" (v360 audit: June 20 drew "Same summer sun on both of us" at night)
  { const yc = await ctx.browser().newContext({ serviceWorkers: "block" }), yp = await yc.newPage();
    await yp.goto(`${base}/?demo`, { timeout: 30000 }); await yp.waitForSelector(".tabbar", { timeout: 15000 });
    const bad = [];
    for (let d = new Date("2027-01-01T12:00:00"); d.getFullYear() === 2027; d.setDate(d.getDate() + 1)) {
      await yc.clock.setSystemTime(d);
      const w = await yp.evaluate(async () => { const W = await import("/js/app/weather.js");
        const at = (town, sky, day) => ({ town, sky, temp: 60, rain: 0, day }), here = (s, day) => at("Maple Grove, FL", s, day), there = (s, day) => at("Far Away, CA", s, day);
        return [W.weatherWords(here("Clear", false), here("Clear", false)).text, W.weatherWords(here("Clear", false), there("Clear", false)).text,
          W.weatherWords(here("Sunny", true), here("Sunny", true)).text, W.weatherWords(here("Sunny", true), there("Sunny", true)).text]; });
      if (/\bsun/i.test(w[0] + " " + w[1]) || /\bnights?\b/i.test(w[2] + " " + w[3])) bad.push(`${d.toISOString().slice(0, 10)}: ${w.join(" | ")}`);
    }
    await yc.close();
    t("weather line, every day of the year: no sun at night, no nights on a sunny day", !bad.length, bad.slice(0, 3).join(" ; ")); }
  // the photo tiles' words and Today's question: a new one each day, the same all day, no "'s" after the name, every emoji painted
  const daily = await page.evaluate(async () => {
    const L = await import("/js/app/daily-lines.js"), D = await import("/js/features/daily.js"), { hasArt } = await import("/js/features/look.js");
    const { partnerName, today } = await import("/js/app/helpers.js"), n = partnerName();
    const src = await (await fetch("/js/app/daily-lines.js")).text();
    const shown = ["take", "locked", "waiting"].every((k) => L.tileLine(k, n).length > 5 && !L.tileLine(k, n).includes("{n}") && L.tileLine(k, n) === L.tileLine(k, n));
    const onToday = document.querySelector(".empty-inner b")?.textContent === L.tileLine("take", n);
    const qs = D.QUESTIONS, emoji = qs.map((q) => q.split(" ").at(-1));
    const steps = new Set(qs.map((_, i) => (i * 7) % qs.length)).size === qs.length;
    return { shown, onToday, noNameS: !src.includes("{n}'s"), questions: qs.length >= 360 && new Set(qs).size === qs.length && steps,
      questionArt: emoji.every((e) => hasArt(e)), questionToday: !!D.questionFor(today()) };
  });
  for (const [k, v] of Object.entries(daily)) t(`daily words: ${k}`, v);
  t("the weather picture sits with its words, not off on its own", await page.$$eval(".wx-line > *", (els) => els.length === 2 && els[0].classList.contains("wx-words")));
  await page.click(".wx-line"); await page.waitForSelector("#overlay.open .wx-src");
  t("weather sheet shows both", (await page.$$("#overlay .wx-pair > *")).length === 2);
  { // same town: the newer weather counts for both (no 66° next to a 3-hour-old 60°); another town keeps theirs
    const temps = () => page.$$eval("#overlay .wx-now b", (bs) => bs.map((b) => b.textContent));
    const set = (town) => page.evaluate(async (town) => {
      const { state } = await import("/js/app/state.js"), now = Date.now();
      state.weather["demo-me"] = { temp: 66, hi: 68, lo: 59, sky: "Chance Rain Showers", town: "Maple Grove, FL", at: new Date(now).toISOString() };
      state.weather["demo-partner"] = { temp: 60, hi: 68, lo: 59, sky: "Chance Rain Showers", town, at: new Date(now - 3 * 3600e3).toISOString() };
      (await import("/js/app/weather.js")).openWeather();
    }, town);
    await set("Maple Grove, FL"); await page.waitForTimeout(100);
    t("same town: both show the newest weather", JSON.stringify(await temps()) === '["66°","66°"]' && /There as of 3h ago/.test(await page.textContent("#overlay")), JSON.stringify(await temps()));
    await set("Elsewhere, GA"); await page.waitForTimeout(100);
    t("another town keeps theirs", JSON.stringify(await temps()) === '["66°","60°"]', JSON.stringify(await temps()));
  }
  { // tap a side: the next 24 hours and the week, from NOAA
    const live = process.argv.includes("--live"); // real NOAA: the test spot's real forecast, checked by shape not numbers
    await page.evaluate(async (live) => {
      const { state } = await import("/js/app/state.js");
      let g = "https://api.weather.gov/gridpoints/TST/1,1/forecast", hr = `${g}/hourly`;
      if (live) { const pt = (await (await fetch("https://api.weather.gov/points/30.4383,-84.2807")).json()).properties; g = pt.forecast; hr = pt.forecastHourly; }
      Object.assign(state.weather["demo-me"], { fc: g, hr, tz: "America/New_York" });
      (await import("/js/app/weather.js")).openWeather();
    }, live);
    await page.click("#overlay [data-action=weather-forecast][data-who=me]");
    await page.waitForSelector("#overlay .wx-day", { timeout: 8000 });
    const days = (await page.$$("#overlay .wx-day")).length;
    t("tapping your weather shows 24 hours and the week", (await page.$$("#overlay .wx-hr")).length === 24 && (live ? days >= 6 && days <= 8 : days === 7),
      `${(await page.$$("#overlay .wx-hr")).length} hours, ${(await page.$$("#overlay .wx-day")).length} days`);
    const day2 = await page.textContent("#overlay .wx-day:nth-of-type(2)");
    t("each day has its high and low", live ? /day[\s\S]*-?\d+°[\s\S]*-?\d+°/i.test(day2) : /Monday[\s\S]*61°[\s\S]*79°/.test(day2), day2);
    await page.click("#overlay [data-action=open-weather]"); await page.waitForSelector("#overlay .wx-pair");
    await page.click("#overlay [data-action=weather-forecast][data-who=them]");
    await page.waitForFunction(() => /forecast for .+ shows once/.test(document.querySelector("#overlay").textContent), null, { timeout: 8000 });
    t("theirs waits for their phone to share where its forecast is", true);
    t("an address that isn't NOAA's is never fetched", await page.evaluate(async () => (await import("/js/features/weather.js")).forecastFor("https://evil.example/forecast", "https://evil.example/forecast/hourly")) === null);
    await page.click("#overlay [data-action=open-weather]"); await page.waitForSelector("#overlay .wx-pair");
  }
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); delete state.weather["demo-partner"]; (await import("/js/app/weather.js")).openWeather(); });
  await page.waitForSelector("#overlay.open [data-action=ping-weather]");
  t("weather sheet credits NOAA", /National Weather Service/.test(await page.textContent("#overlay")));
  await page.click("#overlay [data-action=ping-weather]");
  await page.waitForFunction(() => document.getElementById("toast")?.textContent.trim());
  t("ping toast", true);
  await page.click("#overlay .sheet-head [data-action=close-overlay]");
  // the mood check-in: the mood by your name on Today opens a small box of moods; not part of posting
  t("Love notes, Bucket list and Games: three tiles in one row", await page.evaluate(() => {
    const tiles = [...document.querySelectorAll(".today-tiles > .today-tile")];
    return tiles.length === 3 && new Set(tiles.map((x) => Math.round(x.getBoundingClientRect().top))).size === 1
      && /Love notes/.test(tiles[0].textContent) && /Bucket list/.test(tiles[1].textContent) && /Games/.test(tiles[2].textContent);
  }), await page.evaluate(() => [...document.querySelectorAll(".today-tiles > *")].map((x) => `${x.className}@${Math.round(x.getBoundingClientRect().top)}`).join(" ")));
  t("no check-in card on Today, just a faded face with a + by your name", !(await page.$("section.checkin"))
    && !!(await page.$(".pair figure:first-child .fig-head #checkin summary.mood-add .mood-blank + .mood-plus")));
  const pick = async (m) => { await page.click("#checkin > summary"); await page.click(`#checkin [data-action=check-in][data-v="${m}"]`); };
  await page.click("#checkin > summary");
  t("tapping it opens the 12 moods", await page.$$eval("#checkin[open] .mood-pop .mood", (b) => b.length === 12 && b.every((x) => x.getBoundingClientRect().width > 0)));
  t("the box fits on screen", await page.$eval("#checkin .mood-pop", (e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
  t("the box stays open when something else changes (Sam picks a mood, a background update)", await page.evaluate(async () => {
    const { putRow } = await import("/js/app/store.js"); const { render } = await import("/js/app/views.js"); const { today } = await import("/js/app/helpers.js");
    putRow("moods", { user_id: "demo-partner", day: today(), mood: "🥳", updated_at: new Date().toISOString() }, (x, y) => x.user_id === y.user_id && x.day === y.day);
    render({ quiet: true }); await new Promise((r) => requestAnimationFrame(r));
    return !!document.querySelector("#checkin[open]");
  }));
  await page.mouse.click(5, 300); // a tap elsewhere closes it
  t("a tap outside closes the box", !(await page.$("#checkin[open]")));
  await page.click("#checkin > summary");
  await page.click('#checkin [data-action=check-in][data-v="😴"]');
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem("daily-us-demo")).moods || []).some((m) => m.user_id === "demo-me" && m.mood === "😴"));
  t("checking in with no photo saves it, shows by your name, and closes the box", await page.$eval('#checkin [data-v="😴"]', (b) => b.classList.contains("on"))
    && !(await page.$("#checkin[open]")) && !!(await page.$("#checkin > summary.mood-now")));

  await page.setInputFiles("input[data-pick]:not([capture])", img);
  await page.waitForSelector(".preview");
  t("no mood row when posting", !(await page.$("#overlay [data-action=set-mood]")));
  await page.click("[data-action=post]");
  await page.waitForSelector(".pair .tile-btn");
  const todayHere = await page.evaluate(() => new Date().toLocaleDateString("en-CA")); // the phone's day, not this computer's
  const mine = (await db()).photos.find((p) => p.user_id === "demo-me" && p.day === todayHere);
  t("the photo saved with the day's question", !!mine?.question && mine.question === await page.evaluate(async (d) => (await import("/js/app/weather.js")).todaysQuestion(), todayHere));
  await pick("🥰");
  await page.waitForFunction(() => { const m = JSON.parse(localStorage.getItem("daily-us-demo")).moods.filter((x) => x.user_id === "demo-me");
    return m.length && m.every((x) => x.mood === "🥰" || x.day !== new Date().toLocaleDateString("en-CA")); });
  t("changing it later in the day", (await page.$$('#checkin .mood.on')).length === 1 && /🥰|mood/.test(await page.innerHTML(".pair figure:first-child .fig-head b")));
  await pick("🥰");
  await page.waitForFunction(() => !JSON.parse(localStorage.getItem("daily-us-demo")).moods.some((x) => x.user_id === "demo-me" && x.day === new Date().toLocaleDateString("en-CA")));
  t("tapping the same one again takes it off", !(await page.$('#checkin .mood.on')) && !!(await page.$("#checkin summary.mood-add .mood-plus")));
  t("before the moods table is there: the mood row is on the photo, as before", await page.evaluate(async () => {
    const { setRows } = await import("/js/app/store.js"); const { moodsReady } = await import("/js/app/checkin.js");
    const { metaBox } = await import("/js/app/mood-place.js"); const { state } = await import("/js/app/state.js");
    const keep = state.moods; setRows("moods", null);
    const ok = !moodsReady() && /set-mood/.test(String(metaBox({ mood: null }, { mood: !moodsReady() })));
    setRows("moods", keep); return ok;
  }));
  t("Sam's photo unlocked", !(await page.$(".pair .tile.locked")));

  // the lock screen (v360, he asked): a countdown shows under the heart only in its last 14 days; New Year's (Dec 27 –
  // Jan 2) has gold sparkles instead of petals, and New Year's Day says "Happy New Year!" and the year
  const lockAt = async (when, days) => {
    const c = await ctx.browser().newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 } });
    await c.clock.setSystemTime(new Date(when)); // the time keeps running (install would freeze the page's timers)
    const p = await c.newPage();
    await p.goto(`${base}/?demo`, { timeout: 30000 }); await p.waitForSelector(".tabbar", { timeout: 15000 });
    const r = await p.evaluate(async (d) => {
      (await import("/js/features/lock-art.js")).setLockArt("satin");
      const lock = await import("/js/features/lock.js");
      localStorage.setItem(lock.NEXT_CD_KEY, JSON.stringify({ title: "Trip", emoji: "✈️", at: Date.now() + d * 86400000 }));
      document.getElementById("lock")?.remove(); document.body.classList.remove("locked");
      lock.previewLock(); // resolves only once closed: not awaited
      for (let i = 0; i < 30 && !document.querySelector("#lock .lk-cd"); i++) await new Promise((x) => setTimeout(x, 100));
      const cd = document.querySelector("#lock .lk-cd");
      return { shown: !!cd && !cd.hidden, text: cd?.textContent || "", rain: [...new Set([...document.querySelectorAll("#lock .lk-fall use")].map((u) => u.getAttribute("href")))] };
    }, days);
    await c.close();
    return r;
  };
  const far = await lockAt("2027-03-01T12:00:00", 20), near = await lockAt("2027-03-01T12:00:00", 13);
  t("lock screen: a countdown 20 days away isn't shown", !far.shown, JSON.stringify(far));
  t("lock screen: 13 days away it is", near.shown && /Trip in/.test(near.text), JSON.stringify(near));
  t("lock screen: red petals outside New Year's", near.rain.join() === "#lk-petal", near.rain.join());
  const eve = await lockAt("2027-12-28T20:00:00", 3), day = await lockAt("2028-01-01T09:00:00", 40);
  t("lock screen: gold sparkles during New Year's", eve.rain.join() === "#lk-spark" && eve.shown && /Trip in/.test(eve.text), JSON.stringify(eve));
  t("lock screen: New Year's Day says Happy New Year! and the year", day.rain.join() === "#lk-spark" && day.shown && /Happy New Year!\s*2028/.test(day.text), JSON.stringify(day));
});
