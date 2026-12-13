const version = '__PRECACHE_VERSION__'
const cacheName = 'barrivals-' + version
const scope = self.registration.scope
const assets = __PRECACHE_ASSETS__
const index = new URL('index.html', scope).href

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(assets.map(asset => new Request(new URL(asset, scope), { cache: 'reload' }))))
    .then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('barrivals-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  if (request.mode === 'navigate') {
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(index)) || fetch(request)))
    return
  }
  // Precached static files can be requested with or without an Origin header.
  event.respondWith(caches.open(cacheName).then(async cache =>
    (await cache.match(request.url, { ignoreVary: true })) || fetch(request)))
})
