// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: screens — everything either of you can type is filled with page code that would run if it
// were ever put on screen as page code, then every tab, Memories view and sheet is opened.
// It must show as plain text everywhere. (The runner also fails any section where the app's own
// page code was shown as text by mistake: see js/features/html.js.)
const { section } = require("../lib");

section("screens", async ({ page, t, go }) => {
  await go();
  const r = await page.evaluate(async () => {
    const X = `<img src=x onerror="window.__xss=1">xss-check'"&<script>window.__xss=2</script>`;
    const imp = (m) => import(`/js/app/${m}.js`);
    const { state } = await imp("state"), { today } = await imp("helpers");
    // what comes from the database, all of it typed by one of you
    state.members.forEach((m) => { m.display_name = `${m.display_name} ${X}`; });
    localStorage.setItem(Object.keys(localStorage).find((k) => k.startsWith("daily-us-nick")) || "daily-us-nick", `Babe ${X}`);
    for (const p of [...state.photos, ...state.extras]) { p.caption = X; p.place = { name: X, lat: 28.5, lng: -81.2 }; }
    state.notes.forEach((n) => { n.body = X; n.opened_at ||= new Date().toISOString(); });
    state.notes.push({ id: "xn", from_user: state.members[1].user_id, to_user: state.userId, day: today(), body: X, created_at: new Date().toISOString(), opened_at: new Date().toISOString() });
    state.messages.push({ id: "xm", user_id: state.members[1].user_id, body: X, created_at: new Date().toISOString() });
    state.trips.push({ id: "xt", name: X, emoji: "✈️", start_day: state.photos.at(-1).day, end_day: today(), created_at: new Date().toISOString() });
    state.countdowns.push({ id: "xc", title: X, emoji: "📅", day: today(), created_at: new Date().toISOString() });
    state.bucket.push({ id: "xb", created_by: state.userId, title: X, emoji: "🌋", done_on: today(), created_at: new Date().toISOString() });
    state.letters.push({ id: "xl", from_user: state.members[1].user_id, to_user: state.userId, label: X, body: X, opened_at: new Date().toISOString(), created_at: new Date().toISOString() });
    state.pupMoments.push({ id: "xp", user_id: state.userId, day: today(), body: X, created_at: new Date().toISOString() });
    state.dayNotes.push({ day: today(), body: X });
    const first = state.photos[0];
    state.reactions.push({ id: "xr", user_id: state.members[1].user_id, item_id: first.id, item_kind: "main", emoji: null, comment: X, created_at: new Date().toISOString() });
    state.cdSecrets.push({ countdown_id: "xc", user_id: state.userId, body: X });

    const thrown = [];
    const tryIt = async (name, fn) => { try { await fn(); } catch (e) { thrown.push(`${name}: ${e.message}`); } };
    const { render } = await imp("views");
    for (const tab of ["today", "memories", "chat", "settings"]) await tryIt(`tab ${tab}`, () => { state.tab = tab; render(); });
    state.tab = "memories";
    for (const v of ["days", "weeks", "months", "trips", "pups"]) await tryIt(`memories ${v}`, () => { state.memView = v; render(); });
    const month = first.day.slice(0, 7);
    const sheets = [
      ["day", async () => (await imp("day")).openDay(first.day)],
      ["month", async () => (await imp("collage")).openRecap("month", month)],
      ["viewer", async () => (await imp("viewer")).openViewer([{ ...first, kind: "main" }], 0)],
      ["close viewer", async () => (await imp("viewer")).closeViewer()],
      ["trip", async () => (await imp("trips")).openTrip("xt")],
      ["trip form", async () => (await imp("trips")).tripForm(state.trips.at(-1))],
      ["notes", async () => (await imp("notes")).allNotes("all")],
      ["note", async () => (await imp("notes")).noteSheet("xn")],
      ["countdowns", async () => (await imp("cards")).manageCountdowns("xc")],
      ["games", async () => (await imp("games")).showGames()],
      ["know me", async () => (await imp("games")).showKnow()],
      ["would you rather", async () => (await imp("games")).showWyr()],
      ...["sentence", "thisthat", "hunt", "ttt", "four", "trivia"].map((k) => [`round ${k}`, async () => (await imp("rounds")).showRound(k)]),
      ["bucket", async () => (await imp("bucket")).showBucket()],
      ["bucket item", async () => (await imp("bucket")).openBucket("xb")],
      ["letters", async () => (await imp("letters")).showLetters()],
      ["letter", async () => (await imp("letters")).readLetter("xl")],
      ["pup moment", async () => (await imp("pups")).momentForm()],
      ["search", async () => { const s = await imp("search"); s.openSearch(); s.runSearch("xss"); }],
      ["problem log", async () => (await imp("errors")).showProblemLog()],
    ];
    for (const [name, fn] of sheets) { await tryIt(name, fn); await new Promise((ok) => setTimeout(ok, 60)); }
    state.tab = "chat"; render();
    await new Promise((ok) => setTimeout(ok, 300));
    return {
      ran: window.__xss === undefined,
      tags: document.querySelectorAll("[onerror], img[src='x'], script:not([src])").length,
      shown: (document.body.textContent.match(/xss-check/g) || []).length,
      thrown,
    };
  });
  t("nothing typed ever runs as page code", r.ran && r.tags === 0, `ran: ${!r.ran}, tags: ${r.tags}`);
  t("it shows as the words that were typed", r.shown > 0, `${r.shown}`);
  t("every screen and sheet opens", !r.thrown.length, r.thrown.slice(0, 3).join(" | "));
});
