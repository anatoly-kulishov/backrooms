import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import {
  platformSupportsAds,
  platformSupportsCloud,
  platformSupportsExternalLinks,
  platformSupportsTelegram,
  resolvePlatform,
} from '../src/app/boot/platform-config'
import { createPlatformAdapter, LocalStorageAdapter, normalizeLanguage, type PlatformAdapter } from '../src/app/boot/platform'
import { bindPlatformCampaignSync } from '../src/app/boot/platform-saves'
import { AD_COOLDOWN_MS, AdScheduler } from '../src/app/boot/ads'
import { readCampaignProgress, readCampaignSnapshot, rememberCampaignProgress } from '../src/app/campaign/campaign'
import { GENERATOR_VERSION } from '../src/shared/run-report'

function globals(t: TestContext, values: Record<string, unknown>) {
  const restore: Array<[string, PropertyDescriptor | undefined]> = []
  for (const [key, value] of Object.entries(values)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key)
    restore.push([key, descriptor])
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
  }
  t.after(() => {
    for (const [key, descriptor] of restore) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    }
  })
}

function memoryStorage(t: TestContext, failures = false) {
  const values = new Map<string, string>()
  globals(t, {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem(key: string, value: string) {
        if (failures) throw new DOMException('quota', 'QuotaExceededError')
        values.set(key, value)
      },
      removeItem: (key: string) => { values.delete(key) },
    },
  })
  return values
}

test('interstitial ads are capped by cooldown, persisted and skipped on standalone', async () => {
  const values = new Map<string, string>()
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
  }
  let clock = 1_000_000
  let shown = 0
  const caps = { externalLinks: false, cloud: false, telegram: false, ads: true }
  const store = {
    capabilities: caps,
    showInterstitial: async () => { shown++; return true },
  } as unknown as Parameters<AdScheduler['showInterstitial']>[0]
  const standalone = {
    capabilities: { ...caps, ads: false, externalLinks: true, cloud: true, telegram: true },
    showInterstitial: async () => { shown++; return true },
  } as typeof store

  const ads = new AdScheduler({ now: () => clock, storage })
  assert.equal(await ads.showInterstitial(standalone), false)
  assert.equal(shown, 0)
  assert.equal(await ads.showInterstitial(store), true)
  assert.equal(shown, 1)
  assert.equal(await ads.showInterstitial(store), false, 'second result inside the cooldown is skipped')
  assert.equal(shown, 1)

  clock += AD_COOLDOWN_MS - 1
  assert.equal(await ads.showInterstitial(store), false)
  clock += 1
  const reloaded = new AdScheduler({ now: () => clock, storage })
  assert.equal(await reloaded.showInterstitial(store), true, 'cooldown survives reload via session storage')
  assert.equal(shown, 2)
})

test('failed or unfilled ads still consume the cooldown slot', async () => {
  const values = new Map<string, string>()
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
  }
  let clock = 500_000
  let calls = 0
  const store = {
    capabilities: { externalLinks: false, cloud: false, telegram: false, ads: true },
    showInterstitial: async () => { calls++; return false },
  } as unknown as Parameters<AdScheduler['showInterstitial']>[0]
  const ads = new AdScheduler({ now: () => clock, storage })
  assert.equal(await ads.showInterstitial(store), false)
  assert.equal(await ads.showInterstitial(store), false)
  assert.equal(calls, 1)
})

test('platform flag resolves known targets and defaults to standalone', () => {
  assert.equal(resolvePlatform(undefined), 'standalone')
  assert.equal(resolvePlatform(''), 'standalone')
  assert.equal(resolvePlatform(' YANDEX '), 'yandex')
  assert.equal(resolvePlatform('vk'), 'vk')
  assert.equal(resolvePlatform('crazygames'), 'crazygames')
  assert.equal(resolvePlatform('unknown'), 'standalone')
  assert.equal(platformSupportsExternalLinks('standalone'), true)
  for (const id of ['yandex', 'vk', 'crazygames'] as const) {
    assert.equal(platformSupportsExternalLinks(id), false)
    assert.equal(platformSupportsCloud(id), false)
    assert.equal(platformSupportsTelegram(id), false)
  }
  assert.equal(platformSupportsCloud('standalone'), true)
  assert.equal(platformSupportsTelegram('standalone'), true)
  assert.equal(platformSupportsAds('standalone'), false)
  assert.equal(platformSupportsAds('crazygames'), false, 'Basic Launch stays ad-free')
  for (const id of ['yandex', 'vk'] as const) assert.equal(platformSupportsAds(id), true)
})

test('factory returns adapters with platform capabilities', () => {
  for (const id of ['standalone', 'yandex', 'vk', 'crazygames'] as const) {
    const adapter = createPlatformAdapter(id)
    assert.equal(adapter.id, id)
    assert.equal(adapter.supportsExternalLinks, id === 'standalone')
    assert.equal(adapter.supportsCloud, id === 'standalone')
    assert.equal(adapter.capabilities.ads, id === 'yandex' || id === 'vk', id)
  }
})

test('local storage adapter falls back safely and never grants a free reward', async t => {
  const values = memoryStorage(t)
  const adapter = new LocalStorageAdapter()
  await adapter.init()
  await adapter.saveData('demo', { ok: 1 })
  assert.deepEqual(JSON.parse(values.get('demo')!), { ok: 1 })
  assert.deepEqual(await adapter.loadData('demo', { ok: 0 }), { ok: 1 })
  values.set('broken', '{')
  assert.deepEqual(await adapter.loadData('broken', { fallback: true }), { fallback: true })
  assert.deepEqual(await adapter.loadData('missing', { fallback: true }), { fallback: true })
  let closed: boolean | undefined
  const rewarded = await adapter.showRewarded({ onClose: value => { closed = value } })
  assert.equal(rewarded, false)
  assert.equal(closed, false)
  assert.equal(normalizeLanguage('ru-RU'), 'ru')
  assert.equal(normalizeLanguage('de-DE'), 'en')

  const failing = new LocalStorageAdapter()
  const original = globalThis.localStorage
  globals(t, {
    localStorage: { getItem: () => null, setItem: () => { throw new Error('quota') } },
  })
  await assert.doesNotReject(failing.saveData('demo', 1))
  assert.equal(globalThis.localStorage === original, false)
})

test('Yandex adapter awaits init, sends ready and resolves failed ads', async t => {
  let readyCalls = 0
  let rewardedCalls = 0
  const ysdk = {
    features: {
      LoadingAPI: { ready: () => { readyCalls++ } },
      GameplayAPI: { start() {}, stop() {} },
    },
    environment: { i18n: { lang: 'ru' } },
    adv: {
      showRewardedVideo(options: { callbacks: { onError: (err: unknown) => void } }) {
        rewardedCalls++
        options.callbacks.onError(new Error('no fill'))
      },
    },
    async getPlayer() {
      return {
        async getData() { return { save: { seed: 7 } } },
        async setData() {},
      }
    },
    on() {},
  }
  globals(t, {
    window: {
      YaGames: { init: async () => ysdk },
    },
  })
  const adapter = createPlatformAdapter('yandex')
  adapter.gameplayReady()
  await adapter.init()
  assert.equal(readyCalls, 1)
  assert.equal(adapter.getLanguage(), 'ru')
  assert.deepEqual(await adapter.loadData('save', { seed: 0 }), { seed: 7 })
  let error: unknown
  const result = await adapter.showRewarded({ onError: err => { error = err } })
  assert.equal(rewardedCalls, 1)
  assert.equal(result, false)
  assert.ok(error instanceof Error)
})

test('CrazyGames adapter resolves rejected ad requests instead of hanging', async t => {
  globals(t, {
    window: {
      CrazyGames: {
        SDK: {
          async init() {},
          game: { gameplayStart() {}, gameplayStop() {}, loadingStop() {} },
          ad: {
            requestAd(_type: string, callbacks: { adError: (err: unknown) => void }) {
              callbacks.adError(new Error('blocked'))
              return Promise.resolve()
            },
          },
        },
      },
    },
  })
  const adapter = createPlatformAdapter('crazygames')
  await adapter.init()
  let errors = 0
  const shown = await adapter.showInterstitial({ onError: () => { errors++ } })
  assert.equal(shown, false)
  assert.equal(errors, 1)
})

test('platform builds merge remote saves and mirror local campaign changes', async t => {
  const values = memoryStorage(t)
  const events = new EventTarget()
  globals(t, { window: events, history: { state: {}, replaceState() {} } })
  values.set('backrooms.campaign.v1', JSON.stringify({ version: 1, unlocked: 0, progress: {}, records: {} }))
  const saved: unknown[] = []
  const remote = {
    unlocked: 2,
    progress: {
      level0: { levelId: 'level0', version: GENERATOR_VERSION, seed: 55, elapsed: 10, checkpoint: 'stop', updatedAt: 50 },
    },
    records: {},
    collection: {},
  }
  const adapter = {
    id: 'yandex',
    supportsExternalLinks: false,
    supportsCloud: false,
    capabilities: { externalLinks: false, cloud: false, telegram: false, ads: true },
    init: async () => {},
    gameplayReady() {},
    gameplayStart() {},
    gameplayStop() {},
    getLanguage: () => 'en',
    showInterstitial: async () => false,
    showRewarded: async () => false,
    saveData: async (_key: string, value: unknown) => { saved.push(value) },
    loadData: async <T,>(_key: string, fallback: T) => (remote ?? fallback) as T,
    onPause: () => () => {},
  } satisfies PlatformAdapter
  const stop = bindPlatformCampaignSync(adapter, 5)
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(readCampaignProgress('level0')?.seed, 55)
  rememberCampaignProgress({
    levelId: 'level0', version: GENERATOR_VERSION, seed: 77, elapsed: 20, checkpoint: 'start',
  })
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.ok(saved.length >= 1, 'campaign change is mirrored to the platform')
  assert.equal(readCampaignSnapshot().unlocked, 0)
  stop()
  const count = saved.length
  rememberCampaignProgress({
    levelId: 'level0', version: GENERATOR_VERSION, seed: 88, elapsed: 21, checkpoint: 'start',
  })
  await new Promise(resolve => setTimeout(resolve, 20))
  assert.equal(saved.length, count, 'stopped binding no longer saves')
})
