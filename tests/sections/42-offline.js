// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: offline mode (v358, his ask: "Can we optimize it for an offline mode so it works when there's no internet and
// ships through later? Make sure there is a problem log to it", "the entire app should work offline", "It should run as
// a standalone until back online"). The demo app runs through offline.js here (?demo&offtest), with a switch that makes
// every request fail like no service, so the whole app is checked through it.
const { section } = require("../lib");

section("offline", async ({ ctx, t, base }) => {
  const app = await ctx.browser().newContext({ serviceWorkers: "block", viewport: { width: 400, height: 860 } });
  await app.addInitScript(() => { for (let y = 2024; y < 2100; y++) localStorage.setItem(`daily-us-review-${y}`, "1"); });
  const page = await app.newPage();
  await page.goto(`${base}/?demo&offtest`, { timeout: 30000 }); await page.waitForSelector(".tabbar", { timeout: 15000 });
  const run = (fn, arg) => page.evaluate(fn, arg);

  // every backend method is sorted: a read, a save in the table, a file or other (a new one that isn't fails here)
  const unsorted = await run(async () => {
    const off = await import("/js/data/offline.js");
    const { SupabaseBackend } = await import("/js/data/supabase-backend.js");
    const { DemoBackend } = await import("/js/data/demo-backend.js");
    return [...off.unsorted(Object.create(SupabaseBackend.prototype)), ...off.unsorted(Object.create(DemoBackend.prototype))];
  });
  t("every backend method is sorted for offline (read, save, file)", !unsorted.length, unsorted.join(", "));
  t("the app runs through offline mode here", await run(async () => !!(await import("/js/app/state.js")).api.isDown));

  // no service: saves are kept and answered at once, with their own ids
  const held = await run(async () => {
    const { api, state } = await import("/js/app/state.js");
    api.goOffline();
    const at = Date.now();
    const msg = await api.insert("messages", { body: "Offline hello" });
    const photo = state.photos.find((p) => p.user_id !== state.userId) || state.photos[0];
    const r = await api.addReaction({ item: { ...photo, kind: "main" }, comment: "So pretty offline" });
    const messages = await api.list("messages");
    return { ms: Date.now() - at, msgId: msg.id, waiting: msg._waiting, rId: r.id, n: api.waiting.length, down: api.isDown(),
      listed: messages.some((m) => m.id === msg.id), what: api.waitingList().map((w) => w.what) };
  });
  t("offline, a chat message and a comment are kept (answered at once, with their own ids)",
    held.down && held.n === 2 && held.waiting && held.msgId && held.rId && held.ms < 1500, JSON.stringify(held));
  t("a kept message shows in the list read from the phone", held.listed);
  t("the waiting list names each kind (chat message, comment)", held.what.join() === "chat message,comment", held.what.join());

  // the last copy survives a reload with no service
  await run(() => localStorage.setItem("daily-us-offtest-down", "1"));
  await page.reload(); await page.waitForSelector(".tabbar", { timeout: 15000 });
  const after = await run(async () => {
    const { api } = await import("/js/app/state.js");
    await api.ready;
    localStorage.removeItem("daily-us-offtest-down");
    return { n: api.waiting.length, listed: (await api.list("messages")).some((m) => m.body === "Offline hello") };
  });
  t("what's waiting is still there after the app is closed and opened again", after.n >= 2 && after.listed, JSON.stringify(after));
  // opened with no service: standalone from the last copy, never asked to sign in, with the bar and the marks
  await page.waitForTimeout(400);
  const screen = await run(() => ({ signIn: !!document.querySelector("form[data-auth], .auth, #auth"), tabbar: !!document.querySelector(".tabbar"),
    bar: document.querySelector(".off-bar")?.textContent.replace(/\s+/g, " ").trim() || "", tiles: document.querySelectorAll(".tile img").length }));
  t("opened with no service: the app, from the last copy (no sign-in)", screen.tabbar && !screen.signIn && screen.tiles > 0, JSON.stringify(screen));
  t("the bar says so: Offline · your last copy · waiting to send", /Offline · your last copy.*waiting to send/.test(screen.bar), screen.bar);
  await page.click(".tabbar [data-tab=chat]"); await page.waitForTimeout(400);
  const chat = await run(() => [...document.querySelectorAll(".bubble.mine")].filter((b) => /Offline hello/.test(b.textContent))
    .map((b) => b.querySelector(".waiting-mark")?.textContent.trim() || "none"));
  t("a chat message not sent yet says \"Waiting to send\"", chat.length === 1 && /Waiting to send/.test(chat[0]), JSON.stringify(chat));
  // a chat message typed with no service: on screen at once, waiting
  await page.fill("#chat-input", "Typed offline"); await page.press("#chat-input", "Enter"); await page.waitForTimeout(500);
  const typed = await run(async () => ({ shown: [...document.querySelectorAll(".bubble.mine")].some((b) => /Typed offline/.test(b.textContent) && b.querySelector(".waiting-mark")),
    kept: (await import("/js/app/state.js")).api.waitingList().some((w) => w.what === "chat message") }));
  t("a chat message sent with no service shows at once, waiting", typed.shown && typed.kept, JSON.stringify(typed));
  // Settings → Waiting to send lists them
  await page.click(".tabbar [data-tab=settings]"); await page.waitForTimeout(400);
  const card = await run(() => document.querySelector(".off-card")?.textContent.replace(/\s+/g, " ") || "");
  t("Settings → Waiting to send lists each one, with Send now", /Waiting to send · \d/.test(card) && /Chat message/.test(card) && /Send now/.test(card), card.slice(0, 200));
  // sign out with things waiting asks first, and says what's lost
  const ask = await run(async () => { const b = [...document.querySelectorAll("[data-action=signout]")][0]; b.click(); await new Promise((r) => setTimeout(r, 100)); return b.textContent; });
  t("sign out with things waiting asks first", /waiting to send will be lost\. Tap again to sign out anyway/.test(ask), ask);
  await page.click(".tabbar [data-tab=today]"); await page.waitForTimeout(300);

  // back online: each sent once, no doubles, and a resend is spotted as a repeat
  const sent = await run(async () => {
    const { api } = await import("/js/app/state.js");
    const held0 = api.waiting[0];
    await api.goOnline();
    await api.sending;
    const db = JSON.parse(localStorage.getItem("daily-us-demo"));
    const msgs = db.messages.filter((m) => m.body === "Offline hello"), reacts = (db.reactions || []).filter((r) => r.comment === "So pretty offline");
    // the same save sent again (as if the first send got there but its answer didn't): not a second one
    api.inner.resending = true;
    let repeat = "";
    try { await api.inner.insert(held0.args[0], held0.args[1]); } catch (e) { repeat = e.code; }
    api.inner.resending = false;
    return { left: api.waiting.length, msgs: msgs.length, bar: !!document.querySelector(".off-bar"), reacts: reacts.length, repeat, down: api.isDown() };
  });
  t("back online, the bar goes", !sent.bar, JSON.stringify(sent));
  t("back online, everything waiting is sent, once each", sent.left === 0 && sent.msgs === 1 && sent.reacts === 1 && !sent.down, JSON.stringify(sent));
  t("a second send of the same save is spotted (already there, not twice)", sent.repeat === "23505", sent.repeat);

  // the Problem log has each step (no words of yours)
  // (waiting on the phone, or already sent to the account's log)
  const log = await run(() => [...JSON.parse(localStorage.getItem("daily-us-errors") || "[]"), ...(JSON.parse(localStorage.getItem("daily-us-demo")).app_errors || [])]
    .filter((r) => r.kind === "offline").sort((a, b) => a.at.localeCompare(b.at)).map((r) => `${r.place}: ${r.message}`));
  const has = (re) => log.some((l) => re.test(l));
  t("the Problem log: no service", has(/^offline: no service/), log.join(" | "));
  t("the Problem log: each save kept for later", has(/saved for later: chat message/) && has(/saved for later: comment/), log.join(" | "));
  t("the Problem log: kept from before, after opening again", has(/waiting to send: 2 kept from before/), log.join(" | "));
  t("the Problem log: back online, sending, sent", has(/^offline: back online/) && has(/^offline: sent: chat message after/) && has(/sent: (\d+) of \1$/), log.join(" | "));
  t("the Problem log never has what was written", !log.some((l) => /Offline hello|So pretty/.test(l)));

  // weak service: a save that doesn't answer in time is kept, and the screen carries on
  const slow = await run(async () => {
    const { api } = await import("/js/app/state.js");
    const real = api.inner.tagPup.bind(api.inner);
    api.inner.tagPup = (id) => new Promise((res) => setTimeout(() => res(real(id)), 3000));
    const at = Date.now();
    await api.tagPup("slow-one");
    const ms = Date.now() - at;
    api.inner.tagPup = real;
    return { ms, kept: api.waiting.some((w) => w.m === "tagPup"), down: api.isDown() };
  });
  t("weak service: a save with no answer in time is kept and the screen carries on", slow.kept && slow.ms < 1500, JSON.stringify(slow));
  await run(async () => { const { api } = await import("/js/app/state.js"); await api.goOnline(); await api.sending; });

  // a read never made on this phone says so plainly with no service, never hangs
  const never = await run(async () => {
    const { api } = await import("/js/app/state.js");
    api.goOffline();
    const at = Date.now();
    let msg = "";
    try { await api.list("never_read_table"); } catch (e) { msg = e.message; }
    await api.goOnline();
    return { msg, ms: Date.now() - at };
  });
  t("a list never loaded on this phone says \"Needs service\" offline, at once", /^Needs service/.test(never.msg) && never.ms < 1500, JSON.stringify(never));

  // photos, Save to home and Pups with no service: on screen at once (the photo from the phone), sent later under the same names
  const photos = await run(async () => {
    const { api, state } = await import("/js/app/state.js");
    api.goOffline();
    const c = document.createElement("canvas"); c.width = c.height = 8;
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg"));
    const day = state.photos[0].day;
    const extra = await api.uploadExtra({ day, blob, caption: "" });
    const shown = await api.loadImage(extra.path).then((b) => b.size > 0, () => false);
    const listed = (await api.listExtras()).some((e) => e.id === extra.id);
    const saved = await api.update("extras", extra.id, { on_home: true });
    await api.tagPup(extra.id);
    const n = api.waiting.length;
    await api.goOnline(); await api.sending;
    const db = JSON.parse(localStorage.getItem("daily-us-demo"));
    const there = (db.extras || []).filter((e) => e.id === extra.id);
    return { shown, listed, home: saved.on_home, n, left: api.waiting.length, count: there.length, samePath: there[0]?.path === extra.path,
      onHome: there[0]?.on_home === true, pup: (db.pup_tags || []).filter((t) => t.item_id === extra.id).length };
  });
  t("an extra photo added with no service shows at once, from the phone", photos.shown && photos.listed, JSON.stringify(photos));
  t("Save to home and Pups with no service answer at once", photos.home === true && photos.n === 3, JSON.stringify(photos));
  t("back online: the photo, Save to home and Pups all land, once, under the same name", photos.left === 0 && photos.count === 1 && photos.samePath
    && photos.onHome && photos.pup === 1, JSON.stringify(photos));

  // the photo lock with no service (his ask): your partner's photo stays covered until you've posted, and a photo you
  // post with no service counts (it's on the phone, waiting to send)
  await page.click(".tabbar [data-tab=today]"); await page.waitForTimeout(300);
  const lock = await run(async () => {
    const { api, state } = await import("/js/app/state.js"), { refresh } = await import("/js/app/data.js"), { today } = await import("/js/app/helpers.js");
    api.goOffline();
    const locked = () => document.querySelectorAll(".tile.locked").length;
    const before = locked(), mine = state.photos.some((p) => p.user_id === state.userId && p.day === today());
    const c = document.createElement("canvas"); c.width = c.height = 8;
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg"));
    await api.uploadPhoto({ day: today(), caption: "", blob });
    await refresh(); await new Promise((r) => setTimeout(r, 300));
    const after = locked(), waiting = !!document.querySelector(".tile .waiting-mark");
    await api.goOnline(); await api.sending;
    return { before, mine, after, waiting };
  });
  t("offline: your partner's photo stays covered until you've posted", lock.mine || lock.before >= 1, JSON.stringify(lock));
  t("offline: a photo you post with no service opens theirs, and shows Waiting to send", lock.after === 0 && lock.waiting, JSON.stringify(lock));

  // another page (the games page) keeps a save with no service: the app sends it too, and removing one of its own
  // never takes the other page's with it
  const other = await run(async () => {
    const { api } = await import("/js/app/state.js"), { OfflineBackend } = await import("/js/data/offline.js");
    const games = new OfflineBackend(api.inner, { holdAfter: 400, readAfter: 600, test: true });
    await games.ready; games.goOffline();
    await games.tagPup("from-games-page");
    api.goOffline();
    const row = await api.insert("messages", { body: "Gone soon" });
    await api.remove("messages", row); // added and deleted here: only these two go
    await api.goOnline(); await api.sending;
    const db = JSON.parse(localStorage.getItem("daily-us-demo"));
    return { sent: (db.pup_tags || []).some((t) => t.item_id === "from-games-page"), left: api.waiting.length };
  });
  t("a save kept on the games page with no service is sent by the app, once back", other.sent && other.left === 0, JSON.stringify(other));

  // each list is written to the phone only when it changed (every refresh wrote the whole last copy before)
  const writes = await run(async () => {
    const { api } = await import("/js/app/state.js");
    await api.list("messages");
    const n = api.stored;
    await api.list("messages"); await api.list("messages");
    return api.stored - n;
  });
  t("a list that didn't change isn't written to the phone again", writes === 0, String(writes));

  // added and deleted while both wait: neither is sent
  const gone = await run(async () => {
    const { api } = await import("/js/app/state.js");
    api.goOffline();
    const row = await api.insert("messages", { body: "Never mind" });
    await api.remove("messages", row);
    const n = api.waiting.length;
    await api.goOnline(); await api.sending;
    return { n, there: JSON.parse(localStorage.getItem("daily-us-demo")).messages.some((m) => m.body === "Never mind") };
  });
  t("added and deleted while waiting: neither is sent", gone.n === 0 && !gone.there, JSON.stringify(gone));
  await app.close();

  // the iPhone's way: opened with no internet at all, from the offline copy the service worker keeps (everything it needs
  // is on the phone), straight into the last copy, quickly
  const sw = await ctx.browser().newContext({ viewport: { width: 400, height: 860 } });
  await sw.addInitScript(() => { for (let y = 2024; y < 2100; y++) localStorage.setItem(`daily-us-review-${y}`, "1"); });
  const p2 = await sw.newPage();
  await p2.goto(`${base}/?demo&offtest`, { timeout: 30000 }); await p2.waitForSelector(".tabbar", { timeout: 15000 });
  const ready = await p2.evaluate(async () => { const r = await navigator.serviceWorker.ready; await new Promise((res) => setTimeout(res, 1500)); return !!r.active; });
  await p2.evaluate(() => localStorage.setItem("daily-us-offtest-down", "1"));
  await sw.setOffline(true);
  const at = Date.now();
  let opened = "";
  try { await p2.reload({ timeout: 15000 }); await p2.waitForSelector(".tabbar", { timeout: 10000 }); opened = "ok"; } catch (e) { opened = e.message.slice(0, 120); }
  const ms = Date.now() - at;
  const off = await p2.evaluate(() => ({ bar: !!document.querySelector(".off-bar"), tiles: document.querySelectorAll(".tile img").length })).catch(() => ({}));
  t("no internet at all: the app opens from the phone's offline copy, with the last copy", ready && opened === "ok" && off.bar && off.tiles > 0,
    JSON.stringify({ ready, opened, ...off }));
  t("no internet at all: Today shows within 2 s", opened === "ok" && ms < 2000, `${ms} ms`);
  await sw.setOffline(false);
  await sw.close();
});
