// Offline-Speicher. Bei jeder Änderung an der App VERSION hochzählen.
const VERSION = 'v20';
const FILES = ['./', 'css/app.css', 'manifest.webmanifest', 'snd/ansage.json', 'snd/ansage.mp3',
  ...['config', 'icons', 'data', 'store', 'calendar', 'workout', 'guide', 'coach', 'feel', 'form', 'lauf', 'essen', 'spur', 'verlauf', 'views', 'app'].map(f => `js/${f}.js`),
  ...[500, 600, 700, 800].map(w => `fonts/barlow-condensed-latin-${w}-normal.woff2`), ...[400, 500, 600].map(w => `fonts/barlow-latin-${w}-normal.woff2`),
  ...[180, 192, 512].map(s => `icons/icon-${s}.png`)];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => /^v\d+$/.test(x) && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (new URL(e.request.url).pathname.includes('/dart/')) return; // eigene Seite, immer aus dem Netz
  if (new URL(e.request.url).pathname.includes('/ocr/')) { // Texterkennung: groß, erst bei Bedarf laden und dann behalten
    e.respondWith(caches.open('ocr-7').then(async c => { const h = await c.match(e.request); if (h) return h; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()).catch(() => {}); return r; })); return;
  }
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request.mode === 'navigate' && !e.request.url.includes('datenschutz') ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(c => c[0] ? c[0].focus() : self.clients.openWindow('./'))); });
