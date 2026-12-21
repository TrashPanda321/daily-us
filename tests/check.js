#!/usr/bin/env node
// Daily Us checks: the whole app in guest (demo) mode, one section per part, run side by side.
//   node tests/check.js                 every section
//   node tests/check.js notes chat      just those sections
//   --android  as a Pixel (default iPhone)   --live  real NOAA instead of the saved answers
//   --shots    a picture per section (saved outside the repo)   --lint  eslint too   --list  section names
// It serves the repo itself, so no other server is needed. Exit code 1 if anything fails.
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const { chromium, devices } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const flag = (f) => args.includes(`--${f}`);
const only = args.filter((a) => !a.startsWith("--"));
const DEVICE = flag("android") ? devices["Pixel 7"] : devices["iPhone 14"];
const SHOTS = path.join(os.tmpdir(), "daily-us-shots");
const TEST_SPOT = { latitude: 30.4383, longitude: -84.2807 };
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

// ---------- the sections ----------
const sections = {};
const section = (name, fn, opts = {}) => (sections[name] = { fn, opts });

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
  const csp = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").match(/connect-src[^;"]*/)?.[0] || "";
  t("CSP allows Supabase + NOAA", /supabase\.co/.test(csp) && /api\.weather\.gov/.test(csp), csp);
});

// Opening the app: one load, no swap, and it comes back on the same tab.
section("boot", async ({ ctx, page, t, go, base }) => {
  let loads = 0; page.on("load", () => loads++);
  await go();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => new Promise((r) => setTimeout(r, 400)))); // a second load would come right after the worker takes over
  t("one load on open", loads === 1, `loads ${loads}`);
  t("tab bar", !!(await page.$(".tabbar")));
  await page.click("[data-tab=memories]");
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { get: () => "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  const p2 = await ctx.newPage(); await page.close();
  await p2.goto(`${base}/?demo`); await p2.waitForSelector(".tabbar");
  t("reopens on the same tab", (await p2.$eval("[data-tab].active", (e) => e.dataset.tab).catch(() => "")) === "memories");
  await p2.close();
}, { sw: true });

section("today", async ({ page, t, go, db, img }) => {
  await go();
  t("question of the day", !!(await page.$(".question b")));
  t("on this day shows a photo from each of you", (await page.$$eval(".otd-item", (a) => a.map((x) => x.querySelectorAll("img").length)).catch(() => [])).some((n) => n === 2));
  t("countdown", /See each other/.test(await page.$eval(".cd", (e) => e.innerText).catch(() => "")));
  const hms = () => page.$eval(".cd-hms, .cd-hms-only", (e) => e.textContent).catch(() => "");
  const h1 = await hms(); await page.waitForTimeout(1200);
  t("countdown ticks hours, minutes and seconds", /^\d+h \d\dm \d\ds$/.test(h1) && (await hms()) !== h1, h1);
  t("leaving without today's photo puts the heart on the app icon; with it, not", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js");
    let set = 0; navigator.setAppBadge = async () => { set++; };
    const hide = () => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); };
    const mine = state.photos.filter((p) => p.day === today() && p.user_id === state.userId);
    state.photos = state.photos.filter((p) => !mine.includes(p)); hide(); const without = set;
    state.photos.push(...mine, ...(mine.length ? [] : [{ id: "x", day: today(), user_id: state.userId, path: "x" }])); set = 0; hide();
    state.photos = state.photos.filter((p) => p.id !== "x");
    return without === 1 && set === 0;
  }));
  t("opening the app keeps the reminder until today's photo is in", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js"), { clearNotifications } = await import("/js/app/events.js");
    const closed = []; const fake = (tag) => ({ tag, close: () => closed.push(tag) });
    const reg = { getNotifications: async (o) => [fake("reminder"), fake("posted")].filter((n) => !o?.tag || n.tag === o.tag) };
    Object.defineProperty(navigator, "serviceWorker", { value: { getRegistration: async () => reg, addEventListener() {} }, configurable: true });
    const mine = state.photos.filter((p) => p.day === today() && p.user_id === state.userId);
    state.photos = state.photos.filter((p) => !mine.includes(p)); await clearNotifications(); const before = closed.join();
    state.photos.push(...mine, ...(mine.length ? [] : [{ id: "x", day: today(), user_id: state.userId, path: "x" }])); closed.length = 0; await clearNotifications();
    state.photos = state.photos.filter((p) => p.id !== "x");
    return before === "posted" && closed.includes("reminder");
  }));
  t("question, mood and sticker emoji use the Look's art; other text stays text", await page.evaluate(async () => {
    const { emojiArt, setLook, look } = await import("/js/features/look.js"), { render } = await import("/js/app/views.js");
    const was = look("icons"); setLook("icons", "satin"); render();
    const ok = !!document.querySelector(".question b .em") && /emoji-satin/.test(emojiArt("😊")) && /icons-satin/.test(emojiArt("📸"))
      && emojiArt("<b>") === "&#60;b&#62;";
    setLook("icons", was); render();
    return ok;
  }));
  t("countdowns: the next one shows, the rest fold into one button", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { render } = await import("/js/app/views.js");
    const extra = [{ id: "cd-a", title: "Trip", emoji: "✈️", day: "2099-01-01" }, { id: "cd-b", title: "Party", emoji: "🎉", day: "2099-02-01" }];
    state.countdowns.push(...extra); render();
    const card = document.querySelector(".countdowns");
    const ok = card.querySelectorAll(":scope > .stack-box .cd").length === 1 && /2 more countdowns/.test(card.querySelector(".cd-menu summary").textContent)
      && card.querySelectorAll(".cd-menu .cd").length === 2 && !card.querySelector(".cd-menu").open;
    state.countdowns = state.countdowns.filter((c) => !extra.includes(c)); render();
    return ok;
  }));
  t("painted lock loads its unlock clip and still opens", await page.evaluate(async () => {
    const lock = await import("/js/features/lock.js"), was = localStorage.getItem("daily-us-lock-art");
    lock.setLockArt("satin"); lock.previewLock();
    let clip = null;
    for (let i = 0; i < 40 && !(clip = document.querySelector("#lock .lk-clip"))?.src; i++) await new Promise((r) => setTimeout(r, 100));
    const loaded = /^blob:/.test(clip?.src || "");
    document.querySelector("#lock .lk-photo").click();
    for (let i = 0; i < 80 && document.getElementById("lock"); i++) await new Promise((r) => setTimeout(r, 100));
    const gone = !document.getElementById("lock") && !document.body.classList.contains("locked");
    if (was) localStorage.setItem("daily-us-lock-art", was); else localStorage.removeItem("daily-us-lock-art");
    return loaded && gone;
  }));
  t("lock screen shows the next countdown, ticking", await page.evaluate(async () => {
    (await import("/js/features/lock.js")).previewLock();
    await new Promise((r) => setTimeout(r, 300));
    const cd = document.querySelector("#lock .lk-cd"); const a = cd?.querySelector("b").textContent;
    await new Promise((r) => setTimeout(r, 1100));
    const ok = cd && !cd.hidden && /See each other in/.test(cd.textContent) && /^\d+d \d+h \d+m$/.test(a);
    document.getElementById("lock").remove(); document.body.classList.remove("locked");
    return ok;
  }));
  await page.evaluate(() => document.querySelector("[data-action=manage-countdowns]").click());
  t("under a day shows no '0 days'", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { render } = await import("/js/app/views.js"), { today } = await import("/js/app/helpers.js");
    const c = { id: "soon", title: "Soon", emoji: "💕", day: today(), at_time: "23:59:59" }; state.countdowns.push(c); render();
    const txt = [...document.querySelectorAll(".cd")].find((e) => /Soon/.test(e.innerText))?.innerText || "";
    state.countdowns = state.countdowns.filter((x) => x !== c); render();
    return /\dh \d\dm/.test(txt) && !/0\s*days/.test(txt);
  }));
  t("countdown form has a time", !!(await page.$("[data-countdown-form] input[name=at_time]")));
  await page.evaluate(() => document.querySelector(".cd-tap").click());
  await page.fill("[data-countdown-form] input[name=title]", "Date night");
  await page.fill("[data-countdown-form] input[name=at_time]", "19:30");
  await page.evaluate(() => document.querySelector("[data-countdown-form] [type=submit]").click());
  await page.waitForTimeout(400);
  t("countdown can be edited", await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); return state.countdowns.length === 1 && state.countdowns[0].title === "Date night" && state.countdowns[0].at_time?.startsWith("19:30"); }));
  await page.evaluate(() => document.querySelector(".cd-tap").click());
  await page.fill("[data-countdown-form] input[name=at_time]", "20:15");
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  await page.waitForTimeout(400);
  t("Done saves a changed countdown", await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); return state.countdowns[0].at_time?.startsWith("20:15") && !document.querySelector("[data-countdown-form]"); }));
  await page.evaluate(async () => (await import("/js/app/cards.js")).manageCountdowns());
  t("countdown form has a hidden message", !!(await page.$("[data-countdown-form] textarea[name=secret]")) && !!(await page.$("[data-countdown-form] input[name=secret_photo]")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js");
    state.countdowns.push({ id: "now", title: "Christmas", emoji: "🎄", day: today(), at_time: "00:00:00", created_by: "demo-partner" });
    const { api } = await import("/js/app/state.js");
    api.db.countdown_secrets = [{ countdown_id: "now", user_id: "demo-partner", body: "Merry Christmas my love" }, { countdown_id: "now", user_id: "demo-me", body: "Love you more" }];
    state.cdSurprises = await api.surpriseOwners();
    state.countdowns.push({ id: "theirs", title: "Trip", emoji: "✈️", day: "2099-01-01", created_by: "demo-partner" });
    (await import("/js/app/state.js")).api.db.countdowns.push({ id: "theirs", title: "Trip", emoji: "✈️", day: "2099-01-01", created_by: "demo-partner" });
    (await import("/js/app/views.js")).render();
  });
  await page.waitForSelector(".cd-party", { timeout: 4000 }).catch(() => {});
  t("a countdown hitting zero celebrates", /Christmas/.test(await page.textContent(".cd-party").catch(() => "")));
  await page.click(".cd-party [data-action=cd-surprise]");
  await page.waitForSelector(".cd-surprise");
  t("both of your surprises open", /Merry Christmas my love[\s\S]*Love you more/.test(await page.textContent(".cd-surprise").catch(() => "")) && !(await page.$(".cd-party")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  t("celebrates only once", await page.evaluate(async () => { (await import("/js/app/views.js")).render(); await new Promise((r) => setTimeout(r, 1200)); return !document.querySelector(".cd-party"); }));
  t("the surprise stays on the countdown", !!(await page.$(".cd [data-action=cd-surprise]")));
  await page.evaluate(() => document.querySelector(".countdowns .cd[data-id=theirs], .countdowns .cd").click());
  t("tapping a countdown on Today opens it to edit", !!(await page.$("[data-countdown-form][data-id]")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  t("you can hide a message in a countdown your partner made", await page.evaluate(async () => { (await import("/js/app/cards.js")).manageCountdowns("theirs"); return !!document.querySelector("[data-countdown-form] textarea[name=secret]"); }));
  await page.fill("[data-countdown-form] textarea[name=secret]", "See you soon 💕");
  await page.evaluate(() => document.querySelector("[data-countdown-form] [type=submit]").click());
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).countdown_secrets?.some((x) => x.countdown_id === "theirs" && x.body === "See you soon 💕"), null, { timeout: 5000 }).catch(() => {});
  t("your surprise is saved as yours", await page.evaluate(() => JSON.parse(localStorage.getItem("daily-us-demo")).countdown_secrets?.some((x) => x.countdown_id === "theirs" && x.user_id === "demo-me")));
  t("it shows as a surprise from you", /surprise from you/.test(await page.textContent(".countdowns").catch(() => "")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); state.countdowns = state.countdowns.filter((x) => x.id !== "now" && x.id !== "theirs"); (await import("/js/app/views.js")).render(); });
  t("sealed love note", !!(await page.$(".note.sealed, .note.locked")));
  t("Sam's photo locked", !!(await page.$(".pair .tile.locked")));
  t("lock art: steam on Sam's", await page.$eval(".pair .lock", (e) => e.classList.contains("art-steam")).catch(() => false));
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); state.members.forEach((m) => { m.display_name = "Alex"; }); (await import("/js/app/views.js")).render(); });
  t("renaming doesn't change the art", await page.$eval(".pair .lock", (e) => e.classList.contains("art-steam")).catch(() => false));
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); state.covers = { "demo-partner": "key" }; (await import("/js/app/views.js")).render(); });
  t("art follows the account's cover", await page.$eval(".pair .lock", (e) => e.classList.contains("art-key")).catch(() => false));
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); state.covers = { "demo-me": "key", "demo-partner": "steam" }; });
  // weather line → sheet → ping
  t("weather line", !!(await page.$(".wx-line")));
  await page.click(".wx-line"); await page.waitForSelector("#overlay.open .wx-src");
  t("weather sheet shows both", (await page.$$("#overlay .wx-pair > *")).length === 2);
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); delete state.weather["demo-partner"]; (await import("/js/app/weather.js")).openWeather(); });
  await page.waitForSelector("#overlay.open [data-action=ping-weather]");
  t("weather sheet credits NOAA", /National Weather Service/.test(await page.textContent("#overlay")));
  await page.click("#overlay [data-action=ping-weather]");
  await page.waitForFunction(() => document.getElementById("toast")?.textContent.trim());
  t("ping toast", true);
  await page.click("#overlay .sheet-head [data-action=close-overlay]");
  // post today's photo with a mood
  await page.setInputFiles("input[data-pick]:not([capture])", img);
  await page.waitForSelector(".preview");
  await page.click('[data-action=set-mood][data-v="🥰"]');
  await page.click("[data-action=post]");
  await page.waitForSelector(".pair .tile-btn");
  const mine = (await db()).photos.find((p) => p.user_id === "demo-me" && p.day === (new Date()).toLocaleDateString("en-CA"));
  t("photo saved with mood", mine?.mood === "🥰", JSON.stringify(mine && { mood: mine.mood }));
  t("Sam's photo unlocked", !(await page.$(".pair .tile.locked")));
});

section("places", async ({ page, t, go, db, img }) => {
  await go();
  await page.setInputFiles("input[data-pick]:not([capture])", img); await page.waitForSelector(".preview");
  t("pin button", !!(await page.$("[data-action=locate]")));
  await page.fill("[data-place-form] input", "Movie night");
  await page.click("[data-action=locate]"); await page.waitForSelector(".place-at");
  const tag = await page.$eval(".place-at .place-tag", (e) => [e.textContent.trim(), e.getAttribute("href") || ""]);
  t("town from NOAA", /Maple Grove, FL/.test(tag[0]), tag[0]);
  t("town opens Maps", /maps/.test(tag[1]), tag[1]);
  t("typed note kept", (await page.inputValue("[data-place-form] input")) === "Movie night");
  await page.click("[data-action=clear-place]");
  t("Remove keeps the note", (await page.inputValue("[data-place-form] input")) === "Movie night" && !!(await page.$("[data-action=locate]")));
  await page.click("[data-action=locate]"); await page.waitForSelector(".place-at");
  await page.click("[data-action=post]"); await page.waitForSelector(".pair .tile-btn");
  const p = (await db()).photos.find((x) => x.user_id === "demo-me" && x.place?.lat != null);
  t("saved: note + spot", p?.place?.name === "Movie night" && p.place.lat != null, JSON.stringify(p?.place));
  t("Today shows town + note", /Maple Grove, FL/.test(await page.textContent(".pair")) && /Movie night/.test(await page.textContent(".pair")));
  // extras share one place row
  await page.setInputFiles("input[data-pick-extra]:not([capture])", [img]); await page.waitForSelector("#overlay [data-place-form]");
  t("place row on Add screen", !!(await page.$("#overlay [data-action=locate]")));
  await page.click("#overlay [data-action=locate]"); await page.waitForSelector("#overlay .place-at");
  await page.click("#overlay .btn.primary[data-action=extras-add]");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).extras.some((e) => e.user_id === "demo-me" && e.place?.lat != null));
  t("extra saved with spot", true);
});

section("editor", async ({ page, t, go, db, img }) => {
  await go();
  await page.setInputFiles("input[data-pick]:not([capture])", img); await page.waitForSelector(".preview");
  await page.click("[data-action=decorate]"); await page.waitForSelector(".editor canvas");
  await page.click("[data-ed-tab=filters]"); await page.click("[data-ed-filter=vintage]");
  await page.click("[data-ed-tab=frame]"); await page.click("[data-ed-frame=polaroid]"); await page.click("[data-ed-frame=polaroid]");
  t("frame taps off again", !(await page.$("[data-ed-frame=polaroid].on")) && !!(await page.$("[data-ed-frame=none].on")));
  await page.click("[data-ed=done]"); await page.waitForSelector(".editor", { state: "detached" });
  await page.click("[data-action=post]"); await page.waitForSelector(".pair .tile-btn");
  const mine = (await db()).photos.find((p) => p.user_id === "demo-me" && p.edit);
  t("filter saved", mine?.edit?.filter === "vintage", JSON.stringify(mine?.edit));
});

section("notes", async ({ page, t, go, db, img }) => {
  await go();
  // open-when letters: write one sealed; open one written for you (once)
  await page.evaluate(() => { document.querySelector(".notes-menu").open = true; document.querySelector("[data-action=open-when]").click(); });
  await page.waitForSelector("#overlay .letters");
  await page.click("#overlay [data-action=letter-write]"); await page.click("#overlay .lt-chip >> nth=0");
  await page.fill("#overlay [data-letter-body]", "I miss you too. Look up at the moon tonight.");
  await page.click("#overlay [data-action=letter-save]"); await page.waitForSelector("#overlay .lt-sent .lt-row");
  t("a letter is written and sealed", /Open when you miss me[\s\S]*Sealed/.test(await page.textContent("#overlay .lt-sent")) && (await db()).letters?.[0]?.to_user === "demo-partner");
  await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js");
    api.db.letters.push({ id: "lt-for-me", from_user: "demo-partner", to_user: "demo-me", label: "you can't sleep", body: "Count my kisses 💋", opened_at: null, created_at: new Date().toISOString() }); api.save();
    state.letters = await api.listLetters(); (await import("/js/app/letters.js")).showLetters();
  });
  t("one for you shows sealed, without what it says", await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); return !!document.querySelector("#overlay .lt-env:not(.opened)") && state.letters.find((l) => l.id === "lt-for-me").body === null; }));
  await page.click("#overlay .lt-env"); await page.click("#overlay [data-action=letter-open]");
  await page.waitForSelector("#overlay .lt-paper");
  t("opening it shows the letter and marks it opened", /Count my kisses/.test(await page.textContent("#overlay .lt-body")) && !!(await db()).letters.find((l) => l.id === "lt-for-me").opened_at);
  await page.click("#overlay .sheet-head [data-action=close-overlay]");
  // bucket list: add an idea, surprise me picks it, tick it off
  await page.click("[data-action=bucket]"); await page.waitForSelector("#overlay .bucket");
  await page.click("#overlay [data-action=bucket-starter] >> nth=0"); await page.waitForSelector("#overlay .bk-row");
  t("a starter idea goes on the list", (await db()).bucket?.[0]?.title === "Watch the sunrise together");
  await page.click("#overlay [data-action=bucket-add]"); await page.fill("#overlay [data-bucket-title]", "Learn to surf");
  await page.click("#overlay [data-action=bucket-save]"); await page.waitForSelector("#overlay .bk-row >> nth=1");
  await page.click("#overlay .bk-top [data-action=bucket-surprise]"); await page.waitForSelector("#overlay .bk-surprise");
  t("surprise me picks one", /Watch the sunrise|Learn to surf/.test(await page.textContent("#overlay .bk-surprise h2")));
  await page.click("#overlay .bucket [data-action=bucket-open]"); await page.click("#overlay [data-action=bucket-done]");
  await page.waitForSelector("#overlay .bk-one [data-action=bucket-undo]"); await page.click("#overlay .sheet-head [data-action=bucket]");
  await page.waitForSelector("#overlay .bk-card");
  t("ticking off moves it to done", (await db()).bucket.filter((b) => b.done_on && b.done_by === "demo-me").length === 1 && (await page.$$("#overlay .bk-row")).length === 1);
  await page.click("#overlay .sheet-head [data-action=close-overlay]");
  t("the Today button counts them", /1 to go, 1 done/.test(await page.textContent(".bucket-card")));
  // games: your partner answered today's two, so it's your turn; answer and see the results; memory match
  await page.evaluate(async () => {
    const { api, state } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js");
    (api.db.game_answers ||= []).push({ id: "g1", user_id: "demo-partner", game: "know", day: today(), answer: "1", guess: "0", created_at: new Date().toISOString() },
      { id: "g2", user_id: "demo-partner", game: "wyr", day: today(), answer: "0", guess: null, created_at: new Date().toISOString() }); api.save();
    const g = await api.listGames(today()); Object.assign(state, { gamesEnabled: true, gameAnswers: g.answers, gamesWaiting: g.waiting });
    (await import("/js/app/views.js")).render();
  });
  t("Today says it's your turn", /2\s*your turn/.test(await page.textContent(".games-card")));
  t("your partner's answer stays hidden until you answer", await page.evaluate(async () => !(await import("/js/app/state.js")).state.gameAnswers.some((a) => a.user_id === "demo-partner")));
  await page.click("[data-action=games]"); await page.click("#overlay [data-action=game-know]");
  await page.click('#overlay [data-gm="answer"] .gm-opt >> nth=0'); await page.click('#overlay [data-gm="guess"] .gm-opt >> nth=1');
  await page.click("#overlay [data-action=gm-know-send]"); await page.waitForSelector("#overlay .gm-score");
  t("know-me puts each answer by the guess about it, and scores", (await page.$$("#overlay .gm-about")).length === 2 && /Sam guessed/.test(await page.textContent("#overlay .gm-about >> nth=0")) && /You\s*1[\s\S]*Sam\s*1/.test(await page.textContent("#overlay .gm-score")));
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=game-wyr]");
  await page.click("#overlay [data-action=gm-wyr][data-v='0']"); await page.waitForSelector("#overlay .gm-verdict");
  t("would-you-rather says you matched", /matched/.test(await page.textContent("#overlay .gm-verdict")));
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=game-memory]"); await page.waitForSelector("#overlay .gm-card");
  const pairs = await page.evaluate(() => { const m = {}; document.querySelectorAll("#overlay .gm-card").forEach((c, i) => { const p = c.querySelector("img").dataset.path; (m[p] ||= []).push(i); }); return Object.values(m); });
  for (const [a, b] of pairs) { await page.click(`#overlay .gm-card >> nth=${a}`); await page.click(`#overlay .gm-card >> nth=${b}`); }
  await page.waitForSelector("#overlay .gm-mem .gm-verdict");
  t("memory match finishes in 6 moves", /6 moves/.test(await page.textContent("#overlay .gm-mem .gm-verdict")));
  await page.click("#overlay .gm-card >> nth=0"); await page.waitForSelector("#viewer.open");
  t("a matched photo opens whole", true);
  await page.evaluate(async () => (await import("/js/app/viewer.js")).closeViewer());
  // favorite a game and reorder: favorites go to the top, drag to move
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=games-edit]");
  await page.click("#overlay [data-action=games-fav][data-k=memory]");
  t("a favorite goes to the top", await page.getAttribute("#overlay .gm-item >> nth=0 >> .gm-star", "data-k") === "memory");
  await page.waitForTimeout(600); // let the icons settle the row heights
  { const h = await page.locator("#overlay .gm-item[data-id=wyr] .drag-handle").boundingBox(), to = await page.locator("#overlay .gm-item[data-id=know]").boundingBox();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down();
    await page.mouse.move(h.x + h.width / 2, to.y + 5, { steps: 8 }); await page.mouse.up(); }
  t("a game drags up", await page.getAttribute("#overlay .gm-item >> nth=1 >> .gm-star", "data-k") === "wyr");
  await page.click("#overlay [data-action=games-edit]");
  t("the order stays after editing", /Memory match/.test(await page.textContent("#overlay .gm-row >> nth=0")) && /Would you rather/.test(await page.textContent("#overlay .gm-row >> nth=1")));
  await page.evaluate(() => { localStorage.removeItem("daily-us-games-order"); localStorage.removeItem("daily-us-games-fav"); });
  await page.click("#overlay [data-action=game-memory]"); await page.waitForSelector("#overlay .gm-card");
  // games in rounds: Sam's side is added straight to the guest data, then the app reloads it
  const sam = (kind, row) => page.evaluate(async ([kind, row]) => {
    const { api, state } = await import("/js/app/state.js");
    const r = state.rounds.rounds.filter((x) => x.kind === kind).at(-1);
    const base = { id: crypto.randomUUID(), round_id: r.id, user_id: "demo-partner", created_at: new Date().toISOString() };
    (api.db[row.table] ||= []).push({ ...base, ...row.fields }); api.save();
    state.rounds = await api.listRounds(); (await import("/js/app/rounds.js")).refreshOpenRound();
  }, [kind, row]);
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); state.roundsEnabled = true; });
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=round-open][data-kind=ttt]");
  await page.click("#overlay [data-action=round-new][data-kind=ttt]"); await page.waitForSelector("#overlay .rd-ttt");
  for (const [mine, theirs] of [[0, 3], [1, 4]]) {
    await page.click(`#overlay .rd-cell >> nth=${mine}`); await page.waitForSelector("#overlay .rd-turn >> text=/Sam's move/");
    await sam("ttt", { table: "round_events", fields: { kind: "move", data: { i: theirs } } });
  }
  await page.click("#overlay .rd-cell >> nth=2"); await page.waitForSelector("#overlay .rd .btn[data-action=round-new]");
  t("tic-tac-toe: three in a row wins", /You won/.test(await page.textContent("#overlay .rd")));
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=round-open][data-kind=four]");
  await page.click("#overlay [data-action=round-new][data-kind=four]"); await page.waitForSelector("#overlay .rd-four");
  for (let k = 0; k < 3; k++) {
    await page.click("#overlay .rd-slot[data-col='0'] >> nth=0"); await page.waitForSelector("#overlay .rd-turn >> text=/Sam's move/");
    await sam("four", { table: "round_events", fields: { kind: "move", data: { col: 1 } } });
  }
  await page.click("#overlay .rd-slot[data-col='0'] >> nth=0"); await page.waitForSelector("#overlay .rd .btn[data-action=round-new]");
  t("four in a row: four down a column wins", /You won/.test(await page.textContent("#overlay .rd")));
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=round-open][data-kind=sentence]");
  await page.click("#overlay [data-action=round-new][data-kind=sentence]"); await page.fill("#overlay [data-sentence]", "pancakes at midnight");
  await page.click("#overlay [data-action=sentence-send]"); await page.waitForSelector("#overlay .gm-wait");
  await sam("sentence", { table: "round_answers", fields: { answer: { text: "the beach in the rain" } } });
  await page.waitForSelector("#overlay .gm-res >> nth=1");
  t("finish my sentence shows both once you've both answered", /pancakes[\s\S]*beach in the rain/.test(await page.textContent("#overlay .rd")));
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=round-open][data-kind=thisthat]");
  await page.click("#overlay [data-action=round-new][data-kind=thisthat]");
  for (let k = 0; k < 10; k++) { await page.waitForSelector(`#overlay .rd-turn >> text="${k + 1} / 10"`); await page.click("#overlay [data-action=tt-pick][data-v='0']"); }
  await page.waitForSelector("#overlay .gm-wait");
  await sam("thisthat", { table: "round_answers", fields: { answer: { picks: [0, 0, 0, 0, 0, 0, 0, 1, 1, 1] } } });
  await page.waitForSelector("#overlay .tt-row");
  t("this or that counts your matches", /matched 7 of 10/.test(await page.textContent("#overlay .gm-verdict")));
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=round-open][data-kind=hunt]");
  await page.click("#overlay [data-action=round-new][data-kind=hunt]"); await page.click("#overlay [data-action=hunt-ready]");
  await page.waitForSelector("#overlay .gm-wait");
  t("photo hunt waits until you're both ready", !(await page.$("#overlay [data-hunt-pic]")));
  await sam("hunt", { table: "round_events", fields: { kind: "ready", data: {} } });
  await page.waitForSelector("#overlay [data-hunt-pic]", { state: "attached" });
  for (let n = 0; n < 5; n++) { await page.setInputFiles(`#overlay [data-hunt-pic][data-n='${n}']`, img); await page.waitForSelector(`#overlay .hn-item.got >> nth=${n}`).catch(() => {}); }
  await page.waitForSelector("#overlay .hn-pair");
  t("photo hunt: snapping all 5 first wins", /You found all 5 first/.test(await page.textContent("#overlay .gm-verdict")));
  await page.click("#overlay [data-action=games]"); await page.click("#overlay [data-action=round-open][data-kind=trivia]");
  await page.click("#overlay [data-action=trivia-write]"); await page.fill("#overlay [data-tv-q]", "Where was our first date?"); await page.fill("#overlay [data-tv-a]", "The diner");
  await page.click("#overlay [data-action=trivia-save]"); await page.waitForSelector("#overlay .tv-row");
  await sam("trivia", { table: "round_answers", fields: { answer: { text: "that diner" } } });
  await page.click("#overlay [data-action=trivia-mark][data-right='1']"); await page.waitForSelector("#overlay .gm-score");
  t("trivia: you mark their answer and it scores", /Sam\s*1/.test(await page.textContent("#overlay .gm-score")) && (await db()).round_events.some((e) => e.kind === "mark" && e.data.right));
  await page.click("#overlay .sheet-head [data-action=close-overlay]");
  t("note locked until you post", !!(await page.$(".note.locked")));
  await page.setInputFiles("input[data-pick]:not([capture])", img); await page.waitForSelector(".preview");
  await page.click("[data-action=post]"); await page.waitForSelector(".note.sealed");
  await page.click(".note.sealed"); await page.waitForSelector(".note.open .note-text, #overlay .note-text");
  t("Sam's note opens", /Can't wait/.test(await page.textContent("body")));
  if (await page.$("#overlay.open")) await page.click("#overlay .sheet-head [data-action=close-overlay]");
  await page.evaluate(() => document.querySelector(".notes-card [data-action=write-note]").click());
  await page.fill("[data-note-form] textarea", "You are my favorite person <b>x</b>");
  await page.click("[data-note-form] button[type=submit]");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).notes.some((n) => n.from_user === "demo-me"));
  t("note sent", true);
  await page.evaluate(() => document.querySelector(".notes-card [data-action=all-notes]").click()); await page.waitForSelector(".notes-history");
  t("no HTML from text", !(await page.$(".notes-history b:text('x')")));
  await page.click(".notes-history .hist-row:has(.note-text) .note-text"); await page.waitForSelector("#overlay .head-star");
  await page.click("#overlay .head-star");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).notes.some((n) => n.starred));
  t("star from the note", (await page.textContent("#overlay .head-star")).includes("⭐"));
  await page.click("#overlay .sheet-head [data-action=close-overlay]");
  await page.evaluate(() => document.querySelector(".notes-card [data-action=all-notes]").click()); await page.waitForSelector(".notes-history .note-star");
  await page.click(".notes-history .note-star >> nth=0");
  t("unstar from the list, list stays open", !!(await page.$("#overlay.open .notes-history")) && !(await db()).notes.some((n) => n.starred));
});

section("draw", async ({ page, t, go, db }) => {
  await go();
  await page.evaluate(() => document.querySelector(".notes-card [data-action=draw-note]").click()); await page.waitForSelector(".draw-pad canvas");
  t("send off before drawing", await page.$eval("[data-dp=send]", (b) => b.disabled));
  const box = await (await page.$(".draw-pad canvas")).boundingBox();
  const stroke = async (pts) => { await page.mouse.move(box.x + pts[0][0] * box.width, box.y + pts[0][1] * box.height); await page.mouse.down(); for (const [x, y] of pts.slice(1)) await page.mouse.move(box.x + x * box.width, box.y + y * box.height, { steps: 6 }); await page.mouse.up(); };
  await page.click('[data-dp-color="#e23d69"]');
  await stroke([[0.5, 0.35], [0.2, 0.3], [0.5, 0.72], [0.8, 0.3], [0.5, 0.35]]);
  await stroke([[0.1, 0.1], [0.2, 0.2]]); await page.click("[data-dp=undo]");
  await page.click("[data-dp-brush=glit]"); await stroke([[0.1, 0.8], [0.4, 0.85]]);
  // a sticker, dragged; a shape, made bigger; words
  await page.click("[data-dp-tab=sticker]"); await page.click('[data-dp-sticker="🥰"]');
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.6, { steps: 4 }); await page.mouse.up();
  await page.click("[data-dp-tab=shape]"); await page.click("[data-dp-shape=heart]"); await page.click("[data-dp=bigger]");
  await page.click("[data-dp-tab=text]"); await page.fill(".dp-text", "Love you"); await page.click("[data-dp=add-text]");
  t("the one you're moving can be removed", await page.isVisible("[data-dp=remove]"));
  await page.click("[data-dp-tab=paper]"); await page.click("[data-dp-bg=blush]");
  await page.click("[data-dp=send]"); await page.waitForSelector(".draw-pad", { state: "detached" });
  const saved = (await db()).notes.find((n) => n.drawing);
  const kinds = saved?.drawing.s.map((x) => x.k || x.b || "pen").join(",");
  t("drawing saved (undo dropped a stroke)", kinds === "pen,glit,st,sh,tx" && saved.drawing.bg === "blush", JSON.stringify({ kinds, bg: saved?.drawing.bg }));
  const st = saved?.drawing.s[2], sh = saved?.drawing.s[3];
  await page.evaluate(() => document.querySelector(".notes-card [data-action=draw-note]").click()); await page.waitForSelector(".draw-pad canvas");
  t("opens on the paper you used last", await page.$eval("[data-dp-bg=blush]", (b) => b.classList.contains("on")));
  await page.click("[data-dp=cancel]"); await page.waitForSelector(".draw-pad", { state: "detached" });
  t("sticker moved, shape made bigger, words kept", st?.e === "🥰" && st.p[0] < 400 && sh?.z > 200 && saved.drawing.s[4].t === "Love you", JSON.stringify(saved?.drawing.s.slice(2).map(({ p, ...x }) => ({ ...x, at: p.slice(0, 2) }))));
  // Sam sends one back: it pops up and plays
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("daily-us-demo")); const m = d.notes.find((n) => n.drawing); d.notes.push({ ...m, id: crypto.randomUUID(), from_user: "demo-partner", to_user: "demo-me", opened_at: null, created_at: new Date().toISOString() }); localStorage.setItem("daily-us-demo", JSON.stringify(d)); });
  await page.reload(); await page.waitForSelector(".draw-view canvas", { timeout: 15000 });
  t("Sam's drawing pops up", true);
  await page.click(".draw-view canvas"); // tap skips to the end
  await page.click("[data-dv=close]");
  t("marked opened", (await db()).notes.filter((n) => n.drawing && n.to_user === "demo-me").every((n) => n.opened_at));
  await page.reload(); await page.waitForSelector(".notes-card");
  await page.evaluate(async () => { await (await import("/js/app/state.js")).afterUpdateCheck(); await new Promise((r) => setTimeout(r, 100)); }); // the pop-up waits for this
  t("no pop-up the second time", !(await page.$(".draw-view")));
  await page.evaluate(() => document.querySelector(".notes-card [data-action=all-notes]").click()); await page.waitForSelector(".notes-history");
  t("both drawings in the list", (await page.$$(".notes-history > *")).length === 2);
  await page.click(".notes-history [data-action=view-drawing] >> nth=0"); await page.waitForSelector(".draw-view");
  t("list opens the drawing", true);
});

section("chat", async ({ page, t, go, db, put }) => {
  await go();
  await put((d) => (d.messages ||= []).push({ id: "m1", from_user: "demo-partner", to_user: "demo-me", body: "Goodnight <b>x</b>", read_at: null, created_at: new Date().toISOString() }));
  await page.reload(); await page.waitForSelector(".tabbar");
  t("unread badge", !!(await page.$(".tab-badge")));
  await page.click("[data-tab=chat]"); await page.waitForSelector(".bubble.theirs");
  t("their message, as text", (await page.textContent(".bubble.theirs .bubble-text")) === "Goodnight <b>x</b>");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).messages.find((m) => m.id === "m1").read_at);
  t("marked read", true);
  await page.fill("#chat-input", "Night babe 🌙"); await page.press("#chat-input", "Enter"); await page.waitForSelector(".bubble.mine");
  await page.fill("#chat-input", "half typed");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await page.waitForTimeout(400);
  t("draft kept through refresh", (await page.inputValue("#chat-input")) === "half typed");
  // a redraw between finger down and up (a message, the weather) must not swallow the tab tap
  const tb = await page.locator("[data-tab=today]").boundingBox(); const tx = tb.x + tb.width / 2, ty = tb.y + tb.height / 2;
  await page.mouse.move(tx, ty); await page.mouse.down();
  await page.evaluate(async () => (await import("/js/app/views.js")).render());
  await page.mouse.up(); await page.waitForTimeout(150);
  t("tab tap survives a redraw mid-tap", await page.evaluate(() => !document.body.classList.contains("chat-mode") && document.querySelector(".tabbar .active")?.dataset.tab === "today"));
  await page.waitForFunction(() => !JSON.parse(localStorage.getItem("daily-us-demo")).messages.some((m) => m.id === "m1"));
  t("read message gone after leaving", (await db()).messages.some((m) => m.body === "Night babe 🌙"));
});

section("redraw", async ({ page, t, go }) => {
  await go();
  const views = "/js/app/views.js", st = "/js/app/state.js";
  // nothing changed: a background update leaves every part of the page as it is
  const kept = () => page.evaluate(() => [...document.querySelectorAll("main > *")].filter((n) => n.__mark).length);
  const all = await page.evaluate(() => { const ns = [...document.querySelectorAll("main > *")]; ns.forEach((n) => { n.__mark = 1; }); document.querySelector("nav.tabbar").__mark = 1; return ns.length; });
  await page.evaluate(async (v) => (await import(v)).render({ quiet: true }), views);
  t("nothing new: nothing redrawn", (await kept()) === all && await page.evaluate(() => document.querySelector("nav.tabbar").__mark === 1));
  // something changes (their name): it shows everywhere, the same as a full redraw
  const same = await page.evaluate(async ([v, s]) => {
    const { state } = await import(s), { render } = await import(v);
    state.members.find((m) => m.user_id !== state.userId).display_name = "Sammy";
    render({ quiet: true });
    const quiet = document.querySelector("main").innerText;
    render();
    return quiet === document.querySelector("main").innerText && /Sammy/.test(quiet);
  }, [views, st]);
  t("a change shows, and the page matches a full redraw", same);
  await page.evaluate(() => document.querySelectorAll("main > *").forEach((n) => { n.__mark = 1; }));
  await page.evaluate(async ([v, s]) => { const { state } = await import(s); state.weather = { ...state.weather }; (await import(v)).render({ quiet: true }); }, [views, st]);
  t("a background update with nothing new keeps every part", (await kept()) === all);
  await page.evaluate(async ([v, s]) => { const { state } = await import(s); state.members.find((m) => m.user_id !== state.userId).display_name = "Sam"; (await import(v)).render({ quiet: true }); }, [views, st]);
  t("only the parts with the name in them are swapped", (await kept()) > 0 && !/Sammy/.test(await page.textContent("main")));
  // chat: a message arrives while you're typing; the box keeps your words, the cursor and its place
  await page.click("[data-tab=chat]"); await page.waitForSelector("#chat-input");
  await page.fill("#chat-input", "half typed"); await page.focus("#chat-input");
  await page.evaluate(() => { const i = document.getElementById("chat-input"); i.__mark = 1; i.setSelectionRange(4, 4); });
  await page.evaluate(async ([v, s]) => { const { state } = await import(s); state.messages.push({ id: "m-in", from_user: "demo-partner", to_user: "demo-me", body: "Miss you", read_at: null, created_at: new Date().toISOString() }); (await import(v)).render({ quiet: true }); }, [views, st]);
  t("a message arrives while typing: it shows, and the typing stays put", await page.evaluate(() => {
    const i = document.getElementById("chat-input");
    return /Miss you/.test(document.querySelector(".chat-list").textContent) && i.__mark === 1 && document.activeElement === i && i.value === "half typed" && i.selectionStart === 4;
  }));
});

section("blur", async ({ page, t, go, db, img }) => {
  await go();
  // Drag a cover's key into its keyhole. Waits for the lock art to settle first (on a busy machine
  // it can still be laying out), and tries again once if the first drag lands before it has.
  const dragKey = async (keySel, coverSel, opened) => {
    for (let tryN = 0; tryN < 3; tryN++) {
      let k = null;
      for (let i = 0; i < 40; i++) { // the same spot two frames running
        const a = await page.$eval(keySel, (b, cs) => { const r = b.getBoundingClientRect(), c = b.closest(cs).getBoundingClientRect(); const s = Math.max(c.width / 960, c.height / 540); return { x: r.x + r.width * .654, y: r.y + r.height * .5, dy: r.height * .483, kx: c.x + c.width / 2, ky: c.y + c.height / 2 + 22 * s, w: r.width }; }, coverSel);
        if (k && a.w > 0 && Math.abs(a.x - k.x) < .5 && Math.abs(a.y - k.y) < .5 && Math.abs(a.kx - k.kx) < .5) break;
        k = a; await page.waitForTimeout(100);
      }
      await page.mouse.move(k.x, k.y); await page.mouse.down(); await page.mouse.move(k.kx, k.ky + k.dy, { steps: 12 }); await page.mouse.up();
      try { await page.waitForFunction(opened, null, { timeout: 8000 }); return; } catch (e) { if (tryN === 2 || !(await page.$(keySel))) throw e; }
    }
  };
  await page.setInputFiles("input[data-pick]:not([capture])", img); await page.waitForSelector(".preview");
  await page.check("[data-blur-for=draft]");
  t("send as a puzzle switch", !!(await page.$("[data-puzzle-for=draft]")));
  await page.click("[data-action=post]"); await page.waitForSelector(".pair .tile-btn");
  const mine = (await db()).photos.find((p) => p.edit?.blur);
  t("saved blurred", !!mine);
  t("covered on Today", await page.$eval(".pair .tile img", (i) => i.classList.contains("blurred")));
  t("still blurred under the passcode screen", await page.evaluate(async () => { document.body.classList.add("locked"); (await import("/js/app/views.js")).render(); const on = document.querySelector(".pair .tile img").classList.contains("blurred"); document.body.classList.remove("locked"); return on; }));
  t("blur cover uses the lock art", await page.$eval(".pair .tile .blur-cover", (c) => /art-(key|steam)/.test(c.className) && /lock-|key-day-|steam-day-/.test(getComputedStyle(c).backgroundImage)));
  const openTile = (n) => page.evaluate((i) => document.querySelectorAll(".pair .tile-btn")[i].click(), n); // past the cover, straight to the viewer
  // the front page: the same key, right on the tile; a peek only
  await page.click(".pair .tile .key-art", { force: true }); await page.waitForTimeout(100);
  t("a tap on a covered tile doesn't open it", !(await page.$("#viewer.open")) && !!(await page.$(".pair .tile .t-cover")));
  await dragKey(".pair .tile .cover-key", ".t-cover", () => !document.querySelector(".pair .tile .blur-cover") && !document.querySelector(".pair .tile img.blurred"));
  t("key on the front page peeks", !(await page.$("#viewer.open")));
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); });
  t("front page peek blurs again when the app is put away", !!(await page.$(".pair .tile .t-cover.art-key")) && await page.$eval(".pair .tile img", (i) => i.classList.contains("blurred")));
  await openTile(0); await page.waitForSelector("#viewer.open");
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  t("covers again when the app is put away", !!(await page.$("#viewer .v-cover.art-key .cover-key")));
  t("no tap-to-peek badge on art", !(await page.$(".pair .tile .blur-badge")));
  await page.evaluate(() => Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }));
  await page.click("#viewer .key-art", { force: true }); await page.waitForTimeout(100);
  t("a tap doesn't open the key lock", !!(await page.$("#viewer .v-cover")));
  await dragKey("#viewer .cover-key", ".v-cover", () => !document.querySelector("#viewer .v-cover") && document.querySelector("#viewer .v-stage img"));
  t("key into the keyhole opens it", true);
  // the partner's: wipe the steam off
  await page.click("[data-action=viewer-close]");
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); const p = state.photos.find((x) => x.user_id === "demo-partner" && x.day === state.photos.find((y) => y.user_id === "demo-me" && y.edit?.blur).day); p.edit = { blur: true }; (await import("/js/app/views.js")).render(); });
  await page.waitForSelector(".pair .tile .t-cover.art-steam.ready");
  const fg = await page.$eval(".pair .tile .t-cover.art-steam .steam-glass", (c) => { c.scrollIntoView({ block: "center" }); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  for (let row = 0; row < 8 && await page.$(".pair .tile .t-cover.art-steam"); row++) { const y = fg.y + fg.h * (row + .5) / 8; await page.mouse.move(fg.x + 5, y); await page.mouse.down(); await page.mouse.move(fg.x + fg.w - 5, y, { steps: 12 }); await page.mouse.up(); }
  await page.waitForFunction(() => !document.querySelector(".pair .tile .t-cover.art-steam"), null, { timeout: 8000 });
  t("wiping the steam on the front page peeks", !(await page.$("#viewer.open")));
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); });
  await openTile(1); await page.waitForSelector("#viewer .v-cover.art-steam.ready");
  const g = await page.$eval("#viewer .steam-glass", (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  for (let row = 0; row < 8 && await page.$("#viewer .steam-glass"); row++) { const y = g.y + g.h * (row + .5) / 8; await page.mouse.move(g.x + 5, y); await page.mouse.down(); await page.mouse.move(g.x + g.w - 5, y, { steps: 12 }); await page.mouse.up(); }
  await page.waitForFunction(() => !document.querySelector("#viewer .v-cover"));
  t("wiping the steam off opens it", true);
  await page.click("[data-action=viewer-close]"); await openTile(0); await page.waitForSelector("#viewer.open");
  t("blur waits in the More row", !(await page.isVisible("#viewer [data-action=toggle-blur]")));
  await page.click("#viewer [data-action=viewer-more]"); await page.click("#viewer [data-action=toggle-blur]");
  await page.waitForFunction((id) => !JSON.parse(localStorage.getItem("daily-us-demo")).photos.find((p) => p.id === id).edit?.blur, mine.id);
  t("blur off from the viewer", true);
  // a puzzle from your partner: hidden until all 12 pieces are in
  await page.click("[data-action=viewer-close]");
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); const p = state.photos.find((x) => x.user_id === "demo-partner" && x.day === state.photos.find((y) => y.user_id === "demo-me").day); p.edit = { puzzle: true }; (await import("/js/app/views.js")).render(); });
  t("partner's puzzle covered on Today", !!(await page.$(".pair .tile .puzzle-cover")));
  await openTile(1); await page.waitForSelector("#viewer .v-puzzle");
  t("no Save on an unsolved puzzle", !(await page.$("#viewer [data-action=save-photo]")));
  await page.click("#viewer .v-puzzle"); await page.waitForSelector(".puzzle-ov .pz-piece >> nth=11");
  t("12 jigsaw pieces", (await page.$$(".puzzle-ov .pz-piece")).length === 12);
  for (let i = 0; i < 12; i++) {
    const m = await page.evaluate(() => { const c = [...document.querySelectorAll(".puzzle-ov .pz-piece:not(.in)")].sort((a, b) => b.style.zIndex - a.style.zIndex)[0]; const a = c.parentElement.getBoundingClientRect(), r = c.getBoundingClientRect(), [hx, hy] = c.dataset.home.split(",").map(Number); return { x: r.x + r.width / 2, y: r.y + r.height / 2, tx: a.x + hx + r.width / 2, ty: a.y + hy + r.height / 2 }; });
    await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.move(m.tx + 3, m.ty - 2, { steps: 6 }); await page.mouse.up();
  }
  t("all pieces snap in", (await page.$$(".puzzle-ov .pz-piece.in")).length === 12 && /Solved/.test(await page.textContent(".pz-count")));
  await page.click(".pz-done");
  t("Done closes the puzzle", !(await page.$(".puzzle-ov")));
  t("solving shows the photo", !(await page.$("#viewer .v-puzzle")) && !!(await page.$("#viewer [data-action=puzzle]")) && !(await page.$(".pair .tile .puzzle-cover")));
  await page.click("[data-action=viewer-close]"); await openTile(0); await page.waitForSelector("#viewer.open");
  if (!(await page.isVisible("#viewer .v-more"))) await page.click("#viewer [data-action=viewer-more]"); await page.click("#viewer [data-action=toggle-puzzle]");
  await page.waitForFunction((id) => JSON.parse(localStorage.getItem("daily-us-demo")).photos.find((p) => p.id === id).edit?.puzzle, mine.id);
  t("puzzle lock from the viewer", /Unlock/.test(await page.textContent("#viewer [data-action=toggle-puzzle]")));
  await page.click("[data-action=viewer-close]");
  t("your puzzle-locked photo shows the puzzle cover", !!(await page.$(".pair .tile .puzzle-cover")));
  await openTile(0); await page.click("#viewer .v-puzzle");
  t("a tap opens your own", !(await page.$("#viewer .v-puzzle")) && !(await page.$(".puzzle-ov")));
  if (!(await page.isVisible("#viewer .v-more"))) await page.click("#viewer [data-action=viewer-more]"); await page.click("#viewer [data-action=toggle-puzzle]");
  await page.waitForFunction((id) => !JSON.parse(localStorage.getItem("daily-us-demo")).photos.find((p) => p.id === id).edit?.puzzle, mine.id);
  t("you can turn your puzzle lock off", true);
  await page.click("[data-action=viewer-close]");
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); const p = state.photos.find((x) => x.user_id === "demo-partner" && x.day === state.photos.find((y) => y.user_id === "demo-me").day); p.edit = { puzzle: true }; (await import("/js/app/views.js")).render(); });
  await openTile(1); await page.waitForSelector("#viewer [data-action=toggle-puzzle]", { state: "attached" }); // already solved on this phone
  if (!(await page.isVisible("#viewer .v-more"))) await page.click("#viewer [data-action=viewer-more]"); await page.click("#viewer [data-action=toggle-puzzle]");
  await page.waitForFunction(() => /Lock/.test(document.querySelector("#viewer [data-action=toggle-puzzle]")?.textContent));
  t("you can turn your partner's puzzle lock off", await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); return !state.photos.some((p) => p.edit?.puzzle); }));
  t("solved puzzles are kept on your account", (await db()).marks?.some((m) => m.kind === "solved"));
  t("opened photos are kept on your account", (await db()).marks?.some((m) => m.kind === "seen") && (await db()).marks?.some((m) => m.kind === "since"));
  await page.click("#viewer [data-action=toggle-puzzle]");
  await page.waitForSelector("#viewer .v-puzzle");
  t("you can puzzle-lock your partner's photo (then you solve it)", (await db()).photos.find((p) => p.user_id === "demo-partner" && p.edit?.puzzle) && !(await db()).marks.some((m) => m.kind === "solved"));
});

section("reactions", async ({ page, t, go, db, img }) => {
  await go();
  await page.setInputFiles("input[data-pick]:not([capture])", img); await page.waitForSelector(".preview");
  await page.click("[data-action=post]"); await page.waitForSelector(".pair .tile-btn >> nth=1");
  await page.click(".actions .add-menu > summary");
  t("one Add button holds the photo choices", (await page.$$(".actions .btn")).length === 1 && (await page.$$eval(".actions .add-list .add-item", (a) => a.filter((x) => x.offsetHeight).length)) === 4);
  t("each choice's file picker stays inside its own row", await page.evaluate(() => [...document.querySelectorAll(".add-item input")].every((i) => {
    const a = i.getBoundingClientRect(), r = i.closest(".add-item").getBoundingClientRect();
    return a.top >= r.top - 1 && a.bottom <= r.bottom + 1;
  })));
  await page.click(".actions .add-menu > summary");
  t("tapping Add again closes it", !(await page.$eval(".actions .add-menu", (d) => d.open)));
  await page.click(".notes-menu > summary");
  t("one Love notes button holds the note choices", (await page.$$eval(".notes-menu .add-item", (a) => a.filter((x) => x.offsetHeight).length)) >= 2);
  await page.click(".notes-menu > summary");
  t("heart on your photo when Sam reacts, gone once you open it", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"); const { render } = await import("/js/app/views.js"); const { today } = await import("/js/app/helpers.js");
    const p = state.photos.find((x) => x.user_id === state.userId && x.day === today());
    state.reactions.push({ id: "rx-old", user_id: "demo-partner", item_id: p.id, item_kind: "main", emoji: "😂", created_at: new Date(Date.now() - 86400000).toISOString() });
    render();
    const oldOnes = !!document.querySelector(`.pair .new-heart[data-new-react="${p.id}"]`); // from before the update: no heart
    state.reactions.push({ id: "rx-new", user_id: "demo-partner", item_id: p.id, item_kind: "main", emoji: "😍", created_at: new Date(Date.now() + 1000).toISOString() });
    render();
    const before = !!document.querySelector(`.pair .new-heart[data-new-react="${p.id}"]`);
    document.querySelectorAll(".pair .tile-btn")[0].click();
    await new Promise((r) => setTimeout(r, 300));
    const after = !!document.querySelector(`.new-heart[data-new-react="${p.id}"]`);
    (await import("/js/app/viewer.js")).closeViewer?.();
    return !oldOnes && before && !after;
  }));
  await page.click(".pair .tile-btn >> nth=1"); await page.waitForSelector("#viewer.open");
  const mine = async () => (await db()).reactions.filter((r) => r.user_id === "demo-me");
  t("reaction buttons use their Look style", await page.evaluate(async () => {
    const { setLook } = await import("/js/features/look.js"); const { renderViewer } = await import("/js/app/viewer.js");
    setLook("reacts", "satin"); renderViewer();
    const rx = document.querySelector('#viewer [data-action=react][data-emoji="😍"] .rx');
    const ok = !!rx && getComputedStyle(rx).backgroundImage.includes("reacts-satin");
    setLook("reacts", "plain"); renderViewer();
    return ok && !document.querySelector("#viewer .rx");
  }));
  t("your partner's reactions show in the style they picked; yours in yours, and yours is saved for them", await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { setLook } = await import("/js/features/look.js");
    const { renderViewer, viewer } = await import("/js/app/viewer.js"), { shareReactLook } = await import("/js/app/reactions.js");
    const item = viewer.items[viewer.index], added = [{ id: "rl1", item_id: item.id, user_id: "demo-partner", emoji: "😍" }, { id: "rl2", item_id: item.id, user_id: "demo-me", emoji: "😂" }];
    state.reactions.push(...added); state.reactLooks = { "demo-partner": "pink", "demo-me": "pink" };
    setLook("reacts", "satin"); shareReactLook(); renderViewer();
    const spans = [...document.querySelectorAll("#viewer .who-reacted > span")];
    const theirs = spans.find((x) => !/You/.test(x.querySelector("b").textContent)), ours = spans.find((x) => /You/.test(x.querySelector("b").textContent));
    const ok = theirs?.querySelector(".rx.rx-pink") && getComputedStyle(theirs.querySelector(".rx")).backgroundImage.includes("reacts-pink")
      && ours?.querySelector(".rx:not(.rx-pink)") && getComputedStyle(ours.querySelector(".rx")).backgroundImage.includes("reacts-satin")
      && JSON.parse(localStorage.getItem("daily-us-demo")).members.find((m) => m.user_id === "demo-me").reacts_look === "satin";
    state.reactions = state.reactions.filter((r) => !added.includes(r)); setLook("reacts", "plain"); renderViewer();
    return !!ok;
  }));
  await page.click('#viewer [data-action=react][data-emoji="❤️"]');
  await page.fill("#viewer .comment-form input", "Gorgeous 😍"); await page.click("#viewer .comment-form button[type=submit]");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).reactions.some((r) => r.comment === "Gorgeous 😍"));
  t("heart + comment", (await mine()).some((r) => r.emoji === "❤️"));
  t("the viewer shows who reacted above the photo's line, with no counts on the buttons", await page.evaluate(() => {
    const w = document.querySelector("#viewer .v-bottom > .who-reacted");
    return !!w && /You/.test(w.textContent) && w.nextElementSibling?.querySelector("b") && !document.querySelector("#viewer .react-btn small");
  }));
  await page.click("#viewer [data-action=comment-hide]"); await page.fill("#viewer .comment-form input", "Secret 🤫"); await page.click("#viewer .comment-form button[type=submit]");
  await page.waitForSelector("#viewer .c-steam.ready");
  t("box empty after sending", (await page.inputValue("#viewer .comment-form input")) === "");
  t("sent once", (await db()).reactions.filter((r) => r.comment === "Secret 🤫").length === 1);
  t("hidden comment saved blurred", (await db()).reactions.some((r) => r.comment === "Secret 🤫" && r.blur));
  t("🔒 turns off after sending", (await page.getAttribute("#viewer [data-action=comment-hide]", "aria-pressed")) === "false");
  await page.click("#viewer .c-steam canvas"); t("a tap doesn't show it", !!(await page.$("#viewer .c-steam")));
  const cs = await page.$eval("#viewer .c-steam", (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  for (const f of [.2, .5, .8]) { await page.mouse.move(cs.x + 2, cs.y + cs.h * f); await page.mouse.down(); await page.mouse.move(cs.x + cs.w - 2, cs.y + cs.h * f, { steps: 10 }); await page.mouse.up(); }
  await page.waitForFunction(() => !document.querySelector("#viewer .c-steam"));
  t("wiping the steam shows it", true);
  await page.click("[data-action=viewer-close]"); await page.click(".pair .tile-btn >> nth=1"); await page.waitForSelector("#viewer.open");
  t("locks again after leaving the photo", !!(await page.$("#viewer .c-steam")));
  await page.evaluate(() => { const b = document.querySelector('#viewer [data-action=react][data-emoji="🔥"]'); b.click(); b.click(); });
  await page.waitForTimeout(300);
  t("double tap saves one", (await mine()).filter((r) => r.emoji === "🔥").length === 1);
  await page.click("#viewer [data-action=react-voice]"); await page.waitForSelector(".recorder");
  await page.click("[data-rec=toggle]"); await page.waitForTimeout(500); await page.click("[data-rec=toggle]");
  await page.click("[data-rec=save]");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).reactions.some((r) => r.audio_path));
  t("voice reaction", true);
  await page.click('#viewer [data-action=react][data-emoji="❤️"]');
  t("heart taps off", await page.waitForFunction(() => !JSON.parse(localStorage.getItem("daily-us-demo")).reactions.some((r) => r.user_id === "demo-me" && r.emoji === "❤️")).then(() => true, () => false));
}, { media: true });

section("memories", async ({ page, t, go, db }) => {
  await go();
  // your partner adds to an earlier day: a pop-up on opening, and the notification opens it
  const earlier = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js");
    const day = state.photos.filter((p) => p.user_id === "demo-partner" && p.day < today()).map((p) => p.day).sort().pop();
    const src = state.photos.find((p) => p.user_id === "demo-partner" && p.day === day);
    state.extras.push({ id: "late-1", user_id: "demo-partner", day, caption: "", path: src.path, created_at: new Date(Date.now() + 2000).toISOString() });
    return day;
  });
  await page.evaluate(async () => (await import("/js/app/earlier-new.js")).showEarlierNew());
  await page.waitForSelector("#overlay .earlier-new");
  t("pop-up names the earlier day", await page.$eval("#overlay .earlier-new h2", (h) => /added a photo to \w+ \d+/.test(h.textContent)));
  await page.click("#overlay .earlier-new .btn.primary"); await page.waitForSelector("#viewer");
  t("See it opens the photo", !(await page.$("#overlay .earlier-new")));
  await page.click("[data-action=viewer-close]");
  t("pops up only once", await page.evaluate(async () => { await (await import("/js/app/earlier-new.js")).showEarlierNew(); return !document.querySelector("#overlay .earlier-new"); }));
  await page.evaluate(async (day) => (await import("/js/app/earlier-new.js")).openNewOn(day), earlier);
  await page.waitForSelector("#overlay.open, #viewer");
  t("tapping the notification opens that day", true);
  await page.evaluate(async () => { const v = document.querySelector("[data-action=viewer-close]"); if (v) v.click(); (await import("/js/app/compose.js")).closeOverlay(); });
  await page.click("[data-tab=memories]"); await page.waitForSelector("[data-action=open-day]");
  t("milestones", !!(await page.$(".ms-head")));
  await page.click(".review-card"); await page.waitForSelector("#review .rv-slide.on");
  t("year in review plays: the year, loved photos, months, moods", await page.evaluate(() => !!document.querySelector("#review .rv-intro") && !!document.querySelector("#review .rv-photo") && !!document.querySelector("#review .rv-months figure") && !!document.querySelector("#review .rv-moods")));
  await page.click("#review [data-rv=close]");
  t("year in review closes", !(await page.$("#review")));
  t("milestones you don't have yet show too", await page.$$eval(".ms-row .badge", (b) => b.length) === 16 && await page.$$eval(".ms-row .badge.next", (b) => b.length) > 1);
  await page.evaluate(() => document.querySelector(".ms-row .badge.next").click());
  t("tapping a badge shows how close you are", /of \d/.test(await page.$eval(".ms-page", (e) => e.innerText).catch(() => "")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  await page.evaluate(() => document.querySelector(".ms-row .badge:not(.next)").click());
  t("an earned badge shows the day it was earned", /Earned 🎉 on \w+ \d+, \d{4}/.test(await page.$eval(".ms-status", (e) => e.innerText).catch(() => "")), await page.$eval(".ms-status", (e) => e.innerText).catch(() => ""));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  // her cycle: logged in Settings, shown on the month when switched on
  await page.click("[data-tab=settings]"); await page.waitForSelector(".cycle-settings");
  await page.evaluate(() => document.querySelector(".cycle-settings h2").click());
  const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  await page.fill("[data-cycle-date]", ago(30)); await page.click("[data-action=cycle-add]"); await page.waitForSelector(".cy-chip");
  await page.fill("[data-cycle-date]", ago(2)); await page.click("[data-action=cycle-add]"); await page.waitForFunction(() => document.querySelectorAll(".cy-chip").length === 2);
  t("cycle logged", (await db()).cycle_starts?.length === 2);
  const thisMonth = () => page.evaluate(() => { const d = new Date(), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; document.querySelector(`.recaps [data-action=open-recap][data-key="${k}"]`).click(); }); // later months show while the cycle does
  await page.click("[data-tab=memories]"); await page.click("[data-action=mem-view][data-view=months]"); await thisMonth();
  t("cycle hidden until switched on", !(await page.$("#overlay .cal-cell[class*=cy-]")));
  await page.click("#overlay [data-action=recap-all]"); await page.waitForTimeout(700);
  t("the photo count jumps to all the photos", await page.$eval("#overlay .recap-all", (h) => { const r = h.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight / 2; }));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  await page.click("[data-tab=settings]"); await page.waitForSelector("[data-cycle-show]");
  await page.check("[data-cycle-show]", { force: true });
  await page.click("[data-tab=memories]"); await thisMonth(); await page.waitForSelector("#overlay .month-grid .cal-cell.cy-period");
  t("the month starts on Sunday", await page.evaluate(() => { const cells = [...document.querySelectorAll("#overlay .month-grid > *")].filter((c) => !c.classList.contains("wk-letter")); const blanks = cells.findIndex((c) => c.innerHTML.trim()); const n = new Date(); return document.querySelector("#overlay .month-grid .wk-letter")?.textContent === "S" && blanks === new Date(n.getFullYear(), n.getMonth(), 1).getDay(); }));
  t("the photo month itself shows period days, with what the marks mean", await page.evaluate(() => !!document.querySelector("#overlay .month-grid .cal-cell.cy-period .cy-mark") && !!document.querySelector("#overlay .cy-key")));
  t("no separate cycle card", !(await page.$("#overlay .cycle-card")));
  await page.evaluate(() => document.querySelector(".period-nav [data-action=period-go]:last-child").click()); await page.waitForSelector("#overlay .month-grid .cal-cell.cy-ovulation .cy-mark", { state: "attached" });
  t("next month shows fertile days and ovulation", !!(await page.$("#overlay .month-grid .cal-cell.cy-fertile")));
  await page.evaluate(() => document.querySelector(".sheet-head [data-action=close-overlay]").click());
  t("only she can log it", await page.evaluate(async () => { const { api } = await import("/js/app/state.js"); const d = JSON.parse(localStorage.getItem("daily-us-demo")); d.cycle_starts.forEach((r) => { r.user_id = "demo-partner"; }); localStorage.setItem("daily-us-demo", JSON.stringify(d)); api.db = d; try { await api.addCycleStart("2026-01-01"); return false; } catch { return true; } }));
  // month → mood calendar → day note
  await page.click("[data-action=mem-view][data-view=months]");
  await thisMonth();
  await page.waitForSelector(".sheet .mood-grid");
  await page.click(".sheet button.mood-cell >> nth=2"); await page.waitForSelector("[data-action=day-note-edit]");
  await page.click("[data-action=day-note-edit]"); await page.fill("#day-note-text", "Ramen at our spot 🍜");
  await page.click("[data-action=day-note-draw]"); await page.waitForSelector(".draw-pad canvas");
  t("pad says Done", (await page.textContent("[data-dp=send]")).trim() === "Done");
  { const box = await (await page.$(".draw-pad canvas")).boundingBox();
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3); await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.6, { steps: 8 }); await page.mouse.up(); }
  await page.click("[data-dp=send]"); await page.waitForSelector("#day-note.editing .day-note-drawing canvas");
  t("typing kept after drawing", (await page.inputValue("#day-note-text")) === "Ramen at our spot 🍜");
  await page.click("[data-action=day-note-save]");
  await page.waitForFunction(() => /Ramen/.test(document.getElementById("day-note")?.textContent));
  t("day note saved", true);
  await page.waitForSelector("#day-note:not(.editing) .day-note-drawing canvas");
  t("drawing on the day note", true);
  await page.click("#day-note [data-action=day-note-view-drawing]"); await page.waitForSelector(".draw-view canvas");
  t("drawing opens", true); await page.click("[data-dv=close]"); await page.waitForSelector(".draw-view", { state: "detached" });
  await page.click("[data-action=day-back]"); await page.waitForSelector(".sheet .mood-grid");
  t("note marker on calendar", (await page.$$(".sheet .mood-note")).length === 1);
  await page.click(".sheet-head [data-action=close-overlay]");
  // trips
  await page.click("[data-action=mem-view][data-view=trips]"); await page.waitForSelector(".trip-card");
  t("Portugal trip", /Portugal/.test(await page.textContent(".trip-card")));
  await page.click("[data-action=new-trip]");
  const day = new Date().toLocaleDateString("en-CA");
  await page.fill("[data-trip-form] input[name=name]", "Weekend away");
  await page.fill("[data-trip-form] input[name=start_day]", day); await page.fill("[data-trip-form] input[name=end_day]", day);
  await page.click("[data-trip-form] button[type=submit]");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo")).trips.some((x) => x.name === "Weekend away"));
  t("new trip", true);
  await page.click(".sheet-head [data-action=close-overlay]").catch(() => {});
  // day sheet opens the viewer
  await page.click("[data-action=mem-view][data-view=days]"); await page.click("[data-action=open-day] >> nth=1");
  await page.waitForSelector("#overlay.open .tile-btn, #overlay.open .thumb");
  await page.click("#overlay.open .tile-btn, #overlay.open .thumb >> nth=0"); await page.waitForSelector("#viewer.open");
  t("day opens the viewer", true);
  // pups: tag the photo from the viewer, it joins the album; a funny moment saves
  await page.click("#viewer [data-action=pup-tag]"); await page.waitForSelector("#viewer .va.pup-on");
  const tagged = await page.evaluate(async () => (await import("/js/app/state.js")).state.pupTags[0]?.item_id);
  t("tagging a photo saves it", !!tagged && (await db()).pup_tags?.[0]?.item_id === tagged);
  await page.evaluate(async () => (await import("/js/app/viewer.js")).closeViewer());
  await page.click("#overlay.open .sheet-head [data-action=close-overlay]").catch(() => {});
  await page.click("[data-action=mem-view][data-view=pups]"); await page.waitForSelector(".pup-grid .pup-tile");
  t("it shows in the pups album", (await page.$$(".pup-tile")).length === 1);
  await page.click(".pup-tile"); await page.waitForSelector("#viewer.open");
  await page.evaluate(async () => (await import("/js/app/viewer.js")).closeViewer());
  await page.click("[data-action=pup-view][data-view=moments]"); await page.click("[data-action=pup-moment-new]");
  await page.fill("#overlay [data-pup-body]", "Stole a whole sock and ran laps with it");
  await page.click("#overlay [data-action=pup-moment-save]"); await page.waitForSelector(".pup-moment");
  t("a funny moment saves", /whole sock/.test(await page.textContent(".pup-moment")) && (await db()).pup_moments?.length === 1);
});

section("search", async ({ page, t, go, put }) => {
  await go();
  await page.evaluate(async () => { const { state } = await import("/js/app/state.js"); state.dayNotes = [...(state.dayNotes || []), { day: state.photos[0].day, body: "Pancakes at the diner" }]; });
  await page.click("[data-tab=memories]"); await page.click("[data-action=search]"); await page.waitForSelector("#search-q");
  await page.fill("#search-q", "walk home");
  t("finds captions, newest first, with the word marked", await page.evaluate(() => { const h = [...document.querySelectorAll("#overlay .search-hit")]; return h.length >= 2 && h.every((x) => /Walk home/i.test(x.textContent)) && !!h[0].querySelector("mark"); }));
  await page.fill("#search-q", "PANCAKES");
  t("finds “What we did”, any letter case", /Pancakes at the diner/.test(await page.textContent("#overlay .search-results")));
  await page.fill("#search-q", "december");
  t("finds by month", (await page.$$("#overlay .search-hit")).length > 0);
  await page.fill("#search-q", "zzzqq");
  t("says when there's nothing", /Nothing found/.test(await page.textContent("#overlay .search-results")));
  await page.fill("#search-q", "walk home"); await page.click("#overlay .search-hit >> nth=0");
  t("a result opens its day", !!(await page.waitForSelector("#overlay .detail").catch(() => null)));
  // your partner's photo today stays hidden until you've posted
  const hidden = await page.evaluate(async () => {
    const { state } = await import("/js/app/state.js"), { today } = await import("/js/app/helpers.js"), { openSearch, runSearch } = await import("/js/app/search.js");
    state.photos = state.photos.filter((p) => !(p.day === today() && p.user_id === state.userId));
    state.photos.push({ id: "sp-today", user_id: "demo-partner", day: today(), path: state.photos[0].path, caption: "Secret sunset", created_at: new Date().toISOString() });
    openSearch(); runSearch("secret sunset");
    return /Nothing found/.test(document.querySelector("#overlay .search-results").textContent);
  });
  t("your partner's photo today stays hidden until you've posted", hidden);
});

section("settings", async ({ page, t, go }) => {
  await go();
  await page.click("[data-tab=settings]"); await page.waitForSelector("[data-fold$=Theme]");
  t("both names at the top", /Guest[\s\S]*Sam/.test(await page.textContent(".us-names")));
  t("settings groups start closed", !(await page.isVisible("[data-action=theme]")) && (await page.$$(".card.fold.folded")).length >= 5);
  await page.click("[data-fold$=Theme]");
  t("tapping a title opens it", await page.isVisible("[data-action=theme][data-v=snowy]"));
  { const y = await page.evaluate(() => { window.scrollTo(0, 300); return window.scrollY; });
    await page.click("[data-tab=today]"); await page.click("[data-tab=settings]");
    t("coming back to a tab keeps your place", y > 100 && Math.abs((await page.evaluate(() => window.scrollY)) - y) < 2, `${y}`);
    await page.click("[data-tab=settings]");
    t("tapping the tab you're on goes to the top", (await page.evaluate(() => window.scrollY)) === 0); }
  await page.click("[data-action=theme][data-v=snowy]");
  t("snowy theme", (await page.evaluate(() => document.documentElement.dataset.theme)) === "snowy" && !!(await page.$("#snow")));
  await page.click("[data-action=theme][data-v=midnight]");
  t("midnight theme", (await page.evaluate(() => document.documentElement.dataset.theme)) === "midnight");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("daily-us-demo-prefs") || "{}")["daily-us-theme"] === "midnight", null, { timeout: 8000 });
  t("theme kept on your account", true);
  t("a setting changed on another phone comes over", await page.evaluate(async () => {
    const { applyPrefs } = await import("/js/app/prefs.js");
    applyPrefs({ "daily-us-theme": "snowy", "daily-us-lock-tries": "x" });
    return localStorage.getItem("daily-us-theme") === "snowy" && document.documentElement.dataset.theme === "snowy" && localStorage.getItem("daily-us-lock-tries") !== "x";
  }));
  t("stays open while you change it", await page.isVisible("[data-action=theme][data-v=snowy]"));
  await page.click("[data-fold$=Theme]");
  t("tapping it again closes it", !(await page.isVisible("[data-action=theme]")));
  await page.evaluate(() => localStorage.setItem("daily-us-milestones-seen", "[]"));
  await page.click("[data-action=refresh]"); await page.waitForSelector(".confetti", { timeout: 5000 }).catch(() => {});
  t("milestone celebration", !!(await page.$(".confetti")));
  t("version shown", (await page.textContent("main")).includes(VERSION));
  // the problem log: a crash shows up there (with the phone and version), a dropped connection doesn't
  await page.evaluate(async () => { const { reportError } = await import("/js/app/errors.js"); reportError("crash", new Error("test boom")); reportError("crash", new TypeError("Failed to fetch")); });
  await page.click("[data-action=problem-log]"); await page.waitForSelector("#overlay .pl-row");
  const log = await page.textContent("#overlay .problem-log");
  t("problem log shows a crash, with where and the phone", /Crash\s+test boom/.test(log) && /iPhone|Android/.test(log) && /v\d+/.test(log));
  t("a dropped connection isn't logged", !/Failed to fetch/.test(log));
});

// A dropped connection never loses anything: the bugs that carried through versions 1–108.
section("dropped", async ({ page, t, go, img }) => {
  await go();
  const app = (fn, arg) => page.evaluate(fn, arg);
  // a list that can't be read keeps what's showing
  const kept = await app(async () => {
    const { api, state } = await import("/js/app/state.js"); const { refresh } = await import("/js/app/data.js");
    const before = state.notes.length, real = api.list; api.list = async () => { throw new Error("Load failed"); };
    await refresh(); api.list = real; return [before, state.notes.length, state.countdowns.length];
  });
  t("notes and countdowns stay when a refresh drops", kept[0] > 0 && kept[1] === kept[0] && kept[2] > 0, kept.join("/"));
  // Refresh doesn't say "Up to date" when it failed
  await page.click("[data-tab=settings]");
  await app(async () => { const { api } = await import("/js/app/state.js"); window.__members = api.listMembers; api.listMembers = async () => { throw new Error("Load failed"); }; });
  await page.click("[data-action=refresh]"); await page.waitForTimeout(150);
  t("failed refresh isn't 'Up to date'", !/Up to date/.test(await page.textContent("#toast")), await page.textContent("#toast"));
  await app(async () => { const { api } = await import("/js/app/state.js"); api.listMembers = window.__members; });
  // old milestones never celebrate twice
  const seen = await app(async () => { localStorage.setItem("daily-us-milestones-seen", '["old-one"]'); (await import("/js/app/cards.js")).celebrateMilestones(); return JSON.parse(localStorage.getItem("daily-us-milestones-seen")); });
  t("seen milestones stay seen", seen.includes("old-one"), JSON.stringify(seen));
  // a post that fails keeps the photo and caption
  await page.click("[data-tab=today]");
  await app(async () => { const { api } = await import("/js/app/state.js"); const real = api.uploadPhoto.bind(api); api.uploadPhoto = async () => { api.uploadPhoto = real; throw new Error("Load failed"); }; });
  await page.setInputFiles("input[data-pick]:not([capture])", img); await page.waitForSelector(".preview");
  await page.fill("#caption", "Sunset walk"); await page.check("[data-blur-for=draft]");
  await page.click("[data-action=post]");
  await page.waitForFunction(() => document.querySelector("#overlay.open #caption")?.value === "Sunset walk");
  t("failed post keeps photo, caption, blur", await page.isChecked("[data-blur-for=draft]"));
  await page.click("[data-action=post]"); await page.waitForSelector(".pair .tile-btn");
  t("second try shares it", true);
  // an edit that fails keeps the changes
  await app(async () => { const { api } = await import("/js/app/state.js"); const real = api.updateItem.bind(api); api.updateItem = async () => { api.updateItem = real; throw new Error("Load failed"); }; });
  await page.evaluate(() => document.querySelector(".pair .tile-btn").click()); await page.waitForSelector("#viewer.open");
  await page.click("#viewer [data-action=edit-item]"); // tapping it to open already shows a blurred photo
  await page.waitForSelector("#edit-caption"); await page.fill("#edit-caption", "Sunset walk 🌅");
  await page.click("[data-action=edit-save]");
  await page.waitForFunction(() => document.querySelector("#overlay.open #edit-caption")?.value === "Sunset walk 🌅");
  t("failed edit keeps the changes", true);
  await page.click("[data-action=edit-cancel]");
  // added photos that fail stay in the review sheet
  await app(async () => { const { api } = await import("/js/app/state.js"); const real = api.uploadExtra.bind(api); let n = 0; api.uploadExtra = async (x) => { if (++n === 2) { api.uploadExtra = real; throw new Error("Load failed"); } return real(x); }; });
  await page.setInputFiles("input[data-pick-extra]:not([capture])", [img, img, img]); await page.waitForSelector("#overlay .review-grid");
  await page.click("#overlay .btn.primary[data-action=extras-add]");
  await page.waitForFunction(() => /2 photos/.test(document.querySelector("#overlay.open .sheet-head b")?.textContent || ""));
  t("failed add keeps the rest", true);
  // a trip delete that fails keeps the trip
  await app(async () => { const { api } = await import("/js/app/state.js"); const real = api.remove.bind(api); api.remove = async () => { api.remove = real; throw new Error("Load failed"); }; });
  await page.click("#overlay [data-action=extras-cancel]");
  await page.click("[data-tab=memories]"); await page.click("[data-action=mem-view][data-view=trips]"); await page.click(".trip-card");
  await page.click("#overlay [data-action=delete-trip]");
  t("failed delete keeps the trip", await app(async () => (await import("/js/app/state.js")).state.trips.length === 1));
});

// The real NOAA, only with --live.
section("noaa-live", async ({ page, t, go }) => {
  await go();
  const r = await page.evaluate(async ([lat, lng]) => { const w = await import("/js/features/weather.js"); return w.weatherAt(lat, lng); }, [TEST_SPOT.latitude, TEST_SPOT.longitude]);
  t("NOAA answers", !!r, "no answer");
  t("town is Maple Grove, FL", r?.town === "Maple Grove, FL", r?.town);
  t("has temp, hi/lo, rain", [r?.temp, r?.hi, r?.lo, r?.rain].every((n) => typeof n === "number"), JSON.stringify(r));
}, { live: true });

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
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const errors = [], checks = [];
  const noise = opts.sw ? null : /reading 'update'/; // Playwright's blocked service worker has no update(); phones do
  const watch = (p) => { p.on("pageerror", (e) => errors.push(`${e.message} @ ${(e.stack || "").split("\n").find((l) => /\.js/.test(l))?.trim().replace(base, "") || "?"}`)); p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    if (noise) p.removeAllListeners("pageerror"), p.on("pageerror", (e) => !noise.test(e.message) && errors.push(`${e.message} @ ${(e.stack || "").split("\n").find((l) => /\.js/.test(l))?.trim().replace(base, "") || "?"}`)); p.on("dialog", (d) => d.accept()); };
  watch(page); ctx.on("page", watch);
  const t = (label, pass, got = "") => checks.push({ label, pass: !!pass, got });
  const go = async () => { await page.goto(`${base}/?demo`); await page.waitForSelector(".tabbar", { timeout: 15000 }); }; // each section has its own fresh phone
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem("daily-us-demo")));
  const put = (change) => page.evaluate((src) => { const d = JSON.parse(localStorage.getItem("daily-us-demo")); (0, eval)(src)(d); localStorage.setItem("daily-us-demo", JSON.stringify(d)); }, change.toString());
  const t0 = Date.now(); let crash = null;
  try { await fn({ ctx, page, t, go, db, put, img, base }); }
  catch (e) { crash = e.message.split("\n")[0]; }
  if ((flag("shots") || crash) && !page.isClosed()) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }).catch(() => {}); }
  await ctx.close();
  if (errors.length) checks.push({ label: "no page errors", pass: false, got: [...new Set(errors)].slice(0, 3).join(" | ") });
  return { name, checks, crash, ms: Date.now() - t0 };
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
  rules: { "no-undef": "error", "no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }], "no-redeclare": "error", "no-dupe-keys": "error", "no-import-assign": "error" } }];`);
  fs.rmSync(path.join(dir, "src"), { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, "js"), path.join(dir, "src"), { recursive: true, filter: (f) => !f.includes(`${path.sep}vendor`) }); // eslint only lints under its own folder
  try { execSync("npx eslint src", { cwd: dir, stdio: "pipe" }); return { name: "lint", checks: [{ label: "eslint", pass: true }], ms: 0 }; }
  catch (e) { return { name: "lint", checks: [{ label: "eslint", pass: false, got: String(e.stdout).trim().split("\n").filter((l) => /error|warning/.test(l)).slice(0, 5).join(" | ") }], ms: 0 }; }
}

(async () => {
  if (flag("list")) return console.log(Object.keys(sections).join(" "));
  const names = (only.length ? only : Object.keys(sections)).filter((n) => sections[n] && (!sections[n].opts.live || flag("live") || only.includes(n)));
  const unknown = only.filter((n) => !sections[n]); if (unknown.length) console.log(`unknown: ${unknown.join(", ")} (try --list)`);
  const server = await serve(); const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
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
