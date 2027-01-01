// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: extras — more photos for a day. A file that can't be read is left out, and you're told.
const { section } = require("../lib");

section("extras", async ({ page, t, go, db, img }) => {
  await go();
  const before = (await db()).extras.length;
  await page.evaluate(async () => {
    const make = async (color) => {
      const c = document.createElement("canvas"); c.width = 600; c.height = 400;
      const g = c.getContext("2d"); g.fillStyle = color; g.fillRect(0, 0, 600, 400);
      return new File([await new Promise((r) => c.toBlob(r, "image/jpeg"))], `${color.slice(1)}.jpg`, { type: "image/jpeg" });
    };
    const broken = new File([new Uint8Array([1, 2, 3, 4])], "broken.jpg", { type: "image/jpeg" });
    const { reviewExtras } = await import("/js/app/extras.js"), { today } = await import("/js/app/helpers.js");
    window.__reviewing = reviewExtras([await make("#e9a"), broken, await make("#9ae")], today());
  });
  await page.waitForSelector("#overlay .review-item", { timeout: 15000 });
  t("the two good photos wait to be added", (await page.$$("#overlay .review-item")).length === 2);
  t("you're told one was left out", /1 of them couldn't be read/.test(await page.textContent("#toast")), await page.textContent("#toast"));
  await page.click("[data-action=extras-add]");
  await page.waitForFunction((n) => JSON.parse(localStorage.getItem("daily-us-demo")).extras.length >= n + 2, before, { timeout: 15000 }).catch(() => {});
  t("both are added", (await db()).extras.length === before + 2, `${before} → ${(await db()).extras.length}`);
  const logged = await page.evaluate(() => JSON.parse(localStorage.getItem("daily-us-errors") || "[]").some((r) => /extras: read/.test(r.place || "")));
  t("the unreadable one goes in the problem log", logged);

  // his ask: "I should be able to chose pups when uploading the photo" (his picks: extra photos and event photos, a button that lights up)
  const d0 = await db();
  t("photos added with Pups left off don't go in Pups", !(d0.pup_tags || []).some((x) => d0.extras.slice(before).some((e) => e.id === x.item_id)));
  const pupRun = async (countdown) => {
    await page.evaluate(async (cd) => {
      const c = document.createElement("canvas"); c.width = 300; c.height = 200; c.getContext("2d").fillRect(0, 0, 300, 200);
      const f = async (n) => new File([await new Promise((r) => c.toBlob(r, "image/jpeg"))], `${n}.jpg`, { type: "image/jpeg" });
      const { reviewExtras } = await import("/js/app/extras.js"), { today } = await import("/js/app/helpers.js");
      window.__reviewing = reviewExtras([await f("a"), await f("b")], today(), cd);
    }, countdown);
    await page.waitForSelector("#overlay [data-action=extras-pups]");
    const off = await page.$eval("#overlay [data-action=extras-pups]", (b) => !b.classList.contains("on") && /Pups/.test(b.textContent));
    await page.click("#overlay [data-action=extras-pups]");
    const lit = await page.$eval("#overlay [data-action=extras-pups]", (b) => b.classList.contains("on") && /These go in Pups/.test(b.textContent));
    const had = (await db()).pup_tags?.length || 0;
    await page.click("#overlay .btn.primary[data-action=extras-add]");
    await page.waitForFunction((n) => (JSON.parse(localStorage.getItem("daily-us-demo")).pup_tags || []).length >= n + 2, had, { timeout: 15000 }).catch(() => {});
    const d = await db(), newest = d.extras.slice(-2).map((e) => e.id); // the demo keeps event photos with the extras (countdown_id set)
    return { off, lit, tagged: newest.every((id) => (d.pup_tags || []).some((x) => x.item_id === id)), count: (d.pup_tags?.length || 0) - had };
  };
  const extrasPups = await pupRun(null);
  t("adding photos: the 🐶 Pups button starts off and lights up when tapped", extrasPups.off && extrasPups.lit, JSON.stringify(extrasPups));
  t("with it on, the photos go in the Pups album", extrasPups.tagged && extrasPups.count === 2, JSON.stringify(extrasPups));
  const eventPups = await pupRun((await db()).countdowns?.[0]?.id || null);
  t("adding photos to an event: the same Pups button, and they go in Pups", eventPups.off && eventPups.lit && eventPups.tagged && eventPups.count === 2, JSON.stringify(eventPups));

  // arranging: a small ⠿ by your name (the default), or hold one of your small photos (Settings → Look)
  await page.waitForSelector(".pair figure:first-child .strip .thumb");
  t("the ⠿ by your name, no word", await page.$eval(".pair figure:first-child .fig-head .arrange-link", (b) => b.getAttribute("aria-label") === "Arrange" && !/Arrange/.test(b.textContent)));
  await page.click(".pair figure:first-child .fig-head .arrange-link"); await page.waitForSelector("#overlay .arr-thumb");
  t("⠿ opens Arrange", true);
  await page.evaluate(async () => { (await import("/js/app/compose.js")).closeOverlay(); });
  await page.click("[data-tab=settings]"); await page.click("[data-fold$=Look]"); await page.click("[data-fold$='Arranging photos']");
  await page.click("[data-action=arrange-mode][data-v=hold]");
  t("Settings: hold a photo instead", await page.$eval("[data-action=arrange-mode][data-v=hold]", (b) => b.classList.contains("on")));
  await page.click("[data-tab=today]"); await page.waitForSelector(".pair figure:first-child .strip .thumb");
  t("then no button, and your small photos can be held", !(await page.$(".pair figure:first-child .fig-head .arrange-link"))
    && !!(await page.$(".pair figure:first-child .strip .thumb[data-hold-day]")) && !(await page.$(".pair figure:last-child [data-hold-day]")));
  const box = await (await page.$(".pair figure:first-child .strip .thumb")).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up();
  await page.waitForSelector("#overlay .arr-thumb");
  t("holding one opens Arrange, not the photo", !(await page.$("#viewer.open")));
  await page.evaluate(async () => { (await import("/js/app/compose.js")).closeOverlay(); });
  await page.click(".pair figure:first-child .strip .thumb"); await page.waitForSelector("#viewer.open");
  t("a quick tap still opens the photo", true);
  // his photo (a "+1" after three extras); his ask: "make it scrollable on the extra photos instead of the +1" (v357)
  const row = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { addRow } = await import("/js/app/store.js"), { today } = await import("/js/app/helpers.js"), { render } = await import("/js/app/views.js");
    const have = state.extras.filter((e) => e.day === today() && e.user_id === state.userId).length, path = state.photos.find((x) => x.path)?.path;
    for (let i = have; i < 7; i++) addRow("extras", { id: `many-${i}`, user_id: state.userId, day: today(), path, created_at: new Date(Date.now() + i * 1000).toISOString() });
    render(); await new Promise((r) => setTimeout(r, 300));
    const st = document.querySelector(".pair figure:first-child .strip");
    const before = st.scrollLeft; st.scrollLeft = 400; const moved = st.scrollLeft > before;
    return { n: st.querySelectorAll(".thumb").length, more: !!st.querySelector(".thumb.more"), moved, inView: [...st.querySelectorAll(".thumb")].filter((t) => t.getBoundingClientRect().right <= st.getBoundingClientRect().right + 1).length };
  });
  t("Today's extras: all seven in one row that scrolls sideways, no +N", row.n === 7 && !row.more && row.moved, JSON.stringify(row));
  // his pick B (v359): three whole ones in view, none cut off at the edge, and a dot per three that follows the swipe
  const fit = await page.evaluate(async () => {
    const st = document.querySelector(".pair figure:first-child .strip"); st.scrollLeft = 0; await new Promise((r) => setTimeout(r, 200));
    const box = st.getBoundingClientRect();
    const cut = [...st.querySelectorAll(".thumb")].filter((t) => { const r = t.getBoundingClientRect(); return r.left < box.right - 1 && r.right > box.right + 1; }).length;
    const whole = [...st.querySelectorAll(".thumb")].filter((t) => t.getBoundingClientRect().right <= box.right + 1).length;
    const dots = () => [...(st.nextElementSibling?.querySelectorAll(".strip-dots i") || st.nextElementSibling?.children || [])].map((d) => (d.classList.contains("on") ? 1 : 0)).join("");
    const first = dots();
    st.scrollLeft = st.clientWidth + 6; st.dispatchEvent(new Event("scroll")); await new Promise((r) => setTimeout(r, 300));
    const second = dots();
    st.scrollLeft = st.scrollWidth; st.dispatchEvent(new Event("scroll")); await new Promise((r) => setTimeout(r, 300));
    const end = dots();
    const { render } = await import("/js/app/views.js"); render({ quiet: true }); await new Promise((r) => setTimeout(r, 300));
    const row2 = document.querySelector(".pair figure:first-child .strip");
    const kept = row2.scrollLeft > 0 ? [...row2.nextElementSibling.children].map((d) => (d.classList.contains("on") ? 1 : 0)).join("") : "moved back";
    return { cut, whole, first, second, end, kept };
  });
  t("Today's extras: three whole ones in view, none cut off, dots follow the swipe", fit.cut === 0 && fit.whole === 3 && fit.first === "100" && fit.second === "010",
    JSON.stringify(fit));
  // v359 audit: the row stops short of a whole page at its end, so the last dot lit by width alone never would
  t("Today's extras: at the end of the row the last dot lights", fit.end === "001", JSON.stringify(fit));
  t("Today's extras: a refresh keeps the dots where the row is", fit.kept === "001" || fit.kept === "moved back", JSON.stringify(fit));
  // events (his asks: "Fix the +1 shit on the events too", "it's got enough space for a scroll down not swipe", v359)
  const ev = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), store = await import("/js/app/store.js"), ep = await import("/js/app/event-photos.js");
    const path = state.photos.find((x) => x.path)?.path, was = store.allExtras();
    const rows = Array.from({ length: 5 }, (_, i) => ({ id: `evr-${i}`, user_id: state.userId, day: state.photos[0].day, path, countdown_id: "evr", created_at: new Date(Date.now() + i).toISOString() }));
    store.setExtrasRows([...was, ...rows]);
    const box = document.createElement("div"); box.innerHTML = String(ep.eventPart({ id: "evr", title: "x", emoji: "🎉", day: state.photos[0].day }));
    store.setExtrasRows(was);
    return { thumbs: box.querySelectorAll(".event-all .thumb").length, more: !!box.querySelector(".thumb.more"), swipe: !!box.querySelector(".strip-scroll") };
  });
  t("an event's photos: all five in rows that scroll down, no +N, no swipe", ev.thumbs === 5 && !ev.more && !ev.swipe, JSON.stringify(ev));
  // "Take another" on an event (his pick "Option a" for "on events I can still only add one photo at a time", v359):
  // on the iPhone the camera gives one shot, so the review sheet offers the camera again and the new shot joins the others
  const android = await page.evaluate(async () => (await import("/js/app/media.js")).isAndroid);
  await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js"), ex = await import("/js/app/extras.js"), { today } = await import("/js/app/helpers.js");
    const bl = await api.loadImage(state.photos.find((x) => x.path).path);
    await ex.reviewExtras([new File([bl], "a.jpg", { type: "image/jpeg" })], today(), "evt-more");
  });
  await page.waitForSelector("#overlay .review-item");
  if (android) t("Take another: not on Android (it asks Camera or Album there)", !(await page.$("#overlay [data-take-another]")));
  else {
    await page.setInputFiles("#overlay input[data-take-another]", img);
    await page.waitForFunction(() => document.querySelectorAll("#overlay .review-item").length === 2, null, { timeout: 8000 }).catch(() => {});
    const got = await page.evaluate(() => ({ items: document.querySelectorAll("#overlay .review-item").length, add: document.querySelector("#overlay .btn.primary[data-action=extras-add]")?.textContent.trim() }));
    t("Take another: the new shot joins the first, one Add sends both", got.items === 2 && /2 photos/.test(got.add || ""), JSON.stringify(got));
    // v359 audit: never into a batch that's already sending
    const busy = await page.evaluate(async () => {
      const { api, state } = await import("/js/app/state.js"), ex = await import("/js/app/extras.js"), { setScreen } = await import("/js/app/store.js");
      const bl = await api.loadImage(state.photos.find((x) => x.path).path);
      setScreen({ adding: true });
      await ex.takeAnother([new File([bl], "b.jpg", { type: "image/jpeg" })]);
      setScreen({ adding: false });
      return ex.pendingExtras?.items.length;
    });
    t("Take another: ignored while the Add is sending", busy === 2, String(busy));
  }
  await page.evaluate(async () => (await import("/js/app/extras.js")).cancelExtras());
});
