// Caches the app shell so Daily Us opens instantly and offline.
// Bump VERSION whenever you change app files so phones pick up the update.
const VERSION = "daily-us-v3";
const SHELL = [
  "./", "./index.html", "./styles.css", "./app.js", "./backend.js", "./config.js",
  "./supabase.js", "./manifest.webmanifest",
  "./icon-192.png", "./apple-touch-icon.png",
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
    fetch(event.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }).then((r) => r || caches.match("./index.html")))
  );
});
