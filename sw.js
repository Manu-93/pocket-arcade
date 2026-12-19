/* Pocket Arcade service worker — network-first so updates always land when
 * online; cache fallback keeps the games working fully offline.
 * Network fetches use cache:'reload' so the browser HTTP cache (GH Pages
 * sends max-age=600) can never serve stale files after a deploy.
 * EVERY DEPLOY: bump the CACHE version string below AND PA_VERSION in
 * js/common.js together — clients poll sw.js itself (cache-busted) and
 * auto-reload when it moves, no user action needed. */
var CACHE = 'pocket-arcade-v18';
var ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './css/polish.css',
  './js/common.js',
  './js/city-logic.js',
  './js/city.js',
  './js/story.js',
  './js/toons.js',
  './js/toon-audio.js',
  './js/juice.js',
  './js/sfx.js',
  './js/meta-logic.js',
  './js/meta.js',
  './css/toons.css',
  './css/meta.css',
  './assets/audio/toon-0.mp3',
  './assets/audio/toon-1.mp3',
  './assets/audio/toon-2.mp3',
  './assets/audio/toon-3.mp3',
  './assets/audio/toon-4.mp3',
  './assets/audio/toon-5.mp3',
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
  var url = new URL(event.request.url);
  event.respondWith(
    fetch(event.request, { cache: 'reload' }).then(function (response) {
      // Fresh copy: keep the offline cache updated too. Update probes
      // (?_upd=<ts>) change on every poll — never cache them.
      if (response.ok && url.origin === self.location.origin && !url.searchParams.has('_upd')) {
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