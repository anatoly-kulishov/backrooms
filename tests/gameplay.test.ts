import test from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Scene, Vector3, Texture } from 'three'
import { Level0Run, canExitLevel, runMode } from '../src/level0/run'
import { currentRunResult, hasNextLevel, renderRunResult, stageTask } from '../src/app/run-view'
import { readCampaignProgress, rememberCampaignProgress } from '../src/app/campaign'
import { buildLevel0Interactables, STOP, STORY_CRT, VOICE } from '../src/level0/interact'
import { Level0Encounters, crtInteractId } from '../src/level0/encounters'
import { standeeInCell } from '../src/level0/standee'
import { storyCrtItem } from '../src/level0/procedural'
import { configureWorld } from '../src/level0/world'
import { createStagePlan } from '../src/level0/stage-plan'
import { StageRun } from '../src/level0/stage-run'
import { buildEntity, LISTEN_TIME } from '../src/level0/wing'
import { BASE_BEING_HABIT, beingHabit } from '../src/level0/being-habits'
import { buildStage } from '../src/level0/stages'
import { Level0Ambience } from '../src/level0/ambience'
import type { Mixer } from '../src/app/audio'
import { Motion } from '../src/engine/physics/character'
import { addBoxCollider } from '../src/level0/models'
import { level0Wing, level0World } from '../src/level0/layout'
import { CELL, shiftWalls } from '../src/level0/plan'
import { createLevel0Nav } from '../src/level0/nav'
import { stageNpc } from '../src/level0/visitors'
import { STAGE_RETURN, STAGE_RETURN_ID } from '../src/level0/stage-return'

await RAPIER.init()

test('debug runs display results without overwriting a real checkpoint, records or unlocks', t => {
  const storage = new Map<string, string>()
  const mocks = {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
    document: {
      getElementById: () => ({ replaceChildren() {} }),
      createElement: () => ({}),
    },
  }
  for (const [key, value] of Object.entries(mocks)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  const world = configureWorld('level0', 42)
  rememberCampaignProgress({ levelId: world.levelId, version: world.version, seed: 701, checkpoint: 'voice', elapsed: 98 })
  const before = new Map(storage)
  const game = new Level0Run()
  game.collect('stop')
  game.collect('screen')
  const hud = game.hud(world, true, true, true)
  for (const query of ['explore=1', 'explore', 'shot=chair', 'splashShot=doorway', 'being=1']) {
    const { persist } = runMode(new URLSearchParams(query))
    for (const outcome of ['caught', 'escaped'] as const) {
      renderRunResult(game.report(world, hud, outcome), persist)
      assert.equal(currentRunResult()?.outcome, outcome)
      assert.deepEqual(storage, before)
      assert.equal(hasNextLevel(), false)
      assert.equal(readCampaignProgress('level0')?.seed, 701)
    }
  }
  renderRunResult(game.report(world, hud, 'escaped'), runMode(new URLSearchParams('seed=42')).persist)
  assert.equal(hasNextLevel(), true)
  assert.equal(readCampaignProgress('level0'), undefined)
})

const all = ['stop', 'voice', 'screen'] as const
const props = { stop: STOP, voice: VOICE, screen: STORY_CRT }
for (const first of all) for (const second of all) {
  if (first === second) continue
  test('record ' + first + ' then ' + second + ' without audio or timed encounters', () => {
    const world = configureWorld('level0', 42)
    const voice = standeeInCell(...world.greeter)
    assert.ok(voice)
    const game = new Level0Run()
    const interact = buildLevel0Interactables(new Scene(), { voice })
    interact.activateFarCrt({ id: STORY_CRT, ...storyCrtItem() })
    interact.use('radio')
    interact.use('crt')
    assert.equal(game.canSeal(1, false, true), false)
    for (const signal of [first, second]) {
      const id = props[signal]
      const point = interact.position(id)!
      assert.ok(point)
      const eye = id === STOP
        ? new Vector3(point.x, 1.65, point.z - 1.3)
        : new Vector3(Math.round(point.x / CELL) * CELL, 1.65, Math.round(point.z / CELL) * CELL)
      if (id === VOICE) eye.lerp(new Vector3(point.x, eye.y, point.z), 0.3)
      const look = new Vector3(point.x, point.y, point.z).sub(eye).normalize()
      const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
      assert.equal(interact.target(eye, look, () => false), undefined)
      assert.equal(interact.target(eye, look, (x, z) => nav.hasSight(eye, { x, z })), id)
      const action = interact.use(id)
      assert.equal(action.on, signal === 'voice')
      assert.equal(game.collect(signal), true)
      assert.equal(game.collect(signal), false)
      if (first === signal) assert.equal(game.canSeal(2, false, true), false)
    }
    assert.equal(game.canSeal(1, false, false), false)
    assert.equal(game.canSeal(1, true, true), false)
    assert.equal(game.canSeal(0.35, false, true), false)
    assert.equal(game.canSeal(0.15, false, true), true)
    assert.equal(game.update(true, interact.isOn('radio'), interact.isOn('crt')), true)
    interact.use('crt')
    assert.equal(canExitLevel(true, interact.isOn('radio'), interact.isOn('crt')), false)
    assert.deepEqual(game.signals, [first, second])
    game.collect(all.find(s => !game.signals.includes(s))!)
    const report = game.report(world, game.hud(world, true, true, true), 'escaped')
    assert.equal(report.events, 0)
    assert.deepEqual(report.badges, ['unseen', 'explorer'])
    game.reset()
    assert.equal(game.log.length, 0)
    assert.equal(game.signals.length, 0)
    interact.reset()
    assert.equal(interact.isOn(STORY_CRT), false)
    assert.equal(interact.isOn(VOICE), false)
  })
}

test('story CRT remains off after an unrelated encounter CRT is cleaned up', () => {
  const interact = buildLevel0Interactables(new Scene())
  const id = crtInteractId(10)
  const screen = storyCrtItem()
  interact.activateFarCrt({ id: STORY_CRT, ...screen })
  interact.activateFarCrt({ id, ...screen, x: screen.x + CELL })
  assert.equal(interact.use(STORY_CRT).on, false)
  interact.deactivateFarCrt(id)
  assert.equal(interact.use(STORY_CRT).on, false)
  assert.ok(interact.position(STORY_CRT))
  const scheduler = new Level0Encounters({ firstDelay: 0, reserved: () => true, random: () => 0.3 })
  assert.equal(scheduler.update(60, screen, true).started, undefined)
  const event = scheduler.update(61, screen).started
  assert.notEqual(event?.kind, 'crt')
  assert.notEqual(event?.kind, 'blackout')
})

test('hint timing, chase cooldown, first catch, resume and badges follow actual milestones', () => {
  const game = new Level0Run()
  const world = configureWorld('level0', 7)
  assert.equal(game.phase, 'intro')
  assert.equal(game.protected, false)
  game.tick(45)
  assert.equal(game.hint('guideStop'), 'guideStop')
  assert.equal(game.log.length, 0)
  game.tick(45)
  assert.equal(game.hint('guideStop'), 'guideStop')
  assert.equal(game.log[0].event, 'guideStop')
  game.collect('stop')
  assert.equal(game.hint('guideVoice'), undefined)
  game.tick(10)
  game.chase(true)
  game.chase(true)
  game.chase(false)
  assert.equal(game.phase, 'rest')
  game.tick(20)
  assert.equal(game.protected, false)
  game.chase(true)
  assert.equal(game.capture(true), true)
  assert.equal(game.protected, true)
  game.visit(0, 0, 5)
  game.recordEvent(true)
  const reloaded = new Level0Run()
  reloaded.loadStats({ ...world, ...game.saveStats(), checkpoint: 'stop', signals: [...game.signals] })
  assert.equal(reloaded.protected, true)
  assert.deepEqual(reloaded.signals, ['stop'])
  assert.equal(reloaded.capture(true), false)
  const data = reloaded.report(world, reloaded.hud(world, false, false, false), 'caught')
  assert.deepEqual([data.chases, data.escapes, data.captures, data.events, data.anomalies, data.distance], [2, 1, 2, 1, 1, 5])
  assert.deepEqual(data.badges, [])
})

test('crouching reduces hearing to 2.5 m and protected players cannot start a chase', () => {
  function listen(distance: number, crouched: boolean, guarded: boolean) {
    const being = buildEntity(new Scene(), level0Wing)
    being.body.position.set(0, 0, 0)
    const eye = new Vector3(distance, 1.02, 0)
    return being.update(eye, new Vector3(1, 0, 0), 1 / 60, 0, {
      player: { x: distance, z: 0, speed: 2.8, crouched, protected: guarded },
    })
  }
  assert.equal(listen(3, false, false).state, 'investigate')
  assert.equal(listen(3, true, false).state, 'roam')
  assert.equal(listen(2.4, true, false).state, 'investigate')
  assert.equal(listen(0.4, false, true).state, 'roam')
})

test('almond water masking shortens the Being hearing radius', () => {
  function listen(distance: number, mask: number) {
    const being = buildEntity(new Scene(), level0Wing)
    being.body.position.set(0, 0, 0)
    const eye = new Vector3(distance, 1.02, 0)
    return being.update(eye, new Vector3(1, 0, 0), 1 / 60, 0, {
      player: { x: distance, z: 0, speed: 2.8, mask },
    })
  }
  assert.equal(listen(4, 1).state, 'investigate')
  assert.equal(listen(4, 0.45).state, 'roam')
})

test('Being habits follow stage machinery, steam, water and office lights', () => {
  assert.deepEqual(beingHabit(), BASE_BEING_HABIT)
  assert.equal(beingHabit({ stage: 'level0', lit: true, wet: true }).id, 'default')

  const quietFreight = beingHabit({ stage: 'level1', masking: false })
  const busyFreight = beingHabit({ stage: 'level1', masking: true })
  assert.equal(quietFreight.hearingScale, 1)
  assert.ok(busyFreight.hearingScale < quietFreight.hearingScale)
  assert.ok(busyFreight.searchTime > quietFreight.searchTime)

  const steam = beingHabit({ stage: 'level2', steam: true })
  const vented = beingHabit({ stage: 'level2', steam: false })
  assert.ok(steam.visionRange < vented.visionRange)
  assert.ok(steam.visionDot > vented.visionDot)

  const dryPool = beingHabit({ stage: 'poolrooms', wet: false })
  const wetPool = beingHabit({ stage: 'poolrooms', wet: true })
  assert.ok(wetPool.loseSight > dryPool.loseSight)
  assert.ok(wetPool.listenTime > dryPool.listenTime)
  assert.ok(wetPool.searchTime > dryPool.searchTime)
  assert.ok(wetPool.searchCells > dryPool.searchCells)

  const quietEngine = beingHabit({ stage: 'level3', masking: false })
  const busyEngine = beingHabit({ stage: 'level3', masking: true })
  assert.ok(busyEngine.loseSight < quietEngine.loseSight)
  assert.ok(busyEngine.listenTime < quietEngine.listenTime)

  const litOffice = beingHabit({ stage: 'level4', lit: true })
  const darkOffice = beingHabit({ stage: 'level4', lit: false })
  assert.ok(litOffice.visionRange > BASE_BEING_HABIT.visionRange)
  assert.ok(darkOffice.visionRange < BASE_BEING_HABIT.visionRange)
  assert.ok(litOffice.alertDelay < darkOffice.alertDelay)
})

test('warehouse machinery masks walking footsteps for the Being', () => {
  function listen(masking: boolean) {
    const being = buildEntity(new Scene(), level0Wing)
    being.body.position.set(0, 0, 0)
    const eye = new Vector3(4, 1.02, 0)
    return being.update(eye, new Vector3(1, 0, 0), 1 / 60, 0, {
      environment: { stage: 'level1', masking },
      player: { x: 4, z: 0, speed: 2.8 },
    })
  }
  assert.equal(listen(false).state, 'investigate')
  assert.equal(listen(true).state, 'roam')
})

test('Being catches a close runner crossing in front instead of missing them', () => {
  const being = buildEntity(new Scene(), level0Wing)
  being.body.position.set(0, 0, 0)
  const eye = new Vector3(-2.4, 1.65, 0)
  const look = new Vector3(1, 0, 0)
  let result = being.update(eye, look, 1 / 60, 0, {
    player: { x: -2.4, z: 0, vx: 0, vz: 7.5, speed: 7.5, sprinting: true },
  })
  for (let i = 1; i < 5; i++) {
    result = being.update(eye, look, 1 / 60, i / 60, {
      player: { x: -2.4, z: 0, vx: 0, vz: 7.5, speed: 7.5, sprinting: true },
    })
  }
  assert.equal(result.chasing, true)
})

test('Being stops to listen after losing sight before starting the search', () => {
  const being = buildEntity(new Scene(), level0Wing)
  being.body.position.set(0, 0, 0)
  const look = new Vector3(1, 0, 0)
  const closeEye = new Vector3(1.2, 1.65, 0)
  let started = being.update(closeEye, look, 1 / 60, 0, {
    player: { x: 1.2, z: 0, speed: 0 },
  })
  for (let i = 1; i < 4; i++) {
    started = being.update(closeEye, look, 1 / 60, 0, {
      player: { x: 1.2, z: 0, speed: 0 },
    })
  }
  assert.equal(started.state, 'chase')
  // Move the player behind the closed south wall so the Being loses sight.
  const player = { x: 0, z: -2.95, speed: 0 }
  const eye = new Vector3(player.x, 1.65, player.z)
  const dt = 1 / 30
  const states: string[] = []
  let time = 0
  let listenFrom = -1
  let listenTo = -1
  let listenX = 0
  let listenZ = 0
  let movedWhileListening = 0
  let searchAt = -1
  for (let i = 0; i < 300; i++) {
    time += dt
    const result = being.update(eye, look, dt, time, { player })
    if (result.state !== states.at(-1)) states.push(result.state)
    if (result.state === 'listen') {
      if (listenFrom < 0) {
        listenFrom = time
        listenX = being.body.position.x
        listenZ = being.body.position.z
      }
      listenTo = time
      movedWhileListening = Math.max(movedWhileListening, Math.hypot(being.body.position.x - listenX, being.body.position.z - listenZ))
    }
    if (result.state === 'search' && searchAt < 0) searchAt = time
  }
  assert.ok(states.includes('listen'), `expected listen state, saw ${states.join(' -> ')}`)
  assert.equal(movedWhileListening, 0, 'Being moved while listening')
  assert.ok(listenTo - listenFrom >= LISTEN_TIME - 2 * dt && listenTo - listenFrom <= LISTEN_TIME + 2 * dt)
  assert.ok(searchAt > listenFrom, 'search did not start after listening')
})

test('roaming Being copies a human voice from the dark', () => {
  const being = buildEntity(new Scene(), level0Wing)
  being.body.position.set(0, 0, 0)
  // Player is behind the Being and far enough that it neither sees nor hears them.
  const eye = new Vector3(12, 1.65, 0)
  const result = being.update(eye, new Vector3(1, 0, 0), 1 / 60, 100, {
    player: { x: 12, z: 0, speed: 0 },
  })
  assert.equal(result.state, 'roam')
  assert.equal(result.cue, 'mimic')
})

test('dormant Being stays hidden and silent until it wakes at an ambush point', () => {
  const being = buildEntity(new Scene(), level0Wing)
  being.setDormant(true)
  being.reset()
  assert.equal(being.body.visible, false)
  const hidden = being.update(new Vector3(5 * CELL, 1.02, CELL), new Vector3(1, 0, 0), 1 / 60, 0, {
    player: { x: 5 * CELL + 0.5, z: CELL, speed: 3 },
  })
  assert.equal(hidden.chasing, false)
  assert.equal(hidden.state, 'roam')
  assert.equal(being.investigate(5 * CELL, CELL, 0), false)
  being.setDormant(false, { x: CELL, z: 0 })
  assert.equal(being.body.visible, true)
  assert.equal(being.body.position.x, CELL)
  assert.equal(being.body.position.z, 0)
})

test('warehouse power capacity and pool currents use independent level rules', () => {
  const warehouse = new StageRun(createStagePlan('level1', 42))
  const [light, gate] = warehouse.plan.actions
  assert.equal(warehouse.use(gate, 0), 'stageCapacity')
  warehouse.use(light, 1)
  warehouse.use(gate, 2)
  assert.equal(warehouse.ready, false)
  warehouse.updateGates([], () => false, () => {})
  assert.equal(warehouse.ready, true)
  assert.equal(warehouse.plan.isOn('light'), false)
  warehouse.restore(undefined, 0)
  warehouse.updateGates([], () => false, () => {}, true)
  assert.equal(warehouse.ready, false)
  const pool = new StageRun(createStagePlan('poolrooms', 43))
  assert.ok(pool.noiseScale(0, 0) < pool.noiseScale(CELL, 0))
  pool.use(pool.plan.actions[0], 5)
  pool.updateGates([], () => false, () => {})
  assert.equal(pool.ready, true)
  assert.equal(pool.plan.isWet(CELL, 0), false)
})

test('warehouse HUD guides the power puzzle step by step', () => {
  const plan = createStagePlan('level1', 42)
  const warehouse = new StageRun(plan)
  const [light, gate] = plan.actions
  const task = () => stageTask('level1', { phase: 'explore', stage: warehouse.hud(0) })
  assert.equal(task(), 'stageLevel1FreeGate')
  assert.equal(warehouse.started, false)
  assert.deepEqual([...warehouse.hud(0).active].sort(), ['lift', 'light'])
  assert.equal(warehouse.use(light, 1), 'stageLight')
  assert.equal(warehouse.started, false)
  assert.equal(task(), 'stageLevel1Gate')
  assert.equal(warehouse.use(gate, 2), 'stageGate')
  assert.equal(warehouse.started, true)
  warehouse.updateGates([], () => false, () => {})
  assert.equal(task(), 'stageReady')
  const wrongOrder = new StageRun(createStagePlan('level1', 42))
  const actions = wrongOrder.plan.actions
  wrongOrder.use(actions.find(a => a.id === 'lift')!, 1)
  wrongOrder.use(actions.find(a => a.id === 'gate')!, 2)
  assert.equal(stageTask('level1', { phase: 'explore', stage: wrongOrder.hud(0) }), 'stageLevel1FreeLift')
})

test('abandoned office needs lights, ventilation and lift with two fire doors', () => {
  const plan = createStagePlan('level4', 42)
  const office = new StageRun(plan)
  assert.equal(plan.gates.length, 2)
  assert.equal(stageTask('level4', { phase: 'explore', stage: office.hud(0) }), 'stageLevel4')
  const light = plan.actions.find(action => action.id === 'light')!
  const fan = plan.actions.find(action => action.id === 'fan')!
  const lift = plan.actions.find(action => action.id === 'lift')!
  office.use(light, 1)
  assert.equal(office.ready, false)
  office.use(fan, 2)
  office.updateGates([], () => false, () => {})
  assert.equal(plan.isClosed(0), false)
  assert.equal(plan.isClosed(1), true)
  assert.equal(office.ready, false)
  office.use(lift, 3)
  office.updateGates([], () => false, () => {})
  assert.equal(office.ready, true)
  assert.equal(stageTask('level4', { phase: 'explore', stage: office.hud(3) }), 'stageReady')
  const saved = office.save(4)
  office.restore(saved, 10)
  office.updateGates([], () => false, () => {}, true)
  assert.equal(office.plan.isOn('light'), true)
  assert.equal(office.plan.isOn('fan'), true)
  assert.equal(office.plan.isOn('lift'), true)
  assert.equal(office.ready, true)
})

test('pipe dreams gate needs both the steam valve and the exhaust fan', () => {
  const plan = createStagePlan('level2', 42)
  const run = new StageRun(plan)
  assert.equal(stageTask('level2', { phase: 'explore', stage: run.hud(0) }), 'stageLevel2')
  const valve = plan.actions.find(action => action.id === 'valve')!
  const exhaust = plan.actions.find(action => action.id === 'exhaust')!
  assert.equal(run.use(valve, 1), 'stageValve')
  run.updateGates([], () => false, () => {})
  assert.equal(run.ready, false)
  assert.equal(run.use(exhaust, 2), 'stageExhaust')
  run.updateGates([], () => false, () => {})
  assert.equal(run.ready, true)
  assert.equal(stageTask('level2', { phase: 'explore', stage: run.hud(2) }), 'stageReady')
})

test('airlock doors wait for actors and sight, preserve the return path after timeout', () => {
  const machine = new StageRun(createStagePlan('level3', 42))
  machine.use(machine.plan.actions[0], 10)
  machine.use(machine.plan.actions[1], 17)
  assert.equal(machine.hud(17).seconds, 53)
  assert.equal(machine.masking, true)
  const [gx, , gz] = machine.plan.gates[0]
  machine.updateGates([], () => true, () => assert.fail('visible'))
  assert.equal(machine.ready, false)
  machine.updateGates([{ x: gx, z: gz, radius: 0.62 }], () => false, () => {})
  assert.equal(machine.ready, false)
  machine.updateGates([], () => false, () => {})
  assert.equal(machine.ready, true)
  const save = machine.save(20)
  machine.restore(save, 90)
  assert.equal(machine.expire(139), false)
  assert.equal(machine.expire(140), true)
  assert.equal(machine.ready, false)
  machine.updateGates([{ x: 2 * CELL, z: 2 * CELL, radius: 0.32 }], () => false, () => assert.fail('trapped'))
  machine.updateGates([], () => false, () => {})
  assert.equal(machine.plan.isClosed(0), true)
  assert.equal(machine.plan.isClosed(1), true)
})

test('all stage switches can be operated from their checkpoints with the actual sight filter', () => {
  try {
    for (const levelId of ['level1', 'level2', 'poolrooms', 'level3', 'level4'] as const) {
      for (const seed of [0, 1, 2, 3]) {
        const { stage } = configureWorld(levelId, seed)
        assert.ok(stage)
        const interact = buildLevel0Interactables(new Scene(), { stage })
        const nav = createLevel0Nav(stage.wing.cells, stage.wing.links)
        const sim = new Motion(stage)
        for (const action of stage.actions) {
          sim.warp(action.checkpoint)
          sim.step({ forward: 0, right: 0, yaw: Math.PI, sprint: false, jump: false })
          const eye = new Vector3(sim.position.x, sim.position.y + sim.eyeOffset, sim.position.z)
          const look = new Vector3(action.x, action.y, action.z).sub(eye).normalize()
          const target = interact.target(eye, look, (x, z) => nav.hasSight(eye, { x, z }))
          assert.equal(target, action.id, levelId + '/' + seed + '/' + action.id)
        }
        sim.world.free()
      }
    }
  } finally { configureWorld('level0', 42) }
})

test('every campaign stage has a reachable survivor with dialogue', () => {
  try {
    for (const levelId of ['level1', 'level2', 'poolrooms', 'level3', 'level4'] as const) {
      const visitor = stageNpc(levelId)
      assert.ok(visitor)
      assert.ok(visitor.lines.length >= 3)
      const { stage } = configureWorld(levelId, 42)
      assert.ok(stage)
      const interact = buildLevel0Interactables(new Scene(), { stage })
      const nav = createLevel0Nav(stage.wing.cells, stage.wing.links)
      const sim = new Motion(stage)
      sim.warp({ x: visitor.x + 1.2, y: 0, z: visitor.z })
      sim.step({ forward: 0, right: 0, yaw: Math.PI, sprint: false, jump: false })
      const eye = new Vector3(sim.position.x, sim.position.y + sim.eyeOffset, sim.position.z)
      const look = new Vector3(visitor.x, 1.35, visitor.z).sub(eye).normalize()
      assert.equal(
        interact.target(eye, look, (x, z) => nav.hasSight(eye, { x, z })),
        visitor.id,
        levelId,
      )
      sim.world.free()
    }
  } finally { configureWorld('level0', 42) }
})

test('every campaign stage exposes the white return door on its west wall', () => {
  try {
    for (const levelId of ['level1', 'level2', 'poolrooms', 'level3', 'level4'] as const) {
      const { stage } = configureWorld(levelId, 42)
      assert.ok(stage)
      const interact = buildLevel0Interactables(new Scene(), { stage })
      const nav = createLevel0Nav(stage.wing.cells, stage.wing.links)
      const sim = new Motion(stage)
      sim.warp({ x: -1.4, y: 0, z: CELL })
      sim.step({ forward: 0, right: 0, yaw: Math.PI, sprint: false, jump: false })
      const eye = new Vector3(sim.position.x, sim.position.y + sim.eyeOffset, sim.position.z)
      const look = new Vector3(STAGE_RETURN.x, STAGE_RETURN.y, STAGE_RETURN.z).sub(eye).normalize()
      assert.equal(interact.target(eye, look, (x, z) => nav.hasSight(eye, { x, z })), STAGE_RETURN_ID, levelId)
      sim.world.free()
    }
  } finally { configureWorld('level0', 42) }
})

test('walk from spawn around the STOP mesh, toggle its switch and return to both devices', async () => {
  configureWorld('level0', 42)
  const sim = new Motion(level0World)
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  const interact = buildLevel0Interactables(new Scene())
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({ name: 'geometry-only', loadTexture: async () => new Texture() }))
  async function add(name: string, x: number, z: number, yaw: number) {
    const file = readFileSync('public/artwork/level0/' + name + '.glb')
    const { scene } = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')
    scene.position.set(x, 0, z)
    scene.rotation.y = yaw
    addBoxCollider(sim, scene)
  }
  function walk(x: number, z: number) {
    for (let i = 0; i < 170; i++) {
      const dx = x - sim.position.x
      const dz = z - sim.position.z
      if (Math.hypot(dx, dz) < 0.07) return
      sim.step({ forward: 1, right: 0, yaw: Math.atan2(-dx, -dz), sprint: false, jump: false })
    }
    assert.fail('blocked at ' + JSON.stringify(sim.position))
  }
  function use(id: string) {
    const eye = new Vector3(sim.position.x, sim.position.y + sim.eyeOffset, sim.position.z)
    const p = interact.position(id)!
    const look = new Vector3(p.x, p.y, p.z).sub(eye).normalize()
    assert.equal(interact.target(eye, look, (x, z) => nav.hasSight(eye, { x, z }, true)), id)
    return interact.use(id)
  }
  try {
    sim.setSolid(shiftWalls[0], false)
    await add('mirrored_stop', 0.25, CELL * 2 - 0.18, Math.PI)
    await add('field_case', 0.72, -CELL / 2 + 0.46, -0.42)
    sim.world.step()
    walk(0, 9.15)
    walk(1.7, 9.15)
    walk(1.7, 11.6)
    assert.equal(use(STOP).on, false)
    sim.setSolid(shiftWalls[0], true)
    walk(1.7, 9.15)
    walk(0, 9.15)
    walk(0, -0.95)
    assert.equal(use('radio').on, true)
    assert.equal(use('crt').on, true)
  } finally { sim.world.free() }
})

test('three optional presets match the TV once, preserve exit power and allow a fresh start', () => {
  for (const seed of [0, 1, 2, 42]) {
    const panel = buildLevel0Interactables(new Scene())
    panel.use('crt')
    assert.equal(panel.use('radio').on, true)
    assert.equal(panel.use('radio').on, false)
    panel.tuner.unlock(seed)
    assert.equal(panel.use('radio').on, true)
    assert.equal(panel.tuner.station, -1)
    const matches = []
    for (const [index, frequency] of [88.3, 96.7, 103.1].entries()) {
      panel.use('radio')
      const station: number = panel.tuner.station
      assert.equal(station, index)
      assert.equal(panel.tuner.dial?.frequency, frequency)
      if (panel.tuner.matched) matches.push(station)
      assert.ok(canExitLevel(true, panel.isOn('radio'), panel.isOn('crt')))
      const resume = buildLevel0Interactables(new Scene())
      resume.use('radio')
      resume.tuner.unlock(seed, station)
      assert.equal(resume.tuner.matched, panel.tuner.matched)
    }
    assert.deepEqual(matches, [seed % 3])
    assert.equal(panel.hint('radio'), 'tuneOff')
    assert.equal(panel.use('radio').on, false)
    assert.equal(panel.tuner.matched, false)
    assert.equal(panel.use('radio').on, true)
    panel.reset()
    assert.equal(panel.tuner.unlocked, false)
    assert.equal(panel.hint('radio'), 'useRadio')
  }
})

test('the first close strike has a visible cue and can be dodged at 10 fps', () => {
  configureWorld('level0', 42)
  for (const dodge of [false, true]) {
    const being = buildEntity(new Scene(), level0Wing)
    being.body.position.set(0, 0, 0)
    const look = new Vector3(1, 0, 0)
    let warnedAt = -1
    let caughtAt = -1
    for (let frame = 0; frame < 14; frame++) {
      const z = dodge && warnedAt >= 0 ? 2.4 : 0.4
      const result = being.update(new Vector3(0, 1.65, z), look, 0.1, frame / 10, { player: { x: 0, z } })
      if (result.cue === 'attack' && warnedAt < 0) warnedAt = frame
      if (result.caught) {
        caughtAt = frame
        break
      }
    }
    assert.ok(warnedAt >= 0)
    if (dodge) assert.equal(caughtAt, -1)
    else assert.ok(caughtAt - warnedAt >= 6)
  }
})

test('hidden furniture changes survive cleanup and are only noticed once on return', () => {
  const events = new Level0Encounters({ random: () => 0.75, firstDelay: 1 })
  const room = { x: 13 * CELL, z: 8 * CELL }
  const away = { x: 18 * CELL, z: 8 * CELL }
  events.update(0, room)
  assert.equal(events.update(1, away).started?.kind, 'changed')
  assert.equal(events.update(14, away).ended?.kind, 'changed')
  events.reset(15, true)
  assert.deepEqual(events.changes(), [[13, 8, false]])
  const loaded = new Level0Encounters()
  loaded.restoreChanges(events.changes())
  assert.equal(loaded.noticeChange(13, 8), true)
  assert.equal(loaded.noticeChange(13, 8), false)
  assert.deepEqual(loaded.changes(), [[13, 8, true]])
  loaded.reset(20)
  assert.deepEqual(loaded.changes(), [])
})

test('warehouse adds parking pillars and Level 3 moves a cabinet only out of sight', () => {
  const warehouse = createStagePlan('level1', 42)
  assert.ok(warehouse.props.filter(prop => prop.type === 'pillar').length >= 2)
  const { stage } = configureWorld('level3', 44)
  assert.ok(stage)
  const sim = new Motion(stage)
  const rendered = buildStage(new Scene(), sim)
  try {
    const eye = { x: CELL, y: 1.65, z: CELL }
    assert.equal(rendered.shiftGeometry(eye, { x: 0, y: 0, z: -1 }, 10), undefined)
    const moved = rendered.shiftGeometry(eye, { x: 0, y: 0, z: 1 }, 10)
    assert.ok(moved)
    assert.equal(rendered.shiftGeometry(eye, { x: 0, y: 0, z: 1 }, 12), undefined)
    assert.ok(rendered.shiftGeometry(eye, { x: 0, y: 0, z: 1 }, 20))
  } finally {
    sim.world.free()
    configureWorld('level0', 42)
  }
})

test('poolrooms shorten the acoustic tail and use abrupt pool drops', () => {
  let wetGain = -1
  const drops: number[] = []
  const mix = {
    listen(_listener: unknown, _yaw: unknown, gain = 0.14) { wetGain = gain },
    loop() {},
    finishFrame() {},
    poolDrop(volume: number) { drops.push(volume) },
  } as unknown as Mixer
  const ambience = new Level0Ambience(mix)
  ambience.hum(
    { x: 0, y: 1.65, z: 0 }, 0, 1,
    { pool: true, lamps: [{ x: 1, y: 2.8, z: 0, state: 'lit' }] },
  )
  assert.ok(wetGain > 0 && wetGain < 0.1)
  ambience.distant({ x: 0, y: 1.65, z: 0 }, 0, 10, [], () => 0.2, true)
  assert.equal(drops.length, 1)
  assert.ok(drops[0] > 0)
})

test('restoring the airlock preserves journal timestamps and never advertises the tape door', () => {
  const world = configureWorld('level3', 77)
  const game = new Level0Run('level3')
  game.tick(15)
  game.note('stagePump')
  game.tick(7)
  assert.equal(game.updateStage(true), true)
  assert.equal(game.updateStage(true), false)
  assert.equal(game.updateStage(false), false)
  assert.equal(game.exitReady, false)
  assert.equal(game.updateStage(true), true)
  const loaded = new Level0Run('level3')
  loaded.loadStats({ ...world, ...game.saveStats(), checkpoint: 'pump' })
  assert.deepEqual(loaded.log, game.log)
  assert.deepEqual(loaded.log.map(entry => entry.event), ['stagePump', 'stageReady'])
  configureWorld('level0', 42)
})
