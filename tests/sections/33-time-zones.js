// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: time-zones — the two of you can be in different time zones. Your partner can already be on tomorrow:
// their photo, mood and love note for a day stay shut until it's that day where you are, and then until you've posted.
// The account keeps the phone's own time zone (reminders and when a countdown surprise opens go by it).
const { section } = require("../lib");

section("time-zones", async ({ page, t, go, img }) => {
  await go();
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  t("the account takes the phone's time zone", await page.evaluate(async (z) => {
    const { api, state } = await import("/js/app/state.js");
    return state.members.find((m) => m.user_id === state.userId)?.tz === z && api.db.members.find((m) => m.user_id === state.userId)?.tz === z;
  }, zone));
  // your partner is a time zone ahead and already posted for tomorrow, with a love note for that day
  const ahead = await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js");
    const { today } = await import("/js/app/helpers.js");
    const d = new Date(); d.setDate(d.getDate() + 1); const tomorrow = d.toLocaleDateString("en-CA");
    const them = state.members.find((m) => m.user_id !== state.userId).user_id, pic = state.photos.find((p) => p.path && !p.video_path).path;
    api.db.photos.push({ id: "tz-ahead", user_id: them, day: tomorrow, path: pic, caption: "From tomorrow", mood: "🥳", created_at: new Date().toISOString() });
    api.db.notes.push({ id: "tz-note", from_user: them, to_user: state.userId, day: tomorrow, body: "Note from tomorrow", created_at: new Date().toISOString() });
    api.save();
    return { tomorrow, today: today() };
  });
  await go();
  await page.evaluate(async () => (await import("/js/app/compose.js")).closeOverlay()); // the "new photos" sheet, if any
  t("their photo for tomorrow is hidden today", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"); const { isHidden } = await import("/js/app/helpers.js");
    return isHidden(state.photos.find((p) => p.id === "tz-ahead"));
  }));
  t("its caption and note don't show anywhere", !/From tomorrow|Note from tomorrow/.test(await page.evaluate(() => document.body.innerText)));
  await page.click("[data-tab=memories]"); await page.waitForTimeout(300);
  t("nor in Memories", !/From tomorrow|Note from tomorrow/.test(await page.evaluate(() => document.body.innerText)));
  t("the day itself opens locked", await page.evaluate(async (d) => { const { dayLocked } = await import("/js/app/helpers.js"); return dayLocked(d); }, ahead.tomorrow));
  // yesterday stays as it was: open whether or not you posted that day
  t("past days aren't locked", await page.evaluate(async () => {
    const { dayLocked } = await import("/js/app/helpers.js"); const d = new Date(); d.setDate(d.getDate() - 1); return !dayLocked(d.toLocaleDateString("en-CA"));
  }));
  // once it's tomorrow where you are, and you've posted for it, theirs opens
  await page.evaluate(async (d) => {
    const { api } = await import("/js/app/state.js");
    const pic = api.db.photos.find((p) => p.path && !p.video_path).path;
    api.db.photos.push({ id: "tz-mine", user_id: "demo-me", day: d, path: pic, caption: "Mine", created_at: new Date().toISOString() });
    api.save();
  }, ahead.tomorrow);
  await page.clock.install({ time: new Date(`${ahead.tomorrow}T09:00:00`) });
  await go();
  t("on that day, after you've posted, it opens", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"); const { isHidden } = await import("/js/app/helpers.js");
    const p = state.photos.find((x) => x.id === "tz-ahead"); return !!p && !isHidden(p);
  }));
});
