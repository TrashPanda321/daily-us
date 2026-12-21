// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: editor
const { section } = require("../lib");

section("editor", async ({ page, t, go, db, img }) => {
  await go();
  await page.setInputFiles("input[data-pick]:not([capture])", img); await page.waitForSelector(".preview");
  await page.click("[data-action=decorate]"); await page.waitForSelector(".editor canvas");
  await page.click("[data-ed-tab=filters]"); await page.click("[data-ed-filter=vintage]");
  await page.click("[data-ed-tab=frame]"); await page.click("[data-ed-frame=polaroid]"); await page.click("[data-ed-frame=polaroid]");
  t("frame taps off again", !(await page.$("[data-ed-frame=polaroid].on")) && !!(await page.$("[data-ed-frame=none].on")));
  // your own words: added at the bottom, restyled, dragged up, pinched bigger; then a date stamp, a sticker and an animation
  const ebox = async () => (await page.$(".editor canvas")).boundingBox();
  await page.click("[data-ed-tab=banners]"); await page.fill(".ed-own input[name=t]", "Love you"); await page.press(".ed-own input[name=t]", "Enter");
  await page.click("[data-ed-style=bold]");
  t("the new words are chosen, so their style can change", await page.$eval("[data-ed-style=bold]", (b) => b.classList.contains("on")));
  { const b = await ebox(); await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.82); await page.mouse.down();
    await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.45, { steps: 6 }); await page.mouse.up();
    const cx = b.x + b.width * 0.5, cy = b.y + b.height * 0.45;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    await touch("touchStart", [[cx - 6, cy], [cx + 6, cy]]);
    for (let i = 1; i <= 5; i++) await touch("touchMove", [[cx - 6 - i * 10, cy - i * 3], [cx + 6 + i * 10, cy + i * 3]]);
    await touch("touchEnd", []); await cdp.detach(); }
  await page.fill(".ed-own input[name=t]", "Love you more");
  t("chosen words: the box edits them", (await page.inputValue(".ed-own input[name=t]")) === "Love you more");
  await page.press(".ed-own input[name=t]", "Enter");
  await page.click("[data-ed-tab=stickers]"); await page.click("[data-ed=stamp]"); await page.click('.editor-panel [data-ed-sticker="🥰"]');
  await page.click("[data-ed-tab=frame]"); await page.click(".editor-panel [data-ed-effect] >> nth=0");
  t("an animation is picked", !!(await page.$(".editor-panel [data-ed-effect].on")));
  await page.click("[data-ed=done]"); await page.waitForSelector(".editor", { state: "detached" });
  await page.click("[data-action=post]"); await page.waitForSelector(".pair .tile-btn");
  const mine = (await db()).photos.find((p) => p.user_id === "demo-me" && p.edit);
  t("filter saved", mine?.edit?.filter === "vintage", JSON.stringify(mine?.edit));
  const L = mine?.edit?.layers || [], words = L.find((l) => l.kind === "text" && l.style !== "stamp");
  t("words saved: edited, restyled, moved up, made bigger", words?.text === "Love you more" && words.style === "bold" && words.y < 0.6 && words.s > 0.075 && words.r !== 0, JSON.stringify(words));
  t("date stamp, sticker and animation saved", L.some((l) => l.style === "stamp") && L.some((l) => l.kind === "emoji" && l.text === "🥰") && !!mine?.edit?.effect, JSON.stringify(mine?.edit));
});

// The ✕ and ↻ handles on the chosen one (drawn on the photo, so found the way the editor finds them), and Cancel.
section("editor-handles", async ({ page, t, go }) => {
  await go();
  const open = () => page.evaluate(async () => {
    const c = document.createElement("canvas"); c.width = 800; c.height = 600;
    const g = c.getContext("2d"); g.fillStyle = "#c9a"; g.fillRect(0, 0, 800, 600);
    window.__src = await new Promise((r) => c.toBlob(r, "image/jpeg"));
    const { openEditor } = await import("/js/features/editor.js");
    window.__done = openEditor(window.__src, { phrases: ["Hi there"] });
  });
  const handles = () => page.evaluate(async () => { // the words added first sit at x .5, y .82, size .06, straight
    const { measure } = await import("/js/features/edit-render.js");
    const cv = document.querySelector(".editor canvas"), r = cv.getBoundingClientRect(), W = 800, H = 600;
    const { w, h } = measure(cv.getContext("2d"), { kind: "text", text: "Hi there", style: "ribbon", s: 0.06 }, W);
    const pad = (18 * W / cv.clientWidth) * 0.4, cx = 0.5 * W, cy = 0.82 * H;
    const css = (x, y) => ({ x: r.left + (x / W) * r.width, y: r.top + (y / H) * r.height });
    return { del: css(cx - w / 2 - pad, cy - h / 2 - pad), rot: css(cx + w / 2 + pad, cy + h / 2 + pad) };
  });
  const result = () => page.evaluate(async () => { const r = await window.__done; return r && { same: r.blob === window.__src, edit: r.edit }; });

  await open(); await page.waitForSelector(".editor canvas"); await page.waitForTimeout(150);
  await page.click("[data-ed-phrase]"); await page.waitForTimeout(100);
  let hd = await handles();
  await page.mouse.move(hd.rot.x, hd.rot.y); await page.mouse.down();
  await page.mouse.move(hd.rot.x + 40, hd.rot.y + 60, { steps: 6 }); await page.mouse.up();
  await page.click("[data-ed=done]");
  const turned = (await result())?.edit.layers[0];
  t("↻ makes it bigger and turns it", turned?.s > 0.06 && turned.r > 0.1, JSON.stringify(turned));

  await open(); await page.waitForSelector(".editor canvas"); await page.waitForTimeout(150);
  await page.click("[data-ed-phrase]"); await page.waitForTimeout(100);
  hd = await handles();
  await page.mouse.click(hd.del.x, hd.del.y);
  await page.click("[data-ed=done]");
  const gone = await result();
  t("✕ takes it off (nothing left, so the photo comes back as it was)", gone?.edit.layers.length === 0 && gone.same, JSON.stringify(gone?.edit));

  await open(); await page.waitForSelector(".editor canvas"); await page.waitForTimeout(150);
  await page.click("[data-ed-phrase]"); await page.click("[data-ed=cancel]");
  t("Cancel closes without saving", (await result()) === null && !(await page.$(".editor")));
});
