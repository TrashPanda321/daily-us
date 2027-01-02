#!/usr/bin/env node
// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Daily Us checks: the whole app in guest (demo) mode, one section per part, run side by side.
//   node tests/check.js                 every section
//   node tests/check.js notes chat      just those sections
//   --android  as a Pixel (default iPhone)   --live  real NOAA instead of the saved answers
//   HER=1      her setup: red satin, Christmas theme, dark mode   TODAY=2027-01-02  as on that day
//   --shots    a picture per section (saved outside the repo)   --lint  eslint too   --list  section names
// It serves the repo itself, so no other server is needed. Exit code 1 if anything fails.
const fs = require("fs"), path = require("path"), os = require("os");
const { chromium } = require("playwright");
const { ROOT, flag, only, DEVICE, SHOTS, TEST_SPOT, VERSION, serve, noaa, sections } = require("./lib");

// Each file in tests/sections adds its checks, in file-name order.
for (const f of fs.readdirSync(path.join(__dirname, "sections")).filter((f) => f.endsWith(".js")).sort()) require(`./sections/${f}`);

/** TODAY: a day (run at noon) or a day and time, e.g. the minutes before New Year's to see the year turn mid-run. */
// With no TODAY, a run started in the last 20 minutes before midnight runs as at noon that day instead: a day that turns
// halfway through a section broke checks that made "today" things first (v360 audit: a load test crossed midnight, and
// a ship started around 7 PM Eastern would too). The year turning mid-run is checked on purpose by the TODAY run.
const nearMidnight = (d) => d.getHours() === 23 && d.getMinutes() >= 40;
const noonToday = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d; };
const AT = process.env.TODAY ? new Date(process.env.TODAY.includes("T") ? process.env.TODAY : `${process.env.TODAY}T12:00:00`)
  : nearMidnight(new Date()) ? noonToday() : null;

// ---------- running ----------
async function testImage(browser) {
  const p = await browser.newPage();
  const data = await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 900; c.height = 1200; const g = c.getContext("2d"); const gr = g.createLinearGradient(0, 0, 900, 1200); gr.addColorStop(0, "#ffb3c6"); gr.addColorStop(1, "#7b2cbf"); g.fillStyle = gr; g.fillRect(0, 0, 900, 1200); g.font = "300px serif"; g.fillText("💗", 280, 700); return c.toDataURL("image/jpeg", 0.85).split(",")[1]; });
  await p.close();
  return { name: "test.jpg", mimeType: "image/jpeg", buffer: Buffer.from(data, "base64") };
}

async function run(browser, base, img, name) {
  const { fn, opts } = sections[name];
  const ctx = await browser.newContext({ ...DEVICE, deviceScaleFactor: 1, serviceWorkers: opts.sw ? "allow" : "block", geolocation: TEST_SPOT });
  await ctx.grantPermissions(["geolocation", ...(opts.media ? ["microphone"] : [])], { origin: base });
  if (!flag("live") && !opts.live) await noaa(ctx);
  // Page code turned into text by mistake (it would show as <span…> on screen) is collected here: see js/features/html.js.
  await ctx.addInitScript(() => { globalThis.__htmlSlips = []; });
  // In January the app plays last year's review by itself on first opening; every section is a fresh phone, so mark it seen
  // (the review itself is checked from its Memories card).
  await ctx.addInitScript(() => { try { for (let y = 2024; y < 2100; y++) if (!localStorage.getItem(`daily-us-review-${y}`)) localStorage.setItem(`daily-us-review-${y}`, "1"); } catch {} }); // eslint-disable-line no-empty -- private mode: nothing to mark
  if (process.env.HER) await ctx.addInitScript(() => { try { // HER=1: her setup (red satin everywhere, Christmas, dark), unless a section sets its own
    if (!localStorage.getItem("daily-us-look")) localStorage.setItem("daily-us-look", JSON.stringify(Object.fromEntries(["bg", "chat", "notes", "empty", "icons", "reacts", "badges"].map((k) => [k, "satin"]))));
    if (!localStorage.getItem("daily-us-theme")) localStorage.setItem("daily-us-theme", "christmas");
    if (!localStorage.getItem("daily-us-mode")) localStorage.setItem("daily-us-mode", "dark"); } catch {} });
  if (process.env.ICONS) await ctx.addInitScript((s) => { try { if (!localStorage.getItem("daily-us-look")) localStorage.setItem("daily-us-look", JSON.stringify({ icons: s })); } catch {} }, process.env.ICONS); // ICONS=satin: run with painted icons
  if (AT && !opts.clock) await ctx.clock.setSystemTime(AT); // TODAY=2027-01-02 (noon) or TODAY=2027-12-31T23:58:30: run as on that day and time
  browser.__at = opts.clock ? null : AT; // the browsers a section opens itself get the same day and time (below)
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  // HISTORY=1: every history step the page takes is printed (to find a Back that goes one step too far)
  if (process.env.HISTORY) {
    await ctx.addInitScript(() => { const H = history, log = (w) => console.log(`[history] ${performance.now() | 0} ${w} len=${H.length} state=${JSON.stringify(H.state)}`);
      const push = H.pushState.bind(H), back = H.back.bind(H);
      H.pushState = (...a) => { push(...a); log("push"); }; H.back = () => { log("back"); back(); };
      addEventListener("popstate", () => log("popstate")); addEventListener("pagehide", () => log("pagehide")); log("load"); });
    page.on("console", (m) => { if (m.text().startsWith("[history]")) console.log(`    ${m.text()}`); });
  }
  // THROTTLE=6: the page runs 6 times slower, like a busy machine or an old phone (to find why a check fails only sometimes)
  if (process.env.THROTTLE) await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.THROTTLE) });
  const errors = [], checks = [];
  const noise = opts.sw ? null : /reading 'update'/; // Playwright's blocked service worker has no update(); phones do
  const watch = (p) => { p.on("pageerror", (e) => errors.push(`${e.message} @ ${(e.stack || "").split("\n").find((l) => /\.js/.test(l))?.trim().replace(base, "") || "?"}`)); p.on("console", (m) => m.type() === "error" && errors.push(/Failed to load resource/.test(m.text()) ? `${m.text()} @ ${String(m.location()?.url || "?").replace(base, "")}` : m.text()));
    if (noise) p.removeAllListeners("pageerror"), p.on("pageerror", (e) => !noise.test(e.message) && errors.push(`${e.message} @ ${(e.stack || "").split("\n").find((l) => /\.js/.test(l))?.trim().replace(base, "") || "?"}`)); p.on("dialog", (d) => d.accept()); };
  if (process.env.WRITE_LOG) await noteCalls(ctx); // for the private database write check
  watch(page); ctx.on("page", watch);
  const t = (label, pass, got = "") => checks.push({ label, pass: !!pass, got });
  // A reload or goto just as a sheet closes can be cut off by the back button's history step (js/app/back.js): each one
  // waits a moment for that step, and one that's cut off anyway is tried again.
  for (const name of ["reload", "goto"]) {
    const nav = page[name].bind(page);
    page[name] = async (...a) => {
      await page.waitForTimeout(250);
      try { return await nav(...a); } catch (e) { if (!/ERR_ABORTED|frame was detached|Timeout/.test(e.message)) throw e; return nav(...a); }
    };
  }
  // each section has its own fresh phone; opening it gets 30 s (not the usual 8): the start is when the machine is busiest
  const go = async () => { await page.goto(`${base}/?demo`, { timeout: 30000 }); await page.waitForSelector(".tabbar", { timeout: 15000 }); };
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem("daily-us-demo")));
  // changes the guest data through the guest backend, so a save the app makes next keeps it (written into localStorage by
  // hand, a save just after put back the app's own copy without it: the draw check's first-try failures, v360)
  const put = (change) => page.evaluate(`(async () => { const { api } = await import("/js/app/state.js"); (${change})(api.db); api.save(); })()`);
  const t0 = Date.now(); let crash = null;
  const expected = []; // errors a section causes on purpose (expectErrors(/…/))
  const expectErrors = (re) => expected.push(re);
  try { await fn({ ctx, page, t, go, db, put, img, base, expectErrors }); }
  catch (e) { crash = (process.env.FULL ? e.message : e.message.split("\n")[0]) + (page.isClosed() ? "" : ` (page: ${page.url().replace(base, "") || "?"})`); }
  if ((flag("shots") || crash) && !page.isClosed()) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }).catch(() => {}); }
  const slips = [];
  for (const p of ctx.pages()) slips.push(...(await p.evaluate(() => globalThis.__htmlSlips || []).catch(() => [])));
  if (slips.length) checks.push({ label: "page code shown as page code, not as text", pass: false, got: [...new Set(slips)].slice(0, 3).join(" | ") });
  await ctx.close();
  const unexpected = errors.filter((e) => !expected.some((re) => re.test(e)));
  if (unexpected.length) checks.push({ label: "no page errors", pass: false, got: [...new Set(unexpected)].slice(0, 3).join(" | ") });
  return { name, checks, crash, ms: Date.now() - t0 };
}

// WRITE_LOG=<file>: every call the app makes on its data layer, with what it sent, goes into the file (one JSON
// line each), so the private database write check can play the same calls through the real Supabase code.
async function noteCalls(ctx) {
  await ctx.exposeBinding("__noteCall", (_, m, a) => fs.appendFileSync(process.env.WRITE_LOG, JSON.stringify([m, a]) + "\n"));
  const wrap = () => import("/js/app/state.js").then(({ api }) => {
    if (api.__noted) return;
    api.__noted = true;
    const plain = (a) => { try { return JSON.parse(JSON.stringify(a, (k, v) => (v instanceof Blob ? { __blob: v.type, name: v.name } : v))); } catch { return null; } }; // not plain data: noted as null
    const names = new Set();
    for (let o = Object.getPrototypeOf(api); o && o !== Object.prototype; o = Object.getPrototypeOf(o)) Object.getOwnPropertyNames(o).forEach((n) => n !== "constructor" && names.add(n));
    for (const n of names) { const f = api[n]; if (typeof f === "function") api[n] = function (...a) { window.__noteCall(n, plain(a)); return f.apply(this, a); }; }
  });
  const each = (p) => p.on("load", () => p.evaluate(wrap).catch(() => {})); // a page that isn't the app (or closed): nothing to note
  ctx.pages().forEach(each); ctx.on("page", each);
}

function lint() {
  const { execSync } = require("child_process");
  const dir = path.join(os.homedir(), ".cache", "daily-us-lint");
  if (!fs.existsSync(path.join(dir, "node_modules", "eslint"))) {
    fs.mkdirSync(dir, { recursive: true });
    execSync("npm init -y >/dev/null && npm i -s eslint@9 globals >/dev/null", { cwd: dir, stdio: "inherit" });
  }
  fs.writeFileSync(path.join(dir, "eslint.config.mjs"), `import globals from "globals";
export default [{ files: ["**/*.js"], languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.browser } },
  rules: { "no-undef": "error", "no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }], "no-redeclare": "error", "no-dupe-keys": "error", "no-import-assign": "error",
    "no-shadow": "error", "no-use-before-define": ["error", { functions: false, classes: false, variables: false }], "no-duplicate-imports": "error" } }];`);
  fs.rmSync(path.join(dir, "src"), { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, "js"), path.join(dir, "src"), { recursive: true, filter: (f) => !f.includes(`${path.sep}vendor`) }); // eslint only lints under its own folder
  try { execSync("npx eslint src --max-warnings 0", { cwd: dir, stdio: "pipe" }); return { name: "lint", checks: [{ label: "eslint", pass: true }], ms: 0 }; }
  catch (e) { return { name: "lint", checks: [{ label: "eslint", pass: false, got: String(e.stdout).trim().split("\n").filter((l) => /error|warning/.test(l)).slice(0, 5).join(" | ") }], ms: 0 }; }
}

(async () => {
  if (flag("list")) return console.log(Object.keys(sections).join(" "));
  const names = (only.length ? only : Object.keys(sections)).filter((n) => sections[n] && (!sections[n].opts.live || flag("live") || only.includes(n)));
  const unknown = only.filter((n) => !sections[n]); if (unknown.length) console.log(`unknown: ${unknown.join(", ")} (try --list)`);
  const server = await serve(); const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  // A section that opens its own browser (her Android app, the keyboard…) gets what every section gets: the day and time
  // from TODAY, and last year's story already played (in January it plays by itself and covers every tap; v356 audit)
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (o) => {
    const c = await newContext(o);
    await c.addInitScript(() => { try { for (let y = 2024; y < 2100; y++) if (!localStorage.getItem(`daily-us-review-${y}`)) localStorage.setItem(`daily-us-review-${y}`, "1"); } catch { /* storage off: nothing to mark */ } });
    if (browser.__at) await c.clock.setSystemTime(browser.__at);
    return c;
  };
  const img = await testImage(browser);
  console.log(`Daily Us checks · v${VERSION} · ${flag("android") ? "Pixel 7" : "iPhone 14"} · ${flag("live") ? "live NOAA" : "saved NOAA"}`);
  const T = Date.now(), results = [], queue = [...names];
  const pad = Math.max(...names.map((n) => n.length), 4);
  const print = (r) => {
    const passed = r.checks.filter((c) => c.pass).length, ok = !r.crash && passed === r.checks.length;
    console.log(`${ok ? "✓" : "✗"} ${r.name.padEnd(pad)} ${String(passed).padStart(2)}/${r.checks.length + (r.crash ? 1 : 0)}  ${(r.ms / 1000).toFixed(1)}s`);
    for (const c of r.checks.filter((c) => !c.pass)) console.log(`    ✗ ${c.label}${c.got ? ` — ${c.got}` : ""}`);
    if (r.crash) console.log(`    ✗ stopped after "${r.checks.at(-1)?.label || "start"}": ${r.crash} (picture: ${path.join(SHOTS, r.name + ".png")})`);
    results.push({ ok });
  };
  await Promise.all(Array.from({ length: Math.min(6, os.cpus().length * 2) }, async () => { while (queue.length) print(await run(browser, base, img, queue.shift())); }));
  if (flag("lint")) print(lint());
  await browser.close(); server.close();
  const bad = results.filter((r) => !r.ok).length;
  console.log(`${bad ? `✗ ${bad} of ${results.length} sections failed` : `✓ all ${results.length} sections pass`} · ${((Date.now() - T) / 1000).toFixed(1)}s${flag("shots") ? ` · pictures in ${SHOTS}` : ""}`);
  process.exit(bad ? 1 : 0);
})();

