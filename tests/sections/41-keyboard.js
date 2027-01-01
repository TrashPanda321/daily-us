// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: keyboard. The app's own keyboard (v348, his ask: "Can we make all 3 and add an option in settings to switch but
// make all the fonts script like the satin", "And the writing should all be in script"): Satin gold, Rose and Glass, picked
// in Settings → Look, typing into the app's boxes instead of the phone's keyboard, with suggestions, autocorrect (and its
// undo), emoji, Enter sending a chat, and 🌐 back to the phone's keyboard. Passwords never use it.
const { section } = require("../lib");

section("keyboard", async ({ ctx, t, base }) => {
  const app = await ctx.browser().newContext({ serviceWorkers: "block", viewport: { width: 400, height: 860 }, hasTouch: true,
    userAgent: "Mozilla/5.0 (Linux; Android 17; SM-S931U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36" });
  // in January last year's story plays by itself and covers every tap: played already, as in check.js
  await app.addInitScript(() => { for (let y = 2024; y < 2100; y++) localStorage.setItem(`daily-us-review-${y}`, "1"); });
  const page = await app.newPage();
  await page.goto(`${base}/?demo`, { timeout: 30000 }); await page.waitForSelector(".tabbar", { timeout: 15000 });
  const tab = async (name) => { await page.click(`.tabbar [data-tab=${name}]`).catch(() => page.evaluate(async (n) => (await import("/js/app/views.js")).go?.(n), name)); await page.waitForTimeout(300); };
  const val = () => page.$eval("#chat-input", (i) => i.value);
  // a tap is a press and a lift: a ⌫ pressed and never lifted keeps deleting (held ⌫ repeats), which ate letters in
  // later steps whenever the page ran slow (flaky under load, v354)
  const key = async (k) => { await page.dispatchEvent(`.ukb [data-k="${k}"]`, "pointerdown"); await page.dispatchEvent(".ukb", "pointerup"); };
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
  // the test browser high, so a fixed nudge can't fit both), then on the per-letter version: "That looks stupid"
  // (letters jumping, capitals in different sizes). So: measured where it's drawn, one writing line, one size
  const measure = () => page.evaluate(() => [...document.querySelectorAll(".ukb .ukb-k:not(.w):not(.sp)")].map((k) => {
    const l = k.querySelector(".ukb-l") || k, cs = getComputedStyle(l), rc = k.getBoundingClientRect(), g = document.createElement("canvas").getContext("2d");
    g.font = `${cs.fontSize} ${cs.fontFamily}`;
    const range = document.createRange(); range.selectNodeContents(l);
    const tr = range.getBoundingClientRect(), m = g.measureText(k.textContent), cap = k.textContent !== k.textContent.toLowerCase();
    const band = g.measureText(cap ? "H" : "x"), sc = l === k ? 1 : new DOMMatrix(cs.transform).a || 1;
    const x = tr.left + sc * (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 - (rc.left + rc.width / 2);
    const base = tr.top + (tr.height + sc * (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent)) / 2;
    const mid = base - sc * (band.actualBoundingBoxAscent - band.actualBoundingBoxDescent) / 2 - (rc.top + rc.height / 2);
    const r = (v) => Math.round(v * 10) / 10;
    return { k: k.textContent, x: r(x), line: r(base - rc.top), mid: r(mid), sc: r(sc * 1000) / 1000,
      over: (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) * sc > rc.width - 4 };
  }));
  const judge = (list) => {
    const lines = list.map((p) => p.line), sizes = new Set(list.map((p) => p.sc));
    return { side: list.filter((p) => Math.abs(p.x) > 1.5).map((p) => `${p.k} ${p.x}`), line: Math.max(...lines) - Math.min(...lines),
      mid: list.filter((p) => Math.abs(p.mid) > 1.5).map((p) => `${p.k} ${p.mid}`), sizes: sizes.size, over: list.filter((p) => p.over).map((p) => p.k) };
  };
  const capsNow = judge(await measure());
  t("capitals: all on one writing line (no letter jumps up or down)", capsNow.line <= 1, JSON.stringify(capsNow));
  t("capitals: the line sits in the middle of the keys (cap height centered, within 1.5px)", capsNow.mid.length === 0, JSON.stringify(capsNow.mid));
  t("capitals: each letter centered side to side in its key (within 1.5px)", capsNow.side.length === 0, JSON.stringify(capsNow.side));
  t("capitals: all one size, and none runs past its key", capsNow.sizes === 1 && capsNow.over.length === 0, JSON.stringify(capsNow));
  await page.addStyleTag({ content: ".ukb-k { padding: 9px 0 0 5px !important; }" });
  await page.evaluate(async () => { document.querySelector("#chat-input").dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForTimeout(100);
  const pushed = judge(await measure());
  t("and still centered when the phone draws the font lower and to one side (like his iPhone)",
    pushed.mid.length === 0 && pushed.side.length === 0 && pushed.line <= 1, JSON.stringify(pushed));
  await page.evaluate(() => document.querySelectorAll("style").forEach((el) => { if (el.textContent.includes("9px 0 0 5px")) el.remove(); }));
  await page.dispatchEvent('.ukb [data-k="a"]', "pointerdown"); await page.waitForTimeout(150);
  const lower = judge(await measure());
  t("lowercase: one writing line in the middle of the keys (x-height centered), tails hang below like handwriting",
    lower.line <= 1 && lower.mid.length === 0 && lower.side.length === 0, JSON.stringify(lower));
  await page.evaluate(() => { const box = document.querySelector("#chat-input"); box.value = ""; box.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForTimeout(150);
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

  // his words: "The app also wasn't letting her add a comment earlier either on a photo" (she has an app keyboard on):
  // the photo viewer was drawn over the keyboard, so it came up hidden behind the photo and the box couldn't be typed in
  await tab("today");
  await page.evaluate(async () => { const { openViewer } = await import("/js/app/viewer.js"), { state } = await import("/js/app/state.js");
    const p = state.photos.filter((x) => x.day < state.photos.map((y) => y.day).sort().pop())[0] || state.photos[0];
    openViewer([{ ...p, kind: "main" }], 0); });
  await page.waitForSelector("#viewer .comment-form input[name=c]", { timeout: 8000 });
  await page.tap("#viewer .comment-form input[name=c]"); await page.waitForTimeout(400);
  const cover = await page.evaluate(() => { const k = document.querySelector('.ukb [data-k="h"]'), box = document.querySelector("#viewer .comment-form input[name=c]");
    if (!k) return { none: true }; const r = k.getBoundingClientRect(), b = box.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const kb = document.querySelector(".ukb").getBoundingClientRect();
    return { onTop: !!top?.closest(".ukb"), boxAbove: b.bottom <= kb.top + 1, boxSeen: document.elementFromPoint(b.left + 10, b.top + b.height / 2) === box }; });
  t("a photo's comment box: the app's keyboard comes up on top of the photo", cover.onTop, JSON.stringify(cover));
  t("a photo's comment box: the box sits above the keyboard, in sight", cover.boxAbove && cover.boxSeen, JSON.stringify(cover));
  await type("so pretty");
  const typed = await page.evaluate(() => ({ v: document.querySelector("#viewer .comment-form input[name=c]")?.value, f: document.activeElement?.outerHTML.slice(0, 120), kb: !document.querySelector(".ukb")?.hidden }));
  t("a photo's comment box: typing on the app's keyboard fills it", typed.v === "So pretty", JSON.stringify(typed));
  await key("enter");
  const posted = await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).reactions.some((r) => r.comment === "So pretty"), null, { timeout: 8000 }).then(() => true, () => false);
  const why = await page.evaluate(() => [...document.querySelectorAll(".toast")].map((x) => x.textContent).join("|") + " " + JSON.stringify(JSON.parse(localStorage.getItem("daily-us-demo")).reactions.slice(-1)));
  t("a photo's comment box: ⏎ posts the comment", posted && await page.inputValue("#viewer .comment-form input") === "", why);
  await page.evaluate(async () => { document.activeElement?.blur(); (await import("/js/app/viewer.js")).closeViewer(); });
  await tab("chat");
  await page.waitForTimeout(300);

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
