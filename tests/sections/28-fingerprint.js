// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: fingerprint unlock (Android app). Only a real "passed" from the app opens the lock; a fingerprint added to the
// phone turns it off; turning it on needs her finger; the passcode stays the backup; a browser never offers it.
const { section } = require("../lib");

// a pretend app: answers set in localStorage "__bio" so they last across reloads
const fakeApp = () => {
  globalThis.__toApp = [];
  if (localStorage.getItem("__fresh")) sessionStorage.removeItem("daily-us-lock-seen"); // the test opens the app as if after time away
  window.DailyUsApp = { onmessage: null, postMessage(s) {
    const m = JSON.parse(s); globalThis.__toApp.push(m);
    const bio = JSON.parse(localStorage.getItem("__bio") || "{}"), r = { id: m.id, ok: true };
    if (m.type === "app-version") r.version = bio.version || "2.1";
    if (m.type === "bio-ready") r.ready = bio.ready !== false;
    if (m.type === "bio-ask") { r.passed = bio.passed ?? true; r.why = bio.why || ""; }
    if (m.type === "update-offer") r.want = !!bio.want;
    if (m.type === "bio-listen") { if (!bio.listen) return; r.passed = bio.listen === "pass"; r.why = bio.listen === "pass" ? "" : bio.listen; } // no answer: still listening
    if (m.type === "update-end") r.ok = bio.endOk !== false;
    setTimeout(() => this.onmessage?.({ data: JSON.stringify(r) }), 20);
  } };
};

section("fingerprint", async ({ ctx, page, t, go }) => {
  await go();
  const pin = async (s) => { for (const d of s) { await page.tap(`#lock .lk-key[data-lk-key='${d}']`); await page.waitForTimeout(60); } };
  const settings = async () => {
    await page.evaluate(async () => { const { setScreen } = await import("/js/app/store.js"); setScreen({ tab: "settings" }); (await import("/js/app/views.js")).render(); });
    await page.waitForTimeout(300);
    for (const name of ["Security", "App lock"]) { // open the folds down to the switch
      const h = (await page.evaluateHandle((n) => [...document.querySelectorAll(".card.folded > h2")].find((e) => e.textContent.includes(n)) || null, name)).asElement();
      if (h) { await h.scrollIntoViewIfNeeded(); await h.click(); await page.waitForTimeout(200); }
    }
  };
  // a browser: never offered
  await page.evaluate(() => { localStorage.setItem("daily-us-lock-bio", "1"); });
  t("a browser never uses it", await page.evaluate(async () => !(await import("/js/features/lock.js")).bioOn()));
  await settings();
  t("a browser has no fingerprint switch", !(await page.$("[data-action=lock-bio]")));
  await page.evaluate(() => localStorage.removeItem("daily-us-lock-bio"));

  await ctx.addInitScript(fakeApp);
  await page.reload(); await page.waitForSelector(".tabbar", { timeout: 15000 });
  const sent = (type) => page.evaluate((type) => globalThis.__toApp.filter((m) => m.type === type), type);
  // passcode first
  page.evaluate(async () => (await import("/js/features/lock.js")).setupLock());
  await page.waitForSelector("#lock .lk-key[data-lk-key='9']"); await page.waitForTimeout(300);
  await pin("2468"); await page.waitForTimeout(600); await pin("2468"); await page.waitForTimeout(1500);
  await settings();
  t("the switch shows once the lock is on, on app 2.1", !!(await page.$("[data-action=lock-bio]")));
  const flip = async () => { await page.$eval("[data-action=lock-bio]", (e) => e.scrollIntoView({ block: "center" })); await page.click("[data-action=lock-bio]"); await page.waitForTimeout(400); };
  // no fingerprint on the phone: stays off
  await page.evaluate(() => localStorage.setItem("__bio", JSON.stringify({ ready: false })));
  await flip();
  t("no fingerprint on the phone: stays off", await page.evaluate(() => !localStorage.getItem("daily-us-lock-bio") && !document.querySelector("[data-action=lock-bio]").checked));
  // her finger fails at setup: stays off
  await page.evaluate(() => localStorage.setItem("__bio", JSON.stringify({ passed: false, why: "passcode" })));
  await flip();
  t("turning it on needs her finger to pass", await page.evaluate(() => !localStorage.getItem("daily-us-lock-bio")));
  // passes: on, and the app made a new key for it
  await page.evaluate(() => localStorage.setItem("__bio", "{}"));
  await flip();
  t("on once her finger passes", await page.evaluate(() => localStorage.getItem("daily-us-lock-bio") === "1"));
  t("turning on makes a new key in the phone", (await sent("bio-ask")).some((m) => m.setUp === true));

  // opening the app: her finger opens it, no passcode
  // a fresh open (the lock only comes back after time away), then a moment for the prompt
  const reopen = async () => { await page.evaluate(() => localStorage.setItem("__fresh", "1")); await page.reload(); await page.waitForSelector(".tabbar", { timeout: 15000 }); await page.waitForTimeout(3500); };
  // she opens the keypad and taps the fingerprint key herself
  const finger = async () => {
    if (await page.$("#lock.lk-closed")) await page.click("#lock .lk-clock");
    await page.waitForTimeout(300); await page.click('#lock [data-lk="bio"]'); await page.waitForTimeout(3500);
  };
  await reopen();
  t("no fingerprint pop-up on opening", await page.evaluate(() => !!document.querySelector("#lock:not(.lk-gone)") && !globalThis.__toApp.some((m) => m.type === "bio-ask")));
  if (await page.$("#lock.lk-closed")) await page.click("#lock .lk-clock");
  await page.waitForTimeout(500);
  t("nor on opening the keypad", await page.evaluate(() => !!document.querySelector("#lock.lk-asking") && !globalThis.__toApp.some((m) => m.type === "bio-ask")));
  await finger();
  t("her finger opens the lock, no passcode", await page.evaluate(() => !document.querySelector("#lock:not(.lk-gone)") && globalThis.__toApp.some((m) => m.type === "bio-ask")));
  t("opening asks with the existing key (never makes a new one)", (await sent("bio-ask")).every((m) => !m.setUp));
  // her app's health line: once per version, marked Working (not an error), saying how it opened
  const logged = () => page.evaluate(async () => {
    const { api } = await import("/js/app/state.js");
    return [...JSON.parse(localStorage.getItem("daily-us-errors") || "[]"), ...(api.db?.app_errors || [])].filter((e) => e.kind === "ok").map((e) => e.message);
  });
  const health = await logged();
  const now = await page.evaluate(async () => (await import("/js/app/health.js")).healthLine());
  t("one Working line after the update, not an error", health.length === 1 && /^android app 2\.1 · web v\d+ · fingerprint: /.test(health[0]), health);
  t("it says the fingerprint opened the lock", /fingerprint: on · lock: opened by fingerprint$/.test(now), now);
  // anything but a plain true stays locked
  await page.evaluate(() => localStorage.setItem("__bio", JSON.stringify({ passed: "yes" })));
  await reopen(); await finger();
  t("only a real yes opens it", await page.evaluate(() => !!document.querySelector("#lock:not(.lk-gone):not(.lk-opening)")));
  // a fingerprint added to the phone: off, the passcode still works
  await page.evaluate(() => localStorage.setItem("__bio", JSON.stringify({ passed: false, why: "changed" })));
  await reopen(); await finger();
  const after = await page.evaluate(() => [!!document.querySelector("#lock:not(.lk-gone)"), localStorage.getItem("daily-us-lock-bio"), globalThis.__toApp.some((m) => m.type === "bio-off")]);
  t("a fingerprint added to the phone: still locked, and it turns itself off", after[0] && !after[1] && after[2], JSON.stringify(after));
  t("the keypad stays up for the passcode", !!(await page.$("#lock.lk-asking")));
  await page.waitForTimeout(400); await pin("2468"); await page.waitForTimeout(3500);
  t("the passcode still opens it", await page.evaluate(() => !document.querySelector("#lock:not(.lk-gone)")));
  const line = await page.evaluate(async () => (await import("/js/app/health.js")).healthLine());
  t("the health line counts keypad touches against keys", / lock: opened by passcode, (\d+) of \1 keypad touches counted$/.test(line), line);
  t("only one Working line per version", (await logged()).length <= 1);
  t("the fingerprint button is gone with it", await page.evaluate(() => !document.querySelector(".lk-bio")));
  // app 2.3: her finger on the sensor, no box: it listens as soon as the lock shows
  await page.evaluate(() => { localStorage.setItem("daily-us-lock-bio", "1"); localStorage.setItem("__bio", JSON.stringify({ version: "2.3", listen: "pass" })); });
  await reopen();
  t("2.3: her finger opens it with no box and no tap", await page.evaluate(() => !document.querySelector("#lock:not(.lk-gone)")
    && globalThis.__toApp.some((m) => m.type === "bio-listen") && !globalThis.__toApp.some((m) => m.type === "bio-ask")));
  await page.evaluate(() => localStorage.setItem("__bio", JSON.stringify({ version: "2.3" }))); // listening, no finger yet
  await reopen();
  t("2.3: the lock says to touch the sensor while it listens", await page.evaluate(() => document.querySelector("#lock .lk-hint")?.textContent === "Touch the fingerprint sensor"));
  if (await page.$("#lock.lk-closed")) await page.click("#lock .lk-clock");
  await page.waitForTimeout(400); await pin("2468"); await page.waitForTimeout(3500);
  t("2.3: the passcode still opens it, and listening stops", await page.evaluate(() => !document.querySelector("#lock:not(.lk-gone)") && globalThis.__toApp.some((m) => m.type === "bio-stop")));
  await page.evaluate(() => localStorage.setItem("__bio", JSON.stringify({ version: "2.3", listen: "unsupported" })));
  await reopen();
  t("2.3: a phone that won't listen quietly stays locked, with the fingerprint key", await page.evaluate(() => !!document.querySelector("#lock:not(.lk-gone)")
    && !document.querySelector("#lock .lk-hint")?.textContent));
  await page.evaluate(() => localStorage.setItem("__bio", JSON.stringify({ version: "2.3", listen: "changed" })));
  await reopen();
  t("2.3: a fingerprint added to the phone turns it off", await page.evaluate(() => !!document.querySelector("#lock:not(.lk-gone)") && !localStorage.getItem("daily-us-lock-bio")));
  if (await page.$("#lock.lk-closed")) await page.click("#lock .lk-clock");
  await page.waitForTimeout(400); await pin("2468"); await page.waitForTimeout(3500);
  await page.evaluate(() => { localStorage.setItem("__bio", "{}"); localStorage.removeItem("__fresh"); }); // back to app 2.1 for the rest
  await page.reload(); await page.waitForSelector(".tabbar", { timeout: 15000 }); await page.waitForTimeout(500);
  // signing out or turning the lock off forgets it
  await page.evaluate(async () => { localStorage.setItem("daily-us-lock-bio", "1"); globalThis.__toApp.length = 0; (await import("/js/features/lock.js")).clearLock(); });
  await page.waitForTimeout(200);
  t("turning the lock off forgets the fingerprint too", await page.evaluate(() => !localStorage.getItem("daily-us-lock-bio") && globalThis.__toApp.some((m) => m.type === "bio-off")));
  // app updates: Sync now always says what happened, and a refusal lands in the Problem log with why
  const upd = (opts) => page.evaluate(async (o) => {
    localStorage.setItem("__bio", JSON.stringify(o.app));
    const { api } = await import("/js/app/state.js"), errs = await import("/js/app/errors.js");
    api.appUpdate = async () => o.note && { version: JSON.stringify(o.note), sig: "sig" };
    api.appUpdateFile = async () => new Blob(["apk"]);
    const was = JSON.parse(localStorage.getItem("daily-us-errors") || "[]").length;
    const r = await (await import("/js/app/update.js")).checkAppUpdate(true);
    await new Promise((ok) => setTimeout(ok, 100));
    const all = [...JSON.parse(localStorage.getItem("daily-us-errors") || "[]"), ...(api.db?.app_errors || [])];
    return { r, logged: all.filter((e) => e.place === "app update").map((e) => e.message).join(" | "), errs: !!errs, was };
  }, opts);
  let u = await upd({ app: { want: false }, note: { versionCode: 12, versionName: "2.2" } });
  t("update: a newer version the app turns down is a failure, with why", u.r === "failed" && /turned down version 2\.2/.test(u.logged), JSON.stringify(u));
  u = await upd({ app: { want: false }, note: { versionCode: 11, versionName: "2.1" } });
  t("update: the same version is up to date", u.r === "current", JSON.stringify(u));
  u = await upd({ app: { want: true }, note: { versionCode: 12, versionName: "2.2" } });
  t("update: a good one installs", u.r === "installing", JSON.stringify(u));
  u = await upd({ app: { want: true, endOk: false }, note: { versionCode: 12, versionName: "2.2" } });
  t("update: a file that doesn't match fails, with why", u.r === "failed" && /didn't match/.test(u.logged), JSON.stringify(u));
  u = await upd({ app: {}, note: null });
  t("update: nothing in storage fails on Sync now, with why", u.r === "failed" && /no version note/.test(u.logged), JSON.stringify(u));
});
