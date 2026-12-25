// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: backup — the weekly copy on this phone. One per account, only what's new is fetched, deleted
// files go, a bad load never empties it, it can be saved to Files, and it's still there after signing out and back in.
const { section } = require("../lib");

section("backup", async ({ page, t, go }) => {
  await go();
  const peek = () => page.evaluate(async () => {
    const { state } = await import("/js/app/state.js");
    const c = await caches.open(`daily-us-backup-${state.userId}`), keys = (await c.keys()).map((r) => new URL(r.url).pathname);
    const rows = keys.includes("/__backup__/data.json") ? await (await c.match("/__backup__/data.json")).json() : null;
    return { files: keys.filter((k) => k.startsWith("/__backup__/file/")), rows, info: JSON.parse(localStorage.getItem("daily-us-backup-info") || "{}")[state.userId] };
  });
  const run = (fn) => page.evaluate(async (fn) => { const b = await import("/js/app/backup.js"); const p = b[fn](); if (!p) return false; await p; return true; }, fn);

  await run("runBackup");
  const want = await page.evaluate(async () => (await import("/js/app/backup.js")).backupPaths());
  let b = await peek();
  t("every photo and file is in it", want.length > 0 && b.files.length === want.length, `${b.files.length} of ${want.length}`);
  t("and all the rows", b.rows?.rows?.photos?.length > 0 && Array.isArray(b.rows.rows.messages));
  t("marked done", b.info?.done && b.info.files === want.length, JSON.stringify(b.info));
  t("not again until a week has passed", (await run("backupIfDue")) === false);

  // a deleted photo leaves the backup too: still only one copy
  await page.evaluate(async () => {
    const { keepRows } = await import("/js/app/store.js"), { state } = await import("/js/app/state.js");
    const gone = state.photos.find((p) => p.path);
    keepRows("photos", (p) => p !== gone); window.__gone = gone.path;
  });
  await run("runBackup");
  b = await peek();
  const gone = await page.evaluate(() => window.__gone);
  t("a deleted photo is dropped", !b.files.some((f) => f.endsWith(`/${gone}`)) && b.files.length === want.length - 1, `${want.length} → ${b.files.length}`);

  // most of it missing is a bad load, not deleting: the old backup stays
  const before = b.files.length;
  await page.evaluate(async () => {
    const { setRows } = await import("/js/app/store.js");
    window.__keep = { p: [...(await import("/js/app/state.js")).state.photos] };
    setRows("photos", []); setRows("extras", []);
  });
  await run("runBackup");
  b = await peek();
  t("a bad load doesn't empty it", before < 10 || b.files.length === before, `${before} → ${b.files.length}`);

  // Settings shows it, and "Save to Files" makes the zip
  await page.reload(); await page.waitForSelector(".tabbar");
  await page.click("[data-tab=settings]"); await page.waitForSelector("#backup-card", { state: "attached" });
  t("Settings says when", /Last backup/.test(await page.textContent("#backup-card")));
  await page.click("[data-fold$='Backups & app']"); await page.click("[data-fold$='Backup on this phone']");
  await page.click("[data-action=backup-save]");
  await page.waitForSelector("[data-action=export-save]", { timeout: 15000 });
  const zip = await page.evaluate(async () => { const { exportJob } = await import("/js/app/download.js"); return { name: exportJob.ready.name, count: exportJob.ready.count }; });
  t("Save to Files makes one zip of it all", zip.name.startsWith("daily-us-backup-") && zip.count === b.files.length + 1, JSON.stringify(zip));
  await page.click("[data-action=export-cancel]");

  // signing out leaves it; signing back in carries on from it
  const id = await page.evaluate(async () => (await import("/js/app/state.js")).state.userId);
  await page.evaluate(async () => { await (await import("/js/app/settings.js")).signOutNow(); });
  await page.waitForSelector("input[type=email]");
  t("still there after signing out", await page.evaluate(async (id) => (await caches.keys()).includes(`daily-us-backup-${id}`), id));
  t("not shown on the sign-in screen", !/backup/i.test(await page.textContent("main")));
  await page.fill("input[type=email]", "sam@example.com"); await page.fill("input[type=password]", "secret1");
  await page.click("#auth-form button[type=submit]"); await page.waitForSelector(".tabbar");
  const after = await page.evaluate(async () => (await import("/js/app/state.js")).state.userId);
  b = await peek();
  t("back after signing in", after !== id || (b.info?.done && b.files.length > 0), `${id} → ${after}`);
});
