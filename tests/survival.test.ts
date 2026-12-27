import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import {
  SURVIVAL_BEST_KEY,
  SURVIVAL_TIPS_KEY,
  clearSurvivalBest,
  clearSurvivalTips,
  isSurvival,
  markSurvivalTip,
  parseSurvivalBest,
  parseSurvivalTips,
  readSurvivalBest,
  saveSurvivalBest,
  survivalSeed,
  survivalTipSeen,
  survivalUrl,
} from '../src/app/campaign/survival'
import {
  SURVIVAL_ALMOND_CAP,
  SURVIVAL_BREATH_GASP_SECONDS,
  SURVIVAL_BREATH_HOLD_SECONDS,
  SURVIVAL_BREATH_WARN_AT,
  SURVIVAL_DECAY_SECONDS,
  SURVIVAL_GAP_FLOOR,
  SURVIVAL_HUNT_FLOOR,
  SURVIVAL_REST_FLOOR_SECONDS,
  addAlmondWater,
  initialSurvivalBreath,
  spendAlmondWater,
  stepSurvivalBreath,
  survivalBadges,
  survivalDecayDim,
  survivalDecayFog,
  survivalDecayStage,
  survivalDoorDestination,
  survivalGapScale,
  survivalPickupRegrows,
  survivalHuntScale,
  survivalPressure,
  survivalRest,
  survivalSpawn,
} from '../src/level0/game/survival'
import { HOUND_DISSOLVE_SECONDS, HOUND_SPAWN_SECONDS, HOUND_SUMMON_SECONDS, HOUND_VENT_SCALE, SurvivalHound, survivalDuctZone, survivalHoundTarget } from '../src/level0/game/survival-hound'
import { currentVentShaft } from '../src/level0/render/set-piece-solids'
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
  // Late-run floors keep a recovery window and readable event pacing.
  assert.equal(survivalRest(100), SURVIVAL_REST_FLOOR_SECONDS)
  assert.equal(survivalGapScale(100), SURVIVAL_GAP_FLOOR)
  assert.equal(survivalHuntScale(100), SURVIVAL_HUNT_FLOOR)
  assert.ok(SURVIVAL_REST_FLOOR_SECONDS >= 4)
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

test('hound climbs into a raised vent shaft and catches on its metal floor', () => {
  configureWorld('level0', 42)
  const shaft = currentVentShaft()
  const px = (shaft.x0 + shaft.x1) / 2
  const pz = shaft.landingZ
  const scene = new Scene()
  const hound = new SurvivalHound()
  assert.equal(hound.spawn(scene, px, pz, 0, shaft.topY), true)
  const model = scene.children.find(child => child.name === 'presence-hound')
  assert.ok(model)
  assert.equal(model.scale.x, HOUND_VENT_SCALE, 'hound fits the narrow shaft')
  let caught = false
  let groundedChecks = 0
  for (let i = 1; i <= 700 && !caught; i++) {
    const time = i * 0.05
    const result = hound.update(0.05, time, px, pz, shaft.topY)
    const spot = hound.position!
    if (spot.y < shaft.topY - 0.9) {
      assert.notEqual(result, 'caught', 'a hound on the room floor must not bite through the shaft')
      groundedChecks++
    }
    if (result === 'caught') {
      caught = true
      assert.ok(Math.abs(spot.y - shaft.topY) < 0.05, 'hound catches on the raised floor')
      assert.ok(Math.abs(Math.sin(model.rotation.y)) < 0.02, 'hound faces along the shaft, not across it')
    }
  }
  assert.ok(groundedChecks > 0, 'hound starts its approach on the room floor')
  assert.equal(caught, true, 'hound reaches the raised passage')
})

test('hound chases a player standing on a raised vent ladder', () => {
  configureWorld('level0', 42)
  const shaft = currentVentShaft()
  const px = shaft.ladderX
  const pz = shaft.ladderZ
  const feetY = 1.35
  const scene = new Scene()
  const hound = new SurvivalHound()
  assert.equal(hound.spawn(scene, px, pz, 0, feetY), true)
  let caught = false
  let climbed = 0
  for (let i = 1; i <= 700 && !caught; i++) {
    const result = hound.update(0.05, i * 0.05, px, pz, feetY)
    climbed = Math.max(climbed, hound.position!.y)
    if (result === 'caught') caught = true
  }
  assert.ok(climbed > 0.3, `hound climbed the ladder to ${climbed.toFixed(2)}`)
  assert.equal(caught, true, 'lingering on the ladder must not freeze the chase')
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
  assert.deepEqual(report.badges, ['survivor', 'runner'])
})

test('survival badges follow run milestones and optional goals', () => {
  assert.deepEqual(survivalBadges(0, 0, 0, 0), [])
  assert.deepEqual(survivalBadges(119, 14, 0, 0), [])
  assert.deepEqual(survivalBadges(120, 5, 0, 0), ['survivor'])
  assert.deepEqual(survivalBadges(300, 15, 1, 1), ['survivor', 'veteran', 'wanderer', 'runner', 'observer'])
})

test('survival time milestones thicken fog and dim the halls', () => {
  assert.equal(survivalDecayStage(0), 0)
  assert.equal(survivalDecayStage(SURVIVAL_DECAY_SECONDS[0]), 1)
  assert.equal(survivalDecayStage(SURVIVAL_DECAY_SECONDS[1] - 1), 1)
  assert.equal(survivalDecayStage(SURVIVAL_DECAY_SECONDS[2]), 3)
  assert.equal(survivalDecayStage(9999), SURVIVAL_DECAY_SECONDS.length)
  assert.ok(survivalDecayFog(2) > survivalDecayFog(1) && survivalDecayFog(1) > survivalDecayFog(0))
  assert.ok(survivalDecayDim(4) > survivalDecayDim(1))
  assert.equal(survivalDecayFog(99), survivalDecayFog(SURVIVAL_DECAY_SECONDS.length))
})

test('almond water inventory caps at three bottles and spends one per decoy', () => {
  let count = 0
  for (let i = 0; i < SURVIVAL_ALMOND_CAP + 2; i++) count = addAlmondWater(count)
  assert.equal(count, SURVIVAL_ALMOND_CAP)
  assert.equal(spendAlmondWater(count), SURVIVAL_ALMOND_CAP - 1)
  assert.equal(spendAlmondWater(0), 0)
})

test('holding breath drains, gasps, then recovers before it can hold again', () => {
  const held = stepSurvivalBreath(initialSurvivalBreath(), 1, true)
  assert.equal(held.state.holding, true)
  assert.equal(held.gasp, false)
  assert.ok(held.state.charge < 1)
  const gasped = stepSurvivalBreath(held.state, SURVIVAL_BREATH_HOLD_SECONDS, true)
  assert.equal(gasped.gasp, true)
  assert.equal(gasped.state.holding, false)
  assert.ok(gasped.state.recover > 0)
  const blocked = stepSurvivalBreath(gasped.state, 0.5, true)
  assert.equal(blocked.state.holding, false)
  const recovered = stepSurvivalBreath(blocked.state, SURVIVAL_BREATH_GASP_SECONDS, false)
  assert.equal(recovered.state.recover, 0)
  assert.ok(recovered.state.charge > 0)
  assert.equal(stepSurvivalBreath(initialSurvivalBreath(), 1, false).state.holding, false)
})

test('breath hold warns once when air runs low before the gasp', () => {
  let state = { charge: 0.4, recover: 0, holding: true }
  let step = stepSurvivalBreath(state, (0.4 - SURVIVAL_BREATH_WARN_AT + 0.02) * SURVIVAL_BREATH_HOLD_SECONDS, true)
  assert.equal(step.warn, true)
  assert.equal(step.gasp, false)
  state = step.state
  step = stepSurvivalBreath(state, 0.1, true)
  assert.equal(step.warn, false, 'warning fires only when crossing the threshold')
})

test('first-run survival tips persist once and ignore malformed storage', (t) => {
  const values = storage(t)
  assert.deepEqual(parseSurvivalTips(null), [])
  assert.deepEqual(parseSurvivalTips('{'), [])
  assert.deepEqual(parseSurvivalTips(JSON.stringify(['breath', 'nope', 7])), ['breath'])
  assert.equal(survivalTipSeen('breath'), false)
  markSurvivalTip('breath')
  markSurvivalTip('breath')
  assert.equal(survivalTipSeen('breath'), true)
  assert.equal(survivalTipSeen('duct'), false)
  assert.deepEqual(parseSurvivalTips(values.get(SURVIVAL_TIPS_KEY)), ['breath'])
  clearSurvivalTips()
  assert.equal(survivalTipSeen('breath'), false)
})

test('taken generated almond water regrows in Survival after the timer', () => {
  assert.equal(survivalPickupRegrows(10, 10 + 89), false)
  assert.equal(survivalPickupRegrows(10, 10 + 90), true)
})
