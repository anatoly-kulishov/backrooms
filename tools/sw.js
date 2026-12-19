const VERSION = '__VERSION__'
const PRECACHE = __PRECACHE__

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION)
    // Revalidate unhashed public URLs so unchanged files come from HTTP cache.
    await cache.addAll(PRECACHE.map(entry => new Request(entry.url, { cache: 'no-cache' })))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith('backrooms-') && key !== VERSION).map(key => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname === '/sw.js') return
  const cachePromise = caches.open(VERSION)

  // Partial responses are not cacheable. Serve the precached full media if
  // present, otherwise leave range handling to the browser.
  if (request.headers.has('range')) {
    event.respondWith((async () => {
      const cache = await cachePromise
      return (await cache.match(request, { ignoreVary: true })) || fetch(request)
    })())
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request)
        if (response.ok) {
          const cache = await cachePromise
          await cache.put('/', response.clone()).catch(() => {})
        }
        return response
      } catch {
        const cache = await cachePromise
        return (await cache.match('/', { ignoreVary: true })) ||
          (await cache.match(request, { ignoreVary: true })) ||
          Response.error()
      }
    })())
    return
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith((async () => {
      const cache = await cachePromise
      const cached = await cache.match(request, { ignoreVary: true })
      if (cached) return cached
      const response = await fetch(request)
      if (response.ok && response.type === 'basic') {
        await cache.put(request, response.clone()).catch(() => {})
      }
      return response
    })())
    return
  }

  // Public assets keep their URL across releases: serve the cached copy
  // immediately and revalidate in the background while online.
  const network = fetch(new Request(request, { cache: 'no-cache' })).then(async response => {
    if (response.ok && response.type === 'basic') {
      const cache = await cachePromise
      await cache.put(request, response.clone()).catch(() => {})
    }
    return response
  })
  const cached = cachePromise.then(cache => cache.match(request, { ignoreVary: true }))
  event.respondWith((async () => {
    const hit = await cached
    if (hit) return hit
    return network.catch(() => Response.error())
  })())
  event.waitUntil(network.then(() => undefined, () => undefined))
})
