// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: security — the page-code guard (Trusted Types) refuses scripts and tap handlers but lets the app
// draw, password rules, and two-step sign-in (the code is asked for before anything loads).
const { section } = require("../lib");

section("security", async ({ page, t, go, expectErrors }) => {
  expectErrors(/^Daily Us blocked page code|requires 'TrustedHTML' assignment/); // the guard's own checks below, on purpose
  await go();
  const guard = await page.evaluate(() => {
    const box = document.createElement("div"); document.body.append(box);
    const tryIt = (s) => { try { box.innerHTML = s; return box.innerHTML !== ""; } catch { return false; } };
    const r = {
      on: !!globalThis.trustedTypes?.defaultPolicy,
      handler: tryIt('<img src="x" onerror="window.__x=1">'),
      script: tryIt("<svg><script>window.__x=1</script></svg>"),
      link: tryIt('<a href="javascript:window.__x=1">x</a>'),
      frame: tryIt('<iframe src="about:blank"></iframe>'),
      text: tryIt('<p title="&lt;img onerror=x&gt;">a caption with onerror= in it</p>'),
      ran: !!window.__x
    };
    box.remove(); return r;
  });
  if (guard.on) { // Chromium has Trusted Types; other browsers rely on the CSP alone
    t("the guard refuses tap handlers, scripts, javascript: links and frames", !guard.handler && !guard.script && !guard.link && !guard.frame && !guard.ran, JSON.stringify(guard));
    t("and lets ordinary page code (even text that looks like code) through", guard.text);
  }
  t("nothing from the guard's own checks ran", !guard.ran);

  // password: 12 or more, typed the same twice
  await page.click("[data-tab=settings]"); await page.click("[data-fold$='Privacy & security']"); await page.click("[data-fold$='Sign-in security']");
  await page.fill("#password-form [name=password]", "short1234"); await page.fill("#password-form [name=again]", "short1234");
  t("a short password is refused", await page.evaluate(() => !document.querySelector("#password-form").checkValidity()));
  await page.fill("#password-form [name=password]", "three random words"); await page.fill("#password-form [name=again]", "three random words");
  await page.evaluate(() => document.querySelector("#password-form").requestSubmit()); await page.waitForTimeout(200);
  t("one without a capital, number and symbol is refused", /needs a capital/.test(await page.textContent("#toast")));
  await page.fill("#password-form [name=password]", "Three random words 4!"); await page.fill("#password-form [name=again]", "Three random words 4!z");
  await page.evaluate(() => document.querySelector("#password-form").requestSubmit()); await page.waitForTimeout(200);
  t("two that don't match are refused", /don't match/.test(await page.textContent("#toast")));
  await page.fill("#password-form [name=again]", "Three random words 4!");
  await page.evaluate(() => document.querySelector("#password-form").requestSubmit()); await page.waitForTimeout(300);
  t("a good one is changed", /Password changed/.test(await page.textContent("#toast")));

  // two-step sign-in: turn it on with a code from the app
  await page.click("[data-action=two-step]"); await page.click("[data-action=two-step-start]");
  await page.waitForSelector("#two-step-add");
  const add = await page.getAttribute("#two-step-add", "href");
  t("one tap adds it to the phone's code app", add === "otpauth://totp/Daily%20Us:Daily%20Us?secret=DEMODEMODEMODEMO&issuer=Daily%20Us", add);
  t("and the QR code and key are there for another phone", /DEMODEMO/.test(await page.textContent("#overlay details")) && await page.locator("#overlay img.qr").count() === 1);
  await page.fill("#two-step-form [name=code]", "000000"); await page.evaluate(() => document.querySelector("#two-step-form").requestSubmit());
  await page.waitForTimeout(300);
  t("a wrong code doesn't turn it on", !!(await page.$("#two-step-form")));
  await page.fill("#two-step-form [name=code]", "123456"); await page.evaluate(() => document.querySelector("#two-step-form").requestSubmit());
  await page.waitForFunction(() => /Two-step sign-in is on/.test(document.querySelector("#toast")?.textContent || ""));
  t("the right code turns it on", true);

  // signing in again asks for the code before anything loads
  await page.evaluate(async () => { await (await import("/js/app/settings.js")).signOutNow(); });
  await page.waitForSelector("#auth-form");
  await page.fill("#auth-form [name=email]", "sam@example.com"); await page.fill("#auth-form [name=password]", "Three random words 4!");
  await page.evaluate(() => document.querySelector("#auth-form").requestSubmit());
  await page.waitForSelector("#code-form");
  t("signing in asks for the code first", !(await page.$(".tabbar")));
  await page.fill("#code-form [name=code]", "123456"); await page.evaluate(() => document.querySelector("#code-form").requestSubmit());
  await page.waitForSelector(".tabbar");
  t("with it, you're in", true);
});
