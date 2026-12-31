// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: keyboard. The app's own keyboard (v348, his ask: "Can we make all 3 and add an option in settings to switch but
// make all the fonts script like the satin", "And the writing should all be in script"): Satin gold, Rose and Glass, picked
// in Settings → Look, typing into the app's boxes instead of the phone's keyboard, with suggestions, autocorrect (and its
// undo), emoji, Enter sending a chat, and 🌐 back to the phone's keyboard. Passwords never use it.
const { section } = require("../lib");

section("keyboard", async ({ ctx, t, base }) => {
  const app = await ctx.browser().newContext({ serviceWorkers: "block", viewport: { width: 400, height: 860 }, hasTouch: true,
    userAgent: "Mozilla/5.0 (Linux; Android 17; SM-S931U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36" });
  const page = await app.newPage();
  await page.goto(`${base}/?demo`, { timeout: 30000 }); await page.waitForSelector(".tabbar", { timeout: 15000 });
  const tab = async (name) => { await page.click(`.tabbar [data-tab=${name}]`).catch(() => page.evaluate(async (n) => (await import("/js/app/views.js")).go?.(n), name)); await page.waitForTimeout(300); };
  const val = () => page.$eval("#chat-input", (i) => i.value);
  const key = async (k) => { await page.dispatchEvent(`.ukb [data-k="${k}"]`, "pointerdown"); };
  const type = async (s) => { for (const c of s) await key(c === " " ? " " : c.toLowerCase()); };
  const shown = () => page.evaluate(() => { const p = document.querySelector(".ukb"); return !!p && !p.hidden; });

  // Settings → Look: the four choices, the phone's keyboard to start with
  await tab("settings");
  await page.click("[data-fold$='Look']").catch(() => {});
  const picks = await page.$$eval("[data-action=kb-style]", (b) => b.map((x) => `${x.dataset.v}${x.classList.contains("on") ? "*" : ""}`));
  t("Settings → Look → Keyboard: Phone keyboard, Satin gold, Rose, Glass (the phone's to start)", picks.join() === "phone*,satin,rose,glass", picks.join());
  await tab("chat");
  await page.tap("#chat-input"); await page.waitForTimeout(200);
  t("with the phone's keyboard picked, the app's doesn't come up", !(await shown()));
  await page.evaluate(() => document.activeElement?.blur());

  // Satin gold: comes up instead of the phone's, all in script
  await tab("settings");
  if (!(await page.isVisible("[data-fold$='Keyboard']"))) await page.click("[data-fold$='Look']");
  if (!(await page.isVisible("[data-action=kb-style][data-v=satin]"))) await page.click("[data-fold$='Keyboard']");
  await page.click("[data-action=kb-style][data-v=satin]");
  t("tapping Satin gold picks it", await page.$eval("[data-action=kb-style][data-v=satin]", (b) => b.classList.contains("on")));
  // his ask: "there should be a preview button in settings"
  await page.click("[data-action=kb-preview]"); await page.waitForTimeout(400);
  t("Preview opens a box to try it, with the keyboard up", !!(await page.$("#overlay .kb-try")) && await shown()
    && await page.evaluate(() => document.activeElement?.classList.contains("kb-try")));
  await page.click("#overlay .sheet-head [data-action=close-overlay]"); await page.waitForTimeout(300);
  // his photos: script capitals spilled out of their keys
  await page.tap("[data-fold$='Keyboard']").catch(() => {});
  await tab("chat");
  await page.tap("#chat-input"); await page.waitForTimeout(300);
  const fit = await page.$$eval(".ukb .ukb-k:not(.w):not(.sp)", (ks) => ks.filter((k) => k.scrollWidth > k.clientWidth + 1 || k.scrollHeight > k.clientHeight + 1).map((k) => k.dataset.k));
  // his photos: "They're still not centered right" / "There still not centered right" (his iPhone put the capitals low,
  // the test browser high, so a fixed nudge can't fit both). Each letter is measured where it is drawn; checked per key,
  // here and with the letters pushed off on purpose the way his phone does
  const offsets = () => page.evaluate(() => [...document.querySelectorAll(".ukb .ukb-k:not(.w):not(.sp)")].map((k) => {
    const cs = getComputedStyle(k), rc = k.getBoundingClientRect(), g = document.createElement("canvas").getContext("2d");
    g.font = `${cs.fontSize} ${cs.fontFamily}`;
    const range = document.createRange(); range.selectNodeContents(k.querySelector(".ukb-l") || k);
    const tr = range.getBoundingClientRect(), m = g.measureText(k.textContent);
    const l = k.querySelector(".ukb-l"), sc = l ? new DOMMatrix(getComputedStyle(l).transform).a || 1 : 1; // a wide letter is drawn smaller
    const x = tr.left + sc * (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 - (rc.left + rc.width / 2);
    const base = tr.top + (tr.height + sc * (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent)) / 2;
    const y = base + sc * (m.actualBoundingBoxDescent - m.actualBoundingBoxAscent) / 2 - (rc.top + rc.height / 2);
    return [k.textContent, Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  }));
  t("no capital runs past the edge of its key", await page.evaluate(() => [...document.querySelectorAll(".ukb .ukb-k:not(.w):not(.sp) .ukb-l")].every((l) => {
    const k = l.parentElement.getBoundingClientRect(), g = document.createElement("canvas").getContext("2d"), cs = getComputedStyle(l);
    g.font = `${cs.fontSize} ${cs.fontFamily}`; const m = g.measureText(l.textContent), sc = new DOMMatrix(cs.transform).a || 1;
    return (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) * sc <= k.width - 4; })));
  const off = (list) => list.filter(([, x, y]) => Math.abs(x) > 1.5 || Math.abs(y) > 1.5);
  const caps = await offsets();
  t("capitals: every one sits in the middle of its key (within 1.5px)", caps.length >= 26 && off(caps).length === 0, JSON.stringify(off(caps)));
  await page.addStyleTag({ content: ".ukb-k { padding: 9px 0 0 5px !important; }" });
  await page.evaluate(async () => { document.querySelector("#chat-input").dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForTimeout(100);
  const pushed = await offsets();
  t("and still in the middle when the phone draws the font lower and to one side", pushed.length >= 26 && off(pushed).length === 0, JSON.stringify(off(pushed)));
  await page.evaluate(() => document.querySelectorAll("style").forEach((el) => { if (el.textContent.includes("9px 0 0 5px")) el.remove(); }));
  await page.evaluate(async () => { document.querySelector("#chat-input").dispatchEvent(new Event("input", { bubbles: true })); });
  // his video: "You got two different font styles one's bold one's not make them all bold like the lower case"
  t("capitals are drawn as bold as the lowercase (a thicker line, since the script font has one weight)", await page.evaluate(() => {
    const k = document.querySelector(".ukb.up [data-k=q]"); return !!k && parseFloat(getComputedStyle(k).webkitTextStrokeWidth) >= 0.8; }));
  t("capitals (a new message starts with one) fit inside their keys", await page.evaluate(() => document.querySelector(".ukb").classList.contains("up")) && fit.length === 0, fit.join());
  const look = await page.evaluate(() => ({ cls: document.querySelector(".ukb")?.className, mode: document.querySelector("#chat-input").getAttribute("inputmode"),
    keyFont: getComputedStyle(document.querySelector(".ukb [data-k=q]")).fontFamily, boxFont: getComputedStyle(document.querySelector("#chat-input")).fontFamily }));
  t("Satin gold comes up in the chat box, and the phone's keyboard is kept away (inputmode none)", (await shown()) && /ukb-satin/.test(look.cls) && look.mode === "none", JSON.stringify(look));
  t("shift, delete, enter and the globe are the app's painted icons (his ask: \"We need to make some\")", await page.evaluate(async () => {
    const { setLook } = await import("/js/features/look.js"); setLook("icons", "satin");
    (await import("/js/app/keyboard.js")).applyKbStyle();
    document.querySelector("#chat-input").dispatchEvent(new Event("input", { bubbles: true }));
    return ["shift", "del", "enter", "phone"].every((k) => document.querySelector(`.ukb [data-k=${k}] .ic.ic6`))
      && (!(window.SpeechRecognition || window.webkitSpeechRecognition) || !!document.querySelector(".ukb [data-k=mic] .ic")); }));
  t("the keys and what she types are in script", /Great Vibes/.test(look.keyFont) && /Great Vibes/.test(look.boxFont), JSON.stringify(look));

  // typing: a capital to start, delete, the next word in lower case
  await type("hi");
  t("typing: the first letter is a capital by itself", await val() === "Hi", await val());
  await key("del");
  t("⌫ deletes", await val() === "H", await val());
  await key("i"); await key(" ");
  // autocorrect, and its undo
  await type("teh"); await key(" ");
  t("autocorrect: \"teh\" becomes \"the\"", await val() === "Hi the ", await val());
  const undo = await page.$eval(".ukb .ukb-s.undo", (b) => b.textContent).catch(() => "");
  t("and the bar offers what she typed back", /teh/.test(undo), undo);
  await page.dispatchEvent(".ukb .ukb-s.undo", "pointerdown");
  t("tapping it puts \"teh\" back", (await val()).startsWith("Hi teh"), await val());
  await page.$eval("#chat-input", (i) => { i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); });
  await type("dont"); await key(" ");
  t("\"dont\" becomes \"Don't\"", await val() === "Don't ", await val());
  // suggestions
  await type("tom");
  await page.waitForTimeout(100);
  const sug = await page.$$eval(".ukb .ukb-s", (b) => b.map((x) => x.textContent.trim()));
  t("suggestions for \"tom\" include tomorrow", sug.includes("tomorrow"), sug.join());
  await page.dispatchEvent(".ukb .ukb-s[data-s=tomorrow]", "pointerdown");
  t("tapping one finishes the word", await val() === "Don't tomorrow ", await val());
  // emoji
  await key("emoji");
  await page.dispatchEvent(".ukb [data-k='emoji:😘']", "pointerdown");
  t("emoji go in", (await val()).endsWith("😘"), await val());
  await key("abc");
  // Enter sends the chat
  await key("enter"); await page.waitForTimeout(600);
  const sent = await page.$$eval(".chat-list .bubble.mine .bubble-text", (b) => b.map((x) => x.textContent));
  t("⏎ sends the message", sent.some((s) => s.includes("Don't tomorrow")) && await val() === "", JSON.stringify(sent.slice(-2)));
  // 🌐: the phone's keyboard for this box
  await page.tap("#chat-input"); await page.waitForTimeout(200);
  await key("phone"); await page.waitForTimeout(200);
  const ph = await page.evaluate(() => ({ mode: document.querySelector("#chat-input").getAttribute("inputmode"), focused: document.activeElement?.id }));
  t("🌐 hands this box to the phone's keyboard", !(await shown()) && ph.mode === null && ph.focused === "chat-input", JSON.stringify(ph));
  await page.evaluate(() => document.activeElement?.blur());

  // never for passwords, email or numbers
  t("passwords, email and numbers always use the phone's keyboard", await page.evaluate(async () => {
    const { ownField } = await import("/js/app/keyboard.js");
    const mk = (type) => { const i = document.createElement("input"); i.type = type; return i; };
    return !ownField(mk("password")) && !ownField(mk("email")) && !ownField(mk("number")) && ownField(mk("text")) && ownField(document.createElement("textarea"));
  }));

  // the other looks, and back to the phone's
  for (const [v, cls] of [["rose", "ukb-rose"], ["glass", "ukb-glass"]]) {
    await page.evaluate(async (s) => (await import("/js/app/keyboard.js")).setKbStyle(s), v);
    await page.tap("#chat-input"); await page.waitForTimeout(200);
    t(`${v === "rose" ? "Rose" : "Glass"} looks like itself`, new RegExp(cls).test(await page.$eval(".ukb", (p) => p.className)));
    await page.evaluate(() => document.activeElement?.blur()); await page.waitForTimeout(200);
  }
  await page.evaluate(async () => (await import("/js/app/keyboard.js")).setKbStyle("phone"));
  await page.tap("#chat-input"); await page.waitForTimeout(200);
  t("back to Phone keyboard: the app's stays away and the boxes are plain again", !(await shown())
    && await page.evaluate(() => !document.documentElement.dataset.kb && document.querySelector("#chat-input").getAttribute("inputmode") !== "none"));
  await app.close();
});
