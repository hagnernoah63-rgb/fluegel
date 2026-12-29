// Offline-Speicher. Bei jeder Änderung an der App VERSION hochzählen.
const VERSION = 'v14';
const FILES = ['./', 'css/app.css', 'manifest.webmanifest',
  ...['config', 'icons', 'data', 'store', 'calendar', 'workout', 'guide', 'coach', 'feel', 'form', 'views', 'app'].map(f => `js/${f}.js`),
  ...[500, 600, 700, 800].map(w => `fonts/barlow-condensed-latin-${w}-normal.woff2`), ...[400, 500, 600].map(w => `fonts/barlow-latin-${w}-normal.woff2`),
  ...[180, 192, 512].map(s => `icons/icon-${s}.png`)];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => /^v\d+$/.test(x) && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.includes('/dart/')) return; // eigene Seite, immer aus dem Netz
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request.mode === 'navigate' && !e.request.url.includes('datenschutz') ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(c => c[0] ? c[0].focus() : self.clients.openWindow('./'))); });
