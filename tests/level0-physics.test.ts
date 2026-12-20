import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Box3, MeshStandardMaterial, Scene, Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Motion, PLAYER_RADIUS, dt } from '../src/shared/motion'
import { level0World } from '../src/level0/layout'
import { level0Ladder } from '../src/level0/models'
import { buildSunkChairFallback, level0PropSolids, parlorChair, placeSunkChair, sunkChair } from '../src/level0/props'
import { createLampLayer, lampFixtureBox } from '../src/level0/lamps'
import { standeeInCell, standeeSolid } from '../src/level0/standee'
import { CELL, GATE_WIDTH, WALL, coreCell, inLevel0Vent, level0Spawn, level0Vent } from '../src/level0/plan'
import { Level0Ambience } from '../src/level0/ambience'
import type { Mixer } from '../src/app/audio'
import {
  corridorAxis,
  corridorLow,
  generatedCellKind,
  generatedCellSolids,
  generatedFurniture,
} from '../src/level0/procedural'

await RAPIER.init()

function level0() {
  const sim = new Motion(level0World)
  sim.addLadder(level0Ladder)
  return sim
}

function climbLadder(sim: Motion) {
  sim.warp({ x: level0Ladder.x, y: 0, z: 1.0 })
  for (let i = 0; i < 120 && (!sim.onLadder || sim.position.y < 1.8); i++) {
    sim.step({ right: 0, forward: 1, yaw: Math.PI, sprint: false, jump: false })
  }
  assert.equal(sim.onLadder, true)
  assert.ok(sim.position.y > 1.8, `climbed to body y ${sim.position.y}`)
}

test('parlor chair solid blocks the capsule instead of being walked through', () => {
  const sim = level0()
  sim.warp({ x: parlorChair.x, y: 0, z: parlorChair.z - 2.6 })
  for (let i = 0; i < 120; i++) {
    sim.step({ right: 0, forward: 1, yaw: Math.PI, sprint: false, jump: false })
  }
  const z = sim.position.z
  assert.ok(z < parlorChair.z - 0.7, `capsule stopped at ${z}`)
  assert.ok(z > parlorChair.z - 1.7, `capsule reached chair area at ${z}`)
  assert.ok(level0PropSolids().some(solid => solid[6] === 'prop'))
})

test('movie chair and fallback intersect the solid wall beside the south opening', async () => {
  const file = readFileSync('public/artwork/level0/movie_chair.glb')
  // Keep the actual mesh and node transforms without decoding embedded images in Node.
  const loader = new GLTFLoader().register(() => ({
    name: 'geometry-only',
    loadTexture: async () => new Texture(),
  }))
  const { scene } = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')
  placeSunkChair(scene)
  const wall = level0World.solids.find(([x, y, z, w, h, , finish]) =>
    finish === 'wall' && y - h / 2 < 0.01 && Math.abs(z + CELL / 2 - WALL / 2) < 0.001 &&
    Math.abs(x - w / 2 - CELL - GATE_WIDTH / 2) < 0.001,
  )
  assert.ok(wall)
  const [x, , z, width, , depth] = wall
  for (const chair of [scene, buildSunkChairFallback(new MeshStandardMaterial())]) {
    const box = new Box3().setFromObject(chair, true)
    assert.ok(box.min.x > x - width / 2 && box.max.x < x + width / 2 - WALL)
    assert.ok(box.min.z >= z - depth / 2 && box.min.z < z + depth / 2)
    assert.ok(box.max.z > z + depth / 2 && box.min.y < 0 && box.max.y > 0.6)
  }
})

test('south gateway stays walkable up to the jamb while the exposed chair blocks the capsule', () => {
  const sim = level0()
  for (const solid of generatedCellSolids(1, -1)) sim.addSolid(solid)
  function walkSouth(x: number) {
    sim.warp({ x, y: 0, z: 0 })
    for (let i = 0; i < 60; i++) {
      sim.step({ right: 0, forward: 1, yaw: 0, sprint: false, jump: false })
    }
    return sim.position.z
  }
  assert.ok(walkSouth(CELL + GATE_WIDTH / 2 - PLAYER_RADIUS - 0.05) < -CELL / 2 - 1)
  assert.ok(walkSouth(sunkChair.x) > -CELL / 2 + WALL + PLAYER_RADIUS + 0.5)
})

test('lamp visibility bounds match the instanced housing and tubes at both scales', () => {
  for (const scale of [1, 0.72]) {
    const scene = new Scene()
    const lamps = createLampLayer(scene)
    lamps.setChunk('fixture', [{ x: 2, y: 3, z: 4, scale, state: 'lit' }])
    const actual = new Box3()
    for (const mesh of scene.children) {
      if (mesh.visible) actual.expandByObject(mesh)
    }
    const expected = lampFixtureBox(2, 3, 4, scale)
    assert.ok(actual.min.distanceTo(expected.min) < 1e-6)
    assert.ok(actual.max.distanceTo(expected.max) < 1e-6)
  }
})

test('walking into the service ladder mounts it, climbs and descends', () => {
  const sim = level0()
  sim.warp({ x: level0Ladder.x, y: 0, z: 1.0 })
  for (let i = 0; i < 120 && (!sim.onLadder || sim.position.y < 1.8); i++) {
    sim.step({ right: 0, forward: 1, yaw: Math.PI, sprint: false, jump: false })
  }
  assert.equal(sim.onLadder, true)
  assert.ok(sim.position.y > 1.8, `climbed to body y ${sim.position.y}`)
  assert.ok(Math.abs(sim.position.x - level0Ladder.x) < 0.02)
  for (let i = 0; i < 160; i++) {
    sim.step({ right: 0, forward: -1, yaw: Math.PI, sprint: false, jump: false })
  }
  assert.equal(sim.onLadder, false)
  assert.ok(sim.position.y < 1.2, `descended to body y ${sim.position.y}`)
})

test('service ladder opens into the ventilation duct and exits in the armchair room', () => {
  const sim = level0()
  sim.warp({ x: level0Ladder.x, y: 0, z: 1.0 })
  let dismounted = false
  for (let i = 0; i < 160; i++) {
    const events = sim.step({ right: 0, forward: 1, yaw: Math.PI, sprint: false, jump: false })
    if (events.dismountedLadder) {
      dismounted = true
      break
    }
  }
  assert.ok(dismounted, 'ladder did not dismount into the vent')
  assert.equal(sim.onLadder, false)
  assert.equal(sim.crouched, true)
  assert.ok(Math.abs(sim.feetY - level0Vent.floorY) < 0.12, `feet at ${sim.feetY}`)
  assert.ok(inLevel0Vent(sim.position.x, sim.feetY, sim.position.z))

  let guard = 0
  while (sim.position.z < (level0Vent.zTurn + level0Vent.zBack) / 2 && guard++ < 120) {
    sim.step({ right: 0, forward: 1, yaw: Math.PI, sprint: false, jump: false, crouch: true })
  }
  assert.ok(sim.position.z > level0Vent.zTurn && sim.position.z < level0Vent.zBack)
  guard = 0
  while (sim.position.x < level0Vent.exitX + 0.45 && guard++ < 240) {
    sim.step({ right: 0, forward: 1, yaw: -Math.PI / 2, sprint: false, jump: false, crouch: true })
  }
  guard = 0
  while (sim.feetY > 0.15 && guard++ < 180) {
    sim.step({ right: 0, forward: 0, yaw: -Math.PI / 2, sprint: false, jump: false })
  }
  assert.ok(sim.position.x > level0Vent.exitX + 0.4, `did not clear the vent exit: x=${sim.position.x}`)
  assert.ok(Math.abs(sim.position.z - (level0Vent.zTurn + level0Vent.zBack) / 2) < 0.5)
  assert.ok(sim.feetY < 0.15, `did not land in room (1,1): feet=${sim.feetY}`)
  assert.equal(inLevel0Vent(sim.position.x, sim.feetY, sim.position.z), false)
})

test('jumping off mid-ladder detaches away from the wall', () => {
  const sim = level0()
  sim.warp({ x: level0Ladder.x, y: 0, z: 1.0 })
  for (let i = 0; i < 30; i++) {
    sim.step({ right: 0, forward: 1, yaw: Math.PI, sprint: false, jump: false })
  }
  assert.equal(sim.onLadder, true)
  const z = sim.position.z
  sim.step({ right: 0, forward: 0, yaw: Math.PI, sprint: false, jump: true })
  assert.equal(sim.onLadder, false)
  for (let i = 0; i < 20; i++) {
    sim.step({ right: 0, forward: 0, yaw: Math.PI, sprint: false, jump: false })
  }
  assert.ok(sim.position.z < z - 0.15, `pushed off to z ${sim.position.z}`)
})

test('generated furniture collider blocks the player in a streamed room', () => {
  let cell: [number, number] | undefined
  let pieces: ReturnType<typeof generatedFurniture> = []
  for (let x = -8; x <= 8 && !cell; x++) {
    for (let z = -8; z <= 8 && !cell; z++) {
      if (coreCell(x, z) || generatedCellKind(x, z) !== 'room') continue
      const furniture = generatedFurniture(x, z)
      if (!furniture.length) continue
      cell = [x, z]
      pieces = furniture
    }
  }
  assert.ok(cell && pieces.length)
  const sim = level0()
  for (const solid of generatedCellSolids(cell[0], cell[1])) {
    if (solid[6] !== 'ceiling') sim.addSolid(solid)
  }
  const obstacle = pieces.reduce((a, b) => (b[3] * b[5] > a[3] * a[5] ? b : a))
  sim.warp({ x: obstacle[0] - 1.2, y: 0, z: obstacle[2] })
  for (let i = 0; i < 90; i++) {
    sim.step({ right: 0, forward: 1, yaw: -Math.PI / 2, sprint: false, jump: false })
  }
  assert.ok(sim.position.x < obstacle[0] - 0.5, `capsule reached x ${sim.position.x}`)
  assert.ok(sim.position.y > 0.5, `capsule stayed on the streamed floor at y ${sim.position.y}`)
  assert.ok(Math.abs(sim.position.x - (cell[0] * CELL)) < CELL)
})



test('cardboard standee collider blocks the player capsule', () => {
  const spot = standeeInCell(2, -1)
  assert.ok(spot)
  const sim = level0()
  for (const solid of generatedCellSolids(2, -1)) {
    if (solid[6] !== 'ceiling') sim.addSolid(solid)
  }
  const solid = standeeSolid(spot)
  sim.addSolid(solid)
  const cx = 2 * CELL
  const cz = -CELL
  const towardCenter = Math.hypot(cx - spot.x, cz - spot.z)
  const dirX = (spot.x - cx) / towardCenter
  const dirZ = (spot.z - cz) / towardCenter
  const startX = spot.x - dirX * 1.7
  const startZ = spot.z - dirZ * 1.7
  sim.warp({ x: startX, y: 0, z: startZ })
  const yaw = Math.atan2(-dirX, -dirZ)
  let minClearance = Infinity
  for (let i = 0; i < 120; i++) {
    sim.step({ right: 0, forward: 1, yaw, sprint: false, jump: false })
    const dx = Math.max(0, Math.abs(sim.position.x - solid[0]) - solid[3] / 2)
    const dz = Math.max(0, Math.abs(sim.position.z - solid[2]) - solid[5] / 2)
    minClearance = Math.min(minClearance, Math.hypot(dx, dz))
  }
  assert.ok(
    minClearance >= PLAYER_RADIUS - 0.02,
    `capsule penetrated standee to clearance ${minClearance.toFixed(3)}`,
  )
  const forward = (sim.position.x - spot.x) * dirX + (sim.position.z - spot.z) * dirZ
  assert.ok(forward < -0.15, `capsule crossed the standee to ${forward.toFixed(3)}`)
})

test('low crawl corridors block standing and let a crouched player through', () => {
  let low: [number, number] | undefined
  for (let x = -6; x <= 6 && !low; x++) {
    for (let z = -6; z <= 6 && !low; z++) {
      if (!coreCell(x, z) && corridorLow(x, z) && corridorAxis(x, z) === 'h') low = [x, z]
    }
  }
  assert.ok(low)
  const [lx, lz] = low
  const cx = lx * CELL
  const cz = lz * CELL
  const build = () => {
    const sim = level0()
    for (const solid of generatedCellSolids(lx, lz)) sim.addSolid(solid)
    sim.addSolid([cx - CELL, -0.08, cz, CELL, 0.16, CELL, 'floor'])
    sim.warp({ x: cx - CELL / 2 - 0.9, y: 0, z: cz })
    return sim
  }
  const standing = build()
  for (let i = 0; i < 120; i++) {
    standing.step({ forward: 1, right: 0, yaw: -Math.PI / 2, sprint: false, jump: false })
  }
  assert.ok(standing.position.x < cx - CELL / 2 - 0.1, `standing passed at ${standing.position.x}`)
  assert.ok(standing.position.y > 0.5)

  const crouched = build()
  for (let i = 0; i < 120; i++) {
    crouched.step({ forward: 1, right: 0, yaw: -Math.PI / 2, sprint: false, jump: false, crouch: true })
  }
  assert.equal(crouched.crouched, true)
  assert.ok(Math.abs(crouched.position.x - cx) < 2.6, `crouched reached ${crouched.position.x}`)
  assert.ok(crouched.position.y > 0.5)
  crouched.step({ forward: 0, right: 0, yaw: 0, sprint: false, jump: false, crouch: false })
  assert.equal(crouched.crouched, true, 'cannot stand under crawl ceiling')
  crouched.warp(level0Spawn)
  crouched.step({ forward: 0, right: 0, yaw: 0, sprint: false, jump: false, crouch: false })
  assert.equal(crouched.crouched, false, 'stands up in a normal room')
})

test('sprint step and gravity remain stable on flat carpet', () => {
  const sim = level0()
  const before = sim.position.y
  for (let i = 0; i < 120; i++) {
    sim.step({ right: 0, forward: 1, yaw: 0, sprint: true, jump: false })
  }
  assert.ok(Math.abs(sim.position.y - before) < 0.05)
  assert.ok(sim.grounded)
  assert.ok(dt > 0)
})

test('warp clears ladder state', () => {
  const sim = level0()
  climbLadder(sim)
  sim.warp(level0World.start)
  sim.step({ right: 0, forward: 0, yaw: 0, sprint: false, jump: false })
  assert.equal(sim.onLadder, false)
  assert.ok(Math.abs(sim.position.x - level0World.start.x) < 0.05)
  assert.ok(Math.abs(sim.position.z - level0World.start.z) < 0.05)
  assert.ok(sim.position.y < 1.1, `body stayed on ladder at y ${sim.position.y}`)
})

test('blocked jump emits no jump event', () => {
  const sim = new Motion({
    solids: [
      [0, 0, 0, 4, 0.1, 4, 'floor'],
      [0, 1.88, 0, 4, 0.1, 4, 'ceiling'],
    ],
    start: { x: 0, y: 0, z: 0 },
  })
  for (let i = 0; i < 3; i++) {
    sim.step({ right: 0, forward: 0, yaw: 0, sprint: false, jump: false })
  }
  const before = sim.position.y
  const events = sim.step({ right: 0, forward: 0, yaw: 0, sprint: false, jump: true })
  assert.equal(events.jumped, false)
  assert.ok(sim.position.y - before < 0.025, `blocked jump rose ${sim.position.y - before}`)
})

test('simultaneous crouch and jump emits no false leap', () => {
  const sim = level0()
  sim.warp(level0Spawn)
  const events = sim.step({ right: 0, forward: 0, yaw: 0, sprint: false, jump: true, crouch: true })
  assert.equal(events.crouched, true)
  assert.equal(events.jumped, false)
  assert.equal(sim.crouched, true)
  assert.ok(sim.position.y < 0.7)
})

test('motion reports actual sprint and crouch-stance events', () => {
  const sim = level0()
  sim.warp(level0Spawn)
  const sprint = sim.step({ right: 0, forward: 1, yaw: 0, sprint: true, jump: false })
  assert.equal(sprint.sprinting, true)
  assert.ok(sprint.moved > 0.09)
  const crouch = sim.step({ right: 0, forward: 1, yaw: 0, sprint: true, jump: false, crouch: true })
  assert.equal(crouch.crouched, true)
  assert.equal(crouch.sprinting, false)
  assert.ok(crouch.moved < 0.06)
})


test('crouching in place produces no landing or footstep', () => {
  const sim = level0()
  sim.warp(level0Spawn)
  sim.step({ forward: 0, right: 0, yaw: 0, sprint: false, jump: false })
  const cues: string[] = []
  const mix = {
    cue(name: string) {
      cues.push(name)
    },
    squelch() {},
    listen() {},
    loop() {},
    finishFrame() {},
    thump() {},
  } as unknown as Mixer
  const ambience = new Level0Ambience(mix)
  for (let i = 0; i < 20; i++) {
    const prev = { x: sim.position.x, y: sim.feetY, z: sim.position.z }
    const events = sim.step({
      right: 0,
      forward: 0,
      yaw: 0,
      sprint: false,
      jump: i === 4,
      crouch: i >= 2 && i < 14,
    })
    const curr = { x: sim.position.x, y: sim.feetY, z: sim.position.z }
    ambience.travel(prev, curr, sim.grounded, events)
  }
  assert.equal(
    cues.some(name => name === 'leap' || name === 'land' || name.startsWith('soft')),
    false,
    `unexpected crouch cues: ${cues.join(',')}`,
  )
})
