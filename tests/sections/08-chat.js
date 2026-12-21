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
});
