// This worker controls only the public practice directory. Account pages and API data never enter this cache.
const cacheName = "fanzeno-kit-pairs-v19";
const files = [
  "index.html",
  "checked.js","world.js","players.js","records.js","studio.html","studio.css","studio-engine.js","studio.js","seasons.js","circuit.html","circuit.js","circuit-engine.js","honours.js","board.js","circuit.css","final.svg","rare.svg","oche.svg",
  "practice.css",
  "practice.js",
  "kit-pairs.js",
  "offline.js",
  "training.html",
  "training.js",
  "podium.html",
  "podium.css",
  "podium.svg",
  "podium.js",
  "podium-engine.js",
  "drills.js",
].map((file) => new URL(file, self.registration.scope).href);
async function validAsset(file, response) {
  if (!response?.ok || response.redirected) return false;
  const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (file.endsWith(".js")) return /^(?:application|text)\/(?:javascript|ecmascript)$/.test(type);
  if (file.endsWith(".css")) return type === "text/css";
  if (file.endsWith(".svg")) return type === "image/svg+xml";
  const title = file.endsWith("/studio.html") ? "Sports Studio" : file.endsWith("/circuit.html") ? "Match Circuit" : file.endsWith("/podium.html") ? "Podium Picks" : file.endsWith("/index.html") ? "Kit Pairs" : "Score School";
  return type === "text/html" && (await response.clone().text()).includes("<title>" + title + " · Fanzeno practice</title>");
}

async function download(cache, urls) {
  // Drain each response before starting another request. Waiting on multiple
  // unconsumed bodies can stall on constrained browser connections. Validate
  // the entire batch before publishing any of it to the practice cache.
  const responses = [];
  for (const file of urls) {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 5000);
    try {
      const response = await fetch(file, { cache: "reload", redirect: "error", signal: abort.signal });
      if (!(await validAsset(file, response))) throw new Error("Invalid practice asset: " + file);
      await response.clone().arrayBuffer();
      responses.push(response);
    } finally {
      clearTimeout(timeout);
    }
  }
  await Promise.all(urls.map((file, i) => cache.put(file, responses[i])));
}
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => download(cache, files)).then(() => self.skipWaiting()));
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

self.addEventListener("message", (event) => {
  if (event.data?.type !== "check-practice-pack" || !event.ports[0]) return;
  event.waitUntil((async () => {
    let ready = false;
    try {
      const cache = await caches.open(cacheName);
      const entries = await Promise.all(files.map(async (file) => validAsset(file, await cache.match(file))));
      const missing = files.filter((_, index) => !entries[index]);
      if (missing.length) {
        if (!event.data.repair) return;
        await download(cache, missing);
      }
      ready = true;
    } finally {
      event.ports[0].postMessage(ready);
    }
  })().catch(() => {}));
});
