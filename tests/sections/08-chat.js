// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: chat
const { section } = require("../lib");

section("chat", async ({ page, t, go, db, put }) => {
  await go();
  await put((d) => (d.messages ||= []).push({ id: "m1", from_user: "demo-partner", to_user: "demo-me", body: "Goodnight <b>x</b>", read_at: null, created_at: new Date().toISOString() }));
  await page.reload(); await page.waitForSelector(".tabbar");
  t("unread badge", !!(await page.$(".tab-badge")));
  await page.click("[data-tab=chat]"); await page.waitForSelector(".bubble.theirs");
  t("their message, as text", (await page.textContent(".bubble.theirs .bubble-text")) === "Goodnight <b>x</b>");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).messages.find((m) => m.id === "m1").read_at);
  t("marked read", true);
  await page.fill("#chat-input", "Night babe 🌙"); await page.press("#chat-input", "Enter"); await page.waitForSelector(".bubble.mine");
  await page.fill("#chat-input", "half typed");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await page.waitForTimeout(400);
  t("draft kept through refresh", (await page.inputValue("#chat-input")) === "half typed");
  // a redraw between finger down and up (a message, the weather) must not swallow the tab tap
  const tb = await page.locator("[data-tab=today]").boundingBox(); const tx = tb.x + tb.width / 2, ty = tb.y + tb.height / 2;
  await page.mouse.move(tx, ty); await page.mouse.down();
  await page.evaluate(async () => (await import("/js/app/views.js")).render());
  await page.mouse.up(); await page.waitForTimeout(150);
  t("tab tap survives a redraw mid-tap", await page.evaluate(() => !document.body.classList.contains("chat-mode") && document.querySelector(".tabbar .active")?.dataset.tab === "today"));
  await page.waitForFunction(() => !JSON.parse(localStorage.getItem("daily-us-demo")).messages.some((m) => m.id === "m1"));
  t("read message gone after leaving", (await db()).messages.some((m) => m.body === "Night babe 🌙"));
  // Chat redraws whenever anything changes; only opening it or a new message may move the page
  await page.setViewportSize({ width: 390, height: 500 });
  await page.evaluate(async () => {
    const { setRows } = await import("/js/app/store.js");
    setRows("messages", Array.from({ length: 30 }, (_, i) => ({ id: "x" + i, from_user: i % 2 ? "demo-me" : "demo-partner",
      to_user: i % 2 ? "demo-partner" : "demo-me", body: "line " + i, read_at: "2026-01-01", created_at: new Date(Date.now() - (30 - i) * 6e4).toISOString() })));
  });
  await page.click("[data-tab=chat]"); await page.waitForSelector(".bubble");
  t("opens at the newest", await page.evaluate(() => window.scrollY + innerHeight >= document.body.scrollHeight - 2));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(async () => (await import("/js/app/views.js")).render({ quiet: true }));
  t("a redraw leaves the page where it was", await page.evaluate(() => window.scrollY === 0));
  await page.evaluate(async () => {
    const { addRow } = await import("/js/app/store.js");
    addRow("messages", { id: "new1", from_user: "demo-partner", to_user: "demo-me", body: "new one", read_at: null, created_at: new Date().toISOString() });
    (await import("/js/app/views.js")).render({ quiet: true });
  });
  t("a new message goes to the newest", await page.evaluate(() => window.scrollY + innerHeight >= document.body.scrollHeight - 2));
  // a page that fails to draw still leaves the tab bar working, and is logged
  await page.evaluate(async () => {
    const { setRows } = await import("/js/app/store.js");
    setRows("messages", [{ id: "bad", created_at: "x", get body() { throw new Error("bad row"); } }]);
    (await import("/js/app/views.js")).render();
  });
  t("broken page says so", (await page.textContent("main")).includes("Something went wrong showing this"));
  await page.click("[data-tab=today]"); await page.waitForTimeout(150);
  t("tab bar still works", await page.evaluate(() => document.querySelector(".tabbar .active")?.dataset.tab === "today"));
  t("and it's logged", await page.evaluate(() => JSON.stringify(localStorage).includes("drawing chat")));
});
