// Offline support for field use. Page loads (navigations) go to the network first, so a new
// deploy shows up on the next open; the cached copy is used when offline or after a short
// timeout on a weak signal. Other same-origin GETs (hashed assets, OCR engine + language data,
// see scripts/copy-ocr-assets.mjs) are served from cache and refreshed in the background.
// Changing this file makes the browser install the new worker; the cache name can stay.
const CACHE = "meter-reader-v1";
const NAV_TIMEOUT_MS = 4000;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// no-cache: revalidate with the server instead of reusing the browser's HTTP cache
// (GitHub Pages sends max-age=600).
function refresh(cache, req) {
  return fetch(req, { cache: "no-cache" }).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      if (req.mode === "navigate") {
        const network = refresh(cache, req);
        if (!cached) return network;
        const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), NAV_TIMEOUT_MS));
        return Promise.race([network.catch(() => cached), timeout]);
      }
      const network = refresh(cache, req).catch(() => cached);
      return cached || network;
    }),
  );
});
