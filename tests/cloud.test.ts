import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { dailySeed, mergeCampaignState, readCampaignCollection, readCampaignProgress, readCampaignSnapshot, type CampaignCloudState } from '../src/app/campaign'
import { CLOUD_AUTO_RETRIES, cloudAutoRetryDelay, cloudDisplayState, createTimedFetch, missingResetColumn, parseSupabaseConfig } from '../src/app/cloud'
import { GENERATOR_VERSION, type RunResult } from '../src/shared/run-report'

const STORAGE = 'backrooms.campaign.v1'

function campaignStorage(t: TestContext) {
  const values = new Map<string, string>()
  const history = { state: {} as Record<string, unknown>, replaceState() {} }
  for (const [key, value] of Object.entries({
    localStorage: {
      getItem: (name: string) => values.get(name) ?? null,
      setItem: (name: string, data: string) => { values.set(name, data) },
    },
    history,
  })) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  values.set(STORAGE, JSON.stringify({ version: 1, unlocked: 0, progress: {}, records: {} }))
  return values
}

const progress = (seed: number, elapsed = 16, updatedAt = 100) => ({
  levelId: 'level0' as const, version: GENERATOR_VERSION, seed, elapsed, checkpoint: 'stop', updatedAt,
})
const run = (elapsed: number): RunResult => ({
  ...progress(281, elapsed),
  difficulty: 'normal', outcome: 'escaped', distance: 45, rooms: 7, events: 0,
  anomalies: 0, chases: 0, escapes: 0, captures: 0, signals: ['stop', 'voice'],
  sealed: true, radio: true, crt: true, phase: 'return', badges: ['unseen'], log: [],
})

test('daily seed is stable for a UTC day and changes on the next day', () => {
  const day = dailySeed(new Date('2026-12-20T00:10:00Z'))
  assert.equal(dailySeed(new Date('2026-12-20T23:50:00Z')), day)
  assert.notEqual(dailySeed(new Date('2026-12-21T00:00:00Z')), day)
  assert.ok(Number.isInteger(day) && day >= 0 && day <= 0xffff_ffff)
})

test('Supabase config requires a project URL and publishes no key when absent', () => {
  assert.deepEqual(parseSupabaseConfig(' https://abc.supabase.co/ ', ' key '), {
    url: 'https://abc.supabase.co', key: 'key',
  })
  assert.equal(parseSupabaseConfig('http://abc.supabase.co', 'key'), undefined)
  assert.equal(parseSupabaseConfig('https://abc.supabase.co', ''), undefined)
  assert.equal(parseSupabaseConfig(undefined, undefined), undefined)
})

test('cloud status distinguishes unsaved and pending edits from a synced state', () => {
  assert.equal(cloudDisplayState('ready', true, false, false), 'ready')
  assert.equal(cloudDisplayState('ready', true, true, false), 'unsaved')
  assert.equal(cloudDisplayState('ready', true, false, true), 'pending')
  assert.equal(cloudDisplayState('ready', true, true, true), 'unsaved')
  assert.equal(cloudDisplayState('error', true, true, true), 'error')
  assert.equal(cloudDisplayState('offline', true, true, false), 'offline')
  assert.equal(cloudDisplayState('connecting', true, false, true), 'connecting')
  assert.equal(cloudDisplayState('ready', false, true, true), 'disabled')
})

test('cloud background retries are short and capped', () => {
  assert.equal(CLOUD_AUTO_RETRIES, 2)
  assert.equal(cloudAutoRetryDelay(0), 15_000)
  assert.equal(cloudAutoRetryDelay(1), 30_000)
  assert.equal(cloudAutoRetryDelay(6), 30_000)
})

test('cloud fetch aborts a stalled request after the timeout', async () => {
  let aborted = false
  const stalled: typeof fetch = (_input, init) => new Promise<Response>((_resolve, reject) => {
    const signal = init?.signal
    const stop = () => {
      aborted = true
      reject(new Error('request aborted'))
    }
    if (signal?.aborted) stop()
    else signal?.addEventListener('abort', stop, { once: true })
  })
  const timed = createTimedFetch(stalled, 20)
  await assert.rejects(timed('https://example.supabase.co/rest/v1', { method: 'GET' }), /Cloud request timed out/)
  assert.equal(aborted, true)
})

test('cloud fetch keeps caller aborts and returns normal responses', async () => {
  let aborted = false
  const stalled: typeof fetch = (_input, init) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => {
      aborted = true
      reject(new Error('caller aborted'))
    }, { once: true })
  })
  const timed = createTimedFetch(stalled, 1000)
  const controller = new AbortController()
  const pending = timed('https://example.supabase.co/auth/v1/user', { signal: controller.signal })
  controller.abort()
  await assert.rejects(pending, /caller aborted/)
  assert.equal(aborted, true)

  const okFetch: typeof fetch = async () => new Response('{}', { status: 200 })
  const response = await createTimedFetch(okFetch, 50)('https://example.supabase.co/rest/v1')
  assert.equal(response.status, 200)
})

test('cloud merge keeps newer progress, best records and unioned collection', t => {
  campaignStorage(t)
  mergeCampaignState({
    unlocked: 2,
    progress: { level0: progress(281, 16, 200), level1: progress(77, 40, 100) },
    records: { [`${GENERATOR_VERSION}/level0/normal`]: run(16) },
    collection: { level0: { notes: ['signalStop'], badges: ['unseen'] } },
  })
  assert.equal(readCampaignProgress('level0')?.seed, 281)
  assert.equal(readCampaignSnapshot().unlocked, 1)
  assert.deepEqual(readCampaignCollection('level0'), { notes: ['signalStop'], badges: ['unseen'] })

  mergeCampaignState({
    unlocked: 1,
    progress: {
      level0: progress(900, 50, 100),
      level1: { ...progress(77, 10, 300), levelId: 'level1' },
    },
    records: {
      [`${GENERATOR_VERSION}/level0/normal`]: run(10),
    },
    collection: {
      level0: { notes: ['signalVoice', 'unknown'], badges: ['runner', 'unknown'] },
    } as unknown as CampaignCloudState['collection'],
  })
  assert.equal(readCampaignProgress('level0')?.seed, 281, 'older remote progress must not overwrite')
  assert.equal(readCampaignProgress('level1')?.elapsed, 10)
  assert.equal(readCampaignSnapshot().unlocked, 1)
  assert.equal(readCampaignSnapshot().records[`${GENERATOR_VERSION}/level0/normal`]?.elapsed, 10)
  assert.deepEqual(readCampaignCollection('level0'), {
    notes: ['signalStop', 'signalVoice'], badges: ['unseen', 'runner'],
  })
})

test('missing reset_at column is tolerated for 42703, PGRST204 and schema cache errors', () => {
  assert.equal(missingResetColumn({ code: '42703', message: 'column reset_at does not exist' }), true)
  assert.equal(missingResetColumn({ code: 'PGRST204', message: "Could not find the 'reset_at' column" }), true)
  assert.equal(missingResetColumn({ message: "Could not find the 'reset_at' column of 'backrooms_campaign_state' in the schema cache" }), true)
  assert.equal(missingResetColumn({ code: '23505', message: 'duplicate key' }), false)
  assert.equal(missingResetColumn(null), false)
})
