/* Only the public offline screen is cached. Never cache sessions, profiles,
   reservations, tickets, signed media, or the GitHub Pages app itself. */
const OFFLINE_CACHE = 'muevete-offline-20261223-1';
const OFFLINE = new URL('sin-conexion.html', self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(OFFLINE_CACHE).then(cache =>
    cache.add(new Request(OFFLINE, {cache:'reload'}))
  ).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('muevete-offline-') && key !== OFFLINE_CACHE)
    .map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate'
      || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(fetch(request).catch(async () =>
    (await (await caches.open(OFFLINE_CACHE)).match(OFFLINE)) || Response.error()
  ));
});
