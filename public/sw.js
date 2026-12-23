// Keeps only app code, the default logos and one offline page. Documents, answers and API replies are never stored on the device.
const CACHE = 'signlane-4', OFFLINE = '/offline';
const BRAND = ['/brand/signlane.svg', '/brand/signlane-dark.svg', '/brand/seal.svg'];
// The offline page also needs its own code, because it lists and sends the answers that wait on this device.
async function keep() {
  const c = await caches.open(CACHE); await c.addAll([OFFLINE, ...BRAND].map((url) => new Request(url, { cache: 'reload' })));
  const page = await (await c.match(OFFLINE)).text(); await c.addAll([...new Set(page.match(/\/_next\/static\/[\w./~%()[\]-]+\.(?:js|css|woff2)/g) ?? [])]);
}
self.addEventListener('install', (e) => e.waitUntil(keep().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (BRAND.includes(url.pathname)) return e.respondWith(caches.match(request).then((hit) => hit ?? fetch(request)));
  // A connection that was closed at that very moment is not "offline", so it is tried once more.
  if (request.mode === 'navigate') return e.respondWith(fetch(request).catch(() => new Promise((r) => setTimeout(r, 400)).then(() => fetch(request))).catch(async () => (await caches.match(OFFLINE)) ?? Response.error()));
  // These names contain a hash of their content, so a kept copy is never out of date.
  if (url.pathname.startsWith('/_next/static/')) e.respondWith(caches.match(request).then((hit) => hit ?? fetch(request).then((res) => { if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(async (c) => { await c.put(request, copy); const keys = await c.keys(); if (keys.length > 400) await Promise.all(keys.slice(60, 200).map((k) => c.delete(k))); })); } return res; })));
});
// Alerts. The text was encrypted for this browser, so nobody on the way can read it.
self.addEventListener('push', (e) => { let d = {}; try { d = e.data.json(); } catch { /* an empty alert */ } e.waitUntil(self.registration.showNotification(d.title || 'SignLane', { body: d.text || '', icon: '/icons/192.png', data: { path: d.path } })); });
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // Only pages of this site.
  const raw = e.notification.data?.path, path = typeof raw === 'string' && /^\/(?![/\\])/.test(raw) ? raw : '/dashboard';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async (all) => { const open = all.find((c) => !new URL(c.url).pathname.startsWith('/sign/')); if (open) { await open.focus(); return open.navigate(path).catch(() => self.clients.openWindow(path)); } return self.clients.openWindow(path); }));
});
