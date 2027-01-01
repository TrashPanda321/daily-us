// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: ios-app. The iPhone app (v360) gives the pages the same channel as her Android app, saying platform "ios".
// Here a pretend one answers as the real one does (ios/App/Bridge.swift in the private repo): the pages keep their
// service worker (offline mode), ask iOS for notifications and save Apple's address, send the widget picture, and
// never ask it for Android things (app updates).
const { section } = require("../lib");

// the pretend iPhone app (window.__free set first: the sideloaded build, with no Apple notifications)
const INIT = () => {
  for (let y = 2024; y < 2100; y++) localStorage.setItem(`daily-us-review-${y}`, "1");
  const sent = window.__sent = [];
  const answer = (m) => {
    if (m.type === "app-version") return { version: "1.0", features: window.__free ? ["liveClock", "timeOnly"] : ["liveClock", "timeOnly", "applePush"] };
    if (m.type === "push-token") return { token: "", key: "cd".repeat(32) };
    if (m.type === "push-ask") return { token: "ab".repeat(32), key: "cd".repeat(32) };
    if (["widgets", "app-log", "app-open", "widget-signed-out", "bio-ready"].includes(m.type)) return m.type === "bio-ready" ? { ready: false } : {};
    return null; // not in the iPhone app
  };
  window.DailyUsApp = { platform: "ios", onmessage: null, postMessage(s) {
    const m = JSON.parse(s); sent.push(m);
    const a = answer(m);
    setTimeout(() => this.onmessage?.({ data: JSON.stringify({ id: m.id, ok: !!a, ...(a || {}) }) }), 20);
  } };
};

section("ios-app", async ({ ctx, t, base }) => {
  const app = await ctx.browser().newContext({ serviceWorkers: "allow", viewport: { width: 390, height: 844 } });
  await app.addInitScript(INIT);
  const p = await app.newPage();
  await p.goto(`${base}/?demo`, { timeout: 30000 }); await p.waitForSelector(".tabbar", { timeout: 15000 });
  await p.waitForTimeout(2500);
  const sw = await p.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
  t("iPhone app: keeps the service worker (offline mode works in it)", sw >= 1, `registrations ${sw}`);
  const types = () => p.evaluate(() => window.__sent.map((m) => m.type));
  t("iPhone app: never asked for an Android app update", !(await types()).some((x) => /^update-/.test(x)), (await types()).join(","));

  await p.click(".tabbar [data-tab=settings]"); await p.waitForTimeout(600);
  t("Settings says iPhone app and its version", /iPhone app\s*1\.0/.test(await p.textContent("main")));
  const wtext = await p.evaluate(() => document.querySelector(".widget-card")?.textContent || "");
  t("Settings → Widget says how to add it on an iPhone", /Edit → Add Widget/.test(wtext), wtext.slice(0, 200));

  // notifications: iOS's own box (push-ask, with the site's public key for the words), then Apple's address is kept
  await p.evaluate(async () => (await import("/js/app/push.js")).enablePush());
  await p.waitForTimeout(500);
  const ask = await p.evaluate(() => window.__sent.find((m) => m.type === "push-ask"));
  const cfgKey = await p.evaluate(() => window.DAILY_US_CONFIG?.supabaseAnonKey || "");
  t("notifications on: asks iOS, and hands over only the site's public key", !!ask && ask.anon === cfgKey, JSON.stringify(ask));
  t("notifications on: shows On", await p.evaluate(async () => (await import("/js/app/state.js")).state.push) === "on");

  // the widget picture: the same 960 × 480 PNG her Android widget gets
  await p.evaluate(async () => { (await import("/js/app/views.js")).render(); });
  let got = null;
  for (let i = 0; i < 40 && !got; i++) { await p.waitForTimeout(250); got = await p.evaluate(() => window.__sent.find((m) => m.type === "widgets") || null); }
  const size = got && await p.evaluate(async (b64) => { const i = new Image(); i.src = `data:image/png;base64,${b64}`; await i.decode(); return `${i.naturalWidth}x${i.naturalHeight}`; }, got.wide);
  t("the widget picture goes to the iPhone app, 960 × 480", size === "960x480", size || "no widgets message");
  const clock = got?.head?.clock;
  t("…with the time left to the phone (a live clock, not drawn in)", !!clock && clock.timeOnly === true && !!clock.tz, JSON.stringify(clock));
  const health = await p.evaluate(async () => (await import("/js/app/health.js")).healthLine());
  t("the health line names the iPhone app, and no fingerprint wording from Android", /^iphone app 1\.0 · web v\d+ · fingerprint: not in the iPhone app/.test(health), health);
  // v360 audit: signing out takes the app's notification address off too (the iPhone app fetched words after it)
  const off = await p.evaluate(async () => {
    const { api } = await import("/js/app/state.js"); const gone = [];
    api.removePushSubscription = async (e) => { gone.push(e); };
    const { appPushOff } = await import("/js/app/push.js");
    window.DailyUsApp.postMessage = ((orig) => function (s) { const m = JSON.parse(s); if (m.type === "push-token") {
      setTimeout(() => this.onmessage?.({ data: JSON.stringify({ id: m.id, ok: true, token: "ab".repeat(32), key: "cd".repeat(32) }) }), 20); return; }
      return orig.call(this, s); })(window.DailyUsApp.postMessage);
    await appPushOff();
    return gone;
  });
  t("signing out: the iPhone app's Apple address is taken off the account", off.length === 1 && off[0] === "apns:" + "ab".repeat(32), JSON.stringify(off));
  await app.close();

  // the sideloaded iPhone app (free Apple ID, v360): Apple gives it no notifications, so the page never asks for them
  // and points to the Daily Us on the home screen (the web app) instead
  const f = await ctx.browser().newContext({ serviceWorkers: "allow", viewport: { width: 390, height: 844 } });
  await f.addInitScript(() => { window.__free = true; });
  await f.addInitScript(INIT);
  const fp = await f.newPage();
  await fp.goto(`${base}/?demo`, { timeout: 30000 }); await fp.waitForSelector(".tabbar", { timeout: 15000 });
  await fp.waitForTimeout(1500);
  await fp.evaluate(async () => (await import("/js/app/push.js")).enablePush());
  await fp.waitForTimeout(500);
  const freePush = await fp.evaluate(async () => (await import("/js/app/state.js")).state.push);
  const asked = await fp.evaluate(() => window.__sent.some((m) => m.type === "push-ask" || m.type === "push-token"));
  t("sideloaded iPhone app: never asks for Apple notifications", freePush === "app-web" && !asked, `${freePush} asked ${asked}`);
  await fp.click(".tabbar [data-tab=settings]"); await fp.waitForTimeout(600);
  const note = await fp.evaluate(() => [...document.querySelectorAll("p.muted")].map((e) => e.textContent).find((x) => /Pop-ups come through/.test(x)) || "");
  t("…and says pop-ups come through the web app on the Home Screen", /Home Screen \(the web app\)/.test(note), note);
  await f.close();

  // her Google Play version (v360 audit): Play does the app updates, so the page never offers one from storage (it
  // logged a false "signature didn't check out" whenever a newer file version was put up)
  const play = await ctx.browser().newContext({ serviceWorkers: "block" });
  await play.addInitScript(() => { const sent = window.__sent = [];
    window.DailyUsApp = { onmessage: null, postMessage(s) { const m = JSON.parse(s); sent.push(m.type);
      const a = m.type === "app-version" ? { version: "2.9", features: ["twinkle", "fingerprint", "flip", "liveClock", "timeOnly", "multiPick", "photoChooser", "storeUpdates"] } : {};
      setTimeout(() => this.onmessage?.({ data: JSON.stringify({ id: m.id, ok: true, ...a }) }), 20); } }; });
  const q = await play.newPage();
  await q.goto(`${base}/?demo`, { timeout: 30000 }); await q.waitForSelector(".tabbar", { timeout: 15000 });
  // asked at once, before the app has said what it is (v360 audit): it still waits to know
  const r = await q.evaluate(async () => { const { api } = await import("/js/app/state.js"); api.appUpdate = async () => ({ version: '{"versionName":"3.0"}', sig: "x" });
    return (await import("/js/app/update.js")).checkAppUpdate(true); });
  t("her Play version: no app update from storage (Play does it), nothing logged", r === "none" && !(await q.evaluate(() => window.__sent)).includes("update-offer"), r);
  await play.close();
});
