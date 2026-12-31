// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: real-mode. Every other section opens the guest version (?demo); this one opens the app the way your phones do,
// with no ?demo, against a pretend Supabase, and fails if it lands in Demo mode (v338: since v336 a sign-in opened the
// guest app, because the app lock loaded the data layer before the Supabase library had arrived).
const { section } = require("../lib");

section("real-mode", async ({ ctx, page, t, base }) => {
  // a pretend Supabase: answers everything, signed out
  await ctx.route(/^https:\/\/[a-z0-9]+\.supabase\.co\//, (route) => route.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  const mode = () => page.evaluate(async () => ({ mode: (await import("/js/app/state.js")).api.mode, banner: !!document.querySelector(".demo-banner"),
    lib: !!window.supabase }));
  for (const [where, ready] of [["/", "#auth-form, form, .tabbar, .lock"], ["/widget.html", "body"], ["/game.html", "body"]]) {
    await page.goto(`${base}${where}`, { timeout: 30000 }); await page.waitForSelector(ready, { timeout: 15000 }); await page.waitForTimeout(500);
    const m = await mode();
    t(`${where}: opens the real app, never Demo mode`, m.mode === "supabase" && !m.banner, JSON.stringify(m));
  }
  // and again once the service worker serves the files (how a phone opens it the second time)
  await page.goto(`${base}/`, { timeout: 30000 }); await page.evaluate(() => navigator.serviceWorker?.ready);
  await page.reload({ timeout: 30000 }); await page.waitForTimeout(800);
  const again = await mode();
  t("opened again from the service worker: still the real app", again.mode === "supabase" && !again.banner, JSON.stringify(again));
  // the version check never piles copies into the phone's offline store
  const kept = await page.evaluate(async () => { for (const n of [1, 2, 3]) await fetch(`./release.json?t=${n}`, { cache: "no-store" });
    const names = await caches.keys(); let n = 0; for (const k of names) n += (await (await caches.open(k)).keys()).filter((r) => r.url.includes("release.json")).length; return n; });
  t("version checks keep no copies on the phone", kept === 0, `${kept} copies`);
  // the Supabase library blocked or cut off: a message on screen, never the guest app
  const fresh = await ctx.browser().newContext({ serviceWorkers: "block" }), p2 = await fresh.newPage();
  await p2.route(/vendor\/supabase\.js/, (route) => route.fulfill({ status: 404, body: "" }));
  await p2.goto(`${base}/`, { timeout: 30000 }); await p2.waitForTimeout(1500);
  const cut = await p2.evaluate(() => ({ msg: document.querySelector(".boot-failed")?.textContent || "", banner: !!document.querySelector(".demo-banner") }));
  t("Supabase library missing: says so on screen, and no Demo mode", /Couldn't load/.test(cut.msg) && !cut.banner, JSON.stringify(cut));
  await fresh.close();
}, { sw: true });
