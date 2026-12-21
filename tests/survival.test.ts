import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import {
  SURVIVAL_BEST_KEY,
  clearSurvivalBest,
  isSurvival,
  parseSurvivalBest,
  readSurvivalBest,
  saveSurvivalBest,
  survivalSeed,
  survivalUrl,
} from '../src/app/survival'
import { survivalPressure, survivalRest, survivalSpawn } from '../src/level0/survival'
import { configureWorld } from '../src/level0/world'
import { coreCell } from '../src/level0/plan'
import { generatedCellKind, generatedCellSolids, generatedFurniture } from '../src/level0/procedural'
import { Level0Run } from '../src/level0/run'
import { GENERATOR_VERSION } from '../src/shared/run-report'

function storage(t: TestContext) {
  const values = new Map<string, string>()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  return values
}

test('survival best time is stored separately and only improves', t => {
  const values = storage(t)
  assert.equal(readSurvivalBest(), undefined)
  const first = saveSurvivalBest({ elapsed: 42.5, rooms: 7.9, chases: 2.2 })
  assert.equal(first.isRecord, true)
  assert.deepEqual(first.best, { elapsed: 42.5, rooms: 8, chases: 2 })
  const slower = saveSurvivalBest({ elapsed: 30, rooms: 3, chases: 1 })
  assert.equal(slower.isRecord, false)
  assert.equal(slower.best?.elapsed, 42.5)
  assert.deepEqual([...values.keys()], [SURVIVAL_BEST_KEY])
  assert.equal(readSurvivalBest()?.elapsed, 42.5)
  clearSurvivalBest()
  assert.equal(readSurvivalBest(), undefined)
})

test('survival best parser rejects malformed records', () => {
  assert.equal(parseSurvivalBest(null), undefined)
  assert.equal(parseSurvivalBest('{'), undefined)
  assert.equal(parseSurvivalBest(JSON.stringify({ elapsed: -1, rooms: 0, chases: 0 })), undefined)
  assert.equal(parseSurvivalBest(JSON.stringify({ elapsed: 5, rooms: 2 })), undefined)
  assert.deepEqual(parseSurvivalBest(JSON.stringify({ elapsed: 5, rooms: 2.4, chases: 1.6 })), {
    elapsed: 5, rooms: 2, chases: 2,
  })
})

test('survival URL keeps the level at Level 0 and seeds missing runs', () => {
  const plain = new URL('https://backrooms.example/?survival=1&level=level1&resume=1')
  assert.equal(isSurvival(plain.searchParams), true)
  assert.equal(isSurvival(new URL('https://backrooms.example/').searchParams), false)
  const normalized = survivalUrl(plain)
  assert.equal(normalized.searchParams.get('level'), 'level0')
  assert.equal(normalized.searchParams.get('resume'), null)
  assert.notEqual(survivalSeed(normalized), undefined)
  const seeded = new URL('https://backrooms.example/?survival=1&seed=77')
  assert.equal(survivalSeed(seeded), 77)
  assert.equal(survivalUrl(seeded).searchParams.get('seed'), '77')
})

test('survival pressure shortens the regroup window', () => {
  assert.equal(survivalPressure(0), 0)
  assert.equal(survivalPressure(90), 0.5)
  assert.equal(survivalPressure(9999), 1)
  assert.equal(survivalRest(0), 18)
  assert.equal(survivalRest(1), 4)
  assert.ok(survivalRest(0.5) < survivalRest(0) && survivalRest(0.5) > survivalRest(1))
})

test('survival spawn lands in a clear generated room away from story cells', () => {
  configureWorld('level0', 42)
  const spawn = survivalSpawn(42)
  assert.deepEqual(survivalSpawn(42), spawn)
  const ix = Math.round(spawn.x / (5.4))
  const iz = Math.round(spawn.z / (5.4))
  assert.equal(coreCell(ix, iz), false)
  assert.equal(generatedCellKind(ix, iz), 'room')
  assert.ok(Math.max(Math.abs(ix), Math.abs(iz)) >= 10)
  const solids = [...generatedCellSolids(ix, iz), ...generatedFurniture(ix, iz)]
  for (const [x, y, z, w, h, d, finish] of solids) {
    if (finish === 'floor' || finish === 'ceiling' || finish === 'low-ceiling') continue
    if (y + h / 2 < 0.2) continue
    assert.ok(
      Math.abs(spawn.x - x) >= w / 2 + 0.3 || Math.abs(spawn.z - z) >= d / 2 + 0.3,
      'spawn point must clear furniture and walls',
    )
  }
})

test('survival run reports its own flag and a custom chase rest', () => {
  configureWorld('level0', 42)
  const spawn = survivalSpawn(42)
  const run = new Level0Run('level0', true)
  run.tick(120)
  run.visit(spawn.x, spawn.z)
  run.chase(true)
  run.chase(false, 5)
  assert.equal(run.seconds, 120)
  assert.equal(run.protected, true)
  run.tick(5)
  assert.equal(run.protected, false)
  const world = { levelId: 'level0' as const, seed: 7, version: GENERATOR_VERSION }
  const report = run.report(world, run.hud(world, false, false, false), 'caught')
  assert.equal(report.survival, true)
  assert.equal(report.chases, 1)
  assert.equal(report.escapes, 1)
  assert.equal(report.rooms, 1)
  assert.equal(report.badges.length, 0)
})
