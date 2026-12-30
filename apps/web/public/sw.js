// Luxeris service worker — installability + light offline support.
//
// Bumping CACHE_VERSION invalidates every old cache on the next activate, so
// stale assets never linger after a deploy. A `fetch` handler is intentionally
// present: Chromium requires one before it will fire `beforeinstallprompt`
// (the event that powers our custom "Install app" card on /login).
const CACHE_VERSION = "luxeris-v4"; // bumped: drop caches that held page data under /products/
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const OFFLINE_URL = "/offline";

// Paths that must NEVER be cached — authenticated areas, payment and the API.
// These mirror the app's no-store rules for authenticated areas.
const SENSITIVE = [
  /^\/api\//,
  /^\/account/,
  /^\/admin/,
  /^\/checkout/,
  /^\/login/,
  /^\/signup/,
  /^\/forgot-password/,
  /^\/reset-password/,
];

function isSensitive(pathname) {
  return SENSITIVE.some((re) => re.test(pathname));
}

function isStaticAsset(pathname) {
  return (
    // Files only. Not "/products/": that also matches product pages' data
    // requests, which must always come fresh from the network.
    pathname.startsWith("/assets/") || // Vite build output (content-hashed)
    /\.(?:js|css|woff2?|ttf|otf|png|jpe?g|gif|svg|webp|avif|ico)$/.test(pathname)
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(RUNTIME_CACHE).then((cache) => cache.add(OFFLINE_URL)),
  );
  // Take over without waiting for existing tabs to close.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.startsWith(CACHE_VERSION))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Let the browser handle anything cross-origin (CDNs, payment SDKs, etc.).
  if (url.origin !== self.location.origin) return;

  // Page navigations: network-first, falling back to cache, then the offline page.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          if (fresh.ok && !isSensitive(url.pathname)) {
            const cache = await caches.open(RUNTIME_CACHE);
            cache.put(request, fresh.clone());
          }
          return fresh;
        } catch {
          const cached = await caches.match(request);
          return cached || (await caches.match(OFFLINE_URL));
        }
      })(),
    );
    return;
  }

  // Never read or write the cache for sensitive sub-resources.
  if (isSensitive(url.pathname)) return;

  // Static assets: stale-while-revalidate (instant cache, refreshed in background).
  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(RUNTIME_CACHE);
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((res) => {
            if (res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })(),
    );
  }
});
