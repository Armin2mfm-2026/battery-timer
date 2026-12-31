// —————— Service Worker for VoltGuard Pro PWA ——————
// Pre-caches core locale bundles and Terms & Conditions documents
// so that first-time offline/spotty mobile launches never render blank modals.

const CACHE_NAME = 'voltguard-pwa-v1.0.0';
const PRECACHE_URLS = [
  // Root HTML
  '/',

  // Core application shell (index.html handled by Vite index.html)
  '/index.html',

  // Locale bundles - one per supported language
  '/locales/en/common.json',
  '/locales/fa/common.json',
  '/locales/it/common.json',
  '/locales/es/common.json',
  '/locales/zh/common.json',
  '/locales/fr/common.json',
  '/locales/de/common.json',
  '/locales/ar/common.json',
  '/locales/ja/common.json',
  '/locales/pt/common.json',

  // Terms & Conditions documents (versioned)
  // These are referenced by the onboarding gate; we pre-cache the v1.0.0 versions
  '/legal/terms.en.v1.0.0.md',
  '/legal/terms.fa.v1.0.0.md',
  '/legal/terms.it.v1.0.0.md',
  '/legal/terms.es.v1.0.0.md',
  '/legal/terms.zh.v1.0.0.md',
  '/legal/terms.fr.v1.0.0.md',
  '/legal/terms.de.v1.0.0.md',
  '/legal/terms.ar.v1.0.0.md',
  '/legal/terms.ja.v1.0.0.md',
  '/legal/terms.pt.v1.0.0.md',
];

// Install event: precache all assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_URLS).then(() => {
        // Force the waiting service worker to become the active service worker
        self.skipWaiting();
      });
    }).catch((err) => {
      console.error('Failed to precache:', err);
    })
  );
});

// Activate event: clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            return caches.delete(name);
          }
        })
      );
    }).then(() => {
      // Take control of the page immediately
      self.clients.claim();
    })
  );
});

// Fetch event: serve precached assets, fall back to network
self.addEventListener('fetch', (event) => {
  // Only handle same-origin requests for our app shell and assets
  if (!event.request.url.startsWith(self.location.origin)) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }

      // For HTML documents, try network first for fresh content
      if (event.request.headers.get('Accept')?.includes('text/html')) {
        return fetch(event.request).then((networkResponse) => {
          // Don't cache HTML responses that are error pages
          if (networkResponse.ok) {
            return networkResponse;
          }
        });
      }

      // For other assets (JSON, MD, etc.), use cache-first
      return fetch(event.request);
    }).catch(() => {
      // If everything fails, for navigation requests show offline fallback
      if (event.request.mode === 'navigate' || (event.request.method === 'GET' && event.request.headers.accepts?.includes('text/html'))) {
        return caches.match('/index.html');
      }
    })
  );
});