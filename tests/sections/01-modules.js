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
  // the release note goes in the Problem log whole (his ask: "Problem log", v360: v358's was cut at "Waiting to sen")
  const rel = JSON.parse(fs.readFileSync(path.join(ROOT, "release.json"), "utf8"));
  const line = await page.evaluate(async (r) => (await import("/js/app/health.js")).releaseLine(r), rel);
  t("release.json: the note fits the Problem log whole", line.includes(rel.changed) && line.length <= 500, `${rel.changed.length} characters; keep "changed" under ${486 - String(rel.version).length}`);
  const shell = [...sw.matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]).filter((f) => !fs.existsSync(path.join(ROOT, f)));
  t("every SHELL file exists", !shell.length, shell.join(", "));
  // every app file and stylesheet is kept on the phone, so the app opens offline
  const listed = new Set([...sw.matchAll(/"\.\/([^"]+)"/g)].map((m) => m[1]));
  const walkDir = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkDir(`${d}/${e.name}`) : [`${d}/${e.name}`]));
  const missing = [...walkDir("js"), ...walkDir("css")].filter((f) => /\.(js|css)$/.test(f) && !listed.has(f));
  t("every app file is in the SHELL", !missing.length, missing.join(", "));
  // every picture, clip and icon the site serves is kept for offline too (SHELL, or LATER in the background; v358: 43 weren't)
  const media = [...walkDir("art"), ...fs.readdirSync(ROOT).filter((f) => /\.(png|webp|jpg|mp4)$/.test(f))].filter((f) => /\.(png|webp|jpg|mp4|m4a)$/.test(f) && !listed.has(f));
  t("every picture and clip is kept for offline (SHELL or LATER)", !media.length, media.join(", "));
  // no line runs past 200 characters
  const long = files.flatMap((f) => fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").map((l, i) => [f, i + 1, l])).filter(([, , l]) => l.length > 200).map(([f, n]) => `${f}:${n}`);
  t("no line over 200 characters", !long.length, long.join(", "));
  // Nothing that runs before the Supabase library may load the data layer: it would pick Demo mode on your real login
  // (v338: the app lock, first on the page, pulled in state.js through errors.js). Order: plain scripts as the page is
  // read, then defer and module scripts in page order.
  const early = [];
  for (const pageFile of ["index.html", "widget.html", "game.html"]) {
    const tags = [...fs.readFileSync(path.join(ROOT, pageFile), "utf8").matchAll(/<script([^>]*)src="([^"]+)"/g)].map(([, a, src]) => ({ src, late: /defer|type="module"/.test(a), mod: /type="module"/.test(a) }));
    const order = [...tags.filter((x) => !x.late), ...tags.filter((x) => x.late)], at = order.findIndex((x) => /vendor\/supabase\.js/.test(x.src));
    const imports = (file, seen = new Set()) => { if (seen.has(file)) return seen; seen.add(file);
      for (const m of fs.readFileSync(path.join(ROOT, file), "utf8").matchAll(/^\s*import\s[^;]*?from\s+"([^"]+)"|^\s*import\s+"([^"]+)"/gm)) imports(path.join(path.dirname(file), m[1] || m[2]), seen);
      return seen; };
    for (const x of order.slice(0, at)) if (x.mod) for (const dep of imports(x.src)) if (/js\/(app\/state|data\/backend)\.js$/.test(dep)) early.push(`${pageFile}: ${x.src} loads ${dep}`);
    if (at < 0) early.push(`${pageFile}: no Supabase library`);
  }
  t("nothing that runs before the Supabase library loads the data layer", !early.length, early.join(", "));
  // a name is never followed by 's ("Guess what Sam picked", not "Guess Sam's answer"): no filled-in value then 's
  const nameS = files.filter((f) => f.startsWith("js/")).flatMap((f) => fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => /\}['’]s\b/.test(l)).map(([f, n]) => `${f}:${n}`);
  t("no name followed by 's", !nameS.length, nameS.join(", "));
  // v360: the checks change the guest data only through the guest backend (put, or api.db then api.save()): written into
  // localStorage by hand, a save the app made just after put back its own copy without it (draw failed on first tries)
  const checksDir = path.join(ROOT, "tests"), checkFiles = ["check.js", "lib.js", ...fs.readdirSync(path.join(checksDir, "sections")).map((f) => `sections/${f}`)];
  const byHand = checkFiles.flatMap((f) => fs.readFileSync(path.join(checksDir, f), "utf8").split("\n").map((l, i) => [f, i + 1, l]))
    // any write or wipe of a daily-us-demo key (setItem, removeItem, localStorage[...] =, or a startsWith loop); a wipe
    // is fine on a line that turns the page's saving off first (api.save = () => {})
    .filter(([, , l]) => /localStorage(\.(setItem|removeItem)\(|\[)[^)\]]*daily-us-demo|daily-us-demo["'`]\)\)\s*localStorage\.removeItem|localStorage\.clear\(/.test(l)
      && !/api\.save = \(\) => \{\}/.test(l)).map(([f, n]) => `tests/${f}:${n}`);
  t("the checks never write or wipe the guest data in localStorage by hand", !byHand.length, byHand.join(", "));
  // every file carries the copyright line
  const unmarked = files.filter((f) => !fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").slice(0, 2).some((l) => l.includes("All rights reserved")));
  t("every file has the copyright line", !unmarked.length, unmarked.join(", "));
  // a failure that's ignored says why on its line; the rest go to the problem log (logFailure)
  const quiet = files.flatMap((f) => fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => /catch\s*(\(\w*\))?\s*\{\s*\}|\.catch\(\(\)\s*=>\s*\{\s*\}\)/.test(l) && !/\/\/|\/\*/.test(l.split(/catch/).pop()))
    .map(([f, n]) => `${f}:${n}`);
  // a failure that carries on with a stand-in value is logged (logged("where", value)), never `.catch(() => null)`
  const hidden = files.flatMap((f) => fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => /\.catch\(\(\w*\) => (null|undefined|false|true|0|""|''|\[\]|\(\{)/.test(l) && !/^\s*(\*|\/\/)/.test(l)).map(([f, n]) => `${f}:${n}`);
  t("no failure carries on unlogged with a stand-in value (use logged)", !hidden.length, hidden.join(", "));
  // what the Android app can do is asked with appHas (one table in native.js), never by comparing its version here and
  // there: the guesses broke picking several (2.5) and the background widget (no version asked), and "2.10" reads as 2.1
  const guessed = files.filter((f) => !f.endsWith("app/native.js"))
    .flatMap((f) => fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => /(parseFloat|parseInt|Number)\(\s*appVersion\(\)|appVersion\(\)\s*(\?\?[^)]*)?\)?\s*[<>]=?|appVer\s*[<>]/.test(l)).map(([f, n]) => `${f}:${n}`);
  t("the app's version is compared only in native.js (elsewhere: appHas)", !guessed.length, guessed.join(", "));
  const ver = await page.evaluate(async () => { const n = await import("/js/app/native.js");
    return ["2.4", "2.6", "2.7", "2.10", "3", "1.7 or older", ""].map((v) => ["liveClock", "timeOnly", "multiPick"].map((k) => +n.versionAtLeast(v, n.APP_FEATURES[k])).join("")); });
  t("versions compare number by number: 2.4, 2.6, 2.7, 2.10, 3, unknown", ver.join() === "100,110,111,111,111,000,000", ver.join());
  t("asking for a feature that doesn't exist is a mistake", await page.evaluate(async () => { try { (await import("/js/app/native.js")).appHas("nope"); return false; } catch { return true; } }));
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
  // Checks that catch slips one at a time, so nothing piles up for a big clean-up later.
  const appFiles = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })
    .flatMap((d) => (d.isDirectory() ? (d.name === "vendor" ? [] : appFiles(`${dir}/${d.name}`)) : d.name.endsWith(".js") ? [`${dir}/${d.name}`] : []));
  const code = Object.fromEntries(appFiles("js").map((f) => [f, fs.readFileSync(path.join(ROOT, f), "utf8")]));
  const everything = Object.values(code).join("\n") + fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
  // 1. nothing exported that nothing uses
  const unused = Object.entries(code).flatMap(([f, s]) => [...s.matchAll(/export (?:async )?(?:function|const|let|class) (\w+)/g)]
    .map((m) => m[1]).filter((n) => (everything.match(new RegExp(`\\b${n}\\b`, "g")) || []).length === (s.match(new RegExp(`\\b${n}\\b`, "g")) || []).length
      && (s.match(new RegExp(`\\b${n}\\b`, "g")) || []).length === 1).map((n) => `${f}: ${n}`));
  t("no unused exports", !unused.length, unused.join(", "));
  // 2. one { named } import line per file it comes from (a whole-file `* as` import beside it is fine)
  const twice = Object.entries(code).flatMap(([f, s]) => { const from = [...s.matchAll(/^import \{[^}]*\} from "([^"]+)";/gm)].map((m) => m[1]);
    return from.filter((x, i) => from.indexOf(x) !== i).map((x) => `${f}: ${x}`); });
  t("each file imports from another only once", !twice.length, twice.join(", "));
  // 3. every emoji the app can show has a painted picture (search words, the iOS share arrow and the © line aside)
  const look = code["js/features/look.js"], sheetsAt = look.indexOf("const EMOJI = ["), sheetsEnd = look.indexOf("// Every emoji with a picture");
  const EM = /[\u{1F1E6}-\u{1F1FF}]{2}|\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*/gu;
  const bare = (e) => e.replace(/\uFE0F/g, "");
  const painted = new Set([...look.slice(sheetsAt, sheetsEnd).matchAll(EM)].map((m) => bare(m[0])));
  // an icon's or badge's plain fallback beside its painted name: icon("star", "⭐"), ic: ["marker", "🖍️"], m("s30", "🏅"…
  const FALLBACK = /\b(?:icon|m)\("[\w-]+", "[^"]+"|\["\w+", "[^"]+"\]/g; // badge ids may have a hyphen (x-peak)
  const LEAVE = new Set(["⬆", "©", "®", "™", "▶", "⏸", "⏭", "⏮", "↕", "⠿"]); // text arrows and marks; buttons pass them to icon() as the plain fallback
  // keyboard.js's emoji are typed into messages as text, not shown as pictures (the app keyboard, v348)
  const plain = Object.entries(code).filter(([f]) => !/search\.js$|look\.js$|keyboard\.js$/.test(f)).flatMap(([f, s]) => s.split("\n").map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => !/^\s*(\/\/|\*)/.test(l)).flatMap(([f, n, l]) => [...l.replace(/\s\/\/ .*$/, "").replace(FALLBACK, "").matchAll(EM)].map((m) => [f, n, m[0]]))
    .filter(([, , e]) => !painted.has(bare(e)) && !LEAVE.has(bare(e))).map(([f, n, e]) => `${f}:${n} ${e}`);
  t("every emoji has a painted picture", !plain.length, plain.slice(0, 20).join(", "));
  const csp = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").match(/connect-src[^;"]*/)?.[0] || "";
  t("CSP allows Supabase + NOAA", /supabase\.co/.test(csp) && /api\.weather\.gov/.test(csp), csp);
});
