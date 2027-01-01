// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: draw
const { section } = require("../lib");

section("draw", async ({ page, t, go, db }) => {
  await go();
  await page.evaluate(() => document.querySelector(".notes-menu [data-action=draw-note]").click()); await page.waitForSelector(".draw-pad canvas");
  t("send off before drawing", await page.$eval("[data-dp=send]", (b) => b.disabled));
  const box = await (await page.$(".draw-pad canvas")).boundingBox();
  const stroke = async (pts) => { await page.mouse.move(box.x + pts[0][0] * box.width, box.y + pts[0][1] * box.height); await page.mouse.down(); for (const [x, y] of pts.slice(1)) await page.mouse.move(box.x + x * box.width, box.y + y * box.height, { steps: 6 }); await page.mouse.up(); };
  await page.click('[data-dp-color="#e23d69"]');
  await stroke([[0.5, 0.35], [0.2, 0.3], [0.5, 0.72], [0.8, 0.3], [0.5, 0.35]]);
  await stroke([[0.1, 0.1], [0.2, 0.2]]); await page.click("[data-dp=undo]");
  await page.click("[data-dp-brush=glit]"); await stroke([[0.1, 0.8], [0.4, 0.85]]);
  // a sticker, dragged; a shape, made bigger; words
  await page.click("[data-dp-tab=sticker]"); await page.click('[data-dp-sticker="🥰"]');
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.6, { steps: 4 }); await page.mouse.up();
  await page.click("[data-dp-tab=shape]"); await page.click("[data-dp-shape=heart]"); await page.click("[data-dp=bigger]");
  await page.click("[data-dp-tab=text]"); await page.fill(".dp-text", "Love you"); await page.click("[data-dp=add-text]");
  t("the one you're moving can be removed", await page.isVisible("[data-dp=remove]"));
  await page.click("[data-dp-tab=paper]"); await page.click("[data-dp-bg=blush]");
  await page.click("[data-dp=send]"); await page.waitForSelector(".draw-pad", { state: "detached" });
  const saved = (await db()).notes.find((n) => n.drawing);
  const kinds = saved?.drawing.s.map((x) => x.k || x.b || "pen").join(",");
  t("drawing saved (undo dropped a stroke)", kinds === "pen,glit,st,sh,tx" && saved.drawing.bg === "blush", JSON.stringify({ kinds, bg: saved?.drawing.bg }));
  const st = saved?.drawing.s[2], sh = saved?.drawing.s[3];
  await page.evaluate(() => document.querySelector(".notes-menu [data-action=draw-note]").click()); await page.waitForSelector(".draw-pad canvas");
  t("opens on the paper you used last", await page.$eval("[data-dp-bg=blush]", (b) => b.classList.contains("on")));
  await page.click("[data-dp=cancel]"); await page.waitForSelector(".draw-pad", { state: "detached" });
  t("sticker moved, shape made bigger, words kept", st?.e === "🥰" && st.p[0] < 400 && sh?.z > 200 && saved.drawing.s[4].t === "Love you", JSON.stringify(saved?.drawing.s.slice(2).map(({ p, ...x }) => ({ ...x, at: p.slice(0, 2) }))));
  // a shape turned, made smaller, outlined and recoloured with a picked colour; words changed as you type; a sticker removed
  await page.evaluate(() => document.querySelector(".notes-menu [data-action=draw-note]").click()); await page.waitForSelector(".draw-pad canvas");
  await page.click("[data-dp-tab=shape]"); await page.click("[data-dp-shape=star]");
  await page.click("[data-dp=turn]"); await page.click("[data-dp=smaller]"); await page.click("[data-panel=shape] [data-dp-fill='0']");
  await page.$eval("[data-panel=shape] [data-dp-ink]", (i) => { i.value = "#123456"; i.dispatchEvent(new Event("input")); });
  t("a picked colour shows on its button", await page.$eval("[data-panel=shape] .dp-ink-custom", (b) => b.classList.contains("on")));
  // two fingers spread apart and turned: the chosen shape grows and turns with them
  { const b = await (await page.$(".draw-pad canvas")).boundingBox(), cx = b.x + b.width / 2, cy = b.y + b.height * 0.5;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    await touch("touchStart", [[cx - 10, cy], [cx + 10, cy]]);
    for (let i = 1; i <= 5; i++) await touch("touchMove", [[cx - 10 - i * 8, cy - i * 4], [cx + 10 + i * 8, cy + i * 4]]);
    await touch("touchEnd", []);
    await cdp.detach(); }
  await page.click("[data-dp-tab=text]"); await page.fill(".dp-text", "Hi"); await page.click("[data-dp=add-text]");
  t("chosen words: the button starts new ones", (await page.textContent("[data-dp=add-text]")).trim() === "New");
  await page.fill(".dp-text", "Hey you");
  await page.click("[data-dp-tab=sticker]"); await page.click('[data-dp-sticker="🥰"]'); await page.click("[data-dp=remove]");
  t("nothing chosen after removing", !(await page.isVisible("[data-dp=remove]")));
  await page.click("[data-dp=send]"); await page.waitForSelector(".draw-pad", { state: "detached" });
  const two = (await db()).notes.filter((n) => n.drawing).at(-1)?.drawing.s || [];
  t("turned, smaller, pinched bigger and turned, outlined, recoloured; words edited; sticker gone",
    two.length === 2 && two[0].k === "sh" && two[0].h === "star" && two[0].r > 15 && two[0].z > 167 && two[0].f === 0 && two[0].c === "#123456" && two[1].t === "Hey you" && two[1].c === "#123456",
    JSON.stringify(two.map(({ p, ...x }) => x)));
  // clear empties it; an empty pad cancels without asking
  await page.evaluate(() => document.querySelector(".notes-menu [data-action=draw-note]").click()); await page.waitForSelector(".draw-pad canvas");
  await stroke([[0.3, 0.3], [0.6, 0.6]]);
  t("send on once there's a stroke", !(await page.$eval("[data-dp=send]", (b) => b.disabled)));
  await page.click("[data-dp=clear]");
  t("clear empties the drawing", await page.$eval("[data-dp=send]", (b) => b.disabled) && await page.$eval("[data-dp=undo]", (b) => b.disabled));
  await page.click("[data-dp=cancel]"); await page.waitForSelector(".draw-pad", { state: "detached" });
  await page.waitForTimeout(300); // the back button's history step goes first (js/app/back.js), then the reload
  // Sam sends one back: it pops up and plays
  // added through the guest backend, as the app saves: written into localStorage by hand, a save the app made just
  // after (before the reload) put back its own copy without it (v360: the first-try failures under load, "stored": 0)
  await page.evaluate(async () => { const { api } = await import("/js/app/state.js"); const m = api.db.notes.find((n) => n.drawing);
    api.db.notes.push({ ...m, id: crypto.randomUUID(), from_user: "demo-partner", to_user: "demo-me", opened_at: null, created_at: new Date().toISOString() }); api.save(); });
  await page.reload();
  await page.waitForSelector(".draw-view canvas", { timeout: 15000 }).catch(async (e) => {
    // not popped up: say why (what the pop-up in js/app/notes.js showNewDrawings checks), then fail as before
    const why = await page.evaluate(async () => {
      const { state, isReloading } = await import("/js/app/state.js"), notes = await import("/js/app/notes.js");
      const waiting = state.notes.filter((n) => n.to_user === state.userId && !n.opened_at && n.drawing);
      const stored = JSON.parse(localStorage.getItem("daily-us-demo") || "{}").notes?.filter((n) => n.to_user === "demo-me" && !n.opened_at && n.drawing).length;
      return JSON.stringify({ stored, loaded: waiting.length, seen: waiting.map((n) => notes.drawingsSeen.has(n.id)), showing: notes.drawingShowing,
        reloading: isReloading(), overlay: document.getElementById("overlay")?.className, editor: !!document.querySelector(".editor"),
        visible: document.visibilityState, xmas: !!document.querySelector("#xmas"), user: !!state.userId, at: location.href });
    }).catch((x) => `(couldn't read: ${x.message})`);
    throw new Error(`${e.message.split("\n")[0]} — why: ${why}`);
  });
  t("Sam's drawing pops up", true);
  await page.click(".draw-view canvas"); // tap skips to the end
  await page.click("[data-dv=close]");
  t("marked opened", (await db()).notes.filter((n) => n.drawing && n.to_user === "demo-me").every((n) => n.opened_at));
  await page.reload(); await page.waitForSelector(".notes-menu");
  await page.evaluate(async () => { await (await import("/js/app/state.js")).afterUpdateCheck(); await new Promise((r) => setTimeout(r, 100)); }); // the pop-up waits for this
  t("no pop-up the second time", !(await page.$(".draw-view")));
  await page.evaluate(() => document.querySelector(".notes-menu [data-action=all-notes]").click()); await page.waitForSelector(".notes-history");
  t("every drawing in the list", (await page.$$(".notes-history > *")).length === 3);
  await page.click(".notes-history [data-action=view-drawing] >> nth=0"); await page.waitForSelector(".draw-view");
  t("list opens the drawing", true);
});
