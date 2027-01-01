// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: reactions
const { section } = require("../lib");

section("reactions", async ({ page, t, go, db, img }) => {
  await go();
  await page.setInputFiles("input[data-pick]:not([capture])", img); await page.waitForSelector(".preview");
  await page.click("[data-action=post]"); await page.waitForSelector(".pair .tile-btn >> nth=1");
  await page.click(".actions .add-menu > summary");
  t("one Add button holds the photo choices", (await page.$$(".actions .btn")).length === 1 && (await page.$$eval(".actions .add-list .add-item", (a) => a.filter((x) => x.offsetHeight).length)) === 4);
  t("each choice's file picker stays inside its own row", await page.evaluate(() => [...document.querySelectorAll(".add-item input")].every((i) => {
    const a = i.getBoundingClientRect(), r = i.closest(".add-item").getBoundingClientRect();
    return a.top >= r.top - 1 && a.bottom <= r.bottom + 1;
  })));
  await page.click(".actions .add-menu > summary");
  t("tapping Add again closes it", !(await page.$eval(".actions .add-menu", (d) => d.open)));
  await page.click(".notes-menu > summary");
  t("one Love notes button holds the note choices", (await page.$$eval(".notes-menu .add-item", (a) => a.filter((x) => x.offsetHeight).length)) >= 2);
  await page.click(".notes-menu > summary");
  t("heart on your photo when Sam reacts, gone once you open it", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"); const { render } = await import("/js/app/views.js"); const { today } = await import("/js/app/helpers.js");
    const p = state.photos.find((x) => x.user_id === state.userId && x.day === today());
    state.reactions.push({ id: "rx-old", user_id: "demo-partner", item_id: p.id, item_kind: "main", emoji: "😂", created_at: new Date(Date.now() - 86400000).toISOString() });
    render();
    const oldOnes = !!document.querySelector(`.pair .new-heart[data-new-react="${p.id}"]`); // from before the update: no heart
    state.reactions.push({ id: "rx-new", user_id: "demo-partner", item_id: p.id, item_kind: "main", emoji: "😍", created_at: new Date(Date.now() + 1000).toISOString() });
    render();
    const before = !!document.querySelector(`.pair .new-heart[data-new-react="${p.id}"]`);
    document.querySelectorAll(".pair .tile-btn")[0].click();
    await new Promise((r) => setTimeout(r, 300));
    const after = !!document.querySelector(`.new-heart[data-new-react="${p.id}"]`);
    (await import("/js/app/viewer.js")).closeViewer?.();
    return !oldOnes && before && !after;
  }));
  await page.click(".pair .tile-btn >> nth=1"); await page.waitForSelector("#viewer.open");
  const mine = async () => (await db()).reactions.filter((r) => r.user_id === "demo-me");
  t("reaction buttons use their Look style", await page.evaluate(async () => {
    const { setLook } = await import("/js/features/look.js"); const { renderViewer } = await import("/js/app/viewer.js");
    setLook("reacts", "satin"); renderViewer();
    const rx = document.querySelector('#viewer [data-action=react][data-emoji="😍"] .rx');
    const ok = !!rx && getComputedStyle(rx).backgroundImage.includes("reacts-satin");
    setLook("reacts", "plain"); renderViewer();
    return ok && !document.querySelector("#viewer .rx");
  }));
  t("your partner's reactions show in the style they picked; yours in yours, and yours is saved for them", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { setLook } = await import("/js/features/look.js");
    const { renderViewer, viewer } = await import("/js/app/viewer.js"), { shareReactLook } = await import("/js/app/reactions.js");
    const item = viewer.items[viewer.index], added = [{ id: "rl1", item_id: item.id, user_id: "demo-partner", emoji: "😍" }, { id: "rl2", item_id: item.id, user_id: "demo-me", emoji: "😂" }];
    state.reactions.push(...added); state.reactLooks = { "demo-partner": "pink", "demo-me": "pink" };
    setLook("reacts", "satin"); shareReactLook(); renderViewer();
    const spans = [...document.querySelectorAll("#viewer .who-reacted > span")];
    const theirs = spans.find((x) => !/You/.test(x.querySelector("b").textContent)), ours = spans.find((x) => /You/.test(x.querySelector("b").textContent));
    const ok = theirs?.querySelector(".rx.rx-pink") && getComputedStyle(theirs.querySelector(".rx")).backgroundImage.includes("reacts-pink")
      && ours?.querySelector(".rx:not(.rx-pink)") && getComputedStyle(ours.querySelector(".rx")).backgroundImage.includes("reacts-satin")
      && JSON.parse(localStorage.getItem("daily-us-demo")).members.find((m) => m.user_id === "demo-me").reacts_look === "satin";
    state.reactions = state.reactions.filter((r) => !added.includes(r)); setLook("reacts", "plain"); renderViewer();
    return !!ok;
  }));
  await page.click('#viewer [data-action=react][data-emoji="❤️"]');
  await page.fill("#viewer .comment-form input", "Gorgeous 😍"); await page.click("#viewer .comment-form button[type=submit]");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).reactions.some((r) => r.comment === "Gorgeous 😍"));
  t("heart + comment", (await mine()).some((r) => r.emoji === "❤️"));
  t("the viewer shows who reacted above the photo's line, with no counts on the buttons", await page.evaluate(() => {
    const w = document.querySelector("#viewer .v-bottom > .who-reacted");
    return !!w && /You/.test(w.textContent) && w.nextElementSibling?.querySelector("b") && !document.querySelector("#viewer .react-btn small");
  }));
  await page.click("#viewer [data-action=comment-hide]"); await page.fill("#viewer .comment-form input", "Secret 🤫"); await page.click("#viewer .comment-form button[type=submit]");
  await page.waitForSelector("#viewer .c-steam.ready");
  t("box empty after sending", (await page.inputValue("#viewer .comment-form input")) === "");
  t("sent once", (await db()).reactions.filter((r) => r.comment === "Secret 🤫").length === 1);
  t("hidden comment saved blurred", (await db()).reactions.some((r) => r.comment === "Secret 🤫" && r.blur));
  t("🔒 turns off after sending", (await page.getAttribute("#viewer [data-action=comment-hide]", "aria-pressed")) === "false");
  await page.click("#viewer .c-steam canvas"); t("a tap doesn't show it", !!(await page.$("#viewer .c-steam")));
  const cs = await page.$eval("#viewer .c-steam", (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  for (const f of [.2, .5, .8]) { await page.mouse.move(cs.x + 2, cs.y + cs.h * f); await page.mouse.down(); await page.mouse.move(cs.x + cs.w - 2, cs.y + cs.h * f, { steps: 10 }); await page.mouse.up(); }
  await page.waitForFunction(() => !document.querySelector("#viewer .c-steam"));
  t("wiping the steam shows it", true);
  await page.click("[data-action=viewer-close]"); await page.click(".pair .tile-btn >> nth=1"); await page.waitForSelector("#viewer.open");
  t("locks again after leaving the photo", !!(await page.$("#viewer .c-steam")));
  await page.evaluate(() => { const b = document.querySelector('#viewer [data-action=react][data-emoji="🔥"]'); b.click(); b.click(); });
  await page.waitForTimeout(300);
  t("double tap saves one", (await mine()).filter((r) => r.emoji === "🔥").length === 1);
  await page.click("#viewer [data-action=react-voice]"); await page.waitForSelector(".recorder");
  await page.click("[data-rec=toggle]"); await page.waitForTimeout(500); await page.click("[data-rec=toggle]");
  await page.click("[data-rec=save]");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).reactions.some((r) => r.audio_path));
  t("voice reaction", true);
  await page.click('#viewer [data-action=react][data-emoji="❤️"]');
  t("heart taps off", await page.waitForFunction(() => !JSON.parse(localStorage.getItem("daily-us-demo")).reactions.some((r) => r.user_id === "demo-me" && r.emoji === "❤️")).then(() => true, () => false));
  // his words: her comment, Pups and Save to home "took about 30 seconds before it did anything", and the Problem log
  // couldn't say why: a save that fails, or takes past 5 s, now leaves a line there (v357)
  const logged = await page.evaluate(async () => {
    const { api } = await import("/js/app/state.js"), { togglePup } = await import("/js/app/pups.js"), { timed } = await import("/js/app/errors.js");
    const q = () => JSON.parse(localStorage.getItem("daily-us-errors") || "[]");
    const mode = api.mode, tag = api.tagPup, now = Date.now, at = now();
    try {
      api.tagPup = async () => { throw new Error("test: no connection"); };
      await togglePup("not-a-real-photo", () => {});
      api.mode = "supabase"; // steps are kept for real accounts only
      await timed("comment: send", async () => { Date.now = () => at + 12000; });
    } finally { api.tagPup = tag; api.mode = mode; Date.now = now; }
    return q().map((e) => `${e.place} · ${e.message}`);
  });
  t("a Pups tag that fails goes in the Problem log", logged.some((l) => l.startsWith("pups: couldn't put it in") && l.includes("no connection")), logged.join(" | "));
  t("a save that takes past 5 s goes in the Problem log (slow: 12 s)", logged.some((l) => l === "comment: send · slow: 12 s"), logged.join(" | "));
}, { media: true });
