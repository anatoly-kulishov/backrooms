import assert from 'node:assert/strict'
import test from 'node:test'
import { isCampaignProgress } from '../src/app/campaign/campaign'
import { SAVE_SCHEMA_VERSION, campaignDataSchema, campaignProgressSchema, cloudRecordSchema } from '../src/app/campaign/campaign-schema'
import { GENERATOR_VERSION } from '../src/shared/run-report'

const checkpoint = {
  levelId: 'level0', version: GENERATOR_VERSION, seed: 42, elapsed: 12, checkpoint: 'stop',
}

test('zod checkpoint schema accepts valid progress and rejects malformed fields', () => {
  assert.equal(campaignProgressSchema.safeParse(checkpoint).success, true)
  assert.equal(isCampaignProgress(checkpoint as never), true)
  assert.equal(isCampaignProgress({ ...checkpoint, seed: -1 } as never), false)
  assert.equal(isCampaignProgress({ ...checkpoint, seed: 0x1_0000_0000 } as never), false)
  assert.equal(isCampaignProgress({ ...checkpoint, elapsed: Number.NaN } as never), false)
  assert.equal(isCampaignProgress({ ...checkpoint, version: GENERATOR_VERSION + 1 } as never), false)
  assert.equal(isCampaignProgress({ ...checkpoint, levelId: 'lost' } as never), false)
  assert.equal(isCampaignProgress({ ...checkpoint, signals: ['stop', 'bogus'] } as never), false)
  assert.equal(isCampaignProgress({ ...checkpoint, lore: ['unknown'] } as never), false)
  assert.equal(isCampaignProgress({ ...checkpoint, state: [1, Number.POSITIVE_INFINITY] } as never), false)
  assert.equal(isCampaignProgress({ ...checkpoint, log: [{ at: 1, event: 'bogus' }] } as never), false)
  assert.equal(isCampaignProgress({ ...checkpoint, log: [{ at: 1, event: 'signalStop', direction: 'X' }] } as never), false)
  assert.equal(isCampaignProgress({ ...checkpoint, changes: [[1.5, 2, true]] } as never), false)
  assert.equal(isCampaignProgress({ ...checkpoint, changes: [[1, 2, true, 4]] } as never), false)
  assert.equal(isCampaignProgress({ ...checkpoint, captures: -1 } as never), false)
  assert.equal(isCampaignProgress({ ...checkpoint, updatedAt: Number.NaN } as never), false)
  const validFull = {
    ...checkpoint,
    signals: ['stop', 'voice'],
    lore: ['async-log', 'vhs-tape'],
    switches: ['switch-stop'],
    state: [1, 0],
    rooms: ['0,0'],
    log: [{ at: 2, event: 'signalStop', direction: '↑', place: 'north' }],
    changes: [[1, -2, false]],
    captures: 0, chases: 1, escapes: 1, events: 2, anomalies: 1, distance: 20, updatedAt: 100,
  }
  assert.equal(campaignProgressSchema.safeParse(validFull).success, true)
})

test('zod campaign envelope accepts schema 1 saves and migrates to the current schema version', () => {
  const legacy = { version: 1, unlocked: 2, progress: {}, records: {} }
  assert.equal(campaignDataSchema.safeParse(legacy).success, true)
  const current = {
    version: 1, schemaVersion: SAVE_SCHEMA_VERSION, order: 2, unlocked: 1,
    progress: {}, records: {}, collection: {}, resetAt: 10,
  }
  assert.equal(campaignDataSchema.safeParse(current).success, true)
  assert.equal(campaignDataSchema.safeParse({ ...current, schemaVersion: SAVE_SCHEMA_VERSION + 1 }).success, false)
  assert.equal(campaignDataSchema.safeParse({ ...current, unlocked: 99 }).success, false)
  assert.equal(campaignDataSchema.safeParse({ ...current, progress: undefined }).success, false)
  assert.equal(campaignDataSchema.safeParse({ ...current, resetAt: -1 }).success, false)
})

test('zod cloud record schema validates the result core and keeps display columns', () => {
  const row = {
    outcome: 'escaped', levelId: 'level0', version: GENERATOR_VERSION, difficulty: 'normal',
    seed: 42, elapsed: 30.5, playerId: 'abc', badges: ['runner'],
  }
  assert.equal(cloudRecordSchema.safeParse(row).success, true)
  assert.equal(cloudRecordSchema.safeParse({ ...row, outcome: 'caught' }).success, false)
  assert.equal(cloudRecordSchema.safeParse({ ...row, levelId: 'level99' }).success, false)
  assert.equal(cloudRecordSchema.safeParse({ ...row, seed: -5 }).success, false)
  assert.equal(cloudRecordSchema.safeParse({ ...row, elapsed: -1 }).success, false)
  assert.equal(cloudRecordSchema.safeParse({ ...row, difficulty: 'hard' }).success, false)
  assert.equal(cloudRecordSchema.safeParse(undefined).success, false)
})
