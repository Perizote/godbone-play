const CACHE = 'godbone-v4.90';
const CORE = ['./', 'index.html', 'style.css', 'src/game.js', 'src/data.js', 'src/es.js', 'src/sprites.js', 'src/backdrops.js', 'manifest.webmanifest', 'icons/icon-180.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

// Network first so new versions show up immediately; the cache is only the offline fallback.
// no-cache makes the browser ask the server every time: GitHub Pages lets browsers keep files for 10 minutes otherwise.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const own = new URL(e.request.url).origin === location.origin;
  e.respondWith(
    fetch(own ? new Request(e.request.url, { cache: 'no-cache' }) : e.request)
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
