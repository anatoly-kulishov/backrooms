import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { CHANGELOG, localizedChangelog } from '../src/app/content/changelog'
import { copy } from '../src/app/content/i18n'
import { isTelegramEntry } from '../src/app/boot/telegram'
import { loadingPreview } from '../src/app/ui/loading-preview'
import {
  clampFieldOfView,
  clampLookSensitivity,
  FIELD_OF_VIEW_DEFAULT,
  FIELD_OF_VIEW_MAX,
  FIELD_OF_VIEW_MIN,
  LOOK_SENSITIVITY_DEFAULT,
  LOOK_SENSITIVITY_MAX,
  LOOK_SENSITIVITY_MIN,
  parseFieldOfView,
  parseInvertY,
  parseLookSensitivity,
} from '../src/app/ui/look'
import { markSafetyNoticeSeen, parseFlag, safetyNoticeSeen } from '../src/app/ui/comfort'
import { isBetterRun, parseRunRecord } from '../src/app/campaign/record'
import { soundArrow } from '../src/app/audio/sound-captions'
import { createSoundCaptionView } from '../src/app/ui/sound-caption-view'
import { LEVEL_REGISTRY, levelMeta } from '../src/app/campaign/level-registry'
import { OPTIONAL_LOADING_LOOP, readCorePublic, readDeferredPublic } from './helpers/precache'

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(?:ts|mts|js|css)$/.test(name) ? [path] : []
  })
}

test('changelog starts with the current package version', () => {
  assert.equal(CHANGELOG[0].version, pkg.version)
})

test('every changelog release has Russian and English highlights', () => {
  for (const entry of CHANGELOG) {
    assert.ok(entry.highlights.en.length > 0, `${entry.version} en`)
    assert.ok(entry.highlights.ru.length > 0, `${entry.version} ru`)
    for (const text of [...entry.highlights.en, ...entry.highlights.ru]) {
      assert.ok(text.trim().length > 0)
      assert.doesNotMatch(text, /[\u2013\u2014]/, 'no en or em dash')
    }
    assert.deepEqual(
      localizedChangelog('en').find(release => release.version === entry.version)?.highlights,
      [...entry.highlights.en],
    )
  }
})

test('offline precache covers every startup asset and all listed files exist', () => {
  const entries = [...readCorePublic(), ...readDeferredPublic()]
  const listed = new Set(entries)
  assert.equal(listed.size, entries.length, 'duplicate precache URL')
  for (const path of listed) {
    assert.ok(path.startsWith('/'), `${path} must be root relative`)
    assert.ok(!path.startsWith('/mobile/'), `${path} is a Telegram resource`)
    assert.ok(existsSync(join('public', path.slice(1))), `${path} does not exist in public/`)
  }
  const inputs = [
    readFileSync('index.html', 'utf8'),
    readFileSync('public/manifest.webmanifest', 'utf8'),
    ...sourceFiles('src').map(file => readFileSync(file, 'utf8')),
  ]
  const referenced = new Set<string>()
  for (const text of inputs) {
    for (const match of text.matchAll(/(?<=["'`])\/(?:artwork|loading|icons)\/[A-Za-z0-9_./-]+\.[A-Za-z0-9]+/g)) {
      referenced.add(match[0])
    }
  }
  const optionalChairs = /^\/artwork\/level0\/models\/(?:armchair|ladderback_chair|sunk_chair)\.glb$/
  for (const path of referenced) {
    if (OPTIONAL_LOADING_LOOP.test(path)) {
      assert.ok(existsSync(join('public', path.slice(1))), `${path} is missing from public/`)
      assert.ok(!listed.has(path), 'optional splash video must not block worker installation')
      continue
    }
    if (optionalChairs.test(path)) {
      // Heavy chair models load after start and are cached at runtime; the scene keeps fallbacks offline.
      assert.ok(existsSync(join('public', path.slice(1))), `${path} is missing from public/`)
      assert.ok(!listed.has(path), `${path} should stay out of the install precache`)
      continue
    }
    assert.ok(listed.has(path), `${path} is missing from the precache lists`)
  }
})

test('Telegram bot profile copy fits Telegram limits and has an avatar', () => {
  const profile = JSON.parse(readFileSync('telegram/profile.json', 'utf8')) as {
    name: string
    menuButtonText: string
    url: string
    shortDescriptions: Record<string, string>
    descriptions: Record<string, string>
  }
  assert.ok(profile.name.length > 0 && profile.name.length <= 64)
  assert.ok(profile.menuButtonText.length > 0 && profile.menuButtonText.length <= 64)
  assert.match(profile.url, /^https:\/\//)
  assert.equal(Object.hasOwn(profile.shortDescriptions, 'ru'), true)
  assert.equal(Object.hasOwn(profile.descriptions, 'ru'), true)
  for (const text of Object.values(profile.shortDescriptions)) {
    assert.ok(text.length > 0 && text.length <= 120)
    assert.doesNotMatch(text, /https?:\/\//)
  }
  for (const text of Object.values(profile.descriptions)) {
    assert.ok(text.length > 0 && text.length <= 512)
    assert.doesNotMatch(text, /https?:\/\//)
  }
  assert.ok(existsSync('telegram/avatar.png'))
})

test('Telegram starts only via the explicit entry, launch hint or dedicated build', () => {
  const url = (suffix: string) => new URL(suffix, 'https://backrooms.example')
  assert.equal(isTelegramEntry(url('/')), false)
  assert.equal(isTelegramEntry(url('/?source=pwa')), false)
  assert.equal(isTelegramEntry(url('/?tg=0')), false)
  assert.equal(isTelegramEntry(url('/?tg=1')), true)
  assert.equal(isTelegramEntry(url('/tg/')), true)
  assert.equal(isTelegramEntry(url('/#tgWebAppVersion=8.0')), true)
  assert.equal(isTelegramEntry(url('/'), true), true)
})

test('an installed PWA worker bypasses Telegram navigations and their assets', async () => {
  const handlers = new Map<string, (event: unknown) => void>()
  const origin = 'https://backrooms.example'
  const context = {
    URL,
    Request,
    fetch: async (request: Request) => request.url,
    caches: { open: () => { throw new Error('Telegram must not open the PWA cache') } },
    self: {
      location: { origin },
      addEventListener: (name: string, handler: (event: unknown) => void) => handlers.set(name, handler),
      clients: { get: async () => ({ url: `${origin}/?tg=1` }) },
    },
  }
  runInNewContext(readFileSync('tools/sw.js', 'utf8').replace('__PRECACHE__', '[]').replace('__DEFERRED__', '[]'), context)
  const dispatch = handlers.get('fetch')!
  let response: Promise<unknown> | undefined
  const respondWith = (value: Promise<unknown>) => { response = value }
  dispatch({ request: new Request(`${origin}/tg/`), respondWith })
  assert.equal(response, undefined)
  dispatch({ request: new Request(`${origin}/assets/main.js`), clientId: 'mini-app', respondWith })
  assert.equal(await response, `${origin}/assets/main.js`)
})

test('a PWA navigation never replaces the cached shell with an uninstalled build', async () => {
  const handlers = new Map<string, (event: unknown) => void>()
  const origin = 'https://backrooms.example'
  const installed = new Response('installed shell')
  let online = true
  let written = false
  runInNewContext(readFileSync('tools/sw.js', 'utf8').replace('__PRECACHE__', '[{"url":"/"}]').replace('__DEFERRED__', '[]'), {
    URL,
    Request,
    fetch: async () => {
      if (!online) throw new Error('offline')
      return new Response('new shell')
    },
    caches: {
      open: async () => ({
        match: async (key: string) => key === '/' ? installed.clone() : undefined,
        put: async () => { written = true },
      }),
    },
    self: {
      location: { origin },
      addEventListener: (name: string, handler: (event: unknown) => void) => handlers.set(name, handler),
    },
  })
  const navigate = () => new Promise<Response>(resolve => handlers.get('fetch')!({
    request: { url: origin + '/', method: 'GET', mode: 'navigate', headers: new Headers() },
    respondWith: resolve,
  }))
  assert.equal(await (await navigate()).text(), 'new shell')
  assert.equal(written, false)
  online = false
  assert.equal(await (await navigate()).text(), 'installed shell')
})

test('manifest icons and screenshots exist and service worker placeholders are wired', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as {
    icons: Array<{ src: string }>
    screenshots: Array<{ src: string }>
  }
  for (const item of [...manifest.icons, ...manifest.screenshots]) {
    assert.ok(existsSync(join('public', item.src.slice(1))), `${item.src} is missing`)
  }
  const sw = readFileSync('tools/sw.js', 'utf8')
  assert.ok(sw.includes('__VERSION__'))
  assert.ok(sw.includes('__PRECACHE__'))
  assert.ok(sw.includes('__DEFERRED__'))
  const config = readFileSync('vite.config.ts', 'utf8')
  assert.ok(config.includes("replace('__VERSION__'"))
  assert.ok(config.includes("replace('__PRECACHE__'"))
  assert.ok(config.includes("replace('__DEFERRED__'"))
  assert.ok(config.includes("add('/', sha256(readFileSync('index.html')))"))
})

test('interface copy avoids en and em dashes', () => {
  const source = readFileSync('src/app/content/i18n.ts', 'utf8')
  assert.doesNotMatch(source, /[\u2013\u2014]/)
})

test('primary confirmation buttons keep dark text on hover and active', () => {
  const css = readFileSync('src/app/ui/style.css', 'utf8')
  for (const state of ['hover', 'active']) {
    const rule = css.match(new RegExp(`\\.controls-card-ok:enabled:${state}\\s*\\{([^}]+)\\}`))
    assert.ok(rule, `missing .controls-card-ok:${state} rule`)
    assert.match(rule[1], /color:\s*var\(--ink\)/, `primary button ${state} must keep ink text`)
  }
})

test('interface copy keeps one label per meaning without exact duplicates', () => {
  const source = readFileSync('src/app/content/i18n.ts', 'utf8')
  const enStart = source.indexOf('  en: {')
  const ruStart = source.indexOf('  ru: {')
  const blocks = {
    en: source.slice(enStart, ruStart),
    ru: source.slice(ruStart, source.indexOf('} as const', ruStart)),
  }
  for (const [lang, block] of Object.entries(blocks)) {
    const seen = new Map<string, string>()
    let count = 0
    for (const match of block.matchAll(/^\s{4}(\w+):\s*(['"])(.*?)\2,?$/gm)) {
      const [, key, , value] = match
      count++
      const previous = seen.get(value)
      assert.equal(previous, undefined, `${lang}: ${key} repeats ${previous} (${value})`)
      seen.set(value, key)
    }
    assert.ok(count > 100, `${lang}: expected parsed copy keys`)
  }
})

test('loading preview matches the first scene after loading', () => {
  const base = {
    levelId: 'level0' as const,
    capture: false,
    skipPrologue: false,
    introEnabled: true,
    introDone: false,
    played: false,
    resuming: false,
  }
  assert.equal(loadingPreview(base), 'prologue')
  assert.equal(loadingPreview({ ...base, introDone: true }), 'halls')
  assert.equal(loadingPreview({ ...base, introEnabled: false }), 'halls')
  assert.equal(loadingPreview({ ...base, played: true }), 'halls')
  assert.equal(loadingPreview({ ...base, skipPrologue: true }), 'halls')
  assert.equal(loadingPreview({ ...base, resuming: true }), 'halls')
})

test('look sensitivity clamps values and falls back for bad storage', () => {
  assert.equal(parseLookSensitivity(null), LOOK_SENSITIVITY_DEFAULT)
  assert.equal(parseLookSensitivity(''), LOOK_SENSITIVITY_DEFAULT)
  assert.equal(parseLookSensitivity('nope'), LOOK_SENSITIVITY_DEFAULT)
  assert.equal(parseLookSensitivity('125'), 125)
  assert.equal(parseLookSensitivity('999'), LOOK_SENSITIVITY_MAX)
  assert.equal(parseLookSensitivity('1'), LOOK_SENSITIVITY_MIN)
  assert.equal(clampLookSensitivity(137), 135)
  assert.equal(clampLookSensitivity(Number.NaN), LOOK_SENSITIVITY_DEFAULT)
})

test('field of view and vertical look settings clamp and parse safely', () => {
  assert.equal(parseFieldOfView(null), FIELD_OF_VIEW_DEFAULT)
  assert.equal(parseFieldOfView('nope'), FIELD_OF_VIEW_DEFAULT)
  assert.equal(parseFieldOfView('85'), 85)
  assert.equal(parseFieldOfView('140'), FIELD_OF_VIEW_MAX)
  assert.equal(parseFieldOfView('20'), FIELD_OF_VIEW_MIN)
  assert.equal(clampFieldOfView(73.6), 74)
  assert.equal(parseInvertY('1'), true)
  assert.equal(parseInvertY('true'), true)
  assert.equal(parseInvertY('0'), false)
  assert.equal(parseInvertY(null), false)
})

test('comfort flags and best-run records reject malformed storage', () => {
  assert.equal(parseFlag('1', false), true)
  assert.equal(parseFlag('0', true), false)
  assert.equal(parseFlag('nope', true), true)
  assert.equal(parseFlag(null, false), false)
  assert.deepEqual(parseRunRecord('{"elapsed":65.4,"rooms":8,"events":2}'), {
    elapsed: 65.4,
    rooms: 8,
    events: 2,
  })
  assert.equal(parseRunRecord('{"elapsed":-1,"rooms":1,"events":0}'), undefined)
  assert.equal(parseRunRecord('broken'), undefined)
  assert.equal(isBetterRun({ elapsed: 60, rooms: 2, events: 0 }, undefined), true)
  assert.equal(isBetterRun({ elapsed: 61, rooms: 9, events: 3 }, { elapsed: 60, rooms: 2, events: 0 }), false)
})

test('sound captions point to the sound source in listener space', () => {
  assert.equal(soundArrow(0, -10, 0), '↑')
  assert.equal(soundArrow(10, 0, 0), '→')
  assert.equal(soundArrow(0, 10, 0), '↓')
  assert.equal(soundArrow(-10, 0, 0), '←')
  assert.equal(soundArrow(0, 10, Math.PI), '↑')
})

test('sound caption view hides after its timeout or when disabled', () => {
  const element = { hidden: true, textContent: '' } as HTMLElement
  const view = createSoundCaptionView(element)
  view.show('Steps ↑', 2, 10)
  view.render(11, true)
  assert.equal(element.hidden, false)
  assert.equal(element.textContent, 'Steps ↑')
  view.render(12, true)
  assert.equal(element.hidden, true)
  view.show('Chasing →', 1, 20)
  view.render(20, false)
  assert.equal(element.hidden, true)
  view.clear()
})

test('a sound caption retains priority through its full lifetime', () => {
  const element = { textContent: '', hidden: true } as HTMLElement
  const view = createSoundCaptionView(element)
  view.show('Attack', 1, 0, 5)
  view.show('Steps', 1, 0.5, 2)
  view.render(0.5, true)
  assert.equal(element.textContent, 'Attack')
  view.show('Steps', 1, 1, 2)
  view.render(1, true)
  assert.equal(element.textContent, 'Steps')
})

test('safety notice is shown once per device and survives blocked storage', () => {
  const store = new Map<string, string>()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value) },
    },
  })
  try {
    assert.equal(safetyNoticeSeen(), false)
    markSafetyNoticeSeen()
    assert.equal(safetyNoticeSeen(), true)
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('blocked') },
    },
  })
  try {
    assert.equal(safetyNoticeSeen(), false)
    assert.doesNotThrow(() => markSafetyNoticeSeen())
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

test('level registry keeps campaign order and valid copy keys', () => {
  assert.deepEqual(LEVEL_REGISTRY.map(level => level.id), ['level0'])
  const ids = LEVEL_REGISTRY.map(level => level.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(LEVEL_REGISTRY.filter(level => level.survival).length, 1)
  for (const meta of LEVEL_REGISTRY) {
    assert.equal(levelMeta(meta.id), meta)
    for (const key of [meta.name, meta.lead, meta.goal, meta.beingHint]) {
      assert.ok(Object.hasOwn(copy.en, key), `${meta.id}: ${key}`)
    }
  }
  assert.throws(() => levelMeta('unknown' as never), RangeError)
})

test('menu and HUD keys and placeholders exist in both languages', () => {
  const keys = Object.keys(copy.en).sort() as Array<keyof typeof copy.en>
  assert.deepEqual(Object.keys(copy.ru).sort(), keys)
  const fields = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
  for (const key of keys) {
    assert.ok(copy.en[key].trim() && copy.ru[key].trim(), key)
    assert.deepEqual(fields(copy.ru[key]), fields(copy.en[key]), key)
  }
  const html = readFileSync('index.html', 'utf8')
  for (const [, key] of html.matchAll(/data-i18n(?:-aria|-title)?="([^"]+)"/g)) {
    assert.ok(Object.hasOwn(copy.en, key), key)
  }
})

test('touch controls expose a held Look Back button wired to the view', () => {
  const html = readFileSync('index.html', 'utf8')
  assert.ok(html.includes('data-action="lookBack"'), 'touch HUD has a Look Back button')
  const touch = readFileSync('src/app/ui/touch.ts', 'utf8')
  assert.match(touch, /lookBack: false/)
  assert.match(touch, /action === 'lookBack'/)
  const main = readFileSync('src/level0/main.ts', 'utf8')
  assert.match(main, /actionDown\('lookBack'\) \|\| touch\.motion\.lookBack/)
})

test('Master audio passes through a brickwall limiter before the outputs', () => {
  const audio = readFileSync('src/app/audio/audio.ts', 'utf8')
  const chain = audio.slice(audio.indexOf('const limiter = new DynamicsCompressorNode'))
  assert.match(chain, /threshold: -1, knee: 0, ratio: 20, attack: 0\.001, release: 0\.05/)
  assert.match(chain, /master\.connect\(limiter\)/)
  assert.match(chain, /limiter\.connect\(normalOut\)/)
  assert.match(chain, /limiter\.connect\(monoOut\)/)
})

test('Look Back uses the smoothed blend and photo mode follows rebound jump', () => {
  const main = readFileSync('src/level0/main.ts', 'utf8')
  assert.match(main, /function viewYaw\(\) \{\s+return yaw \+ \(playing \? lookBackBlend \* Math\.PI : 0\)/)
  assert.match(main, /const up = actionDown\('jump'\) - actionDown\('crouch'\)/)
})
