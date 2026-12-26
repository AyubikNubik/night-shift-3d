/* Night Shift 3D — PWA. All URL paths are relative to the service-worker scope. */
const ROOT = new URL(self.registration.scope);
const PREFIX = 'night-shift-3d:' + ROOT.pathname + ':';
const CACHE = PREFIX + 'pwa-v2.0.1';
const ASSETS = ['index.html', 'manifest.json', 'icon-192.png', 'icon-512.png',
  'icon-maskable-512.png', 'apple-touch-icon.png'].map(path => new URL(path, ROOT).href);
const INDEX = ASSETS[0];
const ASSET_SET = new Set(ASSETS);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Reject the entire install if any required file is missing.
    await cache.addAll(ASSETS.map(url => new Request(url, {cache: 'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return;
  const canonical = new URL(url.pathname, ROOT.origin).href;
  if (request.mode === 'navigate' && (canonical === ROOT.href || canonical === INDEX)) {
    // Prefer the latest published HTML, even for ?v=78, but always fall back offline.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(request, {cache: 'no-cache'});
        if (response.ok) {
          try { await cache.put(INDEX, response.clone()); } catch (_) {}
          return response;
        }
        return (await cache.match(INDEX)) || response;
      } catch (_) {
        return (await cache.match(INDEX)) || new Response('Игра недоступна. Подключись к интернету для первого запуска.', {
          status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}
        });
      }
    })());
  } else if (ASSET_SET.has(canonical)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(canonical);
      if (cached) return cached;
      return fetch(request);
    })());
  }
});

// The page only reports offline-ready after the worker confirms the game shell exists.
self.addEventListener('message', event => {
  if (event.data !== 'NS3D_CACHE_STATUS' || !event.ports[0]) return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      const entries = await Promise.all(ASSETS.map(url => cache.match(url)));
      event.ports[0].postMessage({ready: entries.every(Boolean)});
    } catch (_) { event.ports[0].postMessage({ready: false}); }
  })());
});
