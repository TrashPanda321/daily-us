// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Caches the app shell so Daily Us opens instantly and offline.
// Bump VERSION whenever you change app files so phones pick up the update.
const VERSION = "daily-us-v359";
const SHELL = [
  "./", "./index.html", "./manifest.webmanifest",
  "./css/01-base.css", "./css/02-layout.css", "./css/03-today.css", "./css/04-memories.css", "./css/05-photos.css", "./css/06-viewer.css", "./css/07-themes.css", "./css/08-effects.css", "./css/09-notes.css", "./css/10-chat.css", "./css/11-settings.css", "./css/12-look.css", "./css/13-surprises.css", "./css/14-lists.css", "./css/15-games.css", "./css/16-log-search.css", "./css/18-xmas.css", "./css/19-naughty.css", "./css/20-keyboard.css", "./css/20-covers.css",
  "./js/config.js", "./js/boot-check.js", "./js/main.js", "./js/mode.js", "./js/lock-start.js",
  "./js/app/arrange.js", "./js/app/earlier-new.js", "./js/app/review.js", "./js/app/letters.js", "./js/app/bucket.js", "./js/app/pups.js", "./js/app/event-photos.js", "./js/app/adventures.js", "./js/app/games.js", "./js/app/errors.js", "./js/app/fresh.js", "./js/app/photo-source.js", "./js/app/patch.js", "./js/app/search.js", "./js/app/know-questions.js", "./js/app/wyr-questions.js", "./js/app/quick-statements.js", "./js/app/rounds.js", "./js/app/blur.js", "./js/app/puzzles.js", "./js/app/marks.js", "./js/app/prefs.js", "./js/app/cards.js", "./js/app/chat.js", "./js/app/collage.js", "./js/app/cycle.js",
  "./js/app/compose.js", "./js/app/data.js", "./js/app/day.js", "./js/app/checkin.js", "./js/app/back.js", "./js/app/download.js",
  "./js/app/backup.js", "./js/app/restore.js", "./js/app/account.js", "./js/trusted.js", "./js/app/edit.js",
  "./js/app/events.js", "./js/app/extras.js", "./js/app/guard.js", "./js/app/helpers.js", "./js/app/media.js",
  "./js/app/mood-place.js", "./js/app/music.js", "./js/app/new-hearts.js", "./js/app/notes.js", "./js/app/push.js",
  "./js/app/reactions.js", "./js/app/save-photos.js", "./js/app/settings.js", "./js/app/slideshow.js",
  "./js/app/offline-ui.js", "./js/app/state.js", "./js/app/store.js", "./js/app/trips.js", "./js/app/viewer.js", "./js/app/views.js", "./js/app/voice.js",
  "./js/data/backend.js",
  "./js/data/shared.js",
  "./js/data/supabase-backend.js",
  "./js/data/demo-backend.js",
  "./js/data/offline.js",
  "./js/features/cover.js", "./js/features/puzzle.js", "./js/features/daily.js", "./js/features/old-questions.js", "./js/features/draw.js", "./js/features/editor.js", "./js/features/effects.js",
  "./js/features/export.js", "./js/features/filters.js", "./js/features/frames.js", "./js/features/lock.js", "./js/features/html.js",
  "./js/features/look.js", "./js/features/storage.js", "./js/features/draw-pad.js", "./js/features/draw-pad-tools.js", "./js/features/draw-pad-canvas.js", "./js/features/edit-render.js", "./js/features/editor-canvas.js", "./js/features/editor-panel.js", "./js/features/slide-music.js", "./js/features/lock-art.js", "./js/features/places.js", "./js/features/privacy.js", "./js/features/recaps.js", "./js/features/recorder.js",
  "./js/features/slideshow.js", "./js/features/weather.js", "./js/app/weather.js", "./js/app/native.js", "./js/app/update.js", "./js/app/widget.js", "./js/app/widget-art.js", "./js/app/widget-settings.js", "./js/app/widget-open.js", "./js/app/health.js", "./js/widget-main.js", "./widget.html", "./js/app/boards.js", "./js/app/xmas-tree.js", "./js/app/naughty.js", "./js/app/keyboard.js", "./js/app/keyboard-words.js", "./js/app/naughty-decks.js", "./js/app/weather-sayings.js", "./js/app/daily-lines.js", "./js/app/cover-kinds.js", "./js/app/cover-settings.js", "./js/game-main.js", "./game.html", "./css/17-game.css",
  "./js/vendor/supabase.js",
  "./icon-192.png", "./apple-touch-icon.png", "./fonts/great-vibes.woff2",
  "./lock-pink2.webp", "./lock-satin2.webp", "./lock-pink2-thumb.webp", "./lock-satin2-thumb.webp",
  "./art/icons-pink.webp", "./art/icons-satin.webp", "./art/icons2-pink.webp", "./art/icons2-satin.webp", "./art/icons3-pink.webp", "./art/icons3-satin.webp", "./art/icons4-pink.webp", "./art/icons4-satin.webp", "./art/icons5-pink.webp", "./art/icons5-satin.webp", "./art/icons6-pink.webp", "./art/icons6-satin.webp", "./art/icons7-pink.webp", "./art/icons7-satin.webp", "./art/icons8-pink.webp", "./art/icons8-satin.webp", "./art/weather-pink.webp", "./art/weather-satin.webp", "./art/extras-pink.webp", "./art/extras-satin.webp", "./art/extras2-pink.webp", "./art/extras2-satin.webp", "./art/extras3-pink.webp", "./art/extras3-satin.webp", "./art/extras4-pink.webp",
  "./art/extras4-satin.webp", "./art/extras5-pink.webp", "./art/extras5-satin.webp",
  "./art/emoji-pink.webp", "./art/emoji-satin.webp", "./art/bucket-pink.webp", "./art/bucket-satin.webp", "./art/puzzle-bg.webp", "./art/puzzle-finish.webp", "./art/puzzle-cover.webp", "./art/badges-pink.webp", "./art/badges-satin.webp",
  "./art/badges2-pink.webp", "./art/badges2-satin.webp", "./art/badges3-pink.webp", "./art/badges3-satin.webp",
  "./art/badges4-pink.webp", "./art/badges4-satin.webp", "./art/reacts-pink.webp", "./art/reacts-satin.webp",
  "./art/env-pink.webp", "./art/env-satin.webp", "./art/empty-pink.webp", "./art/empty-satin.webp",
  "./art/bg-pink.webp", "./art/bg-satin.webp", "./art/gift-lid.webp", "./art/gift-box.webp", "./art/chat-pink.webp", "./art/chat-satin.webp",
  "./art/bg-pink-thumb.webp", "./art/bg-satin-thumb.webp", "./art/chat-pink-thumb.webp", "./art/chat-satin-thumb.webp",
  "./art/empty-pink-thumb.webp", "./art/lock-key.webp", "./art/lock-steam.webp", "./art/key.webp", "./art/steam-love.webp", "./art/steam-day-love.webp", "./art/steam-day-miss-you.webp", "./art/steam-day-kiss-me.webp", "./art/steam-day-only-you.webp", "./art/steam-day-xoxo.webp", "./art/steam-day-all-yours.webp", "./art/steam-day-hey-babe.webp", "./art/key-day-love.webp", "./art/key-day-miss-you.webp", "./art/key-day-kiss-me.webp", "./art/key-day-only-you.webp", "./art/key-day-xoxo.webp", "./art/key-day-all-yours.webp", "./art/key-day-hey-babe.webp", "./art/empty-satin-thumb.webp",
];

// Kept for offline too, fetched in the background once this version has taken over (v358: 43 files were only kept once
// seen, and each update cleared them, so covers, holiday and widget backgrounds and the lock clips went missing offline).
// Not in SHELL, so a slow download never holds up an update; a check fails if a file the site serves is in neither.
const LATER = [
  "./art/cover-curtains.webp", "./art/cover-frost.webp", "./art/cover-letter.webp", "./art/cover-lipstick.webp", "./art/cover-petals.webp", "./art/cover-polaroid.webp",
  "./art/cover-scratch.webp", "./art/holiday-christmas.webp", "./art/holiday-easter.webp", "./art/holiday-halloween.webp", "./art/holiday-july4.webp",
  "./art/holiday-newyear.webp", "./art/holiday-stpatrick.webp", "./art/holiday-thanksgiving.webp", "./art/holiday-valentine.webp", "./art/key-turn.mp4",
  "./art/lock-pink-open.mp4", "./art/lock-satin-open.mp4", "./art/widget-christmas.webp", "./art/widget-easter.webp", "./art/widget-fall.webp", "./art/widget-flowers.webp",
  "./art/widget-gold.webp", "./art/widget-halloween.webp", "./art/widget-hanukkah.webp", "./art/widget-hearts.webp", "./art/widget-july4.webp", "./art/widget-newyear.webp",
  "./art/widget-ocean.webp", "./art/widget-snow.webp", "./art/widget-spring.webp", "./art/widget-stars.webp", "./art/widget-stpatrick.webp", "./art/widget-sunset.webp",
  "./art/widget-thanksgiving.webp", "./art/widget-valentine.webp", "./badge-96.png", "./icon-512.png", "./icon-maskable-512.png"
];

self.addEventListener("install", (event) => {
  // straight from the server, never an older copy the phone kept, so a new version is all new files
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== "daily-us-photos" && !k.startsWith("daily-us-backup")).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => caches.open(VERSION))
      .then((c) => Promise.all(LATER.map((u) => c.match(u).then((hit) => hit || fetch(new Request(u, { cache: "reload" }))
        .then((res) => (res.ok ? c.put(u, res) : null))).catch(() => null)))) // no service now: fetched when first shown, as before
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  // The app's own files open straight from this version's copy on the phone, so it starts at once.
  // New versions still arrive: the phone checks sw.js on every open, and a new one fetches all new files,
  // takes over and the page reloads into it (main.js).
  const navigate = event.request.mode === "navigate";
  // release.json says which version is out: always from the site, never kept (each check would add a copy, v340)
  if (url.pathname.endsWith("/release.json")) return;
  event.respondWith(
    caches.open(VERSION).then((c) => c.match(event.request, { ignoreSearch: navigate })).then((hit) => hit ||
      fetch(event.request, { cache: "no-cache" })
        .then((res) => {
          if (res.status === 200) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(event.request, copy)).catch(() => {}); } // never keep an error page as the offline copy
          return res;
        })
        .catch(() => caches.match(event.request, { ignoreSearch: true }).then((r) => r || caches.match("./index.html"))))
  );
});

// The app asks which version took over, so it only reloads when it's running older files.
self.addEventListener("message", (event) => {
  if (event.data === "version") event.ports[0]?.postMessage(VERSION);
});

// ---- Push notifications ----

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data?.text() }; }
  event.waitUntil((async () => {
    await self.registration.showNotification(data.title || "Daily Us", {
      body: data.body || "",
      icon: "icon-192.png",
      badge: "badge-96.png",
      tag: data.tag,
      renotify: !!data.tag,
      data: { url: data.url || "./" },
    });
    // Number on the app icon = notifications waiting
    try {
      const shown = await self.registration.getNotifications();
      await self.navigator.setAppBadge?.(shown.length || 1);
    } catch {}
    // Let an open copy of the app refresh straight away.
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    windows.forEach((w) => w.postMessage({ type: "refresh" }));
  })());
});

self.addEventListener("notificationclick", (event) => {
  if (event.notification.tag !== "reminder") event.notification.close();
  // a photo on an earlier day ("photo-<who>-<day>", "extras-<who>-<day>") opens that photo
  const day = (event.notification.tag || "").match(/^(?:photo|extras)-.+-(\d{4}-\d{2}-\d{2})$/)?.[1];
  const url = new URL(day ? `./?new=${day}` : event.notification.data?.url || "./", self.registration.scope).href;
  event.waitUntil((async () => {
    // Opening the app clears every Daily Us notification and the icon badge
    // (except the daily reminder: the app closes that once today's photo is in)
    (await self.registration.getNotifications()).forEach((n) => { if (n.tag !== "reminder") n.close(); });
    try { await self.navigator.clearAppBadge?.(); } catch {}
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of windows) {
      if (w.url.startsWith(self.registration.scope)) {
        await w.focus();
        w.postMessage({ type: "refresh", open: day });
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
