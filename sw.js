// © 2026 The Daily Us Authors. All rights reserved. See LICENSE.
// Caches the app shell so Daily Us opens instantly and offline.
// Bump VERSION whenever you change app files so phones pick up the update.
const VERSION = "daily-us-v71";
const SHELL = [
  "./", "./index.html", "./styles.css", "./app.js", "./backend.js", "./recaps.js", "./editor.js", "./frames.js", "./recorder.js", "./slideshow.js", "./daily.js", "./filters.js", "./places.js", "./privacy.js", "./effects.js", "./draw.js", "./lock.js", "./mode.js", "./export.js", "./config.js",
  "./supabase.js", "./manifest.webmanifest",
  "./icon-192.png", "./apple-touch-icon.png",
  "./lock-pink2.webp", "./lock-satin2.webp", "./lock-pink2-thumb.webp", "./lock-satin2-thumb.webp",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== "daily-us-photos").map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  // Network first for the app shell (so updates arrive), cache as fallback offline.
  event.respondWith(
    fetch(event.request, { cache: "no-cache" }) // always check for a newer version
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }).then((r) => r || caches.match("./index.html")))
  );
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
  event.notification.close();
  const url = new URL(event.notification.data?.url || "./", self.registration.scope).href;
  event.waitUntil((async () => {
    // Opening the app clears every Daily Us notification and the icon badge
    (await self.registration.getNotifications()).forEach((n) => n.close());
    try { await self.navigator.clearAppBadge?.(); } catch {}
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of windows) {
      if (w.url.startsWith(self.registration.scope)) {
        await w.focus();
        w.postMessage({ type: "refresh" });
        return;
      }
    }
    await self.clients.openWindow(url);
  })());
});
