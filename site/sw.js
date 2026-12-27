// Réseau d'abord, copie locale en secours : jamais de version périmée en ligne.
const C = 'fretboard-work-v1';
const FILES = ['./', 'style.css', 'icon.svg', 'manifest.webmanifest', ...['app', 'theory', 'audio', 'board', 'curriculum', 'store', 'quiz', 'sheet'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
