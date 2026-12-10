const CACHE_NAME = 'freshlist-shell-v2';
const APP_SHELL = [
  '/',
  '/index.html',
  '/voice.js',
  '/manifest.json',
  '/icon-512.png'
];
const FIREBASE_SCRIPTS = [
  'https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/9.23.0/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/9.23.0/firebase-database-compat.js'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache each asset independently: one missing optional asset must not
    // prevent the service worker from installing the offline app shell.
    await Promise.all(APP_SHELL.map(async path => {
      try {
        const response = await fetch(path, { cache: 'reload' });
        if (response.ok) await cache.put(path, response);
      } catch (_) { /* Keep installing; successful assets remain cached. */ }
    }));
    await Promise.all(FIREBASE_SCRIPTS.map(async url => {
      try {
        const response = await fetch(url, { mode: 'no-cors' });
        if (response.ok || response.type === 'opaque') await cache.put(url, response);
      } catch (_) { /* Firebase may already be available in the browser cache. */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('freshlist-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const isAppAsset = url.origin === self.location.origin &&
    (url.pathname === '/' || url.pathname === '/index.html' || url.pathname === '/voice.js' ||
     url.pathname === '/manifest.json' || url.pathname === '/icon-512.png');
  const isFirebaseScript = FIREBASE_SCRIPTS.includes(request.url);
  if (!isAppAsset && !isFirebaseScript) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: isAppAsset });
    if (cached && (isFirebaseScript || self.navigator?.onLine === false)) return cached;
    try {
      const fresh = await fetch(request);
      if (fresh.ok || fresh.type === 'opaque') cache.put(request, fresh.clone()).catch(() => {});
      return fresh;
    } catch (error) {
      if (cached) return cached;
      throw error;
    }
  })());
});
