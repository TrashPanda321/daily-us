// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Checks: the connection lock. The app reaches only the approved places; adding any other fails here.
const fs = require("fs"), path = require("path");
const { section, ROOT } = require("../lib");

const DB = "mmpvzpnvqdztxpmqedpy.supabase.co";
// Every place the app's pages may connect to, and nothing else.
const CONNECT = ["'self'", `https://${DB}`, `wss://${DB}`, "https://api.weather.gov"];
// Addresses that appear in the code but are never connected to (links opened outside the app, or names in comments).
const NOT_CONNECTIONS = {
  "js/features/places.js": ["https://maps.google.com"],          // "open in Maps" link, opens in the phone's browser
  "js/data/demo-backend.js": ["http://www.w3.org"],             // the SVG name in demo pictures
  "js/vendor/supabase.js": ["https://github.com", "https://developer.mozilla.org", "http://localhost"], // comments in the library
};

const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const csp = (f) => Object.fromEntries((read(f).match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [, ""])[1]
  .split(";").map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([k, ...v]) => [k, v]));
const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);

section("connections", async ({ t }) => {
  for (const f of ["index.html", "widget.html", "game.html"]) {
    const p = csp(f);
    t(`${f}: connects only to the approved places`, JSON.stringify(p["connect-src"]) === JSON.stringify(CONNECT), p["connect-src"]);
    t(`${f}: scripts only from the app itself`, JSON.stringify(p["script-src"]) === `["'self'"]` && JSON.stringify(p["default-src"]) === `["'self'"]`);
    t(`${f}: pictures and sound only from the app or made on the phone`,
      JSON.stringify(p["img-src"]) === `["'self'","blob:","data:"]` && JSON.stringify(p["media-src"]) === `["'self'","blob:"]`);
    const other = Object.values(p).flat().filter((v) => /^(https?|wss?):/.test(v) && !CONNECT.includes(v));
    t(`${f}: no other address anywhere in its rules`, !other.length, other);
  }
  // every address written in the code is either an approved place or listed above as never connected to
  const files = [...walk("js"), "sw.js", "index.html", "widget.html", "game.html"].filter((f) => /\.(js|html)$/.test(f));
  const strays = [];
  for (const f of files) for (const [u] of read(f).matchAll(/(?:https?|wss?):\/\/[a-zA-Z0-9.-]+/g)) {
    const ok = CONNECT.includes(u) || (NOT_CONNECTIONS[f.split(path.sep).join("/")] || []).includes(u);
    if (!ok) strays.push(`${f}: ${u}`);
  }
  t("no address in the code that isn't approved", !strays.length, strays.join(", "));
  // Firebase's settings stay in the private repo: no Google key or config file in this public one
  const tracked = require("child_process").execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  const leaks = tracked.filter((f) => /google-services\.json$|firebase\.properties$|\.jks$|\.pem$|keys\.properties$/.test(f)
    || (fs.existsSync(path.join(ROOT, f)) && /\.(js|java|xml|gradle|json|properties|html)$/.test(f) && /AIza[0-9A-Za-z_-]{35}|BEGIN (EC |RSA )?PRIVATE KEY/.test(read(f))));
  t("no Firebase settings, keys or passwords in the public code", !leaks.length, leaks.join(", "));
  // the Android app's own lock lets through exactly the same places
  const site = read("android/app/src/main/java/app/dailyus/android/Site.java");
  t("the Android app's lock matches", site.includes(`SUPABASE = "${DB}"`) && site.includes('WEATHER = "api.weather.gov"')
    && /return SUPABASE\.equals\(h\) \|\| WEATHER\.equals\(h\);/.test(site) && (site.match(/\.equals\(h\)/g) || []).length === 3);
});
