// This worker controls only the public practice directory. Account pages and API data never enter this cache.
const cacheName = "fanzeno-kit-pairs-v3";
const files = [
  "index.html",
  "practice.css",
  "practice.js",
  "kit-pairs.js",
  "offline.js",
  "training.html",
  "training.js",
  "drills.js",
].map((file) => new URL(file, self.registration.scope).href);
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll(files))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("fanzeno-kit-pairs-") && key !== cacheName)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  url.search = "";
  const key = url.href === self.registration.scope ? files[0] : url.href;
  if (files.includes(key)) {
    event.respondWith(
      caches
        .open(cacheName)
        .then(async (cache) => (await cache.match(key)) ?? fetch(event.request)),
    );
  }
});
