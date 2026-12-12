const CACHE = 'godbone-v4.72';
const CORE = ['./', 'index.html', 'style.css', 'src/game.js', 'src/data.js', 'src/es.js', 'src/sprites.js', 'src/backdrops.js', 'manifest.webmanifest', 'icons/icon-180.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)));
});

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// Network first so new versions show up immediately; the cache is only the offline fallback.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
