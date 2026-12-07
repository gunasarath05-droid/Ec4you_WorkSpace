/*
 * Workspace EC4U service worker.
 * - Pages, API calls and server actions always go to the network: nothing signed-in is cached
 *   on the phone (tasks, chat, attendance stay private and fresh).
 * - Build files (/_next/static), icons and animations are cached (cache-first) so the app opens fast.
 * - If a page can't load because there's no connection, /offline.html is shown instead.
 * Bump VERSION when this file changes so old caches are cleared.
 */
const VERSION = "ec4u-v1";
const STATIC = `${VERSION}-static`;
const PRECACHE = ["/offline.html", "/pwa/icon-192.png", "/pwa/mark.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isStaticAsset = (url) =>
  url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/pwa/") || url.pathname.startsWith("/brand/") || url.pathname.startsWith("/anim/");

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; // server actions, chat posts: untouched
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // fonts etc.: browser default

  if (req.mode === "navigate") {
    // Network only; offline page when there's no connection.
    event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
  // Everything else (API, RSC data, images from other routes): straight to the network.
});
