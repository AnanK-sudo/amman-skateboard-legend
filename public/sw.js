// Keeps the game on the device, so it opens without internet. Registered by src/core/offline.ts, only on the built site.
// To take it away again, publish a sw.js that deletes the 'game' cache and calls registration.unregister(): never just delete this file.
const CACHE = 'game', SHELL = new URL('./', self.location).href, PATIENCE = 4000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/** The address changes with the contents (?v=..., or Vite's name-hash.js), so a kept copy is never out of date */
const lasting = (url) => url.origin === self.location.origin && (/^\?v=[\w-]+$/.test(url.search) || /\/assets\/[^/]+-[\w-]{8}\.\w+$/.test(url.pathname));
const good = (res) => res.ok && res.type === 'basic' && !(res.headers.get('content-type') || '').includes('text/html');

async function kept(request) {
  const cache = await caches.open(CACHE), had = await cache.match(request.url);
  if (had) return had;
  const res = await fetch(request);
  // Full disk or private window: play on without it
  if (good(res)) await cache.put(request.url, res.clone()).catch(() => {});
  return res;
}

/** The newest page there is, or the kept one without internet or when it takes too long */
async function page(request) {
  const cache = await caches.open(CACHE), had = await cache.match(SHELL);
  if (!had) return fetch(request);
  const net = fetch(request);
  return Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error('slow')), PATIENCE))]).catch(() => had);
}

self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') { if (url.origin + url.pathname === SHELL || url.pathname.endsWith('/index.html')) e.respondWith(page(request)); }
  else if (lasting(url)) e.respondWith(kept(request));
});

/** The page names all it needs. Files first, then the page that asks for them, and only then out with the old */
async function keep({ files, current, shell }) {
  const cache = await caches.open(CACHE), urls = files.filter((f) => lasting(new URL(f)));
  for (let i = 0; i < urls.length; i += 6) await Promise.all(urls.slice(i, i + 6).map(async (url) => {
    if (await cache.match(url)) return;
    const res = await fetch(url);
    if (!good(res)) throw new Error(`${res.status} ${url}`);
    await cache.put(url, res);
  }));
  await cache.put(SHELL, new Response(shell, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
  const wanted = new Set([...current, ...urls, SHELL]);
  for (const { url } of await cache.keys()) if (!wanted.has(url)) await cache.delete(url);
}

self.addEventListener('message', (e) => {
  if (e.data?.type !== 'keep') return;
  e.waitUntil(keep(e.data).then(() => e.ports[0]?.postMessage({ ok: true }), (err) => e.ports[0]?.postMessage({ ok: false, why: String(err) })));
});
