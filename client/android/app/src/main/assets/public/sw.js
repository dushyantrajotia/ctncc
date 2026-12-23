// CT NCC Portal Service Worker - Auto-Updating Network-First Strategy
const CACHE_NAME = 'ctncc-portal-v1';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/ncc_logo.png',
  '/ct_university.png',
  '/default-avatar.svg'
];

self.addEventListener('install', (event) => {
  // Activate new service worker immediately without waiting
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch((err) => {
      console.warn('[SW] Core assets pre-caching skipped/failed:', err);
    })
  );
});

self.addEventListener('activate', (event) => {
  // Purge outdated caches and claim clients immediately
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Bypass API requests, uploads, exports, non-GET methods
  if (
    event.request.method !== 'GET' ||
    url.pathname.startsWith('/api') ||
    url.pathname.startsWith('/mark-') ||
    url.pathname.startsWith('/export-') ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  // Network-First for Navigation (HTML): Guarantees the user always sees the newest deployed website
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match('/index.html') || caches.match('/'))
    );
    return;
  }

  // Static Assets (scripts, styles, images): Network first with cache fallback
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return networkResponse;
      })
      .catch(() => caches.match(event.request))
  );
});
