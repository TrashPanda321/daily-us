// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: restore — only what's missing comes back, never anything deleted on purpose; the other person's
// things wait for them to say yes; and the backup forgets what was deleted on purpose.
const { section } = require("../lib");

section("restore", async ({ page, t, go, db }) => {
  await go();
  await page.evaluate(async () => { // a mood check-in of yours, so it's in the backup too
    const { api } = await import("/js/app/state.js"); const { putRow } = await import("/js/app/store.js");
    putRow("moods", await api.setMood("2026-12-01", "😴"), (x, y) => x.user_id === y.user_id && x.day === y.day);
  });
  await page.evaluate(async () => { // an open-when letter and a game answer of yours, too
    const d = JSON.parse(localStorage.getItem("daily-us-demo"));
    (d.letters ||= []).push({ id: "letter-lost", from_user: "demo-me", to_user: "demo-partner", label: "you miss me", body: "Here I am",
      opened_at: null, created_at: "2026-12-02T10:00:00Z" });
    (d.game_answers ||= []).push({ id: "answer-lost", user_id: "demo-me", game: "wyr", day: "2026-12-02", answer: "a", guess: null, n: 0,
      created_at: "2026-12-02T10:00:00Z" });
    { const { api } = await import("/js/app/state.js"); api.db = d; api.save(); } // through the guest backend: a save the app makes next keeps it
  });
  await page.reload(); await page.waitForSelector(".tabbar");
  await page.evaluate(async () => { const b = await import("/js/app/backup.js"); await b.runBackup(); });
  // lose some things (not through the app), and delete one on purpose
  const lost = await page.evaluate(async () => {
    const d = JSON.parse(localStorage.getItem("daily-us-demo"));
    const mine = d.photos.filter((p) => p.user_id === "demo-me"), theirs = d.photos.filter((p) => p.user_id === "demo-partner");
    const gone = [mine[0], mine[1], theirs[0]], onPurpose = mine[2];
    d.photos = d.photos.filter((p) => ![...gone, onPurpose].includes(p));
    (d.deleted_items ||= []).push({ kind: "photos", item_key: onPurpose.id, at: new Date().toISOString() });
    d.moods = (d.moods || []).filter((m) => !(m.user_id === "demo-me" && m.day === "2026-12-01"));
    d.letters = d.letters.filter((l) => l.id !== "letter-lost"); d.game_answers = d.game_answers.filter((x) => x.id !== "answer-lost");
    { const { api } = await import("/js/app/state.js"); api.db = d; api.save(); } // through the guest backend: a save the app makes next keeps it
    return { mine: [mine[0].id, mine[1].id], theirs: theirs[0].id, onPurpose: onPurpose.id };
  });
  await page.reload(); await page.waitForSelector(".tabbar");
  await page.click("[data-tab=settings]");
  await page.click("[data-fold$='Backups & app']"); await page.click("[data-fold$='Backup on this phone']");
  await page.click("[data-action=restore-open]");
  await page.waitForSelector("#restore-sheet", { timeout: 15000 });
  const sheet = await page.textContent("#restore-sheet");
  t("shows what's missing first", /3 photos/.test(sheet), sheet);
  t("says whose wait for the other person", /1 of these belong to/.test(sheet), sheet);
  await page.click("[data-action=restore-go]");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).handovers?.length, null, { timeout: 15000 });
  const after = await db();
  t("yours are back", lost.mine.every((id) => after.photos.some((p) => p.id === id)));
  t("a lost mood comes back too", /1 moods?/.test(sheet) && after.moods.some((m) => m.user_id === "demo-me" && m.day === "2026-12-01" && m.mood === "😴"), sheet);
  t("a lost open-when letter and game answer come back", /1 open-when letters?/.test(sheet) && /1 game answers?/.test(sheet)
    && after.letters.some((l) => l.id === "letter-lost" && l.body === "Here I am") && after.game_answers.some((x) => x.id === "answer-lost"), sheet);
  t("deleted on purpose stays deleted", !after.photos.some((p) => p.id === lost.onPurpose));
  t("theirs isn't added for them", !after.photos.some((p) => p.id === lost.theirs));
  const h = after.handovers[0];
  t("it waits for them, files kept apart", h.to_user === "demo-partner" && h.item.id === lost.theirs && h.files.every((f) => f.at.startsWith("demo-me/handover/")), JSON.stringify(h));

  // the other side: something of yours handed over by them
  const handed = await page.evaluate(async () => {
    const d = JSON.parse(localStorage.getItem("daily-us-demo"));
    const p = d.photos.find((x) => x.user_id === "demo-me" && x.path);
    d.photos = d.photos.filter((x) => x !== p);
    d.handovers = [{ id: "h1", from_user: "demo-partner", to_user: "demo-me", kind: "photos", item: p,
      files: [{ path: p.path, at: `demo-partner/handover/${p.path}` }], created_at: new Date().toISOString() }];
    { const { api } = await import("/js/app/state.js"); api.db = d; api.save(); } // through the guest backend: a save the app makes next keeps it
    return p.id;
  });
  await page.reload(); await page.waitForSelector(".tabbar");
  await page.evaluate(async () => (await import("/js/app/restore.js")).checkHandovers());
  await page.waitForSelector("#handover-sheet");
  t("you're asked first", /1 photos/.test(await page.textContent("#handover-sheet")));
  await page.click("[data-action=handover-take]");
  await page.waitForFunction(() => !JSON.parse(localStorage.getItem("daily-us-demo")).handovers.length, null, { timeout: 15000 });
  t("yes puts it back", (await db()).photos.some((p) => p.id === handed));

  // the backup forgets what's deleted on purpose, so it can never come back from here
  const target = await page.evaluate(async () => {
    const d = JSON.parse(localStorage.getItem("daily-us-demo")), b = await import("/js/app/backup.js");
    const p = (await b.readBackup()).rows.photos.find((x) => x.path);
    d.deleted_items.push({ kind: "photos", item_key: p.id, at: new Date(Date.now() + 1000).toISOString() });
    { const { api } = await import("/js/app/state.js"); api.db = d; api.save(); } // through the guest backend: a save the app makes next keeps it
    return p;
  });
  await page.reload(); await page.waitForSelector(".tabbar");
  const pruned = await page.evaluate(async (p) => {
    const b = await import("/js/app/backup.js");
    await b.pruneBackup();
    const rows = (await b.readBackup()).rows.photos;
    return { row: rows.some((x) => x.id === p.id), file: !!(await b.backupFile(p.path)) };
  }, target);
  t("the backup drops it, file and all", !pruned.row && !pruned.file, JSON.stringify(pruned));
});
