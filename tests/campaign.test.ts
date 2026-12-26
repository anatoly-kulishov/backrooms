import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { campaignSelection, isLevelUnlocked, mergeCampaignState, readCampaignCollection, readCampaignProgress, readCampaignSnapshot, rememberCampaignProgress, rememberCampaignRecord, resetCampaignProgress } from '../src/app/campaign/campaign'
import { launchKey, titleChoice } from '../src/app/campaign/run-choice'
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

test('the title offers a checkpoint by default while preserving map links and explicit replays', t => {
  campaignStorage(t)
  assert.equal(titleChoice(selection('')).continuing, false)
  rememberCampaignProgress(checkpoint)
  assert.equal(titleChoice(selection('')).continuing, true)
  assert.equal(titleChoice(selection('?seed=281&resume=1')).continuing, true)
  assert.equal(titleChoice(selection('?seed=281')).continuing, false)
  const link = selection('?seed=0')
  assert.equal(titleChoice(link).selectedSeed, 0)
  assert.equal(titleChoice(link).continuing, false)
  const returned = titleChoice(link, true)
  assert.equal(returned.continuing, true)
  assert.equal(returned.selectedSeed, undefined)
  assert.equal(returned.progress?.seed, 281)
  assert.equal(titleChoice({ levelId: 'level0', seed: undefined, resume: false }).continuing, true)
  rememberCampaignProgress({ ...checkpoint, version: GENERATOR_VERSION + 1 })
  assert.equal(titleChoice(selection('')).continuing, false)
})

test('pending starts detect a late checkpoint change', t => {
  campaignStorage(t)
  const path = '?level=level0&seed=281'
  const before = launchKey(selection(path))
  rememberCampaignProgress(checkpoint)
  const saved = launchKey(selection(path))
  assert.notEqual(saved, before)
  rememberCampaignProgress({ ...checkpoint, elapsed: checkpoint.elapsed + 10 })
  const newer = launchKey(selection(path))
  assert.notEqual(newer, saved)
  assert.equal(launchKey(selection(path)), newer)
})

test('resetting progress clears levels, checkpoints, records and collection', t => {
  campaignStorage(t)
  rememberCampaignProgress(checkpoint)
  mergeCampaignState({ unlocked: 3, collection: { level0: { notes: ['signalStop'], badges: ['unseen'] } } })
  const best: RunResult = {
    ...checkpoint, difficulty: 'normal', outcome: 'escaped', distance: 45, rooms: 7, events: 0,
    anomalies: 0, chases: 0, escapes: 0, captures: 0, signals: ['stop', 'voice'],
    sealed: true, radio: true, crt: true, phase: 'return', badges: ['unseen'],
    log: [{ at: 1, event: 'signalStop' }],
  }
  rememberCampaignRecord(best)
  resetCampaignProgress(1234)
  const snapshot = readCampaignSnapshot()
  assert.equal(snapshot.unlocked, 0)
  assert.equal(snapshot.resetAt, 1234)
  assert.deepEqual(snapshot.progress, {})
  assert.deepEqual(snapshot.records, {})
  assert.deepEqual(snapshot.collection, {})
  assert.equal(isLevelUnlocked('level0'), true)
  assert.equal(readCampaignProgress('level0'), undefined)
  assert.equal(readCampaignCollection('level0').notes.length, 0)
})

test('cloud merge ignores saves older than a local reset and keeps newer ones', t => {
  campaignStorage(t)
  resetCampaignProgress(1000)
  mergeCampaignState({
    unlocked: 3,
    progress: { level0: { ...checkpoint, updatedAt: 900 } },
    records: { [`${GENERATOR_VERSION}/level0/normal`]: {
      ...checkpoint, difficulty: 'normal', outcome: 'escaped', distance: 45, rooms: 7, events: 0,
      anomalies: 0, chases: 0, escapes: 0, captures: 0, signals: ['stop', 'voice'],
      sealed: true, radio: true, crt: true, phase: 'return', badges: ['unseen'],
      log: [{ at: 1, event: 'signalStop' }],
    } },
    collection: { level0: { notes: ['signalStop'], badges: ['unseen'] } },
  })
  let snapshot = readCampaignSnapshot()
  assert.equal(snapshot.unlocked, 0)
  assert.equal(snapshot.resetAt, 1000)
  assert.deepEqual(snapshot.progress, {})
  assert.deepEqual(snapshot.records, {})
  assert.deepEqual(snapshot.collection, {})

  mergeCampaignState({
    unlocked: 0,
    resetAt: 1000,
    progress: { level0: { ...checkpoint, updatedAt: 2000 } },
  })
  snapshot = readCampaignSnapshot()
  assert.equal(readCampaignProgress('level0')?.seed, 281)
  assert.equal(snapshot.resetAt, 1000)
})

test('a newer remote reset wipes local progress before merging', t => {
  campaignStorage(t)
  rememberCampaignProgress(checkpoint)
  mergeCampaignState({ unlocked: 2 })
  assert.equal(readCampaignSnapshot().unlocked, 0)
  mergeCampaignState({ resetAt: 5000 })
  const snapshot = readCampaignSnapshot()
  assert.equal(snapshot.unlocked, 0)
  assert.equal(snapshot.resetAt, 5000)
  assert.deepEqual(snapshot.progress, {})
})

test('legacy saves drop retired levels and links fall back to Level 0', t => {
  const { values } = campaignStorage(t)
  values.set(STORAGE, JSON.stringify({
    version: 1, unlocked: 5, progress: { level0: checkpoint, level1: { ...checkpoint, levelId: 'level1' } },
    records: {}, collection: { level1: { notes: [], badges: [] } },
  }))
  assert.equal(readCampaignSnapshot().unlocked, 0)
  assert.equal(isLevelUnlocked('level0'), true)
  assert.equal(readCampaignProgress('level0')?.seed, checkpoint.seed)
  assert.deepEqual(Object.keys(readCampaignSnapshot().progress), ['level0'])
  for (const level of ['level1', 'level2', 'poolrooms', 'level3', 'level4'] as const) {
    assert.equal(isLevelUnlocked(level), false)
    assert.equal(campaignSelection(new URL(`https://backrooms.example/?level=${level}`)).levelId, 'level0')
  }
})

test('retired depot journal events are dropped and old depot checkpoints are ignored', t => {
  const { values } = campaignStorage(t)
  values.set(STORAGE, JSON.stringify({
    version: 1, unlocked: 5, records: {}, progress: {
      level0: { ...checkpoint, log: [
        { at: 2, event: 'stageGate' },
        { at: 4, event: 'stageReady' },
        { at: 6, event: 'signalStop' },
      ] },
      level1: { ...checkpoint, levelId: 'level1', checkpoint: 'gate' },
    },
  }))
  const progress = readCampaignProgress('level0')
  assert.equal(progress?.elapsed, checkpoint.elapsed)
  assert.deepEqual(progress?.log, [{ at: 6, event: 'signalStop' }])
  assert.deepEqual(Object.keys(readCampaignSnapshot().progress), ['level0'])
})

test('a corrupted primary save falls back to the backup copy', t => {
  const { values } = campaignStorage(t)
  rememberCampaignProgress({ ...checkpoint, seed: 281 })
  rememberCampaignProgress({ ...checkpoint, seed: 500 })
  assert.equal(values.get(STORAGE)?.includes('500'), true)
  assert.equal(values.get(`${STORAGE}.bak`)?.includes('281'), true)
  values.set(STORAGE, '{"version":1,"unlocked":')
  assert.equal(readCampaignProgress('level0')?.seed, 281)
})

test('a save from a newer schema is not overwritten by this build', t => {
  const { values } = campaignStorage(t)
  const newer = JSON.stringify({ version: 1, schemaVersion: 99, unlocked: 1, progress: {}, records: {} })
  values.set(STORAGE, newer)
  rememberCampaignProgress({ ...checkpoint, seed: 777 })
  assert.equal(values.get(STORAGE), newer)
})
