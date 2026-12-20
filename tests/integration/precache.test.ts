import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { OPTIONAL_LOADING_LOOP, readCorePublic, readDeferredPublic } from '../helpers/precache'

const origin = 'https://backrooms.example'

class WorkerRequest extends Request {
  constructor(input: string, init?: RequestInit) {
    super(new URL(input, origin), init)
  }
}

type WorkerEvent = {
  data?: string
  source?: { url: string }
  waitUntil: (promise: Promise<unknown>) => void
}

function loadWorker(cache: Partial<Cache>) {
  const handlers = new Map<string, (event: WorkerEvent) => void>()
  runInNewContext(readFileSync('dist/sw.js', 'utf8'), {
    URL,
    Request: WorkerRequest,
    caches: { open: async () => cache },
    self: {
      addEventListener: (name: string, handler: (event: WorkerEvent) => void) => handlers.set(name, handler),
      skipWaiting: async () => {},
    },
  }, { filename: 'dist/sw.js' })

  return async (name: string, event: Omit<WorkerEvent, 'waitUntil'> = {}) => {
    const handler = handlers.get(name)
    assert.ok(handler, `worker did not register a ${name} handler`)
    const pending: Promise<unknown>[] = []
    handler({ ...event, waitUntil: promise => { pending.push(promise) } })
    assert.ok(pending.length, `${name} did not call waitUntil`)
    await Promise.all(pending)
  }
}

function assertBuiltFile(path: string) {
  const file = path === '/' ? 'index.html' : path.slice(1)
  assert.ok(statSync(join('dist', file), { throwIfNoEntry: false })?.isFile(), `${path} has no file in dist/`)
}

function shippedFile(path: string) {
  if (path === '/') return join('dist', 'index.html')
  if (path.startsWith('/assets/')) return join('dist', path.slice(1))
  return join('public', path.slice(1))
}

function builtAssets() {
  return readdirSync('dist/assets', { recursive: true, withFileTypes: true })
    .filter(file => file.isFile() && !/\.(?:map|txt|md)$/.test(file.name))
    .map(file => '/' + relative('dist', join(file.parentPath, file.name)).split(sep).join('/'))
}

function shellAssets() {
  const entry = readFileSync('dist/index.html', 'utf8')
    .match(/<script[^>]+src="(\/assets\/[^"]+\.js)"/)?.[1]
  assert.ok(entry, 'entry script missing from dist/index.html')
  return builtAssets().filter(path => /\.css$/.test(path) || /\.woff2?$/.test(path) || path === entry)
}

test('built PWA installs with the shell, public startup files and emitted assets', async () => {
  const paths: string[] = []
  const dispatch = loadWorker({
    async addAll(requests) {
      for (const request of requests) {
        assert.ok(request instanceof Request)
        const url = new URL(request.url)
        assert.equal(url.origin, origin, `${request.url} is outside the PWA origin`)
        assert.equal(request.method, 'GET', `${request.method} ${request.url} cannot be precached`)
        assert.equal(url.href, new URL(url.pathname, origin).href, `${request.url} is not a canonical precache URL`)
        paths.push(url.pathname)
      }
    },
  })
  await dispatch('install')

  const installed = new Set(paths)
  assert.equal(installed.size, paths.length, 'duplicate install precache URL')
  for (const path of installed) {
    assert.ok(!path.startsWith('/mobile/'), `${path} belongs outside install`)
    assert.ok(!OPTIONAL_LOADING_LOOP.test(path), `${path} must not block worker installation`)
    assertBuiltFile(path)
  }

  const assets = builtAssets()
  assert.ok(assets.length > 0, 'dist/assets contains no build output')
  const shell = shellAssets()
  const expected = ['/', ...readCorePublic(), ...shell]
  assert.equal(installed.size, expected.length, 'install precache contains unexpected files')
  for (const path of expected) assert.ok(installed.has(path), `${path} is missing from the install precache`)
  for (const path of [...readDeferredPublic(), ...assets.filter(asset => !shell.includes(asset))]) {
    assert.ok(!installed.has(path), `${path} must stay out of the blocking install precache`)
  }
  assert.ok(![...installed].some(path => /\.(?:ogg|mp3)$/.test(path)), 'audio must not block installation')
  let bytes = 0
  for (const path of installed) bytes += statSync(shippedFile(path)).size
  assert.ok(bytes < 2 * 1024 * 1024, `install precache is ${(bytes / 1024 / 1024).toFixed(2)} MB, expected under 2 MB`)
})

test('deferred cache warm fills optional assets in the background', async () => {
  const added: string[] = []
  const dispatch = loadWorker({
    match: async () => undefined,
    async add(request) {
      assert.ok(request instanceof Request)
      added.push(new URL(request.url).pathname)
    },
  })
  await dispatch('message', { data: 'cache-deferred' })

  const unique = new Set(added)
  assert.equal(unique.size, added.length, 'duplicate deferred precache URL')
  const assets = builtAssets()
  const expected = [...assets.filter(asset => !shellAssets().includes(asset)), ...readDeferredPublic()]
  assert.equal(added.length, expected.length)
  for (const path of expected) {
    assert.ok(unique.has(path), `${path} is missing from the deferred cache`)
    assert.ok(!path.startsWith('/mobile/'), `${path} belongs outside the browser PWA cache`)
    assert.ok(statSync(shippedFile(path), { throwIfNoEntry: false })?.isFile(), `${path} has no file`)
  }
  assert.ok(!unique.has('/loading/loop.webm'), 'optional loading video stays out of precache')
})

test('built PWA fails installation if the cache cannot add the precache files', async () => {
  const error = new Error('precache write failed')
  const rejected = Promise.reject(error)
  // Keep the rejection handled even if the worker fails to await addAll.
  rejected.catch(() => {})
  const dispatch = loadWorker({ addAll: () => rejected })
  await assert.rejects(dispatch('install'), error)
})

test('built PWA can cache MP3 fallbacks after installation', async () => {
  const added: string[] = []
  const dispatch = loadWorker({
    match: async () => undefined,
    async add(request) {
      assert.equal(typeof request, 'string')
      added.push(String(request))
    },
  })
  await dispatch('message', { data: 'cache-audio-mp3', source: { url: `${origin}/` } })

  assert.deepEqual(added.sort(), [
    '/mobile/audio/greeter.mp3',
    '/mobile/audio/sounds.mp3',
    '/mobile/audio/title.mp3',
  ])
  for (const path of added) assertBuiltFile(path)
})
