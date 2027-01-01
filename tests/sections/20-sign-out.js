// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: signing out leaves nothing from the account in the app (every kind of data, back to empty).
const { section } = require("../lib");

section("sign-out", async ({ page, t, go }) => {
  await go();
  // two taps: the first only asks
  await page.evaluate(async () => { const { setScreen } = await import("/js/app/store.js"); setScreen({ tab: "settings" }); (await import("/js/app/views.js")).render(); });
  const btn = "[data-action=signout]";
  await page.click("[data-fold$='Backups & app']");
  await page.$eval(btn, (e) => e.scrollIntoView({ block: "center" })); await page.click(btn); await page.waitForTimeout(300);
  const asked = await page.evaluate(async () => [(await import("/js/app/state.js")).state.userId, document.querySelector("[data-action=signout]")?.textContent]);
  t("one tap on Sign out only asks", !!asked[0] && /tap again/i.test(asked[1] || ""), JSON.stringify(asked));
  await page.waitForTimeout(2500); // still asking a moment later
  const still = await page.$eval(btn, (e) => e.classList.contains("confirming"));
  await page.waitForFunction((b) => !document.querySelector(b)?.classList.contains("confirming"), btn, { timeout: 10000 }).catch(() => {}); // waits for it (up to 10 s) instead of a fixed time, which a busy machine can overrun (v356 audit)
  t("the ask stays a few seconds", still);
  t("the ask goes away after a few seconds", await page.$eval(btn, (e) => !e.classList.contains("confirming")));
  const r = await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js"), { SHARED } = await import("/js/app/store.js");
    const has = (k) => { const v = state[k]; return !!v && (Array.isArray(v) ? v.length > 0 : Object.values(v).some((x) => (Array.isArray(x) ? x.length : x))); };
    const before = SHARED.filter(has);
    state.chatDraft = "half a message";
    // the settings sync: watch what goes up to the account while signing out
    const prefs = await import("/js/app/prefs.js"); prefs.applyPrefs({ "daily-us-lock": "HASH" }); // signed in, with a passcode on the account
    await new Promise((ok) => setTimeout(ok, 50));
    const sentUp = []; const real = api.mergePrefs.bind(api); api.mergePrefs = async (p) => { sentUp.push(p); return real(p); };
    globalThis.__sentUp = sentUp;
    // this phone's own choices: notifications wanted, fingerprint on, the look
    localStorage.setItem("daily-us-push-wanted", "1"); localStorage.setItem("daily-us-lock-bio", "1");
    if (!localStorage.getItem("daily-us-look")) localStorage.setItem("daily-us-look", JSON.stringify({ icons: "pink" }));
    const { signOutNow } = await import("/js/app/settings.js");
    await signOutNow();
    await new Promise((ok) => setTimeout(ok, 300));
    await prefs.sendPrefs(); // what the sync timer does a moment after the Sign out tap
    const wiped = sentUp.some((p) => "daily-us-lock" in p);
    prefs.applyPrefs({ "daily-us-lock": "HASH" }); // signing back in: the account's settings come down
    const back = localStorage.getItem("daily-us-lock");
    const kept = ["daily-us-push-wanted", "daily-us-lock-bio", "daily-us-look", "daily-us-theme"].filter((k) => localStorage.getItem(k) !== null);
    return { wiped, back, kept, before, left: SHARED.filter(has), user: state.userId, draft: state.chatDraft, form: !!document.querySelector("form[data-auth], .auth input[type=email], input[type=email]") };
  });
  t(`every kind of account data is emptied (${r.before.length} had something)`, r.before.length >= 10 && !r.left.length, `left: ${r.left.join(", ")}`);
  t("no one signed in, no half-written message", r.user === null && r.draft === "", JSON.stringify(r));
  t("the sign-in screen shows", r.form);
  t("this phone's choices survive signing out (notifications, fingerprint, look)", r.kept.includes("daily-us-push-wanted") && r.kept.includes("daily-us-lock-bio")
    && r.kept.includes("daily-us-look"), r.kept.join());
  const prefsSrc = require("fs").readFileSync(require("path").join(__dirname, "../../js/app/prefs.js"), "utf8");
  t("signing out sends nothing up: the account keeps the passcode", r.wiped === false, String(r.wiped));
  t("signing back in brings the passcode back", r.back === "HASH", String(r.back));
  t("the passcode comes back with the account's settings", /const KEYS = \[[\s\S]*?"daily-us-lock"[,\s]/.test(prefsSrc));
  // "Forgot passcode?": that one is removed from the account too, so it never comes back
  const forgot = await page.evaluate(async () => {
    const { api } = await import("/js/app/state.js"), sent = [];
    api.mergePrefs = async (p) => { sent.push(p); };
    await (await import("/js/app/settings.js")).signOutNow({ forgotPasscode: true });
    return sent;
  });
  t("forgot passcode: removed from the account too", forgot.some((p) => "daily-us-lock" in p && p["daily-us-lock"] === null), JSON.stringify(forgot));
});
