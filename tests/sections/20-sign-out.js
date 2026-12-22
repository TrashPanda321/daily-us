// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: signing out leaves nothing from the account in the app (every kind of data, back to empty).
const { section } = require("../lib");

section("sign-out", async ({ page, t, go }) => {
  await go();
  // two taps: the first only asks
  await page.evaluate(async () => { const { setScreen } = await import("/js/app/store.js"); setScreen({ tab: "settings" }); (await import("/js/app/views.js")).render(); });
  const btn = "[data-action=signout]";
  await page.$eval(btn, (e) => e.scrollIntoView({ block: "center" })); await page.click(btn); await page.waitForTimeout(300);
  const asked = await page.evaluate(async () => [(await import("/js/app/state.js")).state.userId, document.querySelector("[data-action=signout]")?.textContent]);
  t("one tap on Sign out only asks", !!asked[0] && /tap again/i.test(asked[1] || ""), JSON.stringify(asked));
  await page.waitForTimeout(4300);
  t("the ask goes away after a few seconds", await page.$eval(btn, (e) => !e.classList.contains("confirming")));
  const r = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { SHARED } = await import("/js/app/store.js");
    const has = (k) => { const v = state[k]; return !!v && (Array.isArray(v) ? v.length > 0 : Object.values(v).some((x) => (Array.isArray(x) ? x.length : x))); };
    const before = SHARED.filter(has);
    state.chatDraft = "half a message";
    // this phone's own choices: notifications wanted, fingerprint on, the look
    localStorage.setItem("daily-us-push-wanted", "1"); localStorage.setItem("daily-us-lock-bio", "1");
    if (!localStorage.getItem("daily-us-look")) localStorage.setItem("daily-us-look", JSON.stringify({ icons: "pink" }));
    const { signOutNow } = await import("/js/app/settings.js");
    await signOutNow();
    await new Promise((ok) => setTimeout(ok, 300));
    const kept = ["daily-us-push-wanted", "daily-us-lock-bio", "daily-us-look", "daily-us-theme"].filter((k) => localStorage.getItem(k) !== null);
    return { kept, before, left: SHARED.filter(has), user: state.userId, draft: state.chatDraft, form: !!document.querySelector("form[data-auth], .auth input[type=email], input[type=email]") };
  });
  t(`every kind of account data is emptied (${r.before.length} had something)`, r.before.length >= 10 && !r.left.length, `left: ${r.left.join(", ")}`);
  t("no one signed in, no half-written message", r.user === null && r.draft === "", JSON.stringify(r));
  t("the sign-in screen shows", r.form);
  t("this phone's choices survive signing out (notifications, fingerprint, look)", r.kept.includes("daily-us-push-wanted") && r.kept.includes("daily-us-lock-bio")
    && r.kept.includes("daily-us-look"), r.kept.join());
  const prefsSrc = require("fs").readFileSync(require("path").join(__dirname, "../../js/app/prefs.js"), "utf8");
  t("the passcode comes back with the account's settings", /const KEYS = \[[\s\S]*?"daily-us-lock"[,\s]/.test(prefsSrc));
});
