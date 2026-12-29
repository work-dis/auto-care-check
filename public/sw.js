const CACHE_NAME = 'autopulse-static-v3';

const PRECACHE_URLS = [
  '/manifest.json',
  '/autopulse.svg',
  '/favicon.ico',
  '/icon-192x192.png',
  '/icon-512x512.png',
];

function isStaticAssetRequest(request, url) {
  return (
    request.destination === 'script' ||
    request.destination === 'style' ||
    request.destination === 'image' ||
    request.destination === 'font' ||
    url.pathname === '/manifest.json' ||
    url.pathname.startsWith('/_next/static/')
  );
}

// Install: precache only immutable app assets.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll(PRECACHE_URLS);
      })
      .then(() => {
        self.skipWaiting();
      })
  );
});

// Activate: clean old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    }).then(() => {
      self.clients.claim();
    })
  );
});

// Fetch: cache-first for static assets only. Avoid caching HTML/API responses.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) return;

  // Ignore non-GET requests.
  if (request.method !== 'GET') return;

  // Leave navigations and API requests on the network to avoid stale UI/data.
  if (request.mode === 'navigate' || url.pathname.startsWith('/api/')) return;

  if (!isStaticAssetRequest(request, url)) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;

      return fetch(request).then((response) => {
        if (!response.ok) {
          return response;
        }

        const cloned = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, cloned));
        return response;
      });
    })
  );
});

// Push event: receive and display the notification
self.addEventListener('push', (event) => {
  let data;

  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }

  const title = data.title || 'AutoPulse';
  const options = {
    body: data.body || '',
    icon: data.icon || '/icon-192x192.png',
    badge: data.badge || '/icon-192x192.png',
    data: data.data || {},
    vibrate: [200, 100, 200],
    tag: data.data?.notificationId || 'autopulse-notification',
    requireInteraction: data.data?.requireInteraction ?? false,
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

// Notification click event: open the URL
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const urlToOpen = event.notification.data?.url || '/dashboard';

  event.waitUntil(
    self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    }).then((windowClients) => {
      // If there's already a window/tab open with the app, focus it
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          // Navigate to the target URL
          return client.navigate(urlToOpen).then((navigatedClient) => {
            if (navigatedClient) {
              return navigatedClient.focus();
            }
            return client.focus();
          }).catch(() => {
            // If navigate fails (e.g. on same-origin), just focus
            return client.focus();
          });
        }
      }

      // Otherwise, open a new window/tab
      if (self.clients.openWindow) {
        return self.clients.openWindow(urlToOpen);
      }
    })
  );
});
