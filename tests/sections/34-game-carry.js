// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: game-carry — the daily questions carry over: a set stays until you've both answered every one of it,
// then the next day brings a new one. Nothing is skipped when one of you misses a day.
const { section } = require("../lib");

section("game-carry", async ({ page, t, go }) => {
  await page.clock.install({ time: new Date("2027-02-01T10:00:00") });
  await go();
  const answers = (who, day, ns) => page.evaluate(async ([w, d, list]) => {
    const { api, state } = await import("/js/app/state.js");
    const uid = w === "me" ? state.userId : state.members.find((m) => m.user_id !== state.userId).user_id;
    for (const n of list) (api.db.game_answers ||= []).push({ id: crypto.randomUUID(), user_id: uid, game: "know", day: d, n, answer: "0", guess: "1", created_at: new Date().toISOString() });
    api.save();
  }, [who, day, ns]);
  const day = () => page.evaluate(async () => (await import("/js/app/games.js")).gameDay("know"));
  t("no answers yet: today's set", await day() === "2027-02-01");
  // you answer all 5 on Feb 1; your partner answers 2 and then misses a day
  await answers("me", "2027-02-01", [0, 1, 2, 3, 4]);
  await answers("them", "2027-02-01", [0, 1]);
  await page.clock.setSystemTime(new Date("2027-02-02T10:00:00"));
  await go();
  t("next day: Feb 1's set carries over", await day() === "2027-02-01");
  t("you're shown waiting, not new questions", await page.evaluate(async () => {
    const { showKnow } = await import("/js/app/games.js"); showKnow();
    const s = document.querySelector("#overlay").textContent; return /once .* has answered these/.test(s) && !/Lock it in/.test(s);
  }));
  await page.evaluate(async () => (await import("/js/app/compose.js")).closeOverlay());
  await page.clock.setSystemTime(new Date("2027-02-04T10:00:00"));
  await go();
  t("still Feb 1's days later", await day() === "2027-02-01");
  t("your partner sees it's their turn on Feb 1's set", await page.evaluate(async () => {
    const { api } = await import("/js/app/state.js"); const g = await api.listGames("2027-02-04");
    return g.sets.know.day === "2027-02-01" && g.sets.know.theirs === 2;
  }));
  // your partner finishes Feb 1's set: a new set starts that day (Feb 4)
  await answers("them", "2027-02-01", [2, 3, 4]);
  await go();
  t("once you've both answered every one: a new set", await day() === "2027-02-04");
  t("the new set is 5 new questions", await page.evaluate(async () => {
    const g = await import("/js/app/games.js"); return g.knowSet("2027-02-04")[0][0] !== g.knowSet("2027-02-01")[0][0];
  }));
  // your partner starts the new one; you miss it: it waits for you
  await answers("them", "2027-02-04", [0, 1, 2, 3, 4]);
  await page.clock.setSystemTime(new Date("2027-02-06T10:00:00"));
  await go();
  t("a set your partner finished waits for you", await day() === "2027-02-04");
  t("and says it's your turn", await page.evaluate(async () => (await import("/js/app/state.js")).state.gamesWaiting.includes("know")));
  t("answering goes into that set", await page.evaluate(async () => {
    const { showKnow } = await import("/js/app/games.js"); showKnow();
    return /Question 1 of 5/.test(document.querySelector("#overlay").textContent);
  }));
});
