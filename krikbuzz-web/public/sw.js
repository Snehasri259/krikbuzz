const CACHE_NAME = 'krikbuzz-live-v2';
const STATIC_ASSETS = [
  '/',
  '/matches',
  '/match/demo',
  '/krikbuzz-logo.svg',
  '/krikbuzz-logo-light.svg',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept Next.js build chunks — avoids stale chunk hydration errors across rebuilds
  if (url.pathname.startsWith('/_next/')) return;

  // Cache match snapshots (network-first) so the offline scorecard always has the latest saved state
  if (url.pathname.includes('/api/matches/') && url.pathname.endsWith('/snapshot')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Same-origin navigations & public assets: network-first with cache fallback
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok && (request.mode === 'navigate' || url.pathname.match(/\.(svg|png|jpg|ico|webmanifest)$/))) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(request).then((cached) => {
            if (cached) return cached;
            if (request.mode === 'navigate') return caches.match('/match/demo');
            return undefined;
          })
        )
    );
  }
});
