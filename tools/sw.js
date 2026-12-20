const VERSION = '__VERSION__'
const PRECACHE = __PRECACHE__
const DEFERRED = __DEFERRED__
const VERSIONED_PATHS = new Set([...PRECACHE, ...DEFERRED].map(entry => entry.url))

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

self.addEventListener('message', event => {
  if (event.data === 'cache-deferred') {
    event.waitUntil(warmDeferred())
    return
  }
  if (event.data !== 'cache-audio-mp3' || !event.source?.url || isTelegram(new URL(event.source.url))) return
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION)
    const files = ['/mobile/audio/sounds.mp3', '/mobile/audio/greeter.mp3', '/mobile/audio/title.mp3']
    await Promise.allSettled(files.map(async file => {
      if (!await cache.match(file, { ignoreVary: true })) await cache.add(file)
    }))
  })())
})

async function warmDeferred() {
  const cache = await caches.open(VERSION)
  const queue = DEFERRED.map(entry => entry.url)
  const run = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      if (await cache.match(url, { ignoreVary: true })) continue
      await cache.add(new Request(url, { cache: 'no-cache' })).catch(() => {})
    }
  }
  await Promise.all(Array.from({ length: 4 }, run))
}

function isTelegram(url) {
  return url.pathname === '/tg' || url.pathname === '/tg/' || url.searchParams.get('tg') === '1' ||
    /(?:^|[#&])tgWebAppVersion=/.test(url.hash)
}

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname === '/sw.js' || isTelegram(url)) return
  event.respondWith(route(event, request, url))
})

async function route(event, request, url) {
  // The same-origin Telegram preview can be in scope of a previously installed PWA worker.
  const client = event.clientId ? await self.clients.get(event.clientId) : undefined
  if (client && isTelegram(new URL(client.url))) return fetch(request)
  const cache = await caches.open(VERSION)

  // Partial responses are not cacheable. Return the precached full media when available.
  if (request.headers.has('range')) return (await cache.match(request, { ignoreVary: true })) || fetch(request)

  if (request.mode === 'navigate') {
    try {
      return await fetch(request)
    } catch {
      return (await cache.match('/', { ignoreVary: true })) ||
        (await cache.match(request, { ignoreVary: true })) ||
        Response.error()
    }
  }

  const cached = await cache.match(request, { ignoreVary: true })
  const builtAsset = url.pathname.startsWith('/assets/')
  if ((builtAsset || VERSIONED_PATHS.has(url.pathname)) && cached) return cached
  const network = fetch(builtAsset ? request : new Request(request, { cache: 'no-cache' })).then(async response => {
    if (response.ok && response.type === 'basic') await cache.put(request, response.clone()).catch(() => {})
    return response
  })
  if (cached) {
    event.waitUntil(network.then(() => undefined, () => undefined))
    return cached
  }
  return network.catch(() => Response.error())
}
