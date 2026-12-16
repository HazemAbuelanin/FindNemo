/* Find Nemo service worker: makes the app installable and keeps the last copy of the app and its data for offline use.
 * Always network-first, so a running server is never shadowed by a stale cache. */
const CACHE = 'find-nemo-v2';
const SHELL = ['./', 'index.html', 'app.js', 'match.js', 'cv.js', 'data.js', 'icon.svg', 'manifest.webmanifest'];
const KEEP_API = new Set(['/api/live', '/api/saved', '/api/store']);
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/api/') && !KEEP_API.has(u.pathname)) return; // exports, status, job text: always live
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {}); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || Response.error())));
});
