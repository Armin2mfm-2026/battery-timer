/* VoltGuard Pro service worker.
 * The app registers this worker relative to its configured deployment base.
 * Push delivery still requires a VAPID subscription flow and a server sender.
 */
const CACHE_NAME = 'voltguard-pro-runtime-v3';
const TUTORIAL_CACHE_PREFIX = 'voltguard-pro-tutorial-';
const TUTORIAL_MANIFEST_PATH = 'tutorial/manifest.json';

let tutorialCacheName = null;
let approvedTutorialPaths = new Set();
let settingsDatabasePromise;

const getScopeUrl = (relativePath) => new URL(relativePath, self.registration.scope);

// Loads the build-generated approved-media manifest and precaches only assets
// that carry explicit HITL approval. Pending/rejected files are never listed or
// cached, and any direct request for them is rejected by the fetch gate below.
const loadApprovedTutorialAssets = async () => {
  try {
    const manifestUrl = getScopeUrl(TUTORIAL_MANIFEST_PATH);
    const response = await fetch(manifestUrl, { cache: 'no-store' });
    if (!response.ok) {
      approvedTutorialPaths = new Set();
      return;
    }
    const manifest = await response.json();
    const version = String(manifest?.tutorialVersion || '1.0.0').replace(/[^A-Za-z0-9._-]/g, '-');
    tutorialCacheName = `${TUTORIAL_CACHE_PREFIX}${version}`;
    const paths = new Set();
    const urls = [];
    const assets = Array.isArray(manifest?.assets) ? manifest.assets : [];
    for (const asset of assets) {
      if (!asset || asset.status !== 'approved' || typeof asset.url !== 'string') continue;
      if (!/^tutorial\/[A-Za-z0-9._-]+$/.test(asset.url)) continue;
      const absoluteUrl = getScopeUrl(asset.url);
      paths.add(absoluteUrl.pathname);
      urls.push(absoluteUrl.href);
    }
    approvedTutorialPaths = paths;
    if (urls.length > 0 && tutorialCacheName) {
      const tutorialCache = await caches.open(tutorialCacheName);
      await tutorialCache.addAll(urls);
    }
  } catch (error) {
    approvedTutorialPaths = new Set();
    console.warn('[SW] Could not load approved tutorial media manifest:', error);
  }
};

const getSettingsDatabase = () => {
  if (!settingsDatabasePromise) {
    settingsDatabasePromise = new Promise((resolve, reject) => {
      let settled = false;
      const fail = (error) => {
        if (settled) return;
        settled = true;
        settingsDatabasePromise = undefined;
        reject(error);
      };
      let request;
      try {
        request = indexedDB.open('VoltGuardProDB', 1);
      } catch (error) {
        fail(error);
        return;
      }
      request.onupgradeneeded = (event) => {
        try {
          if (!request.result.objectStoreNames.contains('appState')) {
            request.result.createObjectStore('appState', { keyPath: 'id' });
          }
        } catch (error) {
          try {
            event.target.transaction?.abort();
          } catch (abortError) {
            console.error('Could not abort notification preferences database upgrade:', abortError);
          }
          fail(error);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        if (settled) {
          db.close();
          return;
        }
        settled = true;
        db.onversionchange = () => {
          db.close();
          settingsDatabasePromise = undefined;
        };
        resolve(db);
      };
      request.onerror = () => fail(request.error || new Error('Could not open notification preferences.'));
      request.onblocked = () => fail(new Error('Opening notification preferences was blocked by another database connection.'));
    });
  }
  return settingsDatabasePromise;
};

const arePushNotificationsEnabled = async () => {
  const db = await getSettingsDatabase();
  if (!db.objectStoreNames.contains('appState')) return false;

  return new Promise((resolve, reject) => {
    let enabled = false;
    let transaction;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      db.close();
      settingsDatabasePromise = undefined;
      reject(error);
    };
    try {
      transaction = db.transaction('appState', 'readonly');
      const snapshotRequest = transaction.objectStore('appState').get('main');
      snapshotRequest.onsuccess = () => {
        enabled = snapshotRequest.result?.data?.settings?.pushNotifications === true;
      };
      snapshotRequest.onerror = () => fail(snapshotRequest.error || new Error('Could not read notification preferences.'));
      transaction.oncomplete = () => {
        settled = true;
        resolve(enabled);
      };
      transaction.onerror = () => fail(transaction.error || new Error('Could not read notification preferences.'));
      transaction.onabort = () => fail(transaction.error || new Error('Reading notification preferences was aborted.'));
    } catch (error) {
      fail(error);
    }
  });
};

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await loadApprovedTutorialAssets();
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await loadApprovedTutorialAssets();
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(
          (key) =>
            key.startsWith('voltguard-pro-') &&
            key !== CACHE_NAME &&
            key !== tutorialCacheName
        )
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

// Runtime cache for same-origin app assets; network-first keeps deployed updates fresh.
// Approved tutorial media lives in a versioned cache and is only served after
// matching the build-generated approval manifest.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const tutorialRootPath = new URL('tutorial/', self.registration.scope).pathname;
  const tutorialManifestPath = getScopeUrl(TUTORIAL_MANIFEST_PATH).pathname;
  const isTutorialPath = url.pathname.startsWith(tutorialRootPath) && url.pathname !== tutorialManifestPath;

  event.respondWith((async () => {
    if (isTutorialPath) {
      if (!approvedTutorialPaths.has(url.pathname)) {
        await loadApprovedTutorialAssets();
      }
      if (!approvedTutorialPaths.has(url.pathname) || !tutorialCacheName) {
        return new Response('Not found', {
          status: 404,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
      const tutorialCache = await caches.open(tutorialCacheName);
      const cachedTutorial = await tutorialCache.match(request);
      if (cachedTutorial) return cachedTutorial;
      try {
        const response = await fetch(request);
        if (response && response.ok) await tutorialCache.put(request, response.clone());
        return response;
      } catch (error) {
        return new Response('Approved tutorial media is unavailable offline.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    }

    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response && response.ok) await cache.put(request, response.clone());
      return response;
    } catch (error) {
      const cached = await cache.match(request);
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const appShellUrl = new URL('./', self.registration.scope);
        const appShell = await cache.match(appShellUrl) ||
          await cache.match(new URL('index.html', appShellUrl));
        if (appShell) return appShell;
      }
      return new Response('VoltGuard Pro is offline and this resource is not cached yet.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    try {
      if (!await arePushNotificationsEnabled()) return;
    } catch (error) {
      console.error('Push notification preference could not be read:', error);
      return;
    }

    let payload = {};
    try { payload = event.data ? event.data.json() : {}; }
    catch (error) { payload = { body: event.data ? event.data.text() : 'A VoltGuard alert is available.' }; }

    const title = payload.title || 'VoltGuard Pro';
    const options = {
      body: payload.body || 'Your charging timer has completed.',
      icon: payload.icon || new URL('icons/icon-192.png', self.registration.scope).href,
      badge: payload.badge || new URL('icons/icon-192.png', self.registration.scope).href,
      tag: payload.tag || 'voltguard-push-alert',
      renotify: Boolean(payload.renotify),
      data: { url: payload.url ? new URL(payload.url, self.registration.scope).href : self.registration.scope },
      vibrate: [200, 100, 200]
    };
    await self.registration.showNotification(title, options);
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || '', self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url === targetUrl && 'focus' in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
  })());
});