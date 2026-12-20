import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { OPTIONAL_LOADING_LOOP, readCorePublic } from '../helpers/precache'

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

  const assets = readdirSync('dist/assets', { recursive: true, withFileTypes: true })
    .filter(file => file.isFile() && !/\.(?:map|txt|md)$/.test(file.name))
    .map(file => '/' + relative('dist', join(file.parentPath, file.name)).split(sep).join('/'))
  assert.ok(assets.length > 0, 'dist/assets contains no build output')
  for (const path of ['/', ...readCorePublic(), ...assets]) {
    assert.ok(installed.has(path), `${path} is missing from the install precache`)
  }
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
