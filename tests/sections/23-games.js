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
  // his ask: "make it show the last move that was made"
  t("Four in a row: the last move is marked (the piece that just dropped, bottom of column 4)", await page.evaluate(() => {
    const last = [...document.querySelectorAll("#overlay .rd-slot.rd-last")], all = [...document.querySelectorAll("#overlay .rd-slot")];
    return last.length === 1 && all.indexOf(last[0]) === 38 && !!last[0].innerHTML.trim(); }));
  // his pick "Soft glow": a still glow behind the piece, not a pulsing ring
  t("the last move glows softly: no ring, no pulsing", await page.evaluate(() => {
    const cs = getComputedStyle(document.querySelector("#overlay .rd-slot.rd-last"));
    return cs.animationName === "none" && !/0px 0px 0px [1-9]/.test(cs.boxShadow) && cs.backgroundImage.includes("radial-gradient"); }));
  t("Tic-tac-toe: the last move is marked too", await page.evaluate(async () => {
    const { board } = await import("/js/app/boards.js"), { state } = await import("/js/app/state.js");
    const r = { id: "t-last", kind: "ttt", started_by: state.userId }, ev = (i, n) => ({ round_id: "t-last", kind: "move", data: { i }, created_at: `2027-01-01T00:00:0${n}Z` });
    return board(r, [ev(4, 1), ev(0, 2), ev(8, 3)]).last === 8 && board(r, []).last === -1; }));
  // his ask: "The game title doesn't have a dot so you have to figure out which game"
  const dots = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), g = await import("/js/app/games.js");
    const was = state.gamesWaiting; state.gamesWaiting = [...(was || []), "wyr"];
    g.showGames(); await new Promise((r) => setTimeout(r, 300));
    const rows = [...document.querySelectorAll("#overlay .gm-row")].map((b) => ({ name: b.querySelector("b")?.textContent.trim(), dot: !!b.querySelector(".gm-dot") }));
    state.gamesWaiting = was; return rows;
  });
  t("Games list: a red dot on the game that's your turn (Would you rather), none on the others", dots.find((r) => /Would you rather/.test(r.name))?.dot
    && dots.filter((r) => r.dot).length === 1, JSON.stringify(dots));
  // going to another game starts it from the top, still without a new sheet
  await page.click("#overlay .sheet-head [data-action=games]").catch(() => {});
  t("still one sheet open", (await page.$$("#overlay .sheet")).length === 1);
  // This or that: a new round never repeats a pair from the rounds before it (until all of them have been used)
  const tt = await page.evaluate(async () => {
    const rounds = await import("/js/app/rounds.js"), { state } = await import("/js/app/state.js");
    for (let k = 0; k < 4; k++) await rounds.newRound("thisthat");
    const qs = state.rounds.rounds.filter((r) => r.kind === "thisthat").slice(-4).map((r) => r.state.qs);
    return { sizes: qs.map((q) => q.length), all: qs.flat().length, distinct: new Set(qs.flat()).size, picked: qs.flat() };
  });
  t("This or that: 4 rounds in a row, 40 picks, no pair twice", tt.sizes.every((n) => n === 10) && tt.all === 40 && tt.distinct === 40, JSON.stringify(tt));
  // know-me: "Who's the better cook?" names you both: about you it's your name first, guessing theirs it's theirs first
  t("know-me: who-of-you questions show your names, the right way round for answering and guessing", await page.evaluate(async () => {
    const { KNOW } = await import("/js/app/know-questions.js"), h = await import("/js/app/helpers.js"), { state } = await import("/js/app/state.js");
    const who = KNOW.filter(([, o]) => o.includes("{me}")), them = h.partner().user_id, mine = h.me().display_name;
    return who.length >= 8 && who.every(([, o]) => o[0] === "{me}" && o[1] === "{them}")
      && h.whoText("{me}") === mine && h.whoText("{them}") === h.partnerName() && h.whoText("{me}", them) === h.partnerName() && h.whoText("{them}", them) === mine
      && !!state.userId;
  }));
  // know-me: each question shows real choices, none twice; a choice is left out only for one that means the same
  t("know-me: each question's shown choices are real ones, none twice", await page.evaluate(async () => {
    const { KNOW, KNOW_SHOW } = await import("/js/app/know-questions.js");
    return Object.entries(KNOW_SHOW).every(([q, o]) => { const k = KNOW.find((x) => x[0] === q); return k && new Set(o).size === o.length && o.every((i) => k[1][i] != null) && o.length >= 4; });
  }));
  t("know-me: steak shows rare to well done, no steak last", await page.evaluate(async () => {
    const { KNOW, KNOW_SHOW } = await import("/js/app/know-questions.js"), [q, o] = KNOW.find((x) => /steak/.test(x[0]));
    return KNOW_SHOW[q].map((i) => o[i]).join("/") === "Rare/Medium rare/Medium/Medium well/Well done/No steak";
  }));
  // no repeats: a This or that pair still picked isn't another one, or a Would you rather question
  const src = require("fs").readFileSync(require("path").join(__dirname, "../../js/app/rounds.js"), "utf8");
  const pairs = eval(src.match(/const THISTHAT = (\[[\s\S]*?\n\]);/)[1]), gone = new Set(eval(src.match(/const RETIRED = new Set\((\[[^\]]*\])\)/)[1]));
  const { WYR, KNOW } = await page.evaluate(async () => ({ WYR: (await import("/js/app/wyr-questions.js")).WYR, KNOW: (await import("/js/app/know-questions.js")).KNOW }));
  const key = (p) => p.map((x) => x.toLowerCase()).sort().join("|"), dups = (l) => l.filter((k, i) => l.indexOf(k) !== i);
  const live = pairs.filter((_, i) => !gone.has(i)).map(key), wyr = WYR.map(key);
  const rep = { live: live.length, tt: dups(live), wyr: dups(wyr), both: live.filter((k) => wyr.includes(k)),
    know: KNOW.filter(([, a]) => new Set(a.map((x) => x.toLowerCase())).size !== a.length).map(([q]) => q) };
  t("no repeats: This or that, Would you rather, both, and know-me choices", !rep.tt.length && !rep.wyr.length && !rep.both.length && !rep.know.length, JSON.stringify(rep));
  t("This or that: a retired pair is never picked", !tt.picked.some((q) => gone.has(q)), tt.picked.filter((q) => gone.has(q)).join());
  const { QUICK } = await page.evaluate(async () => ({ QUICK: (await import("/js/app/quick-statements.js")).QUICK }));
  t("Quick-fire: 300 statements, none twice", QUICK.length === 300 && new Set(QUICK.map((x) => x.toLowerCase())).size === 300);
  t("This or that: at least 300 pairs still picked (a month of rounds)", rep.live >= 300, rep.live);
});

