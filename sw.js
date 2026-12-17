/* Pocket Arcade service worker — network-first so updates always land when
 * online; cache fallback keeps the games working fully offline.
 * EVERY DEPLOY: bump the CACHE version string below — installed apps detect
 * the change via reg.update() and show the "new version" toast (js/common.js). */
var CACHE = 'pocket-arcade-v7';
var ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/common.js',
  './js/parking-jam-logic.js',
  './js/bus-out-logic.js',
  './games/parking-jam.html',
  './games/bus-out.html',
  './games/2048.html',
  './games/lights-out.html',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // Add individually so one missing file never blocks the whole install.
      return Promise.all(ASSETS.map(function (url) {
        return cache.add(url).catch(function () { /* skip */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { if (k !== CACHE) return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request).then(function (response) {
      // Fresh copy: keep the offline cache updated too.
      if (response.ok && new URL(event.request.url).origin === self.location.origin) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
      }
      return response;
    }).catch(function () {
      // Offline: fall back to whatever we cached last time.
      return caches.match(event.request).then(function (cached) {
        if (cached) return cached;
        if (event.request.mode === 'navigate') {
          return caches.match(new URL('index.html', self.location).href);
        }
        return cached;
      });
    })
  );
});