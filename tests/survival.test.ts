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
} from '../src/app/campaign/survival'
import {
  survivalDoorDestination,
  survivalGapScale,
  survivalHuntScale,
  survivalPressure,
  survivalRest,
  survivalSpawn,
} from '../src/level0/game/survival'
import { HOUND_DISSOLVE_SECONDS, HOUND_SPAWN_SECONDS, HOUND_SUMMON_SECONDS, SurvivalHound, survivalDuctZone, survivalHoundTarget } from '../src/level0/game/survival-hound'
import { Scene } from 'three'
import { configureWorld } from '../src/level0/world/world'
import { Level0Run } from '../src/level0/game/run'
import { coreCell } from '../src/level0/world/plan'
import { corridorLow, generatedCellKind } from '../src/level0/world/procedural'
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
  const fresh = survivalUrl(seeded, true)
  assert.notEqual(fresh.searchParams.get('seed'), '77')
  assert.notEqual(survivalSeed(fresh), undefined)
})

test('survival pressure grows proportionally with time and keeps tightening', () => {
  assert.equal(survivalPressure(0), 0)
  assert.equal(survivalPressure(45), 0.5)
  assert.equal(survivalPressure(90), 1)
  assert.equal(survivalPressure(180), 2)
  assert.ok(survivalPressure(360) > survivalPressure(180))
  assert.equal(survivalRest(0), 18)
  assert.ok(survivalRest(1) < survivalRest(0.5) && survivalRest(0.5) < survivalRest(0))
  assert.ok(survivalRest(10) >= 1.5)
  assert.ok(survivalGapScale(2) < survivalGapScale(1) && survivalGapScale(1) < survivalGapScale(0))
  assert.ok(survivalHuntScale(2) < survivalHuntScale(1) && survivalHuntScale(1) < survivalHuntScale(0))
})

test('survival hound targets low maintenance ducts only', () => {
  configureWorld('level0', 42)
  assert.equal(survivalHoundTarget([0, 0]), false)
  let found = false
  for (let x = -20; x <= 20 && !found; x++) {
    for (let z = -20; z <= 20 && !found; z++) {
      if (!corridorLow(x, z)) continue
      assert.equal(survivalHoundTarget([x, z]), true)
      found = true
    }
  }
  assert.equal(found, true)
})

test('duct zone covers the mouth so stepping to its edge cannot reset the hound', () => {
  configureWorld('level0', 42)
  let duct: [number, number] | undefined
  for (let x = -20; x <= 20 && !duct; x++) {
    for (let z = -20; z <= 20 && !duct; z++) {
      if (survivalHoundTarget([x, z])) duct = [x, z]
    }
  }
  assert.ok(duct)
  assert.equal(survivalDuctZone(duct), true)
  assert.equal(survivalDuctZone([duct[0] + 1, duct[1]]), true)
  assert.equal(survivalDuctZone([duct[0], duct[1] - 1]), true)
  let far: [number, number] | undefined
  for (let x = -20; x <= 20 && !far; x++) {
    for (let z = -20; z <= 20 && !far; z++) {
      const cell: [number, number] = [x, z]
      if (!survivalDuctZone(cell) && !coreCell(x, z) && !corridorLow(x, z)) far = cell
    }
  }
  assert.ok(far)
  assert.equal(survivalDuctZone(far), false)
})

test('a chasing Being summons the hound into a low passage much faster than camping', () => {
  assert.ok(HOUND_SUMMON_SECONDS > 0 && HOUND_SUMMON_SECONDS < HOUND_SPAWN_SECONDS / 2)
})

test('a dismissed hound dissolves before leaving the scene', () => {
  configureWorld('level0', 42)
  let target: [number, number] | undefined
  for (let x = -20; x <= 20 && !target; x++) {
    for (let z = -20; z <= 20 && !target; z++) {
      if (corridorLow(x, z) && !coreCell(x, z)) target = [x, z]
    }
  }
  assert.ok(target)
  const scene = new Scene()
  const hound = new SurvivalHound()
  const [ix, iz] = target
  assert.equal(hound.spawn(scene, ix * 5.4, iz * 5.4, 0), true)
  const children = scene.children.length
  hound.dismiss(scene)
  assert.equal(hound.active, false)
  assert.equal(scene.children.length, children, 'fading hound should stay visible')
  hound.updateDissolve(HOUND_DISSOLVE_SECONDS * 0.5, scene)
  assert.equal(scene.children.length, children, 'hound should still be dissolving halfway')
  hound.updateDissolve(HOUND_DISSOLVE_SECONDS, scene)
  assert.equal(scene.children.length, children - 1, 'dissolved hound should be removed')
})

test('survival spawn starts behind the entry furniture pile facing north', () => {
  configureWorld('level0', 42)
  const spawn = survivalSpawn(42)
  assert.deepEqual(survivalSpawn(42), spawn)
  assert.deepEqual(spawn, { x: 0, y: 0, z: -1.55, yaw: Math.PI })
})

test('survival doors drop into a clear room away from the door and story cells', () => {
  configureWorld('level0', 42)
  const spawn = survivalSpawn(42)
  const first = survivalDoorDestination(42, spawn.x, spawn.z, 0)
  const second = survivalDoorDestination(42, first.x, first.z, 1)
  assert.deepEqual(survivalDoorDestination(42, spawn.x, spawn.z, 0), first)
  for (const [point, from] of [[first, spawn], [second, first]] as const) {
    assert.ok(Math.hypot(point.x - from.x, point.z - from.z) > 5.4)
    const ix = Math.round(point.x / 5.4)
    const iz = Math.round(point.z / 5.4)
    assert.equal(coreCell(ix, iz), false)
    assert.equal(generatedCellKind(ix, iz), 'room')
  }
})

test('survival run never records campaign signals', () => {
  const run = new Level0Run('level0', true)
  assert.equal(run.collect('voice'), false)
  assert.equal(run.collect('stop'), false)
  assert.equal(run.collect('screen'), false)
  assert.deepEqual(run.signals, [])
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
