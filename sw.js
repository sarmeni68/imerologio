// Service worker: κρατά την εφαρμογή στη συσκευή ώστε να ανοίγει χωρίς internet.
// Όταν ανεβάσεις νέα έκδοση, άλλαξε τον αριθμό στο CACHE (π.χ. v2) για να ανανεωθούν τα αρχεία.
const CACHE = 'imerologio-v11';
const CORE = ['./', 'index.html', 'firebase-config.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const FB = 'https://www.gstatic.com/firebasejs/10.14.1/';
const ENTRY = [FB + 'firebase-app.js', FB + 'firebase-auth.js', FB + 'firebase-firestore.js'];

async function cacheModules(cache) {
  const seen = new Set();
  async function go(u) {
    if (seen.has(u)) return;
    seen.add(u);
    try {
      const r = await fetch(u, { mode: 'cors' });
      if (!r.ok) return;
      await cache.put(u, r.clone());
      const t = await r.text();
      for (const m of t.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
        let n;
        try { n = new URL(m[1], u).href; } catch (e) { continue; }
        if (n.startsWith(FB)) await go(n);
      }
    } catch (e) {}
  }
  for (const u of ENTRY) await go(u);
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    for (const u of CORE) { try { await c.add(u); } catch (err) {} }
    await cacheModules(c);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const same = u.origin === location.origin;
  const ok = same ||
    (u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/')) ||
    u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';
  if (!ok) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(r, { ignoreVary: true, ignoreSearch: same });
    const net = fetch(r).then(resp => {
      if (resp && (resp.ok || resp.type === 'opaque')) c.put(r, resp.clone());
      return resp;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const resp = await net;
    if (resp) return resp;
    if (r.mode === 'navigate') {
      const idx = await c.match('index.html', { ignoreSearch: true });
      if (idx) return idx;
    }
    return Response.error();
  })());
});
