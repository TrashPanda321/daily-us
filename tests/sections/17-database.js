// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: database — the real Supabase code (data/supabase-backend.js), run against a stand-in
// database that records every request and answers as each check scripts it. Nothing goes online.
const { section } = require("../lib");

// In the page: makeBackend(answer) gives a SupabaseBackend whose database is fake.
// answer(q) gets each request ({ table | rpc | storage, ops: [[name, ...args]], args }) and returns
// { data, error } (or nothing for a plain success). be.calls lists the requests in order.
const FAKE = `
window.makeBackend = async (answer = () => {}) => {
  const { SupabaseBackend } = await import("/js/data/supabase-backend.js");
  const be = Object.create(SupabaseBackend.prototype);
  const calls = be.calls = [];
  const reply = (q) => { calls.push(q); return Promise.resolve(answer(q) || { data: null, error: null }); };
  const chain = (q) => {
    const p = new Proxy({}, { get(_, k) {
      if (k === "then") { const r = reply(q); return r.then.bind(r); }
      return (...a) => { q.ops.push([k, ...a]); return p; };
    } });
    return p;
  };
  be.channel = null;
  be.sb = {
    from: (table) => chain({ table, ops: [] }),
    rpc: (name, args) => chain({ rpc: name, args, ops: [] }),
    auth: { getSession: async () => ({ data: { session: { user: { id: "me", email: "sam@example.com" } } } }) },
    storage: { from: () => ({
      upload: (...args) => reply({ storage: "upload", args, ops: [] }),
      remove: (...args) => reply({ storage: "remove", args, ops: [] }),
      download: (...args) => reply({ storage: "download", args, ops: [] }),
      createSignedUrl: (name) => reply({ storage: "signed", args: [name], ops: [] }),
    }) },
  };
  window.op = (q, name) => q.ops.find((o) => o[0] === name)?.slice(1);
  window.dropped = { message: "Load failed" };
  return be;
};`;

section("database", async ({ page, t, go }) => {
  await go();
  await page.evaluate(FAKE);
  const check = (fn) => page.evaluate(`(${fn})()`).catch(() => false); // a check that throws fails on its own; the rest still run

  t("signed-in user comes from the session", await check(async () => (await makeBackend()).getUserId().then((id) => id === "me")));

  t("list asks for every row, oldest first", await check(async () => {
    const be = await makeBackend((q) => ({ data: [{ id: 1 }], error: null }));
    const rows = await be.list("notes"); const q = be.calls[0];
    return rows.length === 1 && q.table === "notes" && op(q, "select")[0] === "*" && op(q, "order")[0] === "created_at";
  }));

  t("a failed list throws", await check(async () => {
    const be = await makeBackend(() => ({ data: null, error: { message: "nope", code: "42501" } }));
    return be.list("notes").then(() => false, (e) => e.message === "nope");
  }));

  t("a dropped send is sent again with the same id", await check(async () => {
    let n = 0;
    const be = await makeBackend((q) => (q.table === "messages" && n++ === 0 ? { data: null, error: dropped } : { data: op(q, "insert")[0], error: null }));
    const row = await be.insert("messages", { body: "hi" });
    const ids = be.calls.map((q) => op(q, "insert")?.[0].id).filter(Boolean);
    return ids.length === 2 && ids[0] === ids[1] && row.id === ids[0];
  }));

  t("a retry that finds the first try got through isn't saved twice", await check(async () => {
    let n = 0;
    const be = await makeBackend((q) => {
      if (op(q, "insert")) return n++ === 0 ? { data: null, error: dropped } : { data: null, error: { code: "23505", message: "duplicate" } };
      return { data: { id: op(q, "eq")[1], body: "hi" }, error: null }; // reading it back by id
    });
    const row = await be.insert("notes", { body: "hi" });
    return row.body === "hi" && be.calls.filter((q) => op(q, "insert")).length === 2 && !!op(be.calls[2], "eq");
  }));

  t("tables without app-made ids aren't sent twice", await check(async () => {
    const be = await makeBackend(() => ({ data: null, error: dropped }));
    return be.insert("extras", { day: "2026-01-01" }).then(() => false, () => be.calls.length === 1);
  }));

  t("a change is tried again when the connection drops", await check(async () => {
    let n = 0;
    const be = await makeBackend((q) => (n++ < 1 ? { data: null, error: dropped } : { data: { id: "c1", title: "Trip" }, error: null }));
    const row = await be.update("countdowns", "c1", { title: "Trip" });
    return row.title === "Trip" && be.calls.length === 2 && op(be.calls[1], "eq")[1] === "c1";
  }));

  t("an upload that got through before the drop counts as done", await check(async () => {
    let n = 0;
    const be = await makeBackend((q) => (q.storage === "upload" ? (n++ === 0 ? { error: dropped } : { error: { message: "The resource already exists" } }) : null));
    const p = await be.putFile("me/2026-01-01-1.jpg", new Blob(["x"], { type: "image/jpeg" }), "image/jpeg", { keep: false });
    return p === "me/2026-01-01-1.jpg" && be.calls.length === 2;
  }));

  t("an upload refused for a real reason isn't retried", await check(async () => {
    const be = await makeBackend(() => ({ error: { message: "Payload too large" } }));
    return be.putFile("me/a.jpg", new Blob(["x"]), "image/jpeg", { keep: false }).then(() => false, (e) => /too large/.test(e.message) && be.calls.length === 1);
  }));

  t("daily games: answers with their number, and each game's carried-over set", await check(async () => {
    const be = await makeBackend((q) => (q.rpc === "game_sets"
      ? { data: [{ game: "know", set_day: "2026-12-20", theirs: 2, waiting: true }, { game: "wyr", set_day: "2026-12-21", theirs: 5, waiting: false }], error: null }
      : { data: [{ id: "a", n: 2 }], error: null }));
    const g = await be.listGames("2026-12-21");
    const rows = be.calls.find((q) => q.table === "game_answers");
    return g.answers[0].n === 2 && /\bn\b/.test(op(rows, "select")[0]) && g.waiting.join() === "know"
      && g.sets.know.day === "2026-12-20" && g.sets.know.theirs === 2 && g.sets.wyr.theirs === 5 && !be.calls.some((q) => q.rpc === "games_waiting");
  }));
  t("daily games, before game-sets.sql is run: today's, and whose turn it is", await check(async () => {
    const be = await makeBackend((q) => (q.rpc === "game_sets" ? { data: null, error: { code: "PGRST202", message: "not found" } }
      : q.rpc === "games_waiting" ? { data: ["know"], error: null } : { data: [{ id: "a", n: 2 }], error: null }));
    const g = await be.listGames("2026-12-21");
    const wait = be.calls.find((q) => q.rpc === "games_waiting");
    return g.answers[0].n === 2 && g.waiting[0] === "know" && g.sets === null && wait.args.d === "2026-12-21";
  }));

  t("problem log: one already saved counts as saved", await check(async () => {
    const be = await makeBackend(() => ({ data: null, error: { code: "23505" } }));
    return (await be.logErrors([{ id: "e1" }])) === true;
  }));

  t("what you've opened loads in pages of 1,000", await check(async () => {
    const be = await makeBackend((q) => ({ data: Array.from({ length: op(q, "range")[0] === 0 ? 1000 : 5 }, (_, i) => ({ item_id: i })), error: null }));
    const rows = await be.listMarks();
    return rows.length === 1005 && be.calls.length === 2 && op(be.calls[1], "range").join() === "1000,1999";
  }));

  t("marks are sent 500 at a time, each with your id", await check(async () => {
    const be = await makeBackend();
    await be.addMarks(Array.from({ length: 1200 }, (_, i) => ({ kind: "seen", item_id: String(i) })));
    const sizes = be.calls.map((q) => op(q, "upsert")[0].length);
    return sizes.join() === "500,500,200" && be.calls.every((q) => op(q, "upsert")[0].every((r) => r.user_id === "me"));
  }));

  t("what-we-did note saved at the same moment on both phones: the later one wins", await check(async () => {
    let updates = 0;
    const be = await makeBackend((q) => {
      if (op(q, "update")) return updates++ === 0 ? { data: [], error: null } : { data: { day: "2026-12-21", body: "beach" }, error: null };
      if (op(q, "insert")) return { data: null, error: { code: "23505" } };
      return { data: null, error: null };
    });
    const note = await be.saveDayNote("2026-12-21", " beach ", null);
    return note.body === "beach" && updates === 2 && op(be.calls.find((q) => op(q, "insert")), "insert")[0].body === "beach";
  }));

  t("an emptied what-we-did note is deleted", await check(async () => {
    const be = await makeBackend((q) => (op(q, "maybeSingle") ? { data: { drawing: null }, error: null } : null));
    const r = await be.saveDayNote("2026-12-21", "   ");
    return r === null && be.calls.some((q) => op(q, "delete"));
  }));

  t("letters: you only get the words the database hands over", await check(async () => {
    const be = await makeBackend((q) => (q.rpc === "letter_bodies" ? { data: [{ id: "l1", body: "open me" }], error: null }
      : { data: [{ id: "l1", label: "sad" }, { id: "l2", label: "happy" }], error: null }));
    const [a, b] = await be.listLetters();
    return a.body === "open me" && b.body === null && !/body/.test(op(be.calls[0], "select")[0]);
  }));

  t("a new picture replaces the old file, not the new one", await check(async () => {
    const be = await makeBackend((q) => (op(q, "update") ? { data: { id: "p1", path: op(q, "update")[0].path }, error: null } : null));
    const item = { id: "p1", day: "2026-12-21", path: "me/old.jpg" };
    const saved = await be.updateItem("main", item, { blob: new Blob(["x"], { type: "image/jpeg" }) });
    const removed = be.calls.filter((q) => q.storage === "remove").flatMap((q) => q.args[0]);
    return saved.path !== "me/old.jpg" && removed.join() === "me/old.jpg";
  }));

  t("a failed tidy-up of old files goes to the problem log, and the change still counts", await check(async () => {
    const { setQuietLog } = await import("/js/data/shared.js");
    const logged = []; setQuietLog((e, place) => logged.push(place));
    const be = await makeBackend((q) => (op(q, "update") ? { data: { id: "p1", path: op(q, "update")[0].path }, error: null } : q.storage === "remove" ? { data: null, error: { message: "denied" } } : null));
    const saved = await be.updateItem("main", { id: "p1", day: "2026-12-21", path: "me/old.jpg" }, { blob: new Blob(["x"], { type: "image/jpeg" }) });
    const { reportError } = await import("/js/app/errors.js"); setQuietLog((e, place) => reportError("promise", e, place));
    return saved.path !== "me/old.jpg" && logged.length === 1 && /files/.test(logged[0]);
  }));

  t("if saving fails, the new upload is cleaned up and the old one kept", await check(async () => {
    const be = await makeBackend((q) => (op(q, "update") ? { data: null, error: { message: "denied" } } : null));
    const item = { id: "p1", day: "2026-12-21", path: "me/old.jpg" };
    const err = await be.updateItem("main", item, { blob: new Blob(["x"]) }).then(() => null, (e) => e.message);
    const removed = be.calls.filter((q) => q.storage === "remove").flatMap((q) => q.args[0]);
    return err === "denied" && removed.length === 1 && removed[0] !== "me/old.jpg";
  }));

  t("a retaken photo moves the old one into the extras", await check(async () => {
    const be = await makeBackend((q) => (op(q, "upsert") ? { data: { id: "p2", path: op(q, "upsert")[0].path }, error: null } : null));
    const previous = { id: "p1", user_id: "me", day: "2026-12-21", path: "me/old.jpg", caption: "first", created_at: "2026-12-21T08:00:00Z" };
    await be.uploadPhoto({ day: "2026-12-21", caption: "second", blob: new Blob(["x"]), previous, keepPrevious: true });
    const moved = be.calls.find((q) => q.table === "extras" && op(q, "insert"));
    return op(moved, "insert")[0].path === "me/old.jpg" && !be.calls.some((q) => q.storage === "remove");
  }));
  t("marks always go up with a time (a mixed batch must not send an empty one)", await check(async () => {
    const be = await makeBackend();
    await be.addMarks([{ kind: "seen", item_id: "a" }, { kind: "seen", item_id: "b", at: "2026-01-01T00:00:00Z" }]);
    const rows = op(be.calls[0], "upsert")[0];
    return rows.length === 2 && rows.every((r) => r.at && r.user_id === "me") && rows[1].at === "2026-01-01T00:00:00Z";
  }));

  t("restore puts each row back through restore_row", await check(async () => {
    const be = await makeBackend();
    await be.putBack("photos", [{ id: "p1", user_id: "me" }, { id: "p2", user_id: "me" }]);
    return be.calls.length === 2 && be.calls.every((q) => q.rpc === "restore_row" && q.args.t === "photos") && be.calls[1].args.item.id === "p2";
  }));

  t("a restore the database refuses throws", await check(async () => {
    const be = await makeBackend(() => ({ data: null, error: { message: "not yours" } }));
    return be.putBack("photos", [{ id: "p1" }]).then(() => false, (e) => e.message === "not yours");
  }));
  // app updates: always fetched fresh (storage lets phones keep a copy for an hour, which hid a new version)
  t("app update files are fetched fresh, never a kept copy", await check(async () => {
    const be = await makeBackend((q) => q.storage === "signed" ? { data: { signedUrl: `https://x.supabase.co/sign/${q.args[0]}?token=t` }, error: null } : undefined);
    const seen = [], realFetch = window.fetch;
    window.fetch = async (url, opts) => { seen.push([String(url), opts?.cache]); return new Response(url.includes("version.json") ? '{"versionCode":12}' : "sig"); };
    try {
      const note = await be.appUpdate();
      return note?.version === '{"versionCode":12}' && note.sig === "sig" && seen.length === 2 && seen.every(([, c]) => c === "no-store");
    } finally { window.fetch = realFetch; }
  }));
  // countdown answers: only the columns the database lets you write (countdown-replies.sql grants)
  t("a new countdown answer sends only countdown, whose surprise and the words", await check(async () => {
    const be = await makeBackend((q) => q.table === "countdown_replies" && op(q, "maybeSingle") ? { data: null, error: null } : { data: { countdown_id: "c1", to_user: "them", user_id: "me", body: "hi" }, error: null });
    await be.saveReply("c1", "them", "hi");
    const ins = be.calls.find((q) => q.table === "countdown_replies" && op(q, "insert"));
    return ins && JSON.stringify(Object.keys(op(ins, "insert")[0]).sort()) === '["body","countdown_id","to_user"]' && !be.calls.some((q) => op(q, "upsert"));
  }));
  t("changing an answer changes only the words", await check(async () => {
    const be = await makeBackend((q) => q.table === "countdown_replies" && op(q, "maybeSingle") ? { data: { countdown_id: "c1" }, error: null } : { data: { countdown_id: "c1", to_user: "them", user_id: "me", body: "new" }, error: null });
    await be.saveReply("c1", "them", "new");
    const up = be.calls.find((q) => q.table === "countdown_replies" && op(q, "update"));
    return up && JSON.stringify(Object.keys(op(up, "update")[0])) === '["body"]' && !be.calls.some((q) => op(q, "insert"));
  }));
  // offline mode (offline.js) around the real code: a save with no service is kept, then sent once, with the same id
  t("offline: a dropped chat message is kept, then sent once with its own id", await page.evaluate(`(async () => {
    const { OfflineBackend } = await import("/js/data/offline.js");
    let down = true;
    const be = await makeBackend((q) => (down ? { data: null, error: dropped } : { data: op(q, "insert")?.[0] || [], error: null }));
    const off = new OfflineBackend(be, { holdAfter: 300, readAfter: 300 }); const lines = [];
    off.log = (p, w) => lines.push(p + ": " + w); off.sender = true;
    await off.ready; await off.clear();
    const row = await off.insert("messages", { body: "hi" });
    const held = off.waiting.length === 1 && off.isDown();
    down = false;
    await off.probe("test"); await off.sending;
    const ids = be.calls.map((q) => op(q, "insert")?.[0].id).filter(Boolean);
    return held && off.waiting.length === 0 && ids.length >= 2 && ids.every((x) => x === row.id) && lines.some((l) => /sent: chat message/.test(l));
  })()`).catch(() => false));
  t("offline: a resend that finds it already there isn't saved twice (and says so)", await page.evaluate(`(async () => {
    const { OfflineBackend } = await import("/js/data/offline.js");
    let down = true;
    const be = await makeBackend((q) => (down ? { data: null, error: dropped }
      : q.rpc ? { data: null, error: null } : op(q, "insert") ? { data: null, error: { code: "23505", message: "duplicate" } } : { data: { id: "x" }, error: null }));
    const off = new OfflineBackend(be, { holdAfter: 300, readAfter: 300 }); const lines = [];
    off.log = (p, w) => lines.push(p + ": " + w); off.sender = true;
    await off.ready; await off.clear();
    await off.insert("notes", { body: "hi" });
    down = false;
    await off.probe("test"); await off.sending;
    return off.waiting.length === 0 && be.calls.filter((q) => op(q, "insert")).length >= 2 && !lines.some((l) => /dropped/.test(l));
  })()`).catch(() => false));
  t("offline: one the server refuses for good is dropped and logged, the rest still sent", await page.evaluate(`(async () => {
    const { OfflineBackend } = await import("/js/data/offline.js");
    let down = true;
    const be = await makeBackend((q) => (down ? { data: null, error: dropped }
      : q.table === "countdowns" ? { data: null, error: { code: "42501", message: "not allowed" } } : { data: op(q, "insert")?.[0] || [], error: null }));
    const off = new OfflineBackend(be, { holdAfter: 300, readAfter: 300 }); const lines = [];
    off.log = (p, w) => lines.push(p + ": " + w); off.sender = true;
    await off.ready; await off.clear();
    await off.insert("countdowns", { title: "x", day: "2026-01-01" });
    await off.insert("messages", { body: "hi" });
    down = false;
    await off.probe("test"); await off.sending;
    return off.waiting.length === 0 && lines.some((l) => /dropped: countdown: not allowed/.test(l)) && lines.some((l) => /sent: chat message/.test(l));
  })()`).catch(() => false));
  // the iPhone app (v360): Apple's address is kept with the phone's own key; anything else is refused
  t("iPhone app: Apple's address saved as apns: with the phone's key; a bad key is refused", await page.evaluate(`(async () => {
    const be = await makeBackend();
    await be.saveAppToken("ab".repeat(32), "apns", "cd".repeat(32));
    const row = op(be.calls[0], "upsert")?.[0];
    const bad = await be.saveAppToken("ab", "apns", "short").then(() => false, () => true);
    const odd = await be.saveAppToken("ab", "https://evil.example").then(() => false, () => true);
    return row.endpoint === "apns:" + "ab".repeat(32) && row.p256dh === "apns" && row.auth === "cd".repeat(32) && bad && odd && be.calls.length === 1;
  })()`).catch(() => false));
  t("her app: the Firebase address is kept as before", await page.evaluate(`(async () => {
    const be = await makeBackend(); await be.saveAppToken("tok");
    const row = op(be.calls[0], "upsert")?.[0];
    return row.endpoint === "fcm:tok" && row.p256dh === "fcm" && row.auth === "fcm";
  })()`).catch(() => false));
  // offline audit 5 (v359): with no service the library's sign-out keeps the sign-in on the phone; then it signs out here only
  t("sign out with no service: signed out on this phone (the kept sign-in is gone)", await page.evaluate(`(async () => {
    const be = await makeBackend(); const scopes = [];
    localStorage.setItem("sb-test-auth-token", '{"user":{"id":"me"}}');
    be.sb.auth.signOut = async (o) => { scopes.push(o?.scope || "global"); if (o?.scope === "local") localStorage.removeItem("sb-test-auth-token"); return { error: dropped }; };
    be.unsubscribe = () => {};
    await be.signOut();
    return scopes.join() === "global,local" && !localStorage.getItem("sb-test-auth-token");
  })()`).catch(() => false));
  t("sign out with weak service (no answer): doesn't hang, signs out on this phone", await page.evaluate(`(async () => {
    const be = await makeBackend(); const scopes = []; be.signOutAfter = 150;
    localStorage.setItem("sb-test-auth-token", '{"user":{"id":"me"}}');
    be.sb.auth.signOut = (o) => { scopes.push(o?.scope || "global"); if (o?.scope === "local") { localStorage.removeItem("sb-test-auth-token"); return Promise.resolve({ error: null }); } return new Promise(() => {}); };
    be.unsubscribe = () => {};
    const t0 = Date.now(); await be.signOut();
    return Date.now() - t0 < 2000 && scopes.join() === "global,local" && !localStorage.getItem("sb-test-auth-token");
  })()`).catch(() => false));
  t("sign out with service: the normal sign-out only", await page.evaluate(`(async () => {
    const be = await makeBackend(); const scopes = [];
    be.sb.auth.signOut = async (o) => { scopes.push(o?.scope || "global"); return { error: null }; };
    be.unsubscribe = () => {};
    await be.signOut();
    return scopes.join() === "global";
  })()`).catch(() => false));
  // offline audit 4 (v359): signed out by the server (the other phone, a password change)
  t("signed out from the server, nothing waiting: the last copy and kept account go", await page.evaluate(`(async () => {
    const { OfflineBackend } = await import("/js/data/offline.js");
    const be = await makeBackend(() => ({ data: [{ id: "m1", body: "hello" }], error: null }));
    const off = new OfflineBackend(be, { holdAfter: 300, readAfter: 300 }); off.log = () => {};
    await off.ready; await off.clear();
    localStorage.setItem("daily-us-offline-user", "me");
    await off.list("messages");
    const had = off.reads.size > 0;
    await off.signedOutElsewhere();
    const gone = off.reads.size === 0 && !localStorage.getItem("daily-us-offline-user");
    return had && gone;
  })()`).catch(() => false));
  t("signed out from the server, something waiting: it's kept to send after signing in (the last copy goes)", await page.evaluate(`(async () => {
    const { OfflineBackend } = await import("/js/data/offline.js");
    let down = false;
    const be = await makeBackend(() => (down ? { data: null, error: dropped } : { data: [{ id: "m1", body: "hello" }], error: null }));
    const off = new OfflineBackend(be, { holdAfter: 300, readAfter: 300 }); const lines = []; off.log = (p, w) => lines.push(p + ": " + w);
    await off.ready; await off.clear();
    localStorage.setItem("daily-us-offline-user", "me");
    await off.list("messages");
    down = true; await off.insert("messages", { body: "hi" });
    await off.signedOutElsewhere();
    const ok = off.waiting.length === 1 && off.reads.size === 0 && lines.some((l) => /1 waiting kept until you sign in again/.test(l));
    await off.clear(); localStorage.removeItem("daily-us-offline-user");
    return ok;
  })()`).catch(() => false));
  t("a different account signs in: what the other one kept goes first", await page.evaluate(`(async () => {
    const { OfflineBackend } = await import("/js/data/offline.js");
    let down = true;
    const be = await makeBackend(() => (down ? { data: null, error: dropped } : { data: [], error: null }));
    const off = new OfflineBackend(be, { holdAfter: 300, readAfter: 300 }); off.log = () => {};
    await off.ready; await off.clear();
    localStorage.setItem("daily-us-offline-user", "someone-else");
    await off.insert("messages", { body: "hi" });
    const held = off.waiting.length === 1;
    down = false;
    const uid = await off.getUserId();
    const ok = held && uid === "me" && off.waiting.length === 0 && localStorage.getItem("daily-us-offline-user") === "me";
    await off.clear(); localStorage.removeItem("daily-us-offline-user");
    return ok;
  })()`).catch(() => false));
  t("offline: a read with no service gets the last copy", await page.evaluate(`(async () => {
    const { OfflineBackend } = await import("/js/data/offline.js");
    let down = false;
    const be = await makeBackend(() => (down ? { data: null, error: dropped } : { data: [{ id: "m1", body: "hello" }], error: null }));
    const off = new OfflineBackend(be, { holdAfter: 300, readAfter: 300 });
    off.log = () => {};
    await off.ready; await off.clear();
    await off.list("messages");
    down = true;
    const again = await off.list("messages");
    return again.length === 1 && again[0].id === "m1" && off.isDown();
  })()`).catch(() => false));
  // offline mode resends with the same ids and file names: one that's already there is done, and its files are never
  // removed (v358 audit: an extra photo, a voice comment, a video or a kept earlier photo would have lost its files)
  t("offline resend: an extra photo already there keeps its files", await check(async () => {
    const be = await makeBackend((q) => (op(q, "insert") ? { data: null, error: { code: "23505", message: "duplicate" } }
      : q.storage === "upload" ? { error: { message: "The resource already exists" } } : op(q, "eq") ? { data: { id: "e1", path: "me/x.jpg" }, error: null } : null));
    const row = await be.uploadExtra({ day: "2026-01-01", blob: new Blob(["x"], { type: "image/jpeg" }), pin: { path: "me/x.jpg", id: "e1", at: "2026-01-01T00:00:00Z" } });
    return row.id === "e1" && !be.calls.some((q) => q.storage === "remove");
  }));
  t("offline resend: today's photo with the earlier one kept doesn't remove the earlier one's files", await check(async () => {
    const be = await makeBackend((q) => (op(q, "upsert") ? { data: { id: "p1", path: "me/new.jpg" }, error: null }
      : op(q, "insert") ? { data: null, error: { code: "23505", message: "duplicate" } } : q.storage === "upload" ? { error: { message: "The resource already exists" } } : null));
    await be.uploadPhoto({ day: "2026-01-01", caption: "", blob: new Blob(["x"], { type: "image/jpeg" }), keepPrevious: true,
      previous: { id: "p1", user_id: "me", day: "2026-01-01", path: "me/old.jpg", caption: "" }, pin: { path: "me/new.jpg", id: "p1", moved: "m1", at: "2026-01-01T00:00:00Z" } });
    return !be.calls.some((q) => q.storage === "remove");
  }));
  t("a slow first send landing after offline mode resent it: read back, its voice note kept", await check(async () => {
    const be = await makeBackend((q) => (op(q, "insert") ? { data: null, error: { code: "23505", message: "duplicate" } }
      : q.storage === "upload" ? { error: { message: "The resource already exists" } } : op(q, "eq") ? { data: { id: "r1", comment: "hi" }, error: null } : null));
    be.resending = false;
    const r = await be.addReaction({ item: { id: "p1", kind: "main", day: "2026-01-01" }, comment: "hi", audio: { blob: new Blob(["a"]), ext: "m4a", type: "audio/mp4" },
      pin: { id: "r1", audio: "me/2026-01-01-voice-1-a.m4a", at: "2026-01-01T00:00:00Z" } });
    return r.id === "r1" && !be.calls.some((q) => q.storage === "remove");
  }));
  t("offline resend: a video already there keeps its files", await check(async () => {
    const be = await makeBackend((q) => (op(q, "insert") ? { data: null, error: { code: "23505", message: "duplicate" } }
      : q.storage === "upload" ? { error: { message: "The resource already exists" } } : op(q, "eq") ? { data: { id: "v1" }, error: null } : null));
    const v = await be.uploadVideoExtra({ day: "2026-01-01", poster: new Blob(["p"], { type: "image/jpeg" }), video: { blob: new Blob(["v"]), ext: "mp4", type: "video/mp4" },
      pin: { path: "me/c.jpg", video: "me/v.mp4", id: "v1", at: "2026-01-01T00:00:00Z" } });
    return v.id === "v1" && !be.calls.some((q) => q.storage === "remove");
  }));
});
