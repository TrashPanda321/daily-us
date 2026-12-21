// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: redraw
const { section } = require("../lib");

section("redraw", async ({ page, t, go }) => {
  await go();
  const views = "/js/app/views.js", st = "/js/app/state.js";
  // nothing changed: a background update leaves every part of the page as it is
  const kept = () => page.evaluate(() => [...document.querySelectorAll("main > *")].filter((n) => n.__mark).length);
  const all = await page.evaluate(() => { const ns = [...document.querySelectorAll("main > *")]; ns.forEach((n) => { n.__mark = 1; }); document.querySelector("nav.tabbar").__mark = 1; return ns.length; });
  await page.evaluate(async (v) => (await import(v)).render({ quiet: true }), views);
  t("nothing new: nothing redrawn", (await kept()) === all && await page.evaluate(() => document.querySelector("nav.tabbar").__mark === 1));
  // something changes (their name): it shows everywhere, the same as a full redraw
  const same = await page.evaluate(async ([v, s]) => {
    const { state } = await import(s), { render } = await import(v);
    state.members.find((m) => m.user_id !== state.userId).display_name = "Sammy";
    render({ quiet: true });
    const quiet = document.querySelector("main").innerText;
    render();
    return quiet === document.querySelector("main").innerText && /Sammy/.test(quiet);
  }, [views, st]);
  t("a change shows, and the page matches a full redraw", same);
  await page.evaluate(() => document.querySelectorAll("main > *").forEach((n) => { n.__mark = 1; }));
  await page.evaluate(async ([v, s]) => { const { state } = await import(s); state.weather = { ...state.weather }; (await import(v)).render({ quiet: true }); }, [views, st]);
  t("a background update with nothing new keeps every part", (await kept()) === all);
  await page.evaluate(async ([v, s]) => { const { state } = await import(s); state.members.find((m) => m.user_id !== state.userId).display_name = "Sam"; (await import(v)).render({ quiet: true }); }, [views, st]);
  t("only the parts with the name in them are swapped", (await kept()) > 0 && !/Sammy/.test(await page.textContent("main")));
  // chat: a message arrives while you're typing; the box keeps your words, the cursor and its place
  await page.click("[data-tab=chat]"); await page.waitForSelector("#chat-input");
  await page.fill("#chat-input", "half typed"); await page.focus("#chat-input");
  await page.evaluate(() => { const i = document.getElementById("chat-input"); i.__mark = 1; i.setSelectionRange(4, 4); });
  await page.evaluate(async ([v, s]) => { const { state } = await import(s); state.messages.push({ id: "m-in", from_user: "demo-partner", to_user: "demo-me", body: "Miss you", read_at: null, created_at: new Date().toISOString() }); (await import(v)).render({ quiet: true }); }, [views, st]);
  t("a message arrives while typing: it shows, and the typing stays put", await page.evaluate(() => {
    const i = document.getElementById("chat-input");
    return /Miss you/.test(document.querySelector(".chat-list").textContent) && i.__mark === 1 && document.activeElement === i && i.value === "half typed" && i.selectionStart === 4;
  }));
});
