// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: notes
const { section } = require("../lib");

section("notes", async ({ page, t, go, db, img }) => {
  await go();
  // open-when letters: write one sealed; open one written for you (once)
  await page.evaluate(() => { document.querySelector(".notes-menu").open = true; document.querySelector("[data-action=open-when]").click(); });
  await page.waitForSelector("#overlay .letters");
  await page.click("#overlay [data-action=letter-write]");
  const ideasBefore = await page.$$eval("#overlay .lt-chip[data-action=letter-idea]", (els) => els.map((e) => e.textContent));
  await page.fill("#overlay [data-letter-body]", "kept while browsing ideas");
  await page.click("#overlay [data-action=letter-ideas-more]");
  const ideasAfter = await page.$$eval("#overlay .lt-chip[data-action=letter-idea]", (els) => els.map((e) => e.textContent));
  t("open-when: 8 ideas at a time, More ideas shows the next 8, typing kept", ideasBefore.length === 8 && ideasAfter.length === 8
    && ideasAfter[0] !== ideasBefore[0] && await page.inputValue("#overlay [data-letter-body]") === "kept while browsing ideas");
  await page.fill("#overlay [data-letter-body]", "");
  const chip = await page.textContent("#overlay .lt-chip >> nth=0");
  await page.click("#overlay .lt-chip >> nth=0");
  t("tapping an idea fills in Open when", await page.inputValue("#overlay [data-letter-label]") === chip);
  await page.fill("#overlay [data-letter-label]", "you miss me");
  await page.fill("#overlay [data-letter-body]", "I miss you too. Look up at the moon tonight.");
  await page.click("#overlay [data-action=letter-save]"); await page.waitForSelector("#overlay .lt-sent .lt-row");
  t("a letter is written and sealed", /Open when you miss me[\s\S]*Sealed/.test(await page.textContent("#overlay .lt-sent")) && (await db()).letters?.[0]?.to_user === "demo-partner");
  await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js");
    api.db.letters.push({ id: "lt-for-me", from_user: "demo-partner", to_user: "demo-me", label: "you can't sleep", body: "Count my kisses 💋", opened_at: null, created_at: new Date().toISOString() }); api.save();
    state.letters = await api.listLetters(); (await import("/js/app/letters.js")).showLetters();
  });
  t("one for you shows sealed, without what it says", await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); return !!document.querySelector("#overlay .lt-env:not(.opened)") && state.letters.find((l) => l.id === "lt-for-me").body === null; }));
  await page.click("#overlay .lt-env"); await page.click("#overlay [data-action=letter-open]");
  await page.waitForSelector("#overlay .lt-paper");
  t("opening it shows the letter and marks it opened", /Count my kisses/.test(await page.textContent("#overlay .lt-body")) && !!(await db()).letters.find((l) => l.id === "lt-for-me").opened_at);
  await page.click("#overlay .sheet-head [data-action=close-overlay]");
  // bucket list: add an idea, surprise me picks it, tick it off
  await page.click("[data-action=bucket]"); await page.waitForSelector("#overlay .bucket");
  await page.click("#overlay [data-action=bucket-starter] >> nth=0"); await page.waitForSelector("#overlay .bk-row");
  t("a starter idea goes on the list", (await db()).bucket?.[0]?.title === "Watch the sunrise together");
  await page.click("#overlay [data-action=bucket-add]"); await page.fill("#overlay [data-bucket-title]", "Learn to surf");
  await page.click("#overlay [data-action=bucket-save]"); await page.waitForSelector("#overlay .bk-row >> nth=1");
  await page.click("#overlay .bk-top [data-action=bucket-surprise]"); await page.waitForSelector("#overlay .bk-surprise");
  t("surprise me picks one", /Watch the sunrise|Learn to surf/.test(await page.textContent("#overlay .bk-surprise h2")));
  await page.click("#overlay .bucket [data-action=bucket-open]"); await page.click("#overlay [data-action=bucket-done]");
  await page.waitForSelector("#overlay .bk-one [data-action=bucket-undo]"); await page.click("#overlay .sheet-head [data-action=bucket]");
  await page.waitForSelector("#overlay .bk-card");
  t("ticking off moves it to done", (await db()).bucket.filter((b) => b.done_on && b.done_by === "demo-me").length === 1 && (await page.$$("#overlay .bk-row")).length === 1);
  await page.click("#overlay .sheet-head [data-action=close-overlay]");
  t("the Today button counts them", /1 to go, 1 done/.test(await page.textContent(".bucket-card")));
  // games: your partner answered today's two, so it's your turn; answer and see the results; memory match
  await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js");
    (api.db.game_answers ||= []).push({ id: "g1", user_id: "demo-partner", game: "know", day: today(), answer: "1", guess: "0", created_at: new Date().toISOString() },
      { id: "g2", user_id: "demo-partner", game: "wyr", day: today(), answer: "0", guess: null, created_at: new Date().toISOString() }); api.save();
    const g = await api.listGames(today()); Object.assign(state, { gameAnswers: g.answers, gamesWaiting: g.waiting });
    (await import("/js/app/views.js")).render();
  });
  t("Today says it's your turn", /2\s*your turn/.test(await page.textContent(".games-card")));
  t("your partner's answer stays hidden until you answer", await page.evaluate(async () => !(await import("/js/app/state.js")).state.gameAnswers.some((a) => a.user_id === "demo-partner")));
  await page.click("[data-action=games]"); await page.click("#overlay [data-action=game-know]");
  // the options by their place on screen: some questions leave one out (KNOW_SHOW in know-questions.js: "How do I wear
  // my hair" shows no "Up"), so tapping by fixed values failed on the days those came up (v360 audit: Mar 14)
  await page.waitForSelector('#overlay [data-gm="answer"] .gm-opt');
  const vis = await page.$$eval('#overlay [data-gm="answer"] .gm-opt', (l) => l.map((b) => b.dataset.v));
  await page.evaluate(async ([ans, guess]) => { const { api } = await import("/js/app/state.js"); // Sam's: the 2nd shown, guessing the 1st
    Object.assign(api.db.game_answers.find((x) => x.id === "g1"), { answer: ans, guess }); api.save(); }, [vis[1], vis[0]]);
  // your answer can be more than one (tap again to take one off); the guess is one
  for (const v of [vis[0], vis[2], vis[3], vis[3]]) await page.click(`#overlay [data-gm="answer"] .gm-opt[data-v="${v}"]`);
  await page.click(`#overlay [data-gm="guess"] .gm-opt[data-v="${vis[2]}"]`); await page.click(`#overlay [data-gm="guess"] .gm-opt[data-v="${vis[1]}"]`);
  t("know-me: your answer takes several picks, the guess just one", await page.evaluate(() =>
    document.querySelectorAll('#overlay [data-gm="answer"] .gm-opt.on').length === 2 && document.querySelectorAll('#overlay [data-gm="guess"] .gm-opt.on').length === 1));
  await page.click("#overlay [data-action=gm-know-send]"); await page.waitForSelector("#overlay .gm-score");
  t("know-me saves all your picks; their guess counts if it's one of them", await page.evaluate(async (want) =>
    (await import("/js/app/state.js")).state.gameAnswers.find((a) => a.user_id !== "demo-partner" && a.game === "know")?.answer === want,
    [vis[0], vis[2]].sort((x, y) => x - y).join(","))
    && /,/.test(await page.textContent("#overlay .gm-about >> nth=0")));
  t("know-me puts each answer by the guess about it, and scores", (await page.$$("#overlay .gm-about")).length === 2 && /Sam guessed/.test(await page.textContent("#overlay .gm-about >> nth=0")) && /You\s*1[\s\S]*Sam\s*1/.test(await page.textContent("#overlay .gm-score")));
  // the log: a past day's questions with what you each said and guessed
  await page.evaluate(async () => {
    const st = await import("/js/app/store.js"), { state } = await import("/js/app/state.js");
    const d = new Date(Date.now() - 864e5 * 2).toLocaleDateString("en-CA"), at = new Date().toISOString();
    st.setRows("gameAnswers", [...state.gameAnswers, { id: "p1", user_id: state.userId, game: "know", day: d, n: 0, answer: "2", guess: "3", created_at: at },
      { id: "p2", user_id: "demo-partner", game: "know", day: d, n: 0, answer: "3", guess: "1", created_at: at }]);
    (await import("/js/app/games.js")).showKnow();
  });
  t("know-me has a Past games button once there's a past day", !!(await page.$("#overlay [data-action=game-know-log]")));
  await page.click("#overlay [data-action=game-know-log]"); await page.waitForSelector("#overlay .gm-log-day");
  t("Past games shows the day, its score and both answers", await page.evaluate(() => {
    const day = document.querySelector("#overlay .gm-log-day"); day.open = true;
    return /You 1\/1 · Sam 0\/1/.test(day.querySelector("summary").textContent) && day.querySelectorAll(".gm-about").length === 2
      && /Sam said/.test(day.textContent) && !!document.querySelector("#overlay .sheet-head [data-action=game-know]");
  }));
  await page.click("#overlay .sheet-head [data-action=game-know]"); await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=game-wyr]");
  await page.click("#overlay [data-action=gm-wyr-pick][data-v='1']"); await page.click("#overlay [data-action=gm-wyr-pick][data-v='0']");
  t("would-you-rather: you can switch before sending", await page.evaluate(() => document.querySelectorAll("#overlay .gm-choice.on").length === 1
    && document.querySelector("#overlay .gm-choice.on").dataset.v === "0") && /Next question/.test(await page.textContent("#overlay .gm-wyr-send")));
  for (let k = 0; k < 4; k++) {
    if (k) await page.click("#overlay [data-action=gm-wyr-pick][data-v='0']");
    await page.click("#overlay .gm-wyr-send"); await page.waitForSelector(`#overlay .gm-num >> text=/${k + 2} of 5/`);
  }
  t("would-you-rather: the 5th says Finish", /Finish/.test(await page.textContent("#overlay .gm-wyr-send")));
  await page.click("#overlay [data-action=gm-wyr-pick][data-v='0']"); await page.click("#overlay .gm-wyr-send"); await page.waitForSelector("#overlay .gm-verdict");
  t("would-you-rather says you matched", /matched/.test(await page.textContent("#overlay .gm-verdict")));
  await page.evaluate(async () => {
    const st = await import("/js/app/store.js"), { state } = await import("/js/app/state.js");
    const d = new Date(Date.now() - 864e5 * 2).toLocaleDateString("en-CA"), at = new Date().toISOString();
    st.setRows("gameAnswers", [...state.gameAnswers, { id: "w1", user_id: state.userId, game: "wyr", day: d, n: 0, answer: "1", created_at: at },
      { id: "w2", user_id: "demo-partner", game: "wyr", day: d, n: 0, answer: "1", created_at: at }]);
    (await import("/js/app/games.js")).showWyr();
  });
  await page.click("#overlay [data-action=game-wyr-log]"); await page.waitForSelector("#overlay .gm-log-day");
  t("would-you-rather: Past games shows each day's picks and matches", await page.evaluate(() => {
    const d = document.querySelector("#overlay .gm-log-day"); return /Matched 1 of 1/.test(d.querySelector("summary").textContent) && /You matched/.test(d.textContent); }));
  await page.click("#overlay .sheet-head [data-action=game-wyr]");
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=game-memory]"); await page.waitForSelector("#overlay .gm-card");
  const pairs = await page.evaluate(() => { const m = {}; document.querySelectorAll("#overlay .gm-card").forEach((c, i) => { const p = c.querySelector("img").dataset.path; (m[p] ||= []).push(i); }); return Object.values(m); });
  for (const [a, b] of pairs) { await page.click(`#overlay .gm-card >> nth=${a}`); await page.click(`#overlay .gm-card >> nth=${b}`); }
  await page.waitForSelector("#overlay .gm-mem .gm-verdict");
  t("memory match finishes in 6 moves", /6 moves/.test(await page.textContent("#overlay .gm-mem .gm-verdict")));
  await page.click("#overlay .gm-card >> nth=0"); await page.waitForSelector("#viewer.open");
  t("a matched photo opens whole", true);
  await page.evaluate(async () => (await import("/js/app/viewer.js")).closeViewer());
  // favorite a game and reorder: favorites go to the top, drag to move
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=games-edit]");
  await page.click("#overlay [data-action=games-fav][data-k=memory]");
  t("a favorite goes to the top", await page.getAttribute("#overlay .gm-item >> nth=0 >> .gm-star", "data-k") === "memory");
  await page.waitForTimeout(600); // let the icons settle the row heights
  { const h = await page.locator("#overlay .gm-item[data-id=wyr] .drag-handle").boundingBox(), to = await page.locator("#overlay .gm-item[data-id=know]").boundingBox();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down();
    await page.mouse.move(h.x + h.width / 2, to.y + 5, { steps: 8 }); await page.mouse.up(); }
  t("a game drags up", await page.getAttribute("#overlay .gm-item >> nth=1 >> .gm-star", "data-k") === "wyr");
  await page.click("#overlay [data-action=games-edit]");
  t("the order stays after editing", /Memory match/.test(await page.textContent("#overlay .gm-row >> nth=0")) && /Would you rather/.test(await page.textContent("#overlay .gm-row >> nth=1")));
  await page.evaluate(() => { localStorage.removeItem("daily-us-games-order"); localStorage.removeItem("daily-us-games-fav"); });
  await page.click("#overlay [data-action=game-memory]"); await page.waitForSelector("#overlay .gm-card");
  // games in rounds: Sam's side is added straight to the guest data, then the app reloads it
  const sam = (kind, row) => page.evaluate(async ([kind, row]) => {
    const { api, state } = await import("/js/app/state.js");
    const r = state.rounds.rounds.filter((x) => x.kind === kind).at(-1);
    const base = { id: crypto.randomUUID(), round_id: r.id, user_id: "demo-partner", created_at: new Date().toISOString() };
    (api.db[row.table] ||= []).push({ ...base, ...row.fields }); api.save();
    state.rounds = await api.listRounds(); (await import("/js/app/rounds.js")).refreshOpenRound();
  }, [kind, row]);
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=round-open][data-kind=ttt]");
  await page.click("#overlay [data-action=round-new][data-kind=ttt]"); await page.waitForSelector("#overlay .rd-ttt");
  for (const [mine, theirs] of [[0, 3], [1, 4]]) {
    await page.click(`#overlay .rd-cell >> nth=${mine}`); await page.waitForSelector("#overlay .rd-turn >> text=/Waiting for Sam/");
    await sam("ttt", { table: "round_events", fields: { kind: "move", data: { i: theirs } } });
  }
  await page.click("#overlay .rd-cell >> nth=2"); await page.waitForSelector("#overlay .rd .btn[data-action=round-new]");
  t("tic-tac-toe: three in a row wins", /You won/.test(await page.textContent("#overlay .rd")));
  const lit = () => page.evaluate(() => [...document.querySelectorAll("#overlay .rd-win")].map((e) => [...e.parentNode.children].indexOf(e)).join(","));
  t("tic-tac-toe: the winning row is lit on the finished board", await lit() === "0,1,2");
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=round-open][data-kind=ttt]"); await page.waitForSelector("#overlay .rd-ttt");
  t("tic-tac-toe: opened again later, the finished board still shows how it was won", await lit() === "0,1,2" && /You won/.test(await page.textContent("#overlay .rd")));
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=round-open][data-kind=four]");
  await page.click("#overlay [data-action=round-new][data-kind=four]"); await page.waitForSelector("#overlay .rd-four");
  for (let k = 0; k < 3; k++) {
    await page.click("#overlay .rd-slot[data-col='0'] >> nth=0"); await page.waitForSelector("#overlay .rd-turn >> text=/Waiting for Sam/");
    await sam("four", { table: "round_events", fields: { kind: "move", data: { col: 1 } } });
  }
  await page.click("#overlay .rd-slot[data-col='0'] >> nth=0"); await page.waitForSelector("#overlay .rd .btn[data-action=round-new]");
  t("four in a row: four down a column wins", /You won/.test(await page.textContent("#overlay .rd")));
  t("four in a row: the winning four are lit", await lit() === "14,21,28,35");
  await page.evaluate(async () => { await (await import("/js/app/rounds.js")).newRound("ttt"); (await import("/js/app/rounds.js")).showRoundLog("ttt"); });
  await page.waitForSelector("#overlay .gm-log-day");
  t("tic-tac-toe: Past rounds keeps the finished board, winning row lit", await page.evaluate(() => {
    const d = document.querySelector("#overlay .gm-log-day"); return /You won/.test(d.querySelector("summary").textContent)
      && d.querySelectorAll(".rd-win").length === 3 && !d.querySelector("[data-action=board-move]"); }));
  await page.click("#overlay .sheet-head [data-action=round-open]");
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=round-open][data-kind=sentence]");
  await page.click("#overlay [data-action=round-new][data-kind=sentence]"); await page.fill("#overlay [data-sentence]", "pancakes at midnight");
  await page.click("#overlay [data-action=sentence-send]"); await page.waitForSelector("#overlay .gm-wait");
  t("finish my sentence: nothing from This or that on its waiting screen", !(await page.$("#overlay .tt-row, #overlay [data-action=tt-log]")));
  await sam("sentence", { table: "round_answers", fields: { answer: { text: "the beach in the rain" } } });
  await page.waitForSelector("#overlay .gm-res >> nth=1");
  t("finish my sentence shows both once you've both answered", /pancakes[\s\S]*beach in the rain/.test(await page.textContent("#overlay .rd")));
  await page.evaluate(async () => { await (await import("/js/app/rounds.js")).newRound("sentence"); (await import("/js/app/rounds.js")).showRoundLog("sentence"); });
  await page.waitForSelector("#overlay .gm-log-day");
  t("finish my sentence: Past rounds keeps both answers", /pancakes[\s\S]*beach in the rain/.test(await page.textContent("#overlay .gm-log-day")));
  await page.click("#overlay .sheet-head [data-action=round-open]");
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=round-open][data-kind=thisthat]");
  await page.click("#overlay [data-action=round-new][data-kind=thisthat]");
  // ten plain cards (no names): a random round can draw "{them} first / {me} first", where a match is two different
  // buttons, and then "6 of 10" below was wrong (5 or 7: the first-try failures since v345; the name cards are checked
  // on their own further down)
  const playCards = (qs) => page.evaluate(async (list) => {
    const { api, state } = await import("/js/app/state.js"), r = api.db.game_rounds.filter((x) => x.kind === "thisthat").at(-1);
    r.state = { ...r.state, qs: list }; api.save();
    state.rounds = await api.listRounds(); (await import("/js/app/rounds.js")).showRound("thisthat");
  }, qs);
  await playCards([2, 3, 4, 5, 6, 7, 9, 10, 13, 14]);
  const ttAt = (k) => page.waitForFunction((n) => document.querySelector("#overlay .rd-turn")?.textContent.trim().endsWith(`${n} / 10`), k);
  await ttAt(1);
  t("this or that: no back arrow on the first one", !(await page.$("#overlay [data-action=tt-back]")));
  await page.click("#overlay [data-action=tt-pick][data-v='0']"); await ttAt(2);
  await page.click("#overlay [data-action=tt-pick][data-v='0']"); await ttAt(3); // the 2nd was a mistake
  await page.click("#overlay [data-action=tt-back]"); await ttAt(2);
  t("this or that: the painted arrow goes back a question, the pick you made marked", await page.evaluate(() =>
    document.querySelector("#overlay [data-action=tt-pick][data-v='0']").classList.contains("on") && !!document.querySelector("#overlay .tt-back .icon, #overlay .tt-back img, #overlay .tt-back")));
  await page.click("#overlay [data-action=tt-pick][data-v='1']"); // changed
  for (let k = 3; k <= 10; k++) { await ttAt(k); await page.click("#overlay [data-action=tt-pick][data-v='0']"); }
  await page.waitForSelector("#overlay .gm-wait");
  t("this or that: while waiting, your 10 picks show", await page.evaluate(() => document.querySelectorAll("#overlay .tt-row").length === 10
    && /…/.test(document.querySelector("#overlay .tt-row").textContent)));
  await sam("thisthat", { table: "round_answers", fields: { answer: { picks: [0, 0, 0, 0, 0, 0, 0, 1, 1, 1] } } });
  await page.waitForSelector("#overlay .gm-verdict >> text=/matched/");
  // flaky once in v355 (HER=1) and not reproduced in 10 runs under load: on failure, say what it showed and what was saved
  const verdict = await page.textContent("#overlay .gm-verdict");
  t("this or that counts your matches (with the changed pick)", /matched 6 of 10/.test(verdict), await page.evaluate(async (v) => {
    const { api, state } = await import("/js/app/state.js"), r = state.rounds.rounds.filter((x) => x.kind === "thisthat").at(-1);
    return `${v} · saved: ${JSON.stringify(api.db.round_answers.filter((x) => x.round_id === r?.id).map((x) => [x.user_id.slice(0, 6), x.answer.picks]))}`; }, verdict));
  // play again: the finished round moves to Past rounds, with both of your picks
  await page.click("#overlay [data-action=round-new][data-kind=thisthat]"); await ttAt(1);
  await page.evaluate(async () => (await import("/js/app/rounds.js")).showThisThatLog());
  await page.waitForSelector("#overlay .gm-log-day");
  t("this or that: Past rounds keeps each round's picks and matches", await page.evaluate(() => {
    const d = document.querySelector("#overlay .gm-log-day"); d.open = true;
    return /Matched 6 of 10/.test(d.querySelector("summary").textContent) && d.querySelectorAll(".tt-row").length === 10;
  }));
  // a card naming you two ("{them} first / {me} first"): the same person is two different buttons, and counts as a match
  const NAMED = (() => { const src = require("fs").readFileSync(require("path").join(__dirname, "../../js/app/rounds.js"), "utf8");
    const list = (0, eval)(src.slice(src.indexOf("const THISTHAT = [") + "const THISTHAT = ".length, src.indexOf("];", src.indexOf("const THISTHAT = [")) + 1));
    return list.findIndex((p) => p.some((x) => x.includes("{me}"))); })();
  await page.click("#overlay .sheet-head [data-action=round-open]"); // back to the round started above ("play again")
  await playCards([NAMED, 2, 3, 4, 5, 6, 7, 9, 10, 13]);
  for (let k = 1; k <= 10; k++) { await ttAt(k); await page.click("#overlay [data-action=tt-pick][data-v='0']"); }
  await page.waitForSelector("#overlay .gm-wait");
  await sam("thisthat", { table: "round_answers", fields: { answer: { picks: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0] } } });
  await page.waitForSelector("#overlay .gm-verdict >> text=/matched/");
  t("this or that: on a card naming you two, the same person (two different buttons) is a match", NAMED >= 0
    && /matched 10 of 10/.test(await page.textContent("#overlay .gm-verdict")), `card ${NAMED}: ${await page.textContent("#overlay .gm-verdict")}`);
  await page.evaluate(async () => (await import("/js/app/rounds.js")).showThisThatLog()); await page.waitForSelector("#overlay .gm-log-day");
  await page.click("#overlay .sheet-head [data-action=round-open]");
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=round-open][data-kind=hunt]");
  await page.click("#overlay [data-action=round-new][data-kind=hunt]"); await page.click("#overlay [data-action=hunt-ready]");
  await page.waitForSelector("#overlay .gm-wait");
  t("photo hunt waits until you're both ready", !(await page.$("#overlay [data-hunt-pic]")));
  await sam("hunt", { table: "round_events", fields: { kind: "ready", data: {} } });
  await page.waitForSelector("#overlay [data-hunt-pic]", { state: "attached" });
  for (let n = 0; n < 5; n++) { await page.setInputFiles(`#overlay [data-hunt-pic][data-n='${n}']`, img); await page.waitForSelector(`#overlay .hn-item.got >> nth=${n}`).catch(() => {}); }
  await page.waitForSelector("#overlay .hn-pair");
  t("photo hunt: snapping all 5 first wins", /You found all 5 first/.test(await page.textContent("#overlay .gm-verdict")));
  // Quick-fire: mark 10 about yourself, then guess theirs against the clock (the last one runs out)
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=round-open][data-kind=trivia]");
  await page.click("#overlay [data-action=round-new][data-kind=trivia]");
  for (let k = 0; k < 10; k++) { await page.waitForSelector(`#overlay .rd-turn >> text="About you · ${k + 1} / 10"`); await page.click("#overlay [data-action=qf-mine][data-v='1']"); }
  t("quick-fire: the clock doesn't start until you tap Go", !(await page.$("#overlay .qf-clock")) && !!(await page.$("#overlay [data-action=qf-go]")));
  await page.click("#overlay [data-action=qf-go]");
  for (let k = 0; k < 9; k++) { await page.waitForSelector(`#overlay .rd-turn >> text="Guess Sam · ${k + 1} / 10"`); await page.click("#overlay [data-action=qf-guess][data-v='1']"); }
  await page.waitForSelector('#overlay .rd-turn >> text="Guess Sam · 10 / 10"');
  await page.waitForSelector("#overlay .gm-wait", { timeout: 9000 }); // 5 seconds, then it moves on by itself
  const qfMine = (await db()).round_answers.find((a) => a.user_id !== "demo-partner" && a.answer.guess)?.answer;
  t("quick-fire: a guess the clock ran out on is saved as no answer", qfMine?.guess.length === 10 && qfMine.guess[9] === null && qfMine.mine.every((v) => v === true), JSON.stringify(qfMine));
  t("quick-fire: while waiting, your 10 answers and guesses show", (await page.$$("#overlay .qf-row")).length === 10);
  await sam("trivia", { table: "round_answers", fields: { answer: { mine: [true, true, true, true, true, true, true, false, false, false], guess: Array(10).fill(true) } } });
  await page.waitForSelector("#overlay .gm-score");
  t("quick-fire: right guesses each, and best streaks", /You\s*7[\s\S]*Sam\s*10/.test(await page.textContent("#overlay .gm-score"))
    && /you 7, Sam 10/.test(await page.textContent("#overlay .gm-verdict")), await page.textContent("#overlay .rd"));
  t("quick-fire: answers side by side like This or that, You and Sam, with painted marks", await page.evaluate(() =>
    /You\s*Sam/.test(document.querySelector("#overlay .tt-head")?.textContent || "") && document.querySelectorAll("#overlay .qf-pair").length === 10
    && document.querySelectorAll("#overlay .qf-pair span").length === 20 && !/[✅❌]/.test(document.querySelector("#overlay .rd").textContent)));
  await page.click("#overlay [data-action=round-new][data-kind=trivia]"); await page.waitForSelector('#overlay .rd-turn >> text="About you · 1 / 10"');
  t("quick-fire: a new round deals 10 statements the last one didn't have", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), [a, b] = state.rounds.rounds.filter((r) => r.kind === "trivia").slice(-2).map((r) => r.state.quick);
    return a.length === 10 && b.length === 10 && !b.some((q) => a.includes(q));
  }));
  // a slow connection: the last tap shows "Sending" at once, and the clock running out then adds nothing
  for (let k = 0; k < 10; k++) { await page.waitForSelector(`#overlay .rd-turn >> text="About you · ${k + 1} / 10"`); await page.click("#overlay [data-action=qf-mine][data-v='0']"); }
  await page.click("#overlay [data-action=qf-go]");
  for (let k = 0; k < 9; k++) { await page.waitForSelector(`#overlay .rd-turn >> text="Guess Sam · ${k + 1} / 10"`); await page.click("#overlay [data-action=qf-guess][data-v='0']"); }
  await page.waitForSelector('#overlay .rd-turn >> text="Guess Sam · 10 / 10"');
  await page.evaluate(async () => { const { api } = await import("/js/app/state.js"), f = api.answerRound.bind(api);
    api.answerRound = async (row) => { await new Promise((ok) => setTimeout(ok, 1500)); return f(row); }; });
  await page.click("#overlay [data-action=qf-guess][data-v='0']");
  t("quick-fire: the last tap shows Sending at once", /Sending your answers/.test(await page.textContent("#overlay .rd")));
  await page.waitForSelector("#overlay .gm-wait", { timeout: 9000 }); await page.waitForTimeout(5500); // past where the clock would have run out
  t("quick-fire: one answer saved for the round, the clock adds nothing after", await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js"), r = state.rounds.rounds.filter((x) => x.kind === "trivia").at(-1);
    const mine = api.db.round_answers.filter((a) => a.round_id === r.id && a.user_id !== "demo-partner");
    return mine.length === 1 && mine[0].answer.guess.length === 10 && !!document.querySelector("#overlay .gm-wait");
  }));
  await page.evaluate(async () => (await import("/js/app/rounds.js")).showRoundLog("trivia"));
  await page.waitForSelector("#overlay .gm-log-day");
  t("quick-fire: Past rounds keeps each round", await page.evaluate(() => { const d = document.querySelector("#overlay .gm-log-day"); d.open = true;
    return /You got 7 of 10, Sam 10/.test(d.querySelector("summary").textContent) && d.querySelectorAll(".qf-row").length === 10; }));
  await page.click("#overlay .sheet-head [data-action=close-overlay]");
  t("note locked until you post", !!(await page.$(".note.locked")));
  await page.setInputFiles("input[data-pick]:not([capture])", img); await page.waitForSelector(".preview");
  await page.click("[data-action=post]"); await page.waitForSelector(".note.sealed");
  await page.click(".note.sealed"); await page.waitForSelector(".note.open .note-text, #overlay .note-text");
  t("Sam's note opens", /Can't wait/.test(await page.textContent("body")));
  if (await page.$("#overlay.open")) await page.click("#overlay .sheet-head [data-action=close-overlay]");
  await page.evaluate(() => document.querySelector(".notes-menu [data-action=write-note]").click());
  await page.fill("[data-note-form] textarea", "You are my favorite person <b>x</b>");
  await page.click("[data-note-form] button[type=submit]");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).notes.some((n) => n.from_user === "demo-me"));
  t("note sent", true);
  await page.evaluate(() => document.querySelector(".notes-menu [data-action=all-notes]").click()); await page.waitForSelector(".notes-history");
  t("no HTML from text", !(await page.$(".notes-history b:text('x')")));
  await page.click(".notes-history .hist-row:has(.note-text) .note-text"); await page.waitForSelector("#overlay .head-star");
  await page.click("#overlay .head-star");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).notes.some((n) => n.starred));
  t("star from the note", await page.$eval("#overlay .head-star", (b) => b.textContent.includes("⭐") || !!b.querySelector(".em[aria-label='⭐']")));
  await page.click("#overlay .sheet-head [data-action=close-overlay]");
  await page.evaluate(() => document.querySelector(".notes-menu [data-action=all-notes]").click()); await page.waitForSelector(".notes-history .note-star");
  await page.click(".notes-history .note-star >> nth=0");
  t("unstar from the list, list stays open", !!(await page.$("#overlay.open .notes-history")) && !(await db()).notes.some((n) => n.starred));
});
