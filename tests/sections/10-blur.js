// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: blur
const { section } = require("../lib");

section("blur", async ({ page, t, go, db, img }) => {
  await go();
  // Drag a cover's key into its keyhole. Waits for the lock art to settle first (on a busy machine
  // it can still be laying out), and tries again once if the first drag lands before it has.
  const dragKey = async (keySel, coverSel, opened) => {
    for (let tryN = 0; tryN < 3; tryN++) {
      let k = null;
      for (let i = 0; i < 40; i++) { // the same spot two frames running
        const a = await page.$eval(keySel, (b, cs) => { const r = b.getBoundingClientRect(), c = b.closest(cs).getBoundingClientRect(); const s = Math.max(c.width / 960, c.height / 540); return { x: r.x + r.width * .654, y: r.y + r.height * .5, dy: r.height * .483, kx: c.x + c.width / 2, ky: c.y + c.height / 2 + 22 * s, w: r.width }; }, coverSel);
        if (k && a.w > 0 && Math.abs(a.x - k.x) < .5 && Math.abs(a.y - k.y) < .5 && Math.abs(a.kx - k.kx) < .5) break;
        k = a; await page.waitForTimeout(100);
      }
      await page.mouse.move(k.x, k.y); await page.mouse.down(); await page.mouse.move(k.kx, k.ky + k.dy, { steps: 12 }); await page.mouse.up();
      try { await page.waitForFunction(opened, null, { timeout: 8000 }); return; } catch (e) { if (tryN === 2 || !(await page.$(keySel))) throw e; }
    }
  };
  await page.setInputFiles("input[data-pick]:not([capture])", img); await page.waitForSelector(".preview");
  await page.check("[data-blur-for=draft]");
  t("send as a puzzle switch", !!(await page.$("[data-puzzle-for=draft]")));
  await page.click("[data-action=post]"); await page.waitForSelector(".pair .tile-btn");
  const mine = (await db()).photos.find((p) => p.edit?.blur);
  t("saved blurred", !!mine);
  t("covered on Today", await page.$eval(".pair .tile img", (i) => i.classList.contains("blurred")));
  t("still blurred under the passcode screen", await page.evaluate(async () => { document.body.classList.add("locked"); (await import("/js/app/views.js")).render(); const on = document.querySelector(".pair .tile img").classList.contains("blurred"); document.body.classList.remove("locked"); return on; }));
  t("blur cover uses the lock art", await page.$eval(".pair .tile .blur-cover", (c) => /art-(key|steam)/.test(c.className) && /lock-|key-day-|steam-day-/.test(getComputedStyle(c).backgroundImage)));
  const openTile = (n) => page.evaluate((i) => document.querySelectorAll(".pair .tile-btn")[i].click(), n); // past the cover, straight to the viewer
  // the front page: the same key, right on the tile; a peek only
  await page.click(".pair .tile .key-art", { force: true }); await page.waitForTimeout(100);
  t("a tap on a covered tile doesn't open it", !(await page.$("#viewer.open")) && !!(await page.$(".pair .tile .t-cover")));
  await dragKey(".pair .tile .cover-key", ".t-cover", () => !document.querySelector(".pair .tile .blur-cover") && !document.querySelector(".pair .tile img.blurred"));
  t("key on the front page peeks", !(await page.$("#viewer.open")));
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); });
  t("front page peek blurs again when the app is put away", !!(await page.$(".pair .tile .t-cover.art-key")) && await page.$eval(".pair .tile img", (i) => i.classList.contains("blurred")));
  await openTile(0); await page.waitForSelector("#viewer.open");
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  t("covers again when the app is put away", !!(await page.$("#viewer .v-cover.art-key .cover-key")));
  t("no tap-to-peek badge on art", !(await page.$(".pair .tile .blur-badge")));
  await page.evaluate(() => Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }));
  await page.click("#viewer .key-art", { force: true }); await page.waitForTimeout(100);
  t("a tap doesn't open the key lock", !!(await page.$("#viewer .v-cover")));
  await dragKey("#viewer .cover-key", ".v-cover", () => !document.querySelector("#viewer .v-cover") && document.querySelector("#viewer .v-stage img"));
  t("key into the keyhole opens it", true);
  // the partner's: wipe the steam off
  await page.click("[data-action=viewer-close]");
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); const p = state.photos.find((x) => x.user_id === "demo-partner" && x.day === state.photos.find((y) => y.user_id === "demo-me" && y.edit?.blur).day); p.edit = { blur: true }; (await import("/js/app/views.js")).render(); });
  await page.waitForSelector(".pair .tile .t-cover.art-steam.ready");
  const fg = await page.$eval(".pair .tile .t-cover.art-steam .steam-glass", (c) => { c.scrollIntoView({ block: "center" }); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  for (let row = 0; row < 8 && await page.$(".pair .tile .t-cover.art-steam"); row++) { const y = fg.y + fg.h * (row + .5) / 8; await page.mouse.move(fg.x + 5, y); await page.mouse.down(); await page.mouse.move(fg.x + fg.w - 5, y, { steps: 12 }); await page.mouse.up(); }
  await page.waitForFunction(() => !document.querySelector(".pair .tile .t-cover.art-steam"), null, { timeout: 8000 });
  t("wiping the steam on the front page peeks", !(await page.$("#viewer.open")));
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); });
  await openTile(1); await page.waitForSelector("#viewer .v-cover.art-steam.ready");
  const g = await page.$eval("#viewer .steam-glass", (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  for (let row = 0; row < 8 && await page.$("#viewer .steam-glass"); row++) { const y = g.y + g.h * (row + .5) / 8; await page.mouse.move(g.x + 5, y); await page.mouse.down(); await page.mouse.move(g.x + g.w - 5, y, { steps: 12 }); await page.mouse.up(); }
  await page.waitForFunction(() => !document.querySelector("#viewer .v-cover"));
  t("wiping the steam off opens it", true);
  await page.click("[data-action=viewer-close]"); await openTile(0); await page.waitForSelector("#viewer.open");
  t("blur waits in the More row", !(await page.isVisible("#viewer [data-action=toggle-blur]")));
  await page.click("#viewer [data-action=viewer-more]"); await page.click("#viewer [data-action=toggle-blur]");
  await page.waitForFunction((id) => !JSON.parse(localStorage.getItem("daily-us-demo")).photos.find((p) => p.id === id).edit?.blur, mine.id);
  t("blur off from the viewer", true);
  // a puzzle from your partner: hidden until all 12 pieces are in
  await page.click("[data-action=viewer-close]");
  await page.waitForLoadState("load"); // a busy machine can be mid-reload here (a new offline copy taking over): wait for it
  await page.waitForFunction(() => !!document.querySelector(".pair .tile"));
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); const p = state.photos.find((x) => x.user_id === "demo-partner" && x.day === state.photos.find((y) => y.user_id === "demo-me").day); p.edit = { puzzle: true }; (await import("/js/app/views.js")).render(); });
  t("partner's puzzle covered on Today", !!(await page.$(".pair .tile .puzzle-cover")));
  await openTile(1); await page.waitForSelector("#viewer .v-puzzle");
  t("no Save on an unsolved puzzle", !(await page.$("#viewer [data-action=save-photo]")));
  await page.click("#viewer .v-puzzle"); await page.waitForSelector(".puzzle-ov .pz-piece >> nth=11");
  t("12 jigsaw pieces", (await page.$$(".puzzle-ov .pz-piece")).length === 12);
  for (let i = 0; i < 12; i++) {
    const m = await page.evaluate(() => { const c = [...document.querySelectorAll(".puzzle-ov .pz-piece:not(.in)")].sort((a, b) => b.style.zIndex - a.style.zIndex)[0]; const a = c.parentElement.getBoundingClientRect(), r = c.getBoundingClientRect(), [hx, hy] = c.dataset.home.split(",").map(Number); return { x: r.x + r.width / 2, y: r.y + r.height / 2, tx: a.x + hx + r.width / 2, ty: a.y + hy + r.height / 2 }; });
    await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.move(m.tx + 3, m.ty - 2, { steps: 6 }); await page.mouse.up();
  }
  t("all pieces snap in", (await page.$$(".puzzle-ov .pz-piece.in")).length === 12 && /Solved/.test(await page.textContent(".pz-count")));
  await page.click(".pz-done");
  t("Done closes the puzzle", !(await page.$(".puzzle-ov")));
  t("solving shows the photo", !(await page.$("#viewer .v-puzzle")) && !!(await page.$("#viewer [data-action=puzzle]")) && !(await page.$(".pair .tile .puzzle-cover")));
  await page.click("[data-action=viewer-close]"); await openTile(0); await page.waitForSelector("#viewer.open");
  if (!(await page.isVisible("#viewer .v-more"))) await page.click("#viewer [data-action=viewer-more]"); await page.click("#viewer [data-action=toggle-puzzle]");
  await page.waitForFunction((id) => JSON.parse(localStorage.getItem("daily-us-demo")).photos.find((p) => p.id === id).edit?.puzzle, mine.id);
  t("puzzle lock from the viewer", /Unlock/.test(await page.textContent("#viewer [data-action=toggle-puzzle]")));
  await page.click("[data-action=viewer-close]");
  t("your puzzle-locked photo shows the puzzle cover", !!(await page.$(".pair .tile .puzzle-cover")));
  await openTile(0); await page.click("#viewer .v-puzzle");
  t("a tap opens your own", !(await page.$("#viewer .v-puzzle")) && !(await page.$(".puzzle-ov")));
  if (!(await page.isVisible("#viewer .v-more"))) await page.click("#viewer [data-action=viewer-more]"); await page.click("#viewer [data-action=toggle-puzzle]");
  await page.waitForFunction((id) => !JSON.parse(localStorage.getItem("daily-us-demo")).photos.find((p) => p.id === id).edit?.puzzle, mine.id);
  t("you can turn your puzzle lock off", true);
  await page.click("[data-action=viewer-close]");
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); const p = state.photos.find((x) => x.user_id === "demo-partner" && x.day === state.photos.find((y) => y.user_id === "demo-me").day); p.edit = { puzzle: true }; (await import("/js/app/views.js")).render(); });
  await openTile(1); await page.waitForSelector("#viewer [data-action=toggle-puzzle]", { state: "attached" }); // already solved on this phone
  if (!(await page.isVisible("#viewer .v-more"))) await page.click("#viewer [data-action=viewer-more]"); await page.click("#viewer [data-action=toggle-puzzle]");
  await page.waitForFunction(() => /Lock/.test(document.querySelector("#viewer [data-action=toggle-puzzle]")?.textContent));
  t("you can turn your partner's puzzle lock off", await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); return !state.photos.some((p) => p.edit?.puzzle); }));
  t("solved puzzles are kept on your account", (await db()).marks?.some((m) => m.kind === "solved"));
  t("opened photos are kept on your account", (await db()).marks?.some((m) => m.kind === "seen") && (await db()).marks?.some((m) => m.kind === "since"));
  await page.click("#viewer [data-action=toggle-puzzle]");
  await page.waitForSelector("#viewer .v-puzzle");
  t("you can puzzle-lock your partner's photo (then you solve it)", (await db()).photos.find((p) => p.user_id === "demo-partner" && p.edit?.puzzle) && !(await db()).marks.some((m) => m.kind === "solved"));
});
