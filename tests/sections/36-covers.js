// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: the covers on hidden photos (js/app/cover-kinds.js, js/features/cover-paint.js, cover.js):
// each opens by its gesture and by Enter, one a day from the owner's picks, each holiday's own cover, Settings picks.
const { section } = require("../lib");

section("covers", async ({ page, t, go, db }) => {
  await go();
  await page.click("[data-tab=settings]"); await page.waitForSelector("[data-action=cover-try]", { state: "attached" });
  const tryIt = async (kind) => {
    await page.evaluate((k) => document.querySelector(`[data-action=cover-try][data-v=${k}]`).click(), kind);
    await page.waitForSelector(`#overlay .cover-try .art-${kind}`);
    await page.waitForTimeout(150);
    return page.$eval("#overlay .cover-try", (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  };
  const opened = () => page.waitForSelector("#overlay .try-done", { timeout: 6000 }).then(() => true, () => false);
  const drag = async (a, b, steps = 14) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps }); await page.mouse.up(); };

  // each opens by its own gesture
  for (const kind of ["scratch", "frost", "lipstick", "petals", "h-newyear", "h-halloween"]) {
    await tryIt(kind); await page.waitForSelector(`#overlay .art-${kind}.ready`);
    const g = await page.$eval("#overlay .steam-glass", (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    for (let row = 0; row < 9 && !(await page.$("#overlay .try-done")); row++) {
      const y = g.y + g.h * (row + 0.5) / 9; await drag({ x: g.x + 4, y }, { x: g.x + g.w - 4, y }, 10);
    }
    t(`${kind}: wiping it off opens it`, await opened());
  }
  let r = await tryIt("curtains");
  await drag({ x: r.x + r.w / 2, y: r.y + r.h / 2 }, { x: r.x + r.w / 2 + 20, y: r.y + r.h / 2 });
  t("curtains: a little swipe isn't enough", !(await page.$("#overlay .try-done")) && !(await page.$("#overlay .cv-split.open")));
  await drag({ x: r.x + r.w * 0.3, y: r.y + r.h / 2 }, { x: r.x + r.w * 0.95, y: r.y + r.h / 2 });
  t("curtains: swiping them open", await opened());
  r = await tryIt("h-july4");
  await drag({ x: r.x + r.w * 0.3, y: r.y + r.h / 2 }, { x: r.x + r.w * 0.95, y: r.y + r.h / 2 });
  t("July 4th: swiping the flag curtains open", await opened());
  r = await tryIt("h-valentine");
  await page.mouse.click(r.x + r.w / 2, r.y + r.h * 0.55);
  t("Valentine's: tapping the seal", await opened());
  r = await tryIt("h-easter");
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
  t("Easter: tapping the egg cracks it", await opened());
  r = await tryIt("h-christmas");
  await drag({ x: r.x + r.w / 2, y: r.y + r.h * 0.3 }, { x: r.x + r.w / 2, y: r.y + r.h * 0.9 });
  t("Christmas: pulling the ribbon down", await opened());
  r = await tryIt("letter");
  await page.mouse.click(r.x + r.w / 2, r.y + r.h * 0.55);
  t("letter: tapping the seal", await opened());
  r = await tryIt("polaroid");
  t("polaroid: dark until it's rubbed", await page.$eval("#overlay .cv-film", (f) => getComputedStyle(f).opacity === "1"));
  await page.mouse.move(r.x + r.w * 0.2, r.y + r.h / 2); await page.mouse.down();
  for (let i = 0; i < 8 && !(await page.$("#overlay .try-done")); i++) {
    await page.mouse.move(r.x + r.w * 0.8, r.y + r.h / 2, { steps: 6 }); await page.mouse.move(r.x + r.w * 0.2, r.y + r.h / 2, { steps: 6 });
  }
  await page.mouse.up();
  t("polaroid: rubbing develops it", await opened());
  // and every one by the keyboard
  const keyed = [];
  for (const kind of ["key", "steam", "scratch", "frost", "lipstick", "petals", "curtains", "letter", "polaroid",
    "h-christmas", "h-newyear", "h-valentine", "h-stpatrick", "h-easter", "h-july4", "h-halloween", "h-thanksgiving"]) {
    await tryIt(kind);
    await page.focus("#overlay .cover-try [tabindex='0']"); await page.keyboard.press("Enter");
    if (!(await opened())) keyed.push(kind);
  }
  t("every cover opens with Enter", !keyed.length, keyed.join(", "));
  await page.click("#overlay .sheet-head [data-action=close-overlay]");

  // one a day from the owner's picks, the same all day; each holiday's own cover; nothing picked: as before
  const daily = await page.evaluate(async () => {
    const K = await import("/js/app/cover-kinds.js"), { setRows } = await import("/js/app/store.js");
    const before = K.coverKind("demo-partner", "2027-03-04");
    setRows("coverPicks", { "demo-partner": ["curtains", "letter", "polaroid"] });
    const days = Array.from({ length: 20 }, (_, i) => new Date(Date.UTC(2027, 3, 1 + i)).toISOString().slice(0, 10)); // April 2027: no holiday
    const kinds = days.map((d) => K.coverKind("demo-partner", d));
    const pictures = [...K.PICKABLE, ...K.HOLIDAY_COVERS.map((h) => `h-${h.id}`)].map((k) => K.coverPicture(k, "2027-03-04"));
    const found = await Promise.all(pictures.map((u) => fetch(u).then((r) => r.ok && /image/.test(r.headers.get("content-type") || ""))));
    return {
      asBefore: before === "steam" && K.coverKind("demo-me", "2027-12-25") === "key",
      onlyPicks: kinds.every((k) => ["curtains", "letter", "polaroid"].includes(k)) && new Set(kinds).size === 3,
      sameAllDay: K.coverKind("demo-partner", "2027-03-05") === K.coverKind("demo-partner", "2027-03-05"),
      holidays: K.coverKind("demo-partner", "2027-12-25") === "h-christmas" && K.coverKind("demo-partner", "2027-02-14") === "h-valentine"
        && K.coverKind("demo-partner", "2027-12-10") !== "h-christmas" && K.coverKind("demo-partner", "2027-10-31") === "h-halloween"
        && K.coverKind("demo-partner", "2027-03-17") === "h-stpatrick" && K.coverKind("demo-partner", "2027-07-04") === "h-july4",
      holidayDays: K.coverKind("demo-partner", "2027-12-24") === "h-christmas" && K.coverKind("demo-partner", "2027-12-26") === "h-christmas",
      eachOpens: K.openOf("h-christmas") === "gift" && K.openOf("h-easter") === "egg" && K.openOf("h-valentine") === "letter" && K.openOf("steam") === "wipe",
      everyPicture: found.every(Boolean) && new Set(pictures).size === pictures.length,
      ...(() => { // "Covers I see": one you've switched off is skipped on their photos, for you only
        setRows("coversHidden", { "demo-me": ["letter", "h-christmas"] });
        const mine = days.map((d) => K.coverKind("demo-partner", d));
        const r = {
          hiddenSkipped: mine.every((k) => ["curtains", "polaroid"].includes(k)),
          hiddenHolidayFallsBack: ["curtains", "polaroid"].includes(K.coverKind("demo-partner", "2027-12-25"))
            && K.coverKind("demo-partner", "2027-02-14") === "h-valentine",
          hiddenOnlyForMe: K.coverKind("demo-partner", "2027-12-25", "demo-partner") === "h-christmas",
        };
        setRows("coversHidden", { "demo-me": ["curtains", "letter", "polaroid"] });
        r.allTheirsHiddenStillCovered = K.PICKABLE.includes(K.coverKind("demo-partner", "2027-04-02"))
          && !["curtains", "letter", "polaroid"].includes(K.coverKind("demo-partner", "2027-04-02"));
        setRows("coversHidden", {});
        return r;
      })(),
    };
  });
  for (const [k, v] of Object.entries(daily)) t(`daily: ${k}`, v);

  // Today: the partner's picks decide the cover on their hidden photo
  await page.evaluate(async () => {
    const { api } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js");
    const p = api.db.photos.find((x) => x.user_id === "demo-partner" && x.day === today()) || api.db.photos.find((x) => x.user_id === "demo-partner");
    p.edit = { blur: true }; p.day = today();
    api.db.members[1].covers = ["curtains"]; api.save();
    (await import("/js/app/data.js")).refresh?.();
  });
  await page.click("[data-tab=today]");
  const gift = await page.evaluate(async () => (await import("/js/app/cover-kinds.js")).giftHoliday());
  const want = `.pair .art-${gift ? `h-${gift}` : "curtains"}`; // their lock (you haven't posted) or the cover on their blurred photo
  await page.waitForSelector(want, { timeout: 8000 }).catch(() => {});
  t("Today: the partner's pick covers their photo", !!(await page.$(want)), await page.$eval(".pair", (e) => e.innerHTML.slice(0, 300)).catch(() => ""));

  // Settings: picks are saved, and at least one stays
  await page.click("[data-tab=settings]");
  await page.evaluate(() => document.querySelector("[data-action=cover-pick][data-v=letter]").click());
  await page.waitForTimeout(200);
  t("Settings: a pick is saved on the account", JSON.stringify((await db()).members[0].covers) === JSON.stringify(["key", "letter"]));
  await page.evaluate(() => document.querySelector("[data-action=cover-pick][data-v=letter]").click());
  await page.waitForTimeout(200);
  await page.evaluate(() => document.querySelector("[data-action=cover-pick][data-v=key]").click());
  await page.waitForTimeout(200);
  t("Settings: the last one can't be unticked", JSON.stringify((await db()).members[0].covers) === JSON.stringify(["key"])
    && await page.$eval("[data-action=cover-pick][data-v=key]", (e) => e.checked));
  // "Covers I see": switch one off for you; it's saved, and the owner's list says so
  await page.evaluate(async () => { const { setRows } = await import("/js/app/store.js"); setRows("coverPicks", { "demo-me": ["key"], "demo-partner": ["steam", "frost"] });
    setRows("coversHidden", {}); (await import("/js/app/views.js")).render(); });
  await page.waitForSelector("[data-action=cover-seen][data-v=frost]", { state: "attached" });
  await page.evaluate(() => document.querySelector("[data-action=cover-seen][data-v=frost]").click());
  await page.waitForFunction(() => JSON.stringify(JSON.parse(localStorage.getItem("daily-us-demo")).members[0].covers_hidden) === '["frost"]');
  t("Covers I see: switching one off is saved for you", !(await page.$eval("[data-action=cover-seen][data-v=frost]", (e) => e.checked)));
  t("Covers I see: never the partner's name followed by 's", !/'s photos/.test(await page.textContent(".cover-seen-head + p")));
  t("the owner sees a note on the one you switched off", await page.evaluate(async () => {
    const { setRows } = await import("/js/app/store.js"); setRows("coversHidden", { "demo-partner": ["letter"] });
    (await import("/js/app/views.js")).render();
    return /turned this off/.test(document.querySelector("[data-action=cover-pick][data-v=letter]").closest(".cover-pick").textContent)
      && !/turned this off/.test(document.querySelector("[data-action=cover-pick][data-v=key]").closest(".cover-pick").textContent);
  }));
});
