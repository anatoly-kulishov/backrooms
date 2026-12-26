import test from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Scene, Vector3, Texture } from 'three'
import { Level0Run, canExitLevel, runMode } from '../src/level0/game/run'
import { currentRunResult, renderRunResult } from '../src/app/ui/run-view'
import { readCampaignProgress, rememberCampaignProgress } from '../src/app/campaign/campaign'
import { buildLevel0Interactables, STOP, STORY_CRT, VOICE } from '../src/level0/game/interact'
import { Level0Encounters, crtInteractId } from '../src/level0/game/encounters'
import { standeeInCell } from '../src/level0/render/standee'
import { generatedExtrasInCell } from '../src/level0/render/generated-extras'
import { storyCrtItem } from '../src/level0/world/procedural'
import { configureWorld } from '../src/level0/world/world'
import { buildEntity, buildWing, LISTEN_TIME } from '../src/level0/world/wing'
import { BASE_BEING_HABIT, beingHabit } from '../src/level0/game/being-habits'
import { Motion } from '../src/engine/physics/character'
import { addBoxCollider } from '../src/level0/render/models'
import { level0Wing, level0World } from '../src/level0/world/layout'
import { CELL, shiftWalls } from '../src/level0/world/plan'
import { createLevel0Nav } from '../src/level0/game/nav'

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
      assert.equal(readCampaignProgress('level0')?.seed, 701)
    }
  }
  renderRunResult(game.report(world, hud, 'escaped'), runMode(new URLSearchParams('seed=42')).persist)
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

test('Being stops smoothly at a low duct instead of jittering at the threshold', () => {
  const world = configureWorld('level0', 42)
  const being = buildEntity(new Scene(), buildWing(world.seed))
  being.setDormant(false)
  being.place(-10.8, 5.4)
  let time = 0
  let pz = 7.9
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  for (let i = 0; i < 170; i++) {
    if (i === 60) pz = 10.8
    being.update(new Vector3(-10.8, 1.2, pz), new Vector3(0, 0, 1), 1 / 60, time, {
      player: { x: -10.8, z: pz, speed: 0, crouched: pz > 8.3 },
    })
    time += 1 / 60
    if (i >= 120) {
      const { x, z } = being.body.position
      minX = Math.min(minX, x); maxX = Math.max(maxX, x)
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z)
    }
  }
  assert.ok(maxX - minX < 0.005, `x jitter ${maxX - minX}`)
  assert.ok(maxZ - minZ < 0.005, `z jitter ${maxZ - minZ}`)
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

test('Being habits scale with survival pressure', () => {
  assert.deepEqual(beingHabit(), BASE_BEING_HABIT)

  const calmSurvival = beingHabit({ pressure: 0.5 })
  const hotSurvival = beingHabit({ pressure: 2 })
  assert.ok(calmSurvival.visionRange > BASE_BEING_HABIT.visionRange)
  assert.ok(hotSurvival.visionRange > calmSurvival.visionRange)
  assert.ok(hotSurvival.hearingScale > calmSurvival.hearingScale)
  assert.ok(hotSurvival.chaseSpeed > calmSurvival.chaseSpeed)
  assert.ok(hotSurvival.lungeSpeed > calmSurvival.lungeSpeed)
})

test('survival pursuit overtakes a straight sprint as pressure builds', () => {
  const playerSprint = 7.5
  assert.ok(beingHabit({ pressure: 0.8 }).chaseSpeed > playerSprint)
  const hot = beingHabit({ pressure: 2 })
  assert.ok(hot.lungeSpeed > hot.chaseSpeed)
})

test('a dark room shortens the Being sight range while close proximity still reveals the player', () => {
  function approach(distance: number, dark: boolean) {
    const being = buildEntity(new Scene(), level0Wing)
    being.body.position.set(0, 0, 0)
    const eye = new Vector3(distance, 1.02, 0)
    let result = being.update(eye, new Vector3(-1, 0, 0), 1 / 60, 0, {
      player: { x: distance, z: 0, speed: 0, crouched: true, dark },
    })
    for (let i = 1; i < 30; i++) {
      result = being.update(eye, new Vector3(-1, 0, 0), 1 / 60, i / 60, {
        player: { x: distance, z: 0, speed: 0, crouched: true, dark },
      })
    }
    return result
  }
  assert.equal(approach(10, false).chasing, true)
  assert.equal(approach(10, true).chasing, false)
  const close = buildEntity(new Scene(), level0Wing)
  close.body.position.set(0, 0, -1)
  const closeEye = new Vector3(-2.4, 1.65, -1)
  let near = close.update(closeEye, new Vector3(1, 0, 0), 1 / 60, 0, {
    player: { x: -2.4, z: -1, speed: 0, dark: true },
  })
  for (let i = 1; i < 5; i++) {
    near = close.update(closeEye, new Vector3(1, 0, 0), 1 / 60, i / 60, {
      player: { x: -2.4, z: -1, speed: 0, dark: true },
    })
  }
  assert.equal(near.chasing, true, 'close proximity still gives the player away in the dark')
})

test('holding breath shrinks the Being near sense until it almost touches the player', () => {
  function approach(distance: number, holdingBreath: boolean) {
    const being = buildEntity(new Scene(), level0Wing)
    being.body.position.set(0, 0, -1)
    const eye = new Vector3(distance, 1.02, -1)
    let result = being.update(eye, new Vector3(1, 0, 0), 1 / 60, 0, {
      player: { x: distance, z: -1, speed: 0, crouched: true, dark: true, holdingBreath },
    })
    for (let i = 1; i < 6; i++) {
      result = being.update(eye, new Vector3(1, 0, 0), 1 / 60, i / 60, {
        player: { x: distance, z: -1, speed: 0, crouched: true, dark: true, holdingBreath },
      })
    }
    return result
  }
  assert.equal(approach(2.4, false).chasing, true)
  assert.equal(approach(2.4, true).chasing, false)
  assert.equal(approach(1.2, true).chasing, true, 'close contact still gives the player away')
})

test('a powered device can pull the Being off a chase', () => {
  const world = configureWorld('level0', 42)
  const being = buildEntity(new Scene(), buildWing(world.seed))
  being.body.position.set(0, 0, 0)
  const look = new Vector3(1, 0, 0)
  const closeEye = new Vector3(1.2, 1.65, 0)
  let result = being.update(closeEye, look, 1 / 60, 0, {
    player: { x: 1.2, z: 0, speed: 0 },
  })
  for (let i = 1; i < 4; i++) {
    result = being.update(closeEye, look, 1 / 60, i / 60, {
      player: { x: 1.2, z: 0, speed: 0 },
    })
  }
  assert.equal(result.chasing, true)
  assert.equal(being.investigate(CELL, 0, 1), false, 'noise alone cannot interrupt a chase')
  assert.equal(being.lure(CELL, 0, 1), true)
  const farEye = new Vector3(-12, 1.02, 0)
  const after = being.update(farEye, look, 1 / 60, 1.1, {
    player: { x: -12, z: 0, speed: 0, crouched: true },
  })
  assert.equal(after.chasing, false)
  assert.equal(after.state, 'investigate')
})

test('survival pressure keeps sharpening the Being past the old plateau', () => {
  const habits = [0, 2, 6, 12].map(pressure => beingHabit({ pressure }))
  for (let i = 1; i < habits.length; i++) {
    assert.ok(habits[i].visionRange > habits[i - 1].visionRange, 'vision rises at every pressure step')
    assert.ok(habits[i].hearingScale > habits[i - 1].hearingScale, 'hearing rises at every pressure step')
    assert.ok(habits[i].chaseSpeed > habits[i - 1].chaseSpeed, 'chase speed rises at every pressure step')
    assert.ok(habits[i].lungeSpeed > habits[i - 1].lungeSpeed, 'lunge speed rises at every pressure step')
  }
})

test('a lure keeps the Being on the device while the player makes noise', () => {
  const world = configureWorld('level0', 42)
  const being = buildEntity(new Scene(), buildWing(world.seed))
  being.body.position.set(0, 0, 0)
  assert.equal(being.lure(CELL, 0, 1), true)
  const eye = new Vector3(-6, 1.02, 0)
  const look = new Vector3(1, 0, 0)
  let state = ''
  for (let i = 0; i < 120; i++) {
    const result = being.update(eye, look, 1 / 60, 1.05 + i / 60, {
      player: { x: -6, z: 0, speed: 6.5, sprinting: true, dark: true },
    })
    state = result.state
  }
  assert.equal(state, 'investigate')
  assert.ok(being.body.position.x > 1, 'moves toward the device at +x rather than the noisy player at -x')
})

test('generated almond water is a one-shot pickup that leaves the scene', () => {
  configureWorld('level0', 42)
  let spot: { x: number; z: number; yaw: number } | undefined
  for (let ix = -8; ix <= 8 && !spot; ix++) {
    for (let iz = -8; iz <= 8 && !spot; iz++) {
      const extra = generatedExtrasInCell(ix, iz).find(item => item.kind === 'almond')
      if (extra) spot = extra
    }
  }
  assert.ok(spot)
  const interact = buildLevel0Interactables(new Scene())
  const id = 'generated-almond-test'
  assert.equal(interact.activateGeneratedAlmond({ id, x: spot.x, y: 0, z: spot.z, yaw: spot.yaw }), true)
  assert.equal(interact.hint(id), 'takeAlmond')
  const result = interact.use(id)
  assert.equal(result.kind, 'almond')
  assert.equal(result.message, 'almondCalm')
  assert.ok(interact.position(id))
  interact.deactivateGeneratedAlmond(id)
  assert.equal(interact.position(id), undefined)
})

test('a wall switch turns its cell dark and back', () => {
  configureWorld('level0', 42)
  const interact = buildLevel0Interactables(new Scene())
  assert.equal(interact.isDark(0, 0), false)
  const off = interact.use('switch-start-south')
  assert.equal(off.on, false)
  assert.equal(interact.isDark(0, 0), true)
  const on = interact.use('switch-start-south')
  assert.equal(on.on, true)
  assert.equal(interact.isDark(0, 0), false)
})

test('Being catches a close runner crossing in front instead of missing them', () => {
  const being = buildEntity(new Scene(), level0Wing)
  being.body.position.set(0, 0, -1.0)
  const eye = new Vector3(-2.4, 1.65, -1.0)
  const look = new Vector3(1, 0, 0)
  let result = being.update(eye, look, 1 / 60, 0, {
    player: { x: -2.4, z: -1.0, vx: 0, vz: 7.5, speed: 7.5, sprinting: true },
  })
  for (let i = 1; i < 5; i++) {
    result = being.update(eye, look, 1 / 60, i / 60, {
      player: { x: -2.4, z: -1.0, vx: 0, vz: 7.5, speed: 7.5, sprinting: true },
    })
  }
  assert.equal(result.chasing, true)
})

test('Being stops to listen after losing sight before starting the search', () => {
  const being = buildEntity(new Scene(), level0Wing)
  being.body.position.set(0, 0, -1.0)
  const look = new Vector3(1, 0, 0)
  const closeEye = new Vector3(1.2, 1.65, -1.0)
  let started = being.update(closeEye, look, 1 / 60, 0, {
    player: { x: 1.2, z: -1.0, speed: 0 },
  })
  for (let i = 1; i < 4; i++) {
    started = being.update(closeEye, look, 1 / 60, 0, {
      player: { x: 1.2, z: -1.0, speed: 0 },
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

test('walk from spawn around the STOP mesh, toggle its switch and return to both devices', async () => {
  configureWorld('level0', 42)
  const sim = new Motion(level0World)
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  const interact = buildLevel0Interactables(new Scene())
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({ name: 'geometry-only', loadTexture: async () => new Texture() }))
  async function add(name: string, x: number, z: number, yaw: number) {
    const file = readFileSync('public/artwork/level0/models/' + name + '.glb')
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
    walk(1.95, -0.9)
    walk(1.95, 2.0)
    walk(0, 2.0)
    walk(0, 3.4)
    walk(0, 9.15)
    walk(1.7, 9.15)
    walk(1.7, 11.6)
    assert.equal(use(STOP).on, false)
    sim.setSolid(shiftWalls[0], true)
    walk(1.7, 9.15)
    walk(0, 9.15)
    walk(0, 3.4)
    walk(0, 2.0)
    walk(1.95, 1.9)
    walk(1.95, -0.9)
    walk(-0.6, -1.0)
    assert.equal(use('radio').on, true)
    walk(0.6, -1.0)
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
    being.body.position.set(CELL, 0, 0)
    const look = new Vector3(1, 0, 0)
    let warnedAt = -1
    let caughtAt = -1
    for (let frame = 0; frame < 14; frame++) {
      const z = dodge && warnedAt >= 0 ? 2.4 : 0.4
      const result = being.update(new Vector3(CELL, 1.65, z), look, 0.1, frame / 10, { player: { x: CELL, z } })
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
