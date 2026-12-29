// Offline-Start für das Dart-Turnier. Eine Versionsnummer ist hier nicht nötig: Mit Netz kommt immer die neue Seite,
// und die Offline-Fassung wird erst ausgetauscht, wenn alle zugehörigen Dateien vollständig geladen sind.
const CACHE = 'dart-1', HOME = new URL('./', self.location).href;
const FONTS = ['barlow-condensed-latin-600', 'barlow-condensed-latin-800', 'barlow-latin-400', 'barlow-latin-600'].map(f => new URL(`../fonts/${f}-normal.woff2`, HOME).href);

async function keep(res) {
  const html = await res.clone().text(), c = await caches.open(CACHE);
  const files = [...[...html.matchAll(/(?:src|href)="([\w./-]+\?v=\d+)"/g)].map(m => new URL(m[1], HOME).href), ...FONTS];
  if (files.length <= FONTS.length) return; // keine Dart-Seite, z. B. Anmeldeseite eines WLANs
  await Promise.all(files.map(async f => { if (!await c.match(f)) await c.add(new Request(f, { cache: 'reload' })); }));
  await c.put(HOME, res);
  for (const r of await c.keys()) if (r.url !== HOME && !files.includes(r.url)) await c.delete(r);
}
const load = () => fetch(HOME, { cache: 'no-cache' }).then(r => { if (!r.ok) throw r.status; return r; });

self.addEventListener('install', e => e.waitUntil(load().then(keep).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (r.mode === 'navigate') {
    if (u.pathname !== new URL(HOME).pathname && !u.pathname.endsWith('/dart/index.html')) return;
    const net = load();
    e.waitUntil(net.then(x => keep(x.clone())).catch(() => {}));
    // Bei schlechtem Netz höchstens 3 Sekunden warten, dann die gespeicherte Fassung zeigen
    e.respondWith((async () => {
      const old = await (await caches.open(CACHE)).match(HOME);
      if (!old) return net;
      return Promise.race([net.then(x => x.clone()).catch(() => old), new Promise(ok => setTimeout(ok, 3000, old))]);
    })());
    return;
  }
  e.respondWith(caches.open(CACHE).then(c => c.match(r)).then(x => x || fetch(r)));
});
