import assert from 'node:assert/strict'
import test from 'node:test'
import { Frustum, Matrix4, PerspectiveCamera, PointLight, Scene, Vector3 } from 'three'
import { Level0Encounters, type EncounterEvent, crtInteractId } from '../src/level0/game/encounters'
import { coreDistance, farAmbushCandidates, farTier } from '../src/level0/render/far'
import { CELL, coreCell, dampSpot } from '../src/level0/world/plan'
import {
  corridorLow,
  generatedCellKind,
  generatedLampPattern,
  isLevel0EdgeOpen,
} from '../src/level0/world/procedural'
import { surfaceAt } from '../src/level0/render/surface'
import { buildLevel0Interactables } from '../src/level0/game/interact'
import { StandeeVoice, standeeInCell } from '../src/level0/render/standee'
import { Level0Ambience } from '../src/level0/game/ambience'
import { buildEntity } from '../src/level0/world/wing'
import { createLevel0Nav } from '../src/level0/game/nav'
import { isGeneratedRoomVisible } from '../src/level0/render/visibility'
import { level0Wing } from '../src/level0/world/layout'
import type { Mixer } from '../src/app/audio/audio'

test('surfaceAt keeps the start damp spot wet and generated carpet dry', () => {
  assert.equal(surfaceAt(0, 0), 'carpet')
  assert.equal(surfaceAt(dampSpot.x, dampSpot.z), 'wet')
  assert.equal(surfaceAt(12 * CELL, 12 * CELL), 'carpet')
  assert.equal(surfaceAt(12 * CELL, 12 * CELL), surfaceAt(12 * CELL, 12 * CELL))
})

test('far tiers grow with distance from the authored core', () => {
  assert.equal(coreDistance(0, 0), 0)
  assert.equal(coreDistance(10, 0), 5)
  assert.equal(farTier(0, 0), 0)
  assert.equal(farTier(8, 0), 0)
  assert.equal(farTier(10, 0), 1)
  assert.equal(farTier(13, 0), 2)
  assert.equal(farTier(30, 30), 2)
})

test('far ambush candidates stay behind the player and respect filters', () => {
  const px = 30 * CELL
  const pz = 30 * CELL
  const candidates = farAmbushCandidates(px, pz, { x: 0, z: -1 }, {
    hidden: () => true,
    allowed: () => true,
  })
  assert.ok(candidates.length > 8)
  const first = candidates[0]
  assert.ok(first.z > pz, 'behind the look direction is preferred')
  const radius = Math.max(
    Math.abs(first.ix - Math.round(px / CELL)),
    Math.abs(first.iz - Math.round(pz / CELL)),
  )
  assert.ok(radius >= 4 && radius <= 6, `unexpected ambush radius ${radius}`)
  assert.equal(farAmbushCandidates(px, pz, { x: 0, z: -1 }, {
    hidden: () => true,
    allowed: () => false,
  }).length, 0)
  assert.equal(farAmbushCandidates(px, pz, { x: 0, z: -1 }, {
    hidden: () => false,
    allowed: () => true,
  }).length, 0)
})

test('leaving the core forces a near investigation and short far gaps', () => {
  const encounters = new Level0Encounters({
    random: () => 0,
    reachable: () => true,
    visible: () => false,
  })
  const core = { x: 0, z: 0 }
  const far = { x: 10 * CELL, z: 0 }
  encounters.update(0, core)
  encounters.update(1, far)
  assert.equal(encounters.update(8.9, far).started, undefined)
  const first = encounters.update(9, far).started
  assert.equal(first?.kind, 'investigate')
  assert.ok(first)
  const ended = encounters.update(first.until, far).ended
  assert.equal(ended?.id, first.id)
  assert.equal(encounters.update(first.until + 9.9, far).started, undefined)
  const second = encounters.update(first.until + 10, far).started
  assert.ok(second)
  assert.notEqual(second.kind, 'crt')
  assert.ok(second.startsAt - ended!.until >= 9.99, `far gap ${second.startsAt - ended!.until}`)
  assert.ok(second.startsAt - ended!.until <= 15.01, `far gap ${second.startsAt - ended!.until}`)
})

test('deep halls shorten gaps further and keep CRT out of the director', () => {
  const encounters = new Level0Encounters({
    random: () => 0,
    reachable: () => true,
    visible: () => false,
  })
  const core = { x: 0, z: 0 }
  const deep = { x: 15 * CELL, z: 0 }
  encounters.update(0, core)
  encounters.update(1, deep)
  assert.equal(encounters.update(5.9, deep).started, undefined)
  const first = encounters.update(6, deep).started
  assert.equal(first?.kind, 'investigate')
  assert.ok(first)
  const ended = encounters.update(first.until, deep).ended
  const next = encounters.update(first.until + 8, deep).started
  assert.ok(next)
  assert.notEqual(next.kind, 'crt')
  assert.ok(next.startsAt - ended!.until >= 7.99)
  assert.ok(next.startsAt - ended!.until <= 12.01)
})

test('ten minutes outside the core contains varied encounters with quiet gaps', () => {
  const encounters = new Level0Encounters({
    seed: 7,
    reachable: () => true,
    visible: () => false,
    firstDelay: 5,
    minGap: 8,
    maxGap: 14,
    farPressure: false,
  })
  const starts: EncounterEvent[] = []
  const ended: EncounterEvent[] = []
  let active: EncounterEvent | undefined
  const start = { x: 20 * CELL, z: 20 * CELL }
  const neighbor = { x: 21 * CELL, z: 20 * CELL }
  for (let time = 0; time <= 660; time += 0.5) {
    const player = Math.floor(time / 20) % 2 === 0 ? start : neighbor
    const tick = encounters.update(time, player)
    if (tick.ended) {
      assert.equal(active?.id, tick.ended.id, 'ended event matches active')
      ended.push(tick.ended)
      active = undefined
    }
    if (tick.started) {
      assert.equal(active, undefined, 'encounters never overlap')
      active = tick.started
      starts.push(tick.started)
    }
    if (tick.active) assert.equal(active?.id, tick.active.id)
    else assert.equal(active, undefined)
  }
  assert.ok(starts.length >= 6, `only ${starts.length} encounters in 10 minutes`)
  const kinds = new Set(starts.map(event => event.kind))
  assert.deepEqual([...kinds].sort(), ['blackout', 'changed', 'crt', 'investigate'])
  for (const event of starts) {
    assert.equal(coreCell(event.cell[0], event.cell[1]), false)
    if (event.kind === 'blackout') {
      assert.ok(event.cells.length >= 1)
      for (const [ix, iz] of event.cells) assert.equal(coreCell(ix, iz), false)
    }
  }
  for (let i = 1; i < starts.length; i++) {
    const gap = starts[i].startsAt - ended[i - 1].until
    assert.ok(gap >= 8 - 1e-6, `quiet gap was only ${gap.toFixed(2)} s`)
  }
  assert.ok(ended.length >= Math.max(0, starts.length - 1))
})

test('encounter picks skip visible and unreachable spots', () => {
  const encounters = new Level0Encounters({
    seed: 11,
    reachable: () => true,
    visible: () => true,
    firstDelay: 0,
    minGap: 1,
    maxGap: 2,
  })
  const player = { x: 20 * CELL, z: 20 * CELL }
  const kinds = new Set<string>()
  for (let time = 0; time <= 120; time += 0.5) {
    const tick = encounters.update(time, player)
    if (tick.started) kinds.add(tick.started.kind)
  }
  assert.ok(kinds.size > 0)
  assert.deepEqual([...kinds], ['blackout'])
})

test('far CRT can be targeted, switched off and cleaned up', () => {
  const scene = new Scene()
  const interact = buildLevel0Interactables(scene)
  const id = crtInteractId(1)
  interact.activateFarCrt({ id, x: 30, y: 0, z: 30, yaw: 0 })
  assert.equal(scene.children.some(child => child instanceof PointLight), false)
  assert.equal(interact.isOn(id), true)
  const eye = new Vector3(30, 1.65, 32.2)
  const look = new Vector3(0, 0.78 - 1.65, 30 - 32.2).normalize()
  assert.equal(interact.target(eye, look), id)
  const off = interact.use(id)
  assert.equal(off.on, false)
  assert.equal(off.cue, 'click')
  assert.equal(off.message, 'crtOff')
  assert.equal(interact.isOn(id), false)
  const on = interact.use(id)
  assert.equal(on.on, true)
  assert.equal(on.message, 'crtOn')
  interact.deactivateFarCrt(id)
  assert.equal(interact.isOn(id), false)
  assert.equal(interact.target(eye, look), undefined)
  interact.reset()
})

test('greeter speech follows visibility, distance and volume settings', () => {
  const voice = new StandeeVoice()
  const spot = standeeInCell(2, -1)!
  const near = { x: spot.x + 0.8, z: spot.z + 0.8 }
  assert.equal(voice.update(near, [spot], 0, false, { visible: () => false }).spot, undefined)
  const start = voice.update(near, [spot], 1, false, { visible: () => true, volume: 0.4 })
  assert.equal(start.spot, spot)
  const line = voice.update(near, [spot], 1.8, false, { visible: () => true, volume: 0.4 })
  assert.ok(line.caption.length > 0)
  const far = { x: spot.x + 12, z: spot.z }
  const gone = voice.update(far, [spot], 2.0, false, { visible: () => true, volume: 0.4 })
  assert.equal(gone.caption, '')
  const stillGone = voice.update(far, [spot], 4.5, false, { visible: () => true, volume: 0.4 })
  assert.equal(stillGone.caption, '')
  const back = voice.update(near, [spot], 4.6, false, { visible: () => true, volume: 0.4 })
  assert.equal(back.spot, spot, 'leaving early does not consume a cooldown')
  voice.reset()
})

test('greeter paces lines by recorded clip length and stops playback', () => {
  const played: string[] = []
  let stops = 0
  const voice = new StandeeVoice({
    play: greeting => {
      played.push(greeting.code)
      return 2.9
    },
    stop: () => { stops++ },
  })
  const spot = standeeInCell(2, -1)!
  const near = { x: spot.x + 0.8, z: spot.z + 0.8 }
  const settings = { visible: () => true, volume: 0.5 }
  voice.update(near, [spot], 0, true, settings)
  const first = voice.update(near, [spot], 0.8, true, settings)
  assert.equal(played.length, 1)
  assert.ok(first.caption.length > 0)
  const held = voice.update(near, [spot], 3.2, true, settings)
  assert.ok(held.caption.length > 0, 'long clip keeps its caption')
  assert.equal(played.length, 1, 'next line waits for the clip')
  voice.update(near, [spot], 4.2, true, settings)
  assert.equal(played.length, 2)
  voice.silence()
  assert.ok(stops >= 1)
})

test('Being investigates a reachable procedural target without teleporting', () => {
  const entity = buildEntity(new Scene(), level0Wing)
  const target = { x: 6 * CELL, z: CELL }
  assert.equal(entity.canReach(target.x, target.z, false), true)
  assert.equal(entity.investigate(target.x, target.z, 0, false), true)
  const eye = new Vector3(30, 1.65, 30)
  const look = new Vector3(1, 0, 0)
  const before = Math.hypot(entity.body.position.x - target.x, entity.body.position.z - target.z)
  let state = ''
  for (let i = 0; i < 90; i++) {
    const result = entity.update(eye, look, 1 / 60, i / 60, {
      player: { x: 30, z: 30, speed: 0 },
    })
    state = result.state
  }
  const after = Math.hypot(entity.body.position.x - target.x, entity.body.position.z - target.z)
  assert.ok(state === 'investigate' || state === 'search')
  assert.ok(after < before - 0.5, `Being did not approach target: ${before} -> ${after}`)
})

test('wet footsteps add squelch and spatial hum follows nearest live lamps', () => {
  const cueCalls: Array<{ name: string; volume: number }> = []
  const squelchCalls: number[] = []
  const loops = new Map<string, {
    name: string
    volume: number
    rate: number
    position?: unknown
    occluded?: boolean
  }>()
  const mix = {
    cue(name: string, volume: number) {
      cueCalls.push({ name, volume })
    },
    squelch(volume: number) {
      squelchCalls.push(volume)
    },
    listen() {},
    loop(
      id: string,
      name: string,
      volume: number,
      rate: number,
      position?: unknown,
      _pan?: number,
      occluded?: boolean,
    ) {
      loops.set(id, { name, volume, rate, position, occluded })
    },
    finishFrame() {},
  } as unknown as Mixer
  const ambience = new Level0Ambience(mix)
  const wx = dampSpot.x
  const wz = dampSpot.z
  ambience.travel(
    { x: wx, y: 0, z: wz },
    { x: wx, y: 0, z: wz + 0.5 },
    true,
    { moved: 0.5, jumped: false, sprinting: false },
  )
  assert.ok(cueCalls.length > 0)
  assert.ok(squelchCalls.length > 0, 'wet step had no squelch')
  cueCalls.length = 0
  squelchCalls.length = 0
  const dry = new Level0Ambience(mix)
  dry.travel(
    { x: 2, y: 0, z: 0 },
    { x: 2, y: 0, z: 0.5 },
    true,
    { moved: 0.5, jumped: false, sprinting: false },
  )
  assert.ok(cueCalls.length > 0)
  assert.equal(squelchCalls.length, 0, 'dry step had wet squelch')

  ambience.hum({ x: 0, y: 1.65, z: 0 }, 0, 1, {
    wet: true,
    lamps: [
      { x: 1, y: 2.8, z: 0, state: 'lit' },
      { x: 2, y: 2.8, z: 0, state: 'dim', occluded: true },
      { x: 3, y: 2.8, z: 0, state: 'dead' },
    ],
  })
  const lit = loops.get('lamp-buzz-0')
  const dim = loops.get('lamp-buzz-1')
  assert.ok(lit && dim)
  assert.equal(loops.has('lamp-buzz-2'), false, 'dead lamp claimed a loop')
  assert.ok(lit.volume > dim.volume)
  assert.ok(lit.position)
  assert.equal(lit.occluded, false)
  assert.equal(dim.occluded, true, 'lamp behind a wall must be muffled')
  assert.equal(loops.get('hum')?.rate, 0.86)
})


test('investigate stays fast and refreshes reachability after the Being moves', () => {
  const entity = buildEntity(new Scene(), level0Wing)
  let reachCalls = 0
  const encounters = new Level0Encounters({
    random: () => 0,
    firstDelay: 0,
    reachable: (x, z) => {
      reachCalls++
      return entity.canReach(x, z, false)
    },
    visible: () => false,
  })
  const player = { x: 50 * CELL, z: 0 }
  const start = performance.now()
  const tick = encounters.update(0, player)
  const elapsed = performance.now() - start
  assert.equal(tick.started?.kind, 'investigate')
  assert.ok(reachCalls >= 1)
  assert.ok(elapsed < 80, `investigate scan blocked for ${elapsed.toFixed(1)} ms`)

  const warmStart = performance.now()
  for (let i = 0; i < 200; i++) entity.canReach(50 * CELL + (i % 5), 0, false)
  const warm = performance.now() - warmStart
  assert.ok(warm < 25, `cached reachability took ${warm.toFixed(1)} ms`)

  // Reachability queries after a move start from the new source cell.
  entity.body.position.x = 7 * CELL
  entity.body.position.z = CELL
  assert.equal(entity.canReach(46 * CELL, 2 * CELL, false), true)

  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  const region = nav.reachableRegion([5, 1], false, false)
  assert.equal(region.complete, false, 'far traversal reaches the node budget')
  assert.equal(nav.routeExists([5, 1], [75, 0], false, false), true)
})

test('CRT selection stops at a confirmed candidate or the shared route budget', () => {
  for (const acceptAt of [1, 2, Infinity]) {
    const checked: string[] = []
    const encounters = new Level0Encounters({
      random: () => 0.28,
      firstDelay: 0,
      farPressure: false,
      reachable: (x, z) => {
        checked.push([x, z].join(','))
        return checked.length === acceptAt
      },
    })
    const event = encounters.update(0, { x: 150 * CELL, z: 150 * CELL }).started
    assert.equal(checked.length, Math.min(acceptAt, 2))
    assert.equal(new Set(checked).size, checked.length)
    assert.equal(event?.kind, acceptAt === Infinity ? 'blackout' : 'crt')
  }
})

test('inconclusive routes and low ducts cannot start a Being investigation', () => {
  const entity = buildEntity(new Scene(), level0Wing)
  entity.reset()
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  assert.equal(nav.routeExists([5, 1], [75, 0], false, false, 1), undefined)
  assert.equal(entity.canReach(1000 * CELL, 0), false)
  assert.equal(entity.investigate(1000 * CELL, 0, 0), false)
  assert.ok(corridorLow(-9, 0))
  assert.equal(entity.investigate(-9 * CELL, 0, 0), false)
})

test('far ambush relocates the Being off-screen and starts a reachable investigation', () => {
  const entity = buildEntity(new Scene(), level0Wing)
  entity.reset()
  const px = 30 * CELL
  const pz = 30 * CELL
  const candidates = farAmbushCandidates(px, pz, { x: 0, z: -1 }, {
    hidden: () => true,
    allowed: (ix, iz) => !corridorLow(ix, iz),
  })
  let placed: (typeof candidates)[number] | undefined
  for (const spot of candidates) {
    if (entity.ambush(spot.x, spot.z, px, pz, 0, false)) {
      placed = spot
      break
    }
  }
  assert.ok(placed, 'no reachable ambush candidate')
  assert.ok(Math.hypot(entity.body.position.x - placed.x, entity.body.position.z - placed.z) < 1e-6)
  const eye = new Vector3(px, 1.65, pz)
  const look = new Vector3(0, 0, -1)
  const startX = entity.body.position.x
  const startZ = entity.body.position.z
  let state = 'roam'
  for (let i = 0; i < 60; i++) {
    state = entity.update(eye, look, 1 / 60, i / 60, { player: { x: px, z: pz, speed: 0 } }).state
  }
  const moved = Math.hypot(entity.body.position.x - startX, entity.body.position.z - startZ)
  assert.ok(state === 'investigate' || state === 'chase' || state === 'search')
  assert.ok(moved > 1, `Being did not start moving after ambush: ${moved}`)
  assert.equal(entity.ambush(-9 * CELL, 0, px, pz, 0, false), false, 'low duct must reject ambush')
})

test('long investigations cross the first doorway instead of immediately switching to search', () => {
  for (const cell of [75, -75]) {
    const entity = buildEntity(new Scene(), level0Wing)
    entity.reset()
    const player = { x: cell * CELL, z: 0, speed: 0 }
    const encounters = new Level0Encounters({
      random: () => 0,
      firstDelay: 0,
      reachable: entity.canReach,
    })
    const event = encounters.update(0, player).started
    assert.ok(event?.kind === 'investigate')
    assert.ok(entity.investigate(event.x, event.z, 0))
    const eye = new Vector3(player.x, 1.65, 0)
    const look = new Vector3(0, 0, -1)
    const start = entity.body.position.clone()
    for (let i = 0; i < 180; i++) {
      const result = entity.update(eye, look, 1 / 60, i / 60, { player })
      assert.equal(result.state, 'investigate')
    }
    assert.ok((entity.body.position.x - start.x) * Math.sign(cell) > CELL / 2)
  }
})

test('changed skips a room whose real lamp shell is visible near the pitch limit', () => {
  const camera = new PerspectiveCamera(72, 960 / 540, 0.04, 60)
  const eye = { x: 72.94, z: 42.35 }
  const pitch = 1.45
  const yaw = 1.57
  camera.position.set(eye.x, 1.034, eye.z)
  camera.rotation.set(pitch, yaw, 0, 'YXZ')
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  const frustum = new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  const point = new Vector3()
  const check = (sight: boolean) => isGeneratedRoomVisible(13, 8, {
    frustum,
    hasSight: (x, z) => sight && nav.hasSight(eye, { x, z }, false),
    inView: (x, y, z) => {
      point.set(x, y, z).project(camera)
      return (
        point.z >= -1 && point.z <= 1 &&
        Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1
      )
    },
  })
  assert.equal(check(true), true)
  assert.equal(check(false), false, 'a wall-hidden room is still allowed to change')
})

test('changed rejects rooms with visible active lamps or room visibility', () => {
  const target = [13, 8] as const
  const origin = [18, 8] as const
  const lamps = generatedLampPattern(target[0], target[1]).offsets.filter(([, , state]) => state !== 'dead')
  assert.ok(lamps.length > 0)
  const run = (lampVisible: boolean, roomVisible: (ix: number, iz: number) => boolean = () => false) => {
    let calls = 0
    const encounters = new Level0Encounters({
      firstDelay: 1,
      minGap: 1,
      maxGap: 1,
      reachable: () => true,
      roomVisible,
      random: () => (++calls === 1 ? 0.75 : 0),
      visible: (x, z) =>
        lampVisible &&
        lamps.some(
          ([ox, oz]) =>
            Math.abs(x - (target[0] * CELL + ox)) < 1e-6 &&
            Math.abs(z - (target[1] * CELL + oz)) < 1e-6,
        ),
    })
    encounters.update(0, { x: target[0] * CELL, z: target[1] * CELL })
    return encounters.update(1, { x: origin[0] * CELL, z: origin[1] * CELL })
  }
  const accepted = run(false)
  assert.equal(accepted.started?.kind, 'changed')
  assert.deepEqual(accepted.started?.cell, target)
  assert.notEqual(run(true).started?.kind, 'changed')
  assert.notEqual(
    run(false, (ix, iz) => ix === target[0] && iz === target[1]).started?.kind,
    'changed',
  )
})

test('blackout groups stay adjacent through open edges', () => {
  let blackouts = 0
  for (let seed = 1; seed <= 30; seed++) {
    const encounters = new Level0Encounters({
      seed,
      firstDelay: 0,
      minGap: 1,
      maxGap: 2,
      reachable: () => true,
      visible: () => false,
    })
    const player = { x: 20 * CELL, z: 20 * CELL }
    for (let time = 0; time <= 160; time += 0.5) {
      const tick = encounters.update(time, player)
      const event = tick.started
      if (event?.kind !== 'blackout') continue
      blackouts++
      assert.ok(event.cells.length >= 1 && event.cells.length <= 2)
      if (event.cells.length === 2) {
        const [a, b] = event.cells
        assert.equal(
          Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]),
          1,
          `blackout cells ${a.join(',')} and ${b.join(',')} are not adjacent`,
        )
        assert.equal(isLevel0EdgeOpen(a[0], a[1], b[0], b[1]), true)
      }
    }
  }
  assert.ok(blackouts > 20, `only ${blackouts} blackouts`)
})

test('restart restores the first encounter delay', () => {
  const encounters = new Level0Encounters({
    seed: 5,
    firstDelay: 14,
    minGap: 5,
    maxGap: 10,
    reachable: () => true,
    visible: () => false,
  })
  const player = { x: 20 * CELL, z: 20 * CELL }
  assert.ok(encounters.update(200, player).started)
  encounters.reset(200)
  assert.equal(encounters.update(210, player).started, undefined)
  assert.equal(encounters.update(213.9, player).started, undefined)
  assert.ok(encounters.update(214.1, player).started, 'restart must wait the first delay again')
})


test('changed room state clears on reset so the room can change again', () => {
  const target = [13, 8] as const
  const origin = [18, 8] as const
  const encounters = new Level0Encounters({
    random: () => 0.75,
    firstDelay: 1,
    minGap: 1,
    maxGap: 1,
    reachable: () => true,
    visible: () => false,
  })
  const targetPos = { x: target[0] * CELL, z: target[1] * CELL }
  const originPos = { x: origin[0] * CELL, z: origin[1] * CELL }
  encounters.update(0, targetPos)
  const first = encounters.update(1, originPos)
  assert.equal(first.started?.kind, 'changed')
  assert.deepEqual(first.started?.cell, target)
  encounters.reset(1)
  encounters.update(1.5, targetPos)
  const second = encounters.update(2, originPos)
  assert.equal(second.started?.kind, 'changed')
  assert.deepEqual(second.started?.cell, target)
})
