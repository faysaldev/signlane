// Keeps only app code, the default logos and one offline page. Documents, answers and API replies are never stored on the device.
const CACHE = 'signlane-2', OFFLINE = '/offline';
const BRAND = ['/brand/signlane.svg', '/brand/seal.svg'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, ...BRAND].map((url) => new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (BRAND.includes(url.pathname)) return e.respondWith(caches.match(request).then((hit) => hit ?? fetch(request)));
  if (request.mode === 'navigate') return e.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE)) ?? Response.error()));
  // These names contain a hash of their content, so a kept copy is never out of date.
  if (url.pathname.startsWith('/_next/static/')) e.respondWith(caches.match(request).then((hit) => hit ?? fetch(request).then((res) => { if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(async (c) => { await c.put(request, copy); const keys = await c.keys(); if (keys.length > 400) await Promise.all(keys.slice(1 + BRAND.length, 200).map((k) => c.delete(k))); })); } return res; })));
});
