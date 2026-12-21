// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// What the check runner and every section share: options, the device, serving the repo, saved NOAA answers.
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const { devices } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const flag = (f) => args.includes(`--${f}`);
const only = args.filter((a) => !a.startsWith("--"));
const DEVICE = flag("android") ? devices["Pixel 7"] : devices["iPhone 14"];
const SHOTS = path.join(os.tmpdir(), "daily-us-shots");
const TEST_SPOT = { latitude: 30.4383, longitude: -84.2807 }; // any US spot (a state capital)
const VERSION = fs.readFileSync(path.join(ROOT, "js/app/state.js"), "utf8").match(/APP_VERSION\s*=\s*"?(\d+)/)[1];

// ---------- serving the app ----------
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".m4a": "audio/mp4" };
function serve() {
  return new Promise((ok) => {
    const s = http.createServer((q, r) => {
      let p = decodeURIComponent(new URL(q.url, "http://x").pathname);
      if (p.endsWith("/")) p += "index.html";
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
      fs.createReadStream(f).pipe(r);
    });
    s.listen(0, "127.0.0.1", () => ok(s));
  });
}

// ---------- NOAA's answers, saved (so runs are quick and the same every time) ----------
function noaa(ctx) {
  return ctx.route("https://api.weather.gov/**", (route) => {
    const u = route.request().url();
    const json = (properties) => route.fulfill({ status: 200, contentType: "application/geo+json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ properties }) });
    if (u.includes("/points/")) {
      const [lat] = u.split("/points/")[1].split(",").map(Number);
      if (lat < 20) return route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, body: "{}" }); // outside the US
      return json({ relativeLocation: { properties: { city: "Maple Grove", state: "FL" } }, forecast: "https://api.weather.gov/gridpoints/TST/1,1/forecast",
        forecastHourly: "https://api.weather.gov/gridpoints/TST/1,1/forecast/hourly", timeZone: "America/New_York" });
    }
    const at = (h) => new Date(Date.now() + h * 3600e3).toISOString().slice(0, 19) + "-05:00";
    if (u.endsWith("/hourly")) return json({ periods: Array.from({ length: 24 }, (_, h) => ({ startTime: at(h), isDaytime: true, temperature: 70 + (h % 8), shortForecast: "Partly Sunny", probabilityOfPrecipitation: { value: h * 2 } })) });
    return json({ periods: [{ startTime: at(0), isDaytime: true, temperature: 79 }, { startTime: at(10), isDaytime: false, temperature: 61 }] });
  });
}

// ---------- the sections (tests/sections/*.js add themselves here) ----------
const sections = {};
const section = (name, fn, opts = {}) => (sections[name] = { fn, opts });

module.exports = { ROOT, args, flag, only, DEVICE, SHOTS, TEST_SPOT, VERSION, serve, noaa, sections, section };
