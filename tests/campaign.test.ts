import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { campaignSelection, readCampaignCollection, readCampaignProgress, rememberCampaignProgress, rememberCampaignRecord } from '../src/app/campaign'
import { GENERATOR_VERSION, type RunResult } from '../src/shared/run-report'

const STORAGE = 'backrooms.campaign.v1'

function campaignStorage(t: TestContext) {
  const values = new Map<string, string>()
  const control = { quota: false }
  const history = {
    state: {} as Record<string, unknown>,
    replaceState(state: Record<string, unknown>) { this.state = structuredClone(state) },
  }
  const overrides = {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem(key: string, value: string) {
        if (control.quota) throw new DOMException('quota', 'QuotaExceededError')
        values.set(key, value)
      },
    },
    history,
  }
  for (const [key, value] of Object.entries(overrides)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  values.set(STORAGE, JSON.stringify({ version: 1, unlocked: 0, progress: {}, records: {} }))
  return { values, control, history }
}

const checkpoint = { levelId: 'level0', version: GENERATOR_VERSION, seed: 281, elapsed: 16, checkpoint: 'stop' } as const
const selection = (query: string) => campaignSelection(new URL('https://backrooms.example/' + query))

test('resume requires a compatible checkpoint and respects an explicit seed', t => {
  campaignStorage(t)
  assert.equal(selection('?seed=281&resume=1').resume, false)
  rememberCampaignProgress(checkpoint)
  assert.deepEqual(selection('?seed=281&resume=1'), { levelId: 'level0', seed: 281, resume: true })
  assert.deepEqual(selection('?resume=1'), { levelId: 'level0', seed: 281, resume: true })
  assert.deepEqual(selection('?seed=900&resume=1'), { levelId: 'level0', seed: 900, resume: false })
  assert.equal(selection('?seed=invalid&resume=1').resume, false)
  assert.equal(readCampaignProgress('level0')?.seed, 281)

  rememberCampaignProgress({ ...checkpoint, version: GENERATOR_VERSION + 1 })
  assert.equal(selection('?seed=281&resume=1').resume, false)
  assert.equal(readCampaignProgress('level0'), undefined)
})

test('a quota failure preserves the previous disk entry and resumes from current history', t => {
  const { values, control, history } = campaignStorage(t)
  rememberCampaignProgress(checkpoint)
  const disk = values.get(STORAGE)
  control.quota = true
  rememberCampaignProgress({ ...checkpoint, seed: 500 })
  assert.equal(values.get(STORAGE), disk)
  assert.equal(readCampaignProgress('level0')?.seed, 500)
  assert.equal(selection('?seed=500&resume=1').resume, true)
  assert.ok(history.state.backroomsCampaign)

  control.quota = false
  rememberCampaignProgress({ ...checkpoint, seed: 800 })
  assert.equal(readCampaignProgress('level0')?.seed, 800)
  assert.equal(history.state.backroomsCampaign, undefined)
})

test('collectibles survive slower and differently versioned runs', t => {
  campaignStorage(t)
  const best: RunResult = {
    ...checkpoint, difficulty: 'normal', outcome: 'escaped', distance: 45, rooms: 7, events: 0,
    anomalies: 0, chases: 0, escapes: 0, captures: 0, signals: ['stop', 'voice'],
    sealed: true, radio: true, crt: true, phase: 'return', badges: ['unseen'],
    log: [{ at: 1, event: 'signalStop' }, { at: 4, event: 'signalVoice' }],
  }
  rememberCampaignRecord(best)
  const slower = rememberCampaignRecord({ ...best, elapsed: 80, badges: ['runner'], log: [{ at: 4, event: 'roomChanged' }] })
  assert.equal(slower.isRecord, false)
  assert.equal(slower.best?.elapsed, 16)
  rememberCampaignRecord({ ...best, version: GENERATOR_VERSION + 1, badges: ['observer'], log: [{ at: 6, event: 'tuneMatched' }] })
  assert.deepEqual(readCampaignCollection('level0'), {
    notes: ['signalStop', 'signalVoice', 'roomChanged', 'tuneMatched'], badges: ['unseen', 'runner', 'observer'],
  })
})
