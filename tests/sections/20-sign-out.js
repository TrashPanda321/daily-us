// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: signing out leaves nothing from the account in the app (every kind of data, back to empty).
const { section } = require("../lib");

section("sign-out", async ({ page, t, go }) => {
  await go();
  const r = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { SHARED } = await import("/js/app/store.js");
    const has = (k) => { const v = state[k]; return !!v && (Array.isArray(v) ? v.length > 0 : Object.values(v).some((x) => (Array.isArray(x) ? x.length : x))); };
    const before = SHARED.filter(has);
    state.chatDraft = "half a message";
    const { signOutNow } = await import("/js/app/settings.js");
    await signOutNow();
    await new Promise((ok) => setTimeout(ok, 300));
    return { before, left: SHARED.filter(has), user: state.userId, draft: state.chatDraft, form: !!document.querySelector("form[data-auth], .auth input[type=email], input[type=email]") };
  });
  t(`every kind of account data is emptied (${r.before.length} had something)`, r.before.length >= 10 && !r.left.length, `left: ${r.left.join(", ")}`);
  t("no one signed in, no half-written message", r.user === null && r.draft === "", JSON.stringify(r));
  t("the sign-in screen shows", r.form);
});
