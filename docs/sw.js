// Offline support. Always tries the network first so you get the newest edition and
// the newest design, and falls back to the last copy saved on the device when offline.
const CACHE = "news-bites";
const SHELL = ["./", "index.html", "style.css", "app.js", "news.json", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;

  // Save files under their plain path (no ?v= or ?t=), so one copy of each is kept.
  const key = req.mode === "navigate" ? new URL("./", location.href).href : url.origin + url.pathname;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req, { cache: "no-store" });
      if (res.ok) await cache.put(key, res.clone());
      return res;
    } catch (err) {
      const saved = await cache.match(key);
      if (saved) return saved;
      throw err;
    }
  })());
});
