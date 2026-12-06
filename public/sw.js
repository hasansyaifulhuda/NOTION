const CACHE_NAME = "cloudnote-cache-v4";
const PRECACHE_URLS = [
  "/manifest.json",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
];
const STATIC_ASSET_PREFIXES = ["/showcase/"];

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
  // Never intercept cross-origin API calls (Supabase, Google Drive).
  if (url.origin !== self.location.origin) {
    return;
  }

  // Never intercept Next.js hashed chunks/data, API routes, HTML documents, or sw.js
  // so new Vercel deployments never hit stale chunk mismatches or cached auth state.
  const acceptHeader = request.headers.get("accept") || "";
  const isHtmlDocument =
    request.mode === "navigate" || acceptHeader.includes("text/html");
  if (
    isHtmlDocument ||
    url.pathname === "/sw.js" ||
    url.pathname.startsWith("/_next/") ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  const isStaticPwaAsset =
    PRECACHE_URLS.includes(url.pathname) ||
    STATIC_ASSET_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
  if (!isStaticPwaAsset) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === "basic") {
          const clone = response.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, clone))
            .catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        return new Response("Offline", {
          status: 503,
          statusText: "Offline",
        });
      })
  );
});
