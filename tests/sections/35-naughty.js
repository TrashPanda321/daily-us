// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: naughty — the naughty games show only once you turn them on, open only with the passcode (again, every
// time; leaving the app closes them), never count in "your turn" on Today, never mix with the plain games, and
// their photos stay in the Naughty album (and the backup).
const { section } = require("../lib");

section("naughty", async ({ page, t, go, img }) => {
  await go();
  const pin = async (s) => { for (const d of s) { await page.tap(`#lock .lk-key[data-lk-key='${d}']`); await page.waitForTimeout(60); } };
  const games = () => page.evaluate(async () => (await import("/js/app/games.js")).showGames());
  const close = () => page.evaluate(async () => (await import("/js/app/compose.js")).closeOverlay());
  const sheet = () => page.textContent("#overlay");
  const naughtyOpen = () => page.evaluate(() => !!document.querySelector("#overlay.open [data-naughty]"));
  // the demo account's database: fn gets { api, state, them } (the page allows no code from strings)
  const db = (fn, arg) => page.evaluate(async ([a]) => {
    const { api, state } = await import("/js/app/state.js");
    globalThis.__db = { api, state, them: state.members.find((m) => m.user_id !== state.userId).user_id, a };
  }, [arg]).then(() => page.evaluate(fn)).then(async (out) => { await page.evaluate(() => globalThis.__db.api.save()); return out; });
  const reload = () => page.evaluate(async () => {
    const { api } = await import("/js/app/state.js"); (await import("/js/app/store.js")).setRows("rounds", await api.listRounds());
  });

  // off: nothing shows
  await games();
  t("off: no Naughty row in Games", !(await page.$("#overlay .gm-naughty")));
  await close();
  await page.evaluate(async () => { const { setScreen } = await import("/js/app/store.js"); setScreen({ tab: "settings" }); (await import("/js/app/views.js")).render(); });
  t("Settings has the switch, off", await page.evaluate(() => { const s = document.querySelector("[data-naughty-on]"); return !!s && !s.checked; }));
  await page.evaluate(() => { const s = document.querySelector("[data-naughty-on]"); s.checked = true; s.dispatchEvent(new Event("change", { bubbles: true })); });
  t("the switch is kept (synced setting)", await page.evaluate(() => localStorage.getItem("daily-us-naughty") === "1"));
  t("nothing naughty opens from outside without the lock", await page.evaluate(async () => {
    const n = await import("/js/app/naughty.js"), r = await import("/js/app/rounds.js");
    n.actions["nt-dice"](); n.actions["nt-album"](); r.showRound("n-thisthat");
    return !document.querySelector("#overlay.open");
  }));

  // the lock: no passcode yet, so you choose one; then it asks every time
  await games();
  t("on: a Naughty row in Games", !!(await page.$("#overlay .gm-naughty")));
  await page.click("#overlay .gm-naughty");
  await page.waitForSelector("#lock .lk-key[data-lk-key='1']"); await page.waitForTimeout(300);
  t("no passcode yet: asks you to choose one", /Choose a 4-digit passcode/.test(await page.textContent("#lock")));
  t("not open behind the lock", !(await naughtyOpen()));
  await pin("2468"); await page.waitForTimeout(400); await pin("2468");
  await page.waitForSelector("#overlay.open [data-naughty]");
  t("passcode chosen: the naughty games open", /Spin the dice/.test(await sheet()) && /Tease timer/.test(await sheet()));
  await close(); await games();
  await page.click("#overlay .gm-naughty");
  await page.waitForSelector("#lock .lk-key[data-lk-key='1']"); await page.waitForTimeout(300);
  t("again: asks for the passcode again", /Enter your passcode/.test(await page.textContent("#lock")));
  await pin("1111"); await page.waitForTimeout(400);
  t("a wrong passcode doesn't open it", !(await naughtyOpen()) && !!(await page.$("#lock")));
  await page.click("#lock [data-lk=cancel]"); await page.waitForTimeout(200);
  t("cancel: stays shut", !(await naughtyOpen()));
  const enter = async () => {
    await close(); await games(); await page.click("#overlay .gm-naughty");
    await page.waitForSelector("#lock .lk-key[data-lk-key='1']"); await page.waitForTimeout(300);
    await pin("2468"); await page.waitForSelector("#overlay.open [data-naughty]");
  };
  await enter();
  t("the right passcode opens it", await naughtyOpen());
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  t("leaving the app closes it", !(await page.$("#overlay.open")));
  await page.evaluate(() => { delete document.hidden; });

  // Spin the dice
  await enter();
  await page.click("#overlay [data-action=nt-dice]");
  t("dice: asks Flirty or Steamy", /Flirty/.test(await sheet()) && /Steamy/.test(await sheet()));
  await page.click("#overlay [data-action=nt-heat][data-heat=steamy]");
  await page.click("#overlay [data-action=nt-roll]");
  await page.waitForTimeout(1200);
  const faces = await page.$$eval("#overlay .nt-die", (els) => els.map((e) => e.textContent.trim()));
  const decks = await page.evaluate(async () => (await import("/js/app/naughty-decks.js")).DICE);
  t("dice land on a steamy move and a spot", decks.steamy.acts.includes(faces[0]) && decks.steamy.spots.includes(faces[1]));
  const landed = [faces];
  for (let i = 0; i < 9; i++) { await page.click("#overlay [data-action=nt-roll]"); await page.waitForTimeout(950);
    landed.push(await page.$$eval("#overlay .nt-die", (els) => els.map((e) => e.textContent.trim()))); }
  const repeats = landed.filter((f, i) => landed.slice(Math.max(0, i - 8), i).some((p) => p[0] === f[0] || p[1] === f[1])).length;
  t("10 rolls: no move or spot repeats within 8 rolls (v344)", repeats === 0, JSON.stringify(landed));
  t("the dice say \"their underwear\", never \"the underwear\"", !JSON.stringify(decks).includes("the underwear"));

  // Tease timer
  await page.click("#overlay .sheet-head [data-action=naughty-home]");
  t("Back goes home with no lock", await naughtyOpen() && !(await page.$("#lock")));
  await page.click("#overlay [data-action=nt-timer]");
  await page.click("#overlay [data-action=nt-heat][data-heat=flirty]");
  const timer = await page.evaluate(async () => (await import("/js/app/naughty-decks.js")).TIMER.flirty);
  const what = (await page.textContent("#overlay .qf-q")).trim();
  t("timer: a flirty challenge", timer.some(([w]) => w === what));
  await page.click("#overlay [data-action=nt-go]");
  const before = parseInt(await page.textContent("#overlay .nt-clock"), 10);
  await page.waitForFunction((b) => parseInt(document.querySelector("#overlay .nt-clock")?.textContent, 10) <= b - 2, before, { timeout: 10000 }).catch(() => {}); // waits for it (up to 10 s) instead of a fixed time, which a busy machine can overrun (v356 audit)
  t("the clock counts down", parseInt(await page.textContent("#overlay .nt-clock"), 10) <= before - 2);
  await page.click("#overlay [data-action=nt-done]");
  t("Done: the next one, counted", /1 done/.test(await sheet()) && !!(await page.$("#overlay [data-action=nt-go]")));

  // Naughty This or that: its own rounds and cards
  await page.click("#overlay .sheet-head [data-action=naughty-home]");
  await page.click("#overlay [data-action=round-open][data-kind=n-thisthat]");
  await page.click("#overlay [data-action=round-new][data-kind=n-thisthat][data-heat=steamy]");
  await page.waitForSelector("#overlay [data-action=tt-pick]");
  const pairs = await page.evaluate(async () => { const { whoText } = await import("/js/app/helpers.js"); // who-of-you cards show your names
    return (await import("/js/app/naughty-decks.js")).PAIRS.steamy.flat().map((x) => whoText(x)); });
  t("This or that: steamy picks", pairs.includes((await page.textContent("#overlay [data-action=tt-pick][data-v='0'] b")).trim()));
  t("each pick asks its question above the two answers", !!(await page.textContent("#overlay .tt-q").catch(() => "")).trim());
  t("cards: 100+ per game and heat, every one still picked has a question, no retired one is ever picked, old rounds keep their words", await page.evaluate(async () => {
    const { PAIRS, STATEMENTS, DARES, RETIRED, freshCard } = await import("/js/app/naughty-decks.js");
    const asks = ["flirty", "steamy", "explicit"].every((h) => PAIRS[h].every((c, i) => RETIRED.pairs[h].has(i) || (c.length === 3 && c.every(Boolean))));
    const never = ["flirty", "steamy", "explicit"].every((h) => [[PAIRS, "pairs"], [STATEMENTS, "statements"], [DARES, "dares"]]
      .every(([deck, k]) => Array.from({ length: 200 }, () => freshCard(deck[h], RETIRED[k][h])).every((i) => !RETIRED[k][h].has(i))));
    const live = (deck, k, h) => deck[h].filter((_, i) => !RETIRED[k][h].has(i)).length;
    const enough = ["flirty", "steamy", "explicit"].every((h) => live(PAIRS, "pairs", h) >= 100 && live(STATEMENTS, "statements", h) >= 100 && live(DARES, "dares", h) >= 40);
    return asks && never && enough && PAIRS.steamy[0][0] === "Lights on";
  }));
  t("a round's picks are all cards with questions", await db(() => globalThis.__db.api.db.game_rounds.filter((r) => r.kind === "thisthat" && r.state.naughty)
    .every((r) => r.state.qs.every((q) => q >= 124)))); // Steamy's mild cards (before v337) are never picked
  for (let i = 0; i < 10; i++) { await page.click("#overlay [data-action=tt-pick][data-v='1']"); await page.waitForTimeout(60); }
  await page.waitForFunction(() => /Picked all 10/.test(document.querySelector("#overlay").textContent));
  t("no notification promised for it", !/notification/.test(await sheet()));
  t("kept as This or that with its heat", await db(() => globalThis.__db.api.db.game_rounds.filter((r) => r.kind === "thisthat").map((r) => r.state.naughty).join()) === "steamy");
  t("the plain This or that doesn't see it", await page.evaluate(async () => {
    const r = await import("/js/app/rounds.js"); return r.roundStatus("thisthat") === "10 quick picks: do you match?";
  }));

  // Naughty Quick-fire
  await page.click("#overlay .sheet-head [data-action=naughty-home]");
  await page.click("#overlay [data-action=round-open][data-kind=n-trivia]");
  await page.click("#overlay [data-action=round-new][data-kind=n-trivia][data-heat=flirty]");
  await page.waitForSelector("#overlay [data-qf=mine]");
  const says = await page.evaluate(async () => (await import("/js/app/naughty-decks.js")).STATEMENTS.flirty);
  t("Quick-fire: flirty statements", says.includes((await page.textContent("#overlay .qf-q")).trim()));

  // your turn in a naughty game never shows on Today
  await db(() => {
    const { api, them } = globalThis.__db, id = crypto.randomUUID();
    api.db.game_rounds.push({ id, kind: "thisthat", started_by: them, state: { naughty: "flirty", qs: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] }, finished_at: null,
      created_at: new Date(Date.now() + 1000).toISOString() });
    api.db.round_answers.push({ id: crypto.randomUUID(), round_id: id, user_id: them, answer: { picks: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, created_at: new Date().toISOString() });
  });
  await reload();
  t("a naughty turn shows in the naughty games", await page.evaluate(async () => (await import("/js/app/rounds.js")).roundTurn("n-thisthat")));
  t("but not on Today's Games button", await page.evaluate(async () => !/your turn/.test(String((await import("/js/app/games.js")).gamesButton()))));

  // Photo dare: answered with a photo, kept in the album, out of the backup, deleted with its file
  await db(() => { const { api, them } = globalThis.__db;
    api.db.game_rounds.push({ id: crypto.randomUUID(), kind: "dare", started_by: them, state: { naughty: "flirty", d: 1 }, finished_at: null, created_at: new Date().toISOString() }); });
  await reload();
  await page.click("#overlay .sheet-head [data-action=naughty-home]");
  t("a dare for you shows as your turn", /1 for you/.test(await sheet()));
  await page.click("#overlay [data-action=nt-dares]");
  t("the dare's words", /Your lips, up close/.test(await sheet()));
  // his ask (v357): on the iPhone "Answer with a photo" opens the camera, with "From library" under it for the same dare
  const dareIns = await page.$$eval("#overlay input[data-dare-pic]", (ins) => ins.map((i) => ({ cam: i.getAttribute("capture"), id: i.dataset.id, lib: !!i.closest(".lib-link") })));
  const andr = await page.evaluate(async () => (await import("/js/app/media.js")).isAndroid);
  t("Answer with a photo opens the camera, From library under it, both for this dare (iPhone)", andr
    ? dareIns.length === 1 && !dareIns[0].cam
    : dareIns.length === 2 && dareIns[0].cam === "environment" && !dareIns[0].lib && dareIns[1].lib && !dareIns[1].cam && dareIns[0].id === dareIns[1].id, JSON.stringify(dareIns));
  await page.setInputFiles(andr ? "#overlay input[data-dare-pic]" : "#overlay .lib-link input[data-dare-pic]", img);
  await page.waitForFunction(() => /Sent/.test(document.getElementById("toast")?.textContent || ""));
  const path = await db(() => globalThis.__db.api.db.round_events.find((e) => e.kind === "found")?.data.path);
  t("the photo is a naughty file", /naughty-/.test(path || ""));
  await page.click("#overlay [data-action=nt-album]");
  t("it's in the Naughty album", (await page.$$("#overlay .nt-pic img")).length === 1);
  t("in the backup (v337)", await page.evaluate(async (p) => {
    const b = await import("/js/app/backup.js"); return b.backupPaths().includes(p);
  }, path));
  t("never in your photos", await page.evaluate(async (p) => {
    const { state } = await import("/js/app/state.js"); return ![...state.photos, ...state.extras].some((x) => x.path === p);
  }, path));
  await page.click("#overlay [data-action=nt-photo]");
  t("tap: shown big, here (not the photo viewer)", !!(await page.$("#overlay .nt-big")) && !(await page.$("#viewer.open")));
  await page.click("#overlay [data-action=nt-dare-delete]");
  await page.waitForFunction(() => /only here/.test(document.querySelector("#overlay").textContent));
  t("deleted: gone from the album and the account", (await page.$$("#overlay .nt-pic")).length === 0
    && await db(() => globalThis.__db.api.db.game_rounds.filter((r) => r.kind === "dare").length) === 0);

  // a dare you sent, answered: on the dare page with its photo until you open it, then only in the album (v343)
  await db(() => { const { api, them, state } = globalThis.__db, me = state.userId, id = crypto.randomUUID(), now = new Date().toISOString();
    api.db.game_rounds.push({ id, kind: "dare", started_by: me, state: { naughty: "flirty", d: 2 }, finished_at: now, created_at: now });
    api.db.round_events.push({ id: crypto.randomUUID(), round_id: id, user_id: them, kind: "found", data: { n: 0, path: `${them}/2026-12-31-naughty-1-abcde.jpg` }, created_at: now }); });
  await reload();
  await page.click("#overlay .sheet-head [data-action=naughty-home]");
  t("an answered dare counts as one for you", /1 for you/.test(await sheet()));
  await page.click("#overlay [data-action=nt-dares]");
  t("an answered dare shows on the dare page with its photo", !!(await page.$("#overlay .nt-answered img.nt-answer")) && /answered your dare/.test(await sheet()));
  await page.click("#overlay .nt-answered");
  t("tap: the photo opens big", !!(await page.$("#overlay .nt-big")));
  await page.click("#overlay .sheet-head [data-action=nt-album]");
  await page.click("#overlay .sheet-head [data-action=naughty-home]");
  await page.click("#overlay [data-action=nt-dares]");
  t("once opened: off the dare page, still in the album", !(await page.$("#overlay .nt-answered"))
    && await page.evaluate(() => !!document.querySelector("#overlay [data-action=nt-album]")));
  await db(() => { const { api } = globalThis.__db; api.db.game_rounds = api.db.game_rounds.filter((r) => r.kind !== "dare"); api.db.round_events = api.db.round_events.filter((e) => e.kind !== "found"); });
  await reload();

  // sending one
  await page.click("#overlay .sheet-head [data-action=naughty-home]");
  await page.click("#overlay [data-action=nt-dares]");
  await page.click("#overlay [data-action=nt-dare-new]");
  await page.click("#overlay [data-action=nt-heat][data-heat=steamy]");
  await page.click("#overlay [data-action=nt-dare-send]");
  await page.waitForFunction(() => /Waiting for/.test(document.querySelector("#overlay").textContent));
  t("a dare sent waits for their photo", await db(() => globalThis.__db.api.db.game_rounds.filter((r) => r.kind === "dare" && r.state.naughty === "steamy").length) === 1);
  // (the naughty games are backed up like everything else: the dare photo's check is above)
  // Cards whose answers are the two of you show your names, and a match is picking the same person (v337: "I am" on one
  // phone and "You are" on the other used to count as different)
  t("cards naming one of you always name you both, the other way round", await page.evaluate(async () => {
    const { PAIRS } = await import("/js/app/naughty-decks.js"), { namesBoth } = await import("/js/app/helpers.js");
    const cards = ["flirty", "steamy", "explicit"].flatMap((h) => PAIRS[h]).filter((c) => /\{(me|them)\}/.test(c.join()));
    return cards.length >= 50 && cards.every((c) => namesBoth(c.at(-2), c.at(-1)));
  }));
  const named = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), st = await import("/js/app/store.js"), d = await import("/js/app/naughty-decks.js");
    const q = d.PAIRS.steamy.findIndex((c) => c[0] === "Who's in charge tonight?"), me = state.userId, them = state.members.find((m) => m.user_id !== me).user_id;
    const r = { id: "who-1", kind: "thisthat", started_by: me, created_at: new Date().toISOString(), finished_at: null, state: { naughty: "steamy", qs: [q] } };
    st.setRows("rounds", { ...state.rounds, rounds: [...state.rounds.rounds.filter((x) => x.kind !== "thisthat"), r],
      answers: [...state.rounds.answers, { round_id: r.id, user_id: me, answer: { picks: [0] } }, { round_id: r.id, user_id: them, answer: { picks: [1] } }] });
    (await import("/js/app/rounds.js")).showRound("n-thisthat");
    await new Promise((res) => setTimeout(res, 300));
    const myName = state.members.find((m) => m.user_id === me).display_name;
    return { verdict: document.querySelector("#overlay .gm-verdict")?.textContent || "", row: [...document.querySelectorAll("#overlay .tt-row span")].map((s) => s.textContent),
      myName, same: !!document.querySelector("#overlay .tt-row.same") };
  });
  t("you picking yourself and them picking you is a match, shown with your name both sides", /matched 1 of 1/.test(named.verdict) && named.same
    && named.row.length === 2 && named.row.every((x) => x === named.myName), JSON.stringify(named));
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js");
    (await import("/js/app/store.js")).setRows("rounds", { ...state.rounds, rounds: state.rounds.rounds.filter((x) => x.id !== "who-1") }); });
  // Steamy in plain words: one switch in Settings, for both phones
  await close(); await page.click("[data-tab=settings]"); await page.waitForSelector("[data-explicit-on]", { state: "attached" });
  t("Settings: the plain-words switch, off, for both of you", await page.$eval("[data-explicit-on]", (i) => !i.checked && !i.disabled)
    && /Changes it for\s+both of you/.test(await page.textContent(".naughty-settings")));
  await page.$eval("[data-explicit-on]", (i) => i.click());
  await page.waitForFunction(async () => (await import("/js/app/state.js")).state.couple?.explicit === true);
  t("turned on: kept on the account, by you", await db(() => { const c = globalThis.__db.api.db.couple; return c.explicit && c.changed_by === globalThis.__db.state.userId; }));
  await page.waitForFunction(() => /Turned on by you/.test(document.querySelector(".naughty-settings")?.textContent || ""));
  t("and it says who turned it on", true);
  let noted = false; // the Problem log line goes out a moment later
  for (let i = 0; i < 12 && !noted; i++) {
    noted = await page.evaluate(async () => [...((await import("/js/app/state.js")).api.db.app_errors || []), ...JSON.parse(localStorage.getItem("daily-us-errors") || "[]")]
      .some((e) => e.place === "naughty setting" && /turned on/.test(e.message)));
    if (!noted) await page.waitForTimeout(300);
  }
  t("the Problem log says so", noted);
  await enter();
  await page.click("#overlay [data-action=nt-dice]");
  t("the heat picker says Steamy is 18+, in plain words", /Steamy is 18\+, in plain words/.test(await sheet()));
  await page.click("#overlay [data-action=nt-heat][data-heat=steamy]");
  await page.click("#overlay [data-action=nt-roll]"); await page.waitForTimeout(1200);
  const plain = await page.$$eval("#overlay .nt-die", (els) => els.map((e) => e.textContent.trim()));
  t("dice: Steamy rolls the plain-words deck, still called Steamy", decks.explicit.acts.includes(plain[0]) && decks.explicit.spots.includes(plain[1])
    && /Steamy/.test(await page.textContent("#overlay .rd-turn")));
  await page.evaluate(async () => { const b = document.createElement("button"); await (await import("/js/app/rounds.js")).newRound("n-thisthat", b, "steamy"); });
  const started = await db(() => globalThis.__db.api.db.game_rounds.filter((r) => r.kind === "thisthat" && !r.finished_at).at(-1)?.state);
  const plainPairs = await page.evaluate(async () => (await import("/js/app/naughty-decks.js")).PAIRS.explicit.length);
  t("a round started now keeps the plain-words deck", started?.naughty === "explicit" && started.qs.every((q) => q < plainPairs), JSON.stringify(started));
  await page.evaluate(async () => (await import("/js/app/store.js")).setRows("couple", { explicit: false, changed_by: null, changed_at: null }));
  await page.evaluate(async () => (await import("/js/app/rounds.js")).showRound("n-thisthat"));
  await page.waitForSelector("#overlay [data-action=tt-pick]");
  t("turned off mid-round: that round's cards stay as they were",
    await page.evaluate(async (shown) => { const { whoText } = await import("/js/app/helpers.js"); // a who-of-you card shows your names
      return (await import("/js/app/naughty-decks.js")).PAIRS.explicit.flat().some((x) => whoText(x) === shown); },
    (await page.textContent("#overlay [data-action=tt-pick][data-v='0'] b")).trim()));
  await page.evaluate(async () => (await import("/js/app/store.js")).setRows("couple", null));
  await close(); await page.click("[data-tab=today]"); await page.click("[data-tab=settings]");
  t("before explicit.sql: the switch can't be changed and says why", await page.$eval("[data-explicit-on]", (i) => i.disabled)
    && /explicit\.sql/.test(await page.textContent(".naughty-settings")));
  await enter(); await page.click("#overlay [data-action=nt-dice]");
  // before naughty.sql is run: only dice and timer
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); (await import("/js/app/store.js")).setRows("rounds", { ...state.rounds, naughty: false }); });
  await page.click("#overlay .sheet-head [data-action=naughty-home]");
  t("before the database update: dice and timer only", !(await page.$("#overlay [data-kind=n-thisthat]")) && !(await page.$("#overlay [data-action=nt-dares]"))
    && !!(await page.$("#overlay [data-action=nt-dice]")));
});
