// Always tries the network first; the saved copy is only for when there's no signal.
const CACHE = 'norwich-4', SHELL = ['./', 'app.js?v=4', 'logic.js?v=4', 'style.css?v=4', 'icon-180.png', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('norwich-') && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.cache === 'no-store') return; // live scores must never come from a saved copy
  if (e.request.method !== 'GET' || (u.origin !== location.origin && u.hostname !== 'site.api.espn.com')) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async err => { const hit = await caches.match(e.request, { ignoreSearch: u.origin === location.origin }); if (hit) return hit; throw err; }));
});
