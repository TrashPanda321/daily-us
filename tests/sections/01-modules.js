// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: modules
const { section, ROOT, VERSION } = require("../lib");
const fs = require("fs");
const path = require("path");

// Every module loads and links (catches syntax errors and broken imports in files no screen opened yet).
section("modules", async ({ page, t, go }) => {
  await go();
  const files = [];
  (function walk(d) { for (const f of fs.readdirSync(path.join(ROOT, d))) { const p = `${d}/${f}`; if (f === "vendor") continue; fs.statSync(path.join(ROOT, p)).isDirectory() ? walk(p) : f.endsWith(".js") && files.push(p); } })("js");
  const bad = await page.evaluate(async (fs_) => { const out = []; for (const f of fs_) await import(`/${f}`).catch((e) => out.push(`${f}: ${e.message}`)); return out; }, files);
  t(`${files.length} modules load`, !bad.length, bad.join("; "));
  const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  t("sw.js VERSION matches APP_VERSION", sw.includes(`daily-us-v${VERSION}"`), `APP_VERSION ${VERSION}`);
  const shell = [...sw.matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]).filter((f) => !fs.existsSync(path.join(ROOT, f)));
  t("every SHELL file exists", !shell.length, shell.join(", "));
  // every app file and stylesheet is kept on the phone, so the app opens offline
  const listed = new Set([...sw.matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]));
  const walkDir = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkDir(`${d}/${e.name}`) : [`${d}/${e.name}`]));
  const missing = [...walkDir("js"), ...walkDir("css")].filter((f) => /\.(js|css)$/.test(f) && !listed.has(f));
  t("every app file is in the SHELL", !missing.length, missing.join(", "));
  // no line runs past 200 characters
  const long = files.flatMap((f) => fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").map((l, i) => [f, i + 1, l])).filter(([, , l]) => l.length > 200).map(([f, n]) => `${f}:${n}`);
  t("no line over 200 characters", !long.length, long.join(", "));
  // every file carries the copyright line
  const unmarked = files.filter((f) => !fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").slice(0, 2).some((l) => l.includes("All rights reserved")));
  t("every file has the copyright line", !unmarked.length, unmarked.join(", "));
  // a failure that's ignored says why on its line; the rest go to the problem log (logFailure)
  const quiet = files.flatMap((f) => fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => /catch\s*(\(\w*\))?\s*\{\s*\}|\.catch\(\(\)\s*=>\s*\{\s*\}\)/.test(l) && !/\/\/|\/\*/.test(l.split(/catch/).pop()))
    .map(([f, n]) => `${f}:${n}`);
  // state (account data and screen fields) changes only through app/store.js
  const store = fs.readFileSync(path.join(ROOT, "js/app/store.js"), "utf8");
  const SHARED = store.match(/SHARED = \[([^\]]+)\]/)[1].match(/\w+/g), SCREEN = store.match(/SCREEN = \[([^\]]+)\]/)[1].match(/\w+/g);
  const direct = /state\.\w+(\??\.\w+|\[[^\]]*\])*\s*(=(?![=>])|\+=|-=|\+\+|--|\|\|=|\?\?=|&&=)|state\.\w+(\.\w+)*\.(push|unshift|splice|pop|shift|sort|reverse)\(|delete state\.|Object\.assign\(state\b/;
  const writes = files.filter((f) => !/app\/(store|state)\.js$/.test(f))
    .flatMap((f) => fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => direct.test(l)).map(([f, n]) => `${f}:${n}`);
  t(`state (${SHARED.length} kinds of data, ${SCREEN.length} screen fields) changes only through store.js`, SHARED.length > 10 && SCREEN.length > 10 && !writes.length, writes.join(", "));
  // every field of state is one or the other
  const fields = Object.keys(await page.evaluate(async () => (await import("/js/app/state.js")).state));
  const loose = fields.filter((k) => !SHARED.includes(k) && !SCREEN.includes(k));
  t("every field of state is account data or a screen field", !loose.length, loose.join(", "));
  t("every ignored failure says why", !quiet.length, quiet.join(", "));
  // Screens are kept up to date by patch.js, which only knows the parts it drew. Anything that rewrites
  // part of a screen in place goes through setHTML / replaceHTML, or a background redraw can add a second
  // copy beside it. Only things outside the screens (new pop-ups, the toast, the viewer) may set HTML directly.
  const OWN = /^\s*(?:if \([^)]*\)\s*\{?\s*)?(?:root|el|box|side|\$toast|\$viewer|\$overlay|document\.documentElement)\.innerHTML = |\$viewer\.innerHTML = |side\.innerHTML = /;
  const rewrites = fs.readdirSync(path.join(ROOT, "js/app")).filter((f) => f.endsWith(".js") && f !== "patch.js")
    .flatMap((f) => fs.readFileSync(path.join(ROOT, "js/app", f), "utf8").split("\n").map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => /\.(?:inner|outer)HTML = /.test(l) && !OWN.test(l)).map(([f, n]) => `${f}:${n}`);
  t("screens are changed only through patch.js", !rewrites.length, rewrites.join(", "));
  const csp = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").match(/connect-src[^;"]*/)?.[0] || "";
  t("CSP allows Supabase + NOAA", /supabase\.co/.test(csp) && /api\.weather\.gov/.test(csp), csp);
});
