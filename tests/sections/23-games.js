// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: games — each tap updates the open sheet in place: no slide-up again, no pictures reloading.
const { section } = require("../lib");

section("games", async ({ page, t, go }) => {
  await go();
  await page.click("[data-action=games]"); await page.waitForSelector("#overlay .sheet");
  await page.click("[data-action=game-wyr]"); await page.waitForSelector("#overlay [data-action=gm-wyr]");
  await page.evaluate(() => { window.__sheet = document.querySelector("#overlay .sheet"); window.__head = document.querySelector("#overlay .sheet-head"); });
  await page.click("#overlay [data-action=gm-wyr-pick] >> nth=0"); await page.click("#overlay [data-action=gm-wyr]"); await page.waitForTimeout(300);
  const same = await page.evaluate(() => ({
    sheet: document.querySelector("#overlay .sheet") === window.__sheet,
    head: document.querySelector("#overlay .sheet-head") === window.__head,
    answered: /2 of 5/.test(document.querySelector("#overlay .gm-num")?.textContent || "") // sent, and on to the next one
  }));
  t("a tap keeps the same sheet (no slide-up again)", same.sheet);
  t("what didn't change isn't redrawn", same.head);
  t("and the answer shows", same.answered);
  // Four in a row: a move changes one slot, the rest of the board stays as it is
  await page.click("#overlay [data-action=games]").catch(() => {});
  await page.evaluate(async () => (await import("/js/app/rounds.js")).actions["round-open"]({ dataset: { kind: "four" } }));
  await page.waitForSelector("#overlay [data-action=round-new][data-kind=four]");
  await page.click("#overlay [data-action=round-new][data-kind=four]");
  await page.waitForSelector("#overlay .rd-four [data-action=board-move]", { timeout: 10000 });
  await page.evaluate(() => { window.__sheet = document.querySelector("#overlay .sheet"); window.__slots = [...document.querySelectorAll("#overlay .rd-slot")]; });
  await page.click("#overlay .rd-four [data-action=board-move][data-col='3']");
  await page.waitForFunction(() => [...document.querySelectorAll("#overlay .rd-slot")].some((el) => el.innerHTML.trim()), null, { timeout: 10000 });
  const four = await page.evaluate(() => {
    const now = [...document.querySelectorAll("#overlay .rd-slot")];
    return { sheet: document.querySelector("#overlay .sheet") === window.__sheet, kept: now.filter((el, i) => el === window.__slots[i]).length, all: now.length,
      placed: now.filter((el) => el.innerHTML.trim()).length };
  });
  t("Four in a row: a move keeps the sheet", four.sheet);
  t("and the board (no redraw)", four.kept >= 40 && four.placed === 1, JSON.stringify(four));
  // going to another game starts it from the top, still without a new sheet
  await page.click("#overlay .sheet-head [data-action=games]").catch(() => {});
  t("still one sheet open", (await page.$$("#overlay .sheet")).length === 1);
  // This or that: a new round never repeats a pair from the rounds before it (until all of them have been used)
  const tt = await page.evaluate(async () => {
    const rounds = await import("/js/app/rounds.js"), { state } = await import("/js/app/state.js");
    for (let k = 0; k < 4; k++) await rounds.newRound("thisthat");
    const qs = state.rounds.rounds.filter((r) => r.kind === "thisthat").slice(-4).map((r) => r.state.qs);
    return { sizes: qs.map((q) => q.length), all: qs.flat().length, distinct: new Set(qs.flat()).size };
  });
  t("This or that: 4 rounds in a row, 40 picks, no pair twice", tt.sizes.every((n) => n === 10) && tt.all === 40 && tt.distinct === 40, JSON.stringify(tt));
});

