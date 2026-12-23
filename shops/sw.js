// Only the public launcher can be served offline. Never intercept shop requests.
const cacheName = 'scandi-launcher-v6';
const assets = ['./', 'logo.webp', 'maskiner.webp', 'produkter.webp', 'landbrugsbaelte.webp', 'app.js', 'app.webmanifest',
  '180.png', '192.png', '512.png', 'qr.png'].map(path => new URL(path, self.registration.scope).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('scandi-launcher-') && key !== cacheName)
    .map(key => caches.delete(key)))));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !assets.includes(request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(request);
      if (response.ok && !response.redirected) await cache.put(request, response.clone()).catch(() => {});
      return response;
    } catch {
      return (await cache.match(request)) || Response.error();
    }
  })());
});
