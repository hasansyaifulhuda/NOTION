const CACHE_NAME = "cloudnote-cache-v2";
const PRECACHE_URLS = [
  "/",
  "/manifest.json",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Never intercept cross-origin API calls (e.g. Supabase, Google Drive) so dynamic data is always live.
  if (url.origin !== self.location.origin) {
    return;
  }

  const acceptHeader = request.headers.get("accept") || "";
  const isHtmlDocument =
    request.mode === "navigate" || acceptHeader.includes("text/html");

  // Network-First strategy: HTML documents bypass stale HTTP cache so Vercel deployments appear immediately.
  const networkFetch = isHtmlDocument
    ? fetch(new Request(request, { cache: "no-cache" }))
    : fetch(request);

  event.respondWith(
    networkFetch
      .then((response) => {
        if (response && response.status === 200 && response.type === "basic") {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (isHtmlDocument) {
          const fallback = await caches.match("/");
          if (fallback) return fallback;
        }
        return new Response("Offline", {
          status: 503,
          statusText: "Offline",
        });
      })
  );
});
