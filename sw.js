// The game moved to https://godbone.vercel.app (version tag for old clients: godbone-v4.94).
// This worker replaces the old one, deletes its caches and removes itself, so the next load shows the moved page.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))))
    .then(() => self.registration.unregister())
    .then(() => self.clients.matchAll({ type: 'window' }))
    .then(clients => clients.forEach(c => c.navigate(c.url))),
));
