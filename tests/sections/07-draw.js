// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: draw
const { section } = require("../lib");

section("draw", async ({ page, t, go, db }) => {
  await go();
  await page.evaluate(() => document.querySelector(".notes-card [data-action=draw-note]").click()); await page.waitForSelector(".draw-pad canvas");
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
  await page.evaluate(() => document.querySelector(".notes-card [data-action=draw-note]").click()); await page.waitForSelector(".draw-pad canvas");
  t("opens on the paper you used last", await page.$eval("[data-dp-bg=blush]", (b) => b.classList.contains("on")));
  await page.click("[data-dp=cancel]"); await page.waitForSelector(".draw-pad", { state: "detached" });
  t("sticker moved, shape made bigger, words kept", st?.e === "🥰" && st.p[0] < 400 && sh?.z > 200 && saved.drawing.s[4].t === "Love you", JSON.stringify(saved?.drawing.s.slice(2).map(({ p, ...x }) => ({ ...x, at: p.slice(0, 2) }))));
  // Sam sends one back: it pops up and plays
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("daily-us-demo")); const m = d.notes.find((n) => n.drawing); d.notes.push({ ...m, id: crypto.randomUUID(), from_user: "demo-partner", to_user: "demo-me", opened_at: null, created_at: new Date().toISOString() }); localStorage.setItem("daily-us-demo", JSON.stringify(d)); });
  await page.reload(); await page.waitForSelector(".draw-view canvas", { timeout: 15000 });
  t("Sam's drawing pops up", true);
  await page.click(".draw-view canvas"); // tap skips to the end
  await page.click("[data-dv=close]");
  t("marked opened", (await db()).notes.filter((n) => n.drawing && n.to_user === "demo-me").every((n) => n.opened_at));
  await page.reload(); await page.waitForSelector(".notes-card");
  await page.evaluate(async () => { await (await import("/js/app/state.js")).afterUpdateCheck(); await new Promise((r) => setTimeout(r, 100)); }); // the pop-up waits for this
  t("no pop-up the second time", !(await page.$(".draw-view")));
  await page.evaluate(() => document.querySelector(".notes-card [data-action=all-notes]").click()); await page.waitForSelector(".notes-history");
  t("both drawings in the list", (await page.$$(".notes-history > *")).length === 2);
  await page.click(".notes-history [data-action=view-drawing] >> nth=0"); await page.waitForSelector(".draw-view");
  t("list opens the drawing", true);
});
