import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Box3, MeshStandardMaterial, Scene, Texture } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Motion, PLAYER_RADIUS, dt } from '../src/engine/physics/character'
import { level0World } from '../src/level0/world/layout'
import {
  LEVEL0_VENT_EXIT_LADDER,
  LEVEL0_VENT_LADDER,
  VENT_ROOF_END_Z,
  VENT_SHAFT,
  ventExitLadderZ,
  ventExitWallZ,
  ventLandingStartZ,
} from '../src/level0/render/set-piece-solids'
import { buildSunkChairFallback, level0PropSolids, parlorChair, placeSunkChair, sunkChair } from '../src/level0/render/props'
import { createLampLayer, lampFixtureBox } from '../src/level0/render/lamps'
import { standeeInCell, standeeSolid } from '../src/level0/render/standee'
import { CELL, GATE_WIDTH, WALL, coreCell, level0Spawn } from '../src/level0/world/plan'
import { Level0Ambience } from '../src/level0/game/ambience'
import type { Mixer } from '../src/app/audio/audio'
import {
  corridorAxis,
  corridorLow,
  generatedCellKind,
  generatedCellSolids,
  generatedFurniture,
} from '../src/level0/world/procedural'

await RAPIER.init()

const VENT_LANDING_X = (VENT_SHAFT.x0 + VENT_SHAFT.x1) / 2

function level0() {
  return new Motion(level0World)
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
  const file = readFileSync('public/artwork/level0/models/sunk_chair.glb')
  // Keep the actual mesh and node transforms without decoding embedded images in Node.
  const jsonLength = file.readUInt32LE(12)
  const doc = JSON.parse(file.toString('utf8', 20, 20 + jsonLength))
  doc.extensionsUsed = doc.extensionsUsed.filter((name: string) => name !== 'EXT_texture_webp')
  doc.extensionsRequired = doc.extensionsRequired.filter((name: string) => name !== 'EXT_texture_webp')
  for (const texture of doc.textures) {
    if (texture.extensions?.EXT_texture_webp) {
      texture.source = texture.extensions.EXT_texture_webp.source
      delete texture.extensions
    }
  }
  let json = Buffer.from(JSON.stringify(doc))
  const jsonPad = (4 - (json.length % 4)) % 4
  json = Buffer.concat([json, Buffer.alloc(jsonPad, 0x20)])
  const rest = file.subarray(20 + jsonLength)
  const header = Buffer.alloc(20)
  header.write('glTF', 0, 'ascii')
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(20 + json.length + rest.length, 8)
  header.writeUInt32LE(json.length, 12)
  header.write('JSON', 16, 'ascii')
  const geometry = Buffer.concat([header, json, rest])
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(() => ({
    name: 'geometry-only',
    loadTexture: async () => new Texture(),
  }))
  const { scene } = await loader.parseAsync(
    geometry.buffer.slice(geometry.byteOffset, geometry.byteOffset + geometry.byteLength), '')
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


test('ventilation shaft ladder climbs to the low landing and dismounts crouched', () => {
  const sim = level0()
  sim.addLadder(LEVEL0_VENT_LADDER)
  sim.warp({ x: VENT_SHAFT.ladderX + 0.5, y: 0, z: VENT_SHAFT.ladderZ })
  let mounted = 0
  let dismounted = 0
  let climbed = 0
  let dismountKind: string | undefined
  for (let i = 0; i < 180; i++) {
    const events = sim.step({ right: 0, forward: 1, yaw: Math.PI / 2, sprint: false, jump: false })
    climbed += events.climbed
    if (events.mountedLadder) mounted++
    if (events.dismountedLadder) {
      dismounted++
      dismountKind = events.ladderDismount
      break
    }
  }
  assert.equal(mounted, 1)
  assert.equal(dismounted, 1)
  assert.equal(dismountKind, 'top')
  assert.ok(climbed > 1.4 && climbed < 1.65, `climbed ${climbed}`)
  assert.equal(sim.onLadder, false)
  assert.equal(sim.crouched, true)
  assert.ok(Math.abs(sim.feetY - VENT_SHAFT.topY) < 0.03, `landing feet height ${sim.feetY}`)
  assert.ok(Math.abs(sim.position.x - VENT_LANDING_X) < 0.03)
  assert.ok(sim.position.z > ventLandingStartZ(VENT_SHAFT) && sim.position.z < VENT_ROOF_END_Z)
  sim.world.free()
})

test('ventilation shaft ladder descends back from the low landing to the floor', () => {
  const sim = level0()
  sim.addLadder(LEVEL0_VENT_LADDER)
  sim.warp({ x: VENT_LANDING_X, y: VENT_SHAFT.topY, z: VENT_SHAFT.ladderZ })
  sim.step({ right: 0, forward: 0, yaw: 0, sprint: false, jump: false, crouch: true })
  assert.equal(sim.crouched, true)
  let mounted = 0
  let dismounted = 0
  for (let i = 0; i < 180; i++) {
    const events = sim.step({ right: 0, forward: 1, yaw: -Math.PI / 2, sprint: false, jump: false })
    if (events.mountedLadder) mounted++
    if (events.dismountedLadder) {
      dismounted++
      break
    }
  }
  assert.equal(mounted, 1, 'stepping toward the ladder mounts it from the landing')
  assert.equal(dismounted, 1, 'holding forward climbs down to the floor')
  assert.equal(sim.onLadder, false)
  for (let i = 0; i < 60; i++) {
    sim.step({ right: 0, forward: 0, yaw: 0, sprint: false, jump: false })
  }
  assert.ok(Math.abs(sim.feetY) < 0.05, `returned to the floor at ${sim.feetY}`)
  assert.ok(sim.position.x > VENT_SHAFT.x1, 'ended on the room side of the shaft wall')
  sim.world.free()
})

test('raised landing stays level and stops at the closed south end', () => {
  const sim = level0()
  sim.warp({ x: VENT_LANDING_X, y: VENT_SHAFT.topY, z: VENT_SHAFT.ladderZ })
  sim.step({ right: 0, forward: 0, yaw: 1, sprint: false, jump: false, crouch: true })
  assert.equal(sim.crouched, true)
  for (let i = 0; i < 180; i++) {
    sim.step({ right: 0, forward: -1, yaw: 0, sprint: false, jump: false })
  }
  assert.ok(Math.abs(sim.feetY - VENT_SHAFT.topY) < 0.05, `stayed on the raised floor at ${sim.feetY}`)
  assert.ok(sim.position.z > VENT_SHAFT.landingZ, 'crawled toward the south wall')
  assert.ok(sim.position.z <= VENT_ROOF_END_Z + 0.01, 'stopped at the closed end of the passage')
  assert.equal(sim.crouched, true)
  sim.world.free()
})

test('raised passage crosses the wall and exits down the neighbour ladder', () => {
  const sim = level0()
  sim.addLadder(LEVEL0_VENT_LADDER)
  sim.addLadder(LEVEL0_VENT_EXIT_LADDER)
  sim.warp({ x: VENT_LANDING_X, y: VENT_SHAFT.topY, z: VENT_SHAFT.ladderZ })
  sim.step({ right: 0, forward: 0, yaw: 0, sprint: false, jump: false, crouch: true })
  let mounted = 0
  let dismounted = 0
  for (let i = 0; i < 240; i++) {
    const events = sim.step({ right: 0, forward: 1, yaw: 0, sprint: false, jump: false })
    if (events.mountedLadder) mounted++
    if (events.dismountedLadder) {
      dismounted++
      break
    }
  }
  assert.equal(mounted, 1, 'walking north from the landing mounts the exit ladder')
  assert.equal(dismounted, 1, 'exit ladder descends into the north room')
  assert.equal(sim.onLadder, false)
  for (let i = 0; i < 60; i++) {
    sim.step({ right: 0, forward: 0, yaw: 0, sprint: false, jump: false })
  }
  assert.ok(Math.abs(sim.feetY) < 0.05, `reached the north room floor at ${sim.feetY}`)
  assert.ok(sim.position.z < ventExitWallZ(VENT_SHAFT) - 0.3, `ended in the north room at z=${sim.position.z}`)
  assert.ok(Math.abs(sim.position.x - LEVEL0_VENT_EXIT_LADDER.x) < 0.05)
  assert.ok(sim.position.z <= ventExitLadderZ(VENT_SHAFT) + 0.2)
  sim.world.free()
})

test('exit ladder climbs back from the north room to the raised passage', () => {
  const sim = level0()
  sim.addLadder(LEVEL0_VENT_LADDER)
  sim.addLadder(LEVEL0_VENT_EXIT_LADDER)
  sim.warp({ x: LEVEL0_VENT_EXIT_LADDER.x, y: 0, z: ventExitLadderZ(VENT_SHAFT) - 0.7 })
  let mounted = 0
  let dismounted = 0
  for (let i = 0; i < 240; i++) {
    const events = sim.step({ right: 0, forward: 1, yaw: Math.PI, sprint: false, jump: false })
    if (events.mountedLadder) mounted++
    if (events.dismountedLadder) {
      dismounted++
      break
    }
  }
  assert.equal(mounted, 1)
  assert.equal(dismounted, 1)
  assert.equal(sim.crouched, true)
  assert.ok(Math.abs(sim.feetY - VENT_SHAFT.topY) < 0.03, `landing feet height ${sim.feetY}`)
  assert.ok(sim.position.z > VENT_SHAFT.z0 && sim.position.z < ventLandingStartZ(VENT_SHAFT))
  sim.world.free()
})

test('closed front wall keeps the raised passage unreachable from the room floor', () => {
  const sim = level0()
  sim.warp({ x: VENT_LANDING_X, y: 0, z: VENT_ROOF_END_Z + 0.6 })
  for (let i = 0; i < 240; i++) {
    sim.step({ right: 0, forward: 1, yaw: 0, sprint: false, jump: false, crouch: true })
  }
  assert.ok(Math.abs(sim.feetY) < 0.05, `stayed on the floor at ${sim.feetY}`)
  assert.ok(sim.position.z > VENT_ROOF_END_Z + 0.1, `blocked by the front wall at z=${sim.position.z}`)
  sim.world.free()
})

test('sprint and jump cannot tunnel through a thin wall at any approach phase', () => {
  const wallZ = -2
  const wallDepth = 0.1
  type TestSolid = [number, number, number, number, number, number, string]
  const solids: TestSolid[] = [
    [0, 0, 0, 8, 0.2, 8, 'floor'],
    [0, 1.5, wallZ, 8, 3, wallDepth, 'wall'],
  ]
  for (const offset of [0, 0.03, 0.06, 0.09]) {
    const sim = new Motion({ solids: solids.map(s => [...s] as TestSolid), start: { x: 0, y: 0, z: offset } })
    let maxStep = 0
    for (let i = 0; i < 90; i++) {
      const events = sim.step({ right: 0, forward: 1, yaw: 0, sprint: true, jump: i === 18 })
      maxStep = Math.max(maxStep, events.moved)
      if (!Number.isFinite(sim.position.x) || !Number.isFinite(sim.position.z)) assert.fail('capsule left the world')
    }
    const face = wallZ + wallDepth / 2 + PLAYER_RADIUS
    assert.ok(sim.position.z >= face - 0.02, `offset ${offset}: capsule crossed to z=${sim.position.z}`)
    assert.ok(sim.position.z < face + 0.25, `offset ${offset}: capsule stopped early at z=${sim.position.z}`)
    assert.ok(maxStep <= 7.6 * dt + 1e-6, `offset ${offset}: one step moved ${maxStep} m`)
  }
})

test('climbing into the hatch ducks under the roof and crosses without camera jumps', () => {
  const roof = VENT_SHAFT.topY + VENT_SHAFT.crawl
  for (const climb of [
    { ladder: LEVEL0_VENT_LADDER, x: VENT_SHAFT.ladderX + 0.5, z: VENT_SHAFT.ladderZ, yaw: Math.PI / 2 },
    { ladder: LEVEL0_VENT_EXIT_LADDER, x: LEVEL0_VENT_EXIT_LADDER.x, z: ventExitLadderZ(VENT_SHAFT) - 0.7, yaw: Math.PI },
  ]) {
    const sim = level0()
    sim.addLadder(climb.ladder)
    sim.warp({ x: climb.x, y: 0, z: climb.z })
    let prev = { ...sim.position }
    let previousEye = sim.position.y + sim.eyeOffset
    let maxEye = previousEye
    let maxStep = 0
    let maxEyeStep = 0
    let dismounted = false
    for (let i = 0; i < 240; i++) {
      const events = sim.step({ right: 0, forward: 1, yaw: climb.yaw, sprint: false, jump: false })
      const eye = sim.position.y + sim.eyeOffset
      maxStep = Math.max(maxStep, Math.hypot(
        sim.position.x - prev.x, sim.position.y - prev.y, sim.position.z - prev.z,
      ))
      maxEyeStep = Math.max(maxEyeStep, Math.abs(eye - previousEye))
      maxEye = Math.max(maxEye, eye)
      prev = { ...sim.position }
      previousEye = eye
      if (events.dismountedLadder) {
        dismounted = true
        break
      }
    }
    assert.equal(dismounted, true, 'climb reaches the landing')
    assert.ok(maxEye <= roof + 0.01, `camera rose above the hatch roof: ${maxEye.toFixed(3)} > ${roof}`)
    assert.ok(maxStep < 0.1, `position jumped ${maxStep.toFixed(3)} m in one step`)
    assert.ok(maxEyeStep < 0.05, `camera eye jumped ${maxEyeStep.toFixed(3)} m in one step`)
    assert.equal(sim.crouched, true)
    sim.world.free()
  }
})

test('descending from the hatch roof is as smooth as climbing in', () => {
  const roof = VENT_SHAFT.topY + VENT_SHAFT.crawl
  for (const climb of [
    { ladder: LEVEL0_VENT_LADDER, yaw: -Math.PI / 2 },
    { ladder: LEVEL0_VENT_EXIT_LADDER, yaw: 0 },
  ]) {
    const spot = climb.ladder.topSpot
    assert.ok(spot)
    const sim = level0()
    sim.addLadder(climb.ladder)
    sim.warp({ x: spot.x, y: spot.y, z: spot.z })
    sim.step({ right: 0, forward: 0, yaw: climb.yaw, sprint: false, jump: false, crouch: true })
    let prev = { ...sim.position }
    let previousEye = sim.position.y + sim.eyeOffset
    let maxEye = previousEye
    let maxStep = 0
    let maxEyeStep = 0
    let dismounted = false
    for (let i = 0; i < 240; i++) {
      const events = sim.step({ right: 0, forward: 1, yaw: climb.yaw, sprint: false, jump: false })
      const eye = sim.position.y + sim.eyeOffset
      maxStep = Math.max(maxStep, Math.hypot(
        sim.position.x - prev.x, sim.position.y - prev.y, sim.position.z - prev.z,
      ))
      maxEyeStep = Math.max(maxEyeStep, Math.abs(eye - previousEye))
      maxEye = Math.max(maxEye, eye)
      prev = { ...sim.position }
      previousEye = eye
      if (events.dismountedLadder) {
        dismounted = true
        break
      }
    }
    assert.equal(dismounted, true, 'descent reaches the floor')
    assert.ok(maxEye <= roof + 0.01, `camera rose above the hatch roof: ${maxEye.toFixed(3)} > ${roof}`)
    assert.ok(maxStep < 0.1, `position jumped ${maxStep.toFixed(3)} m in one step`)
    assert.ok(maxEyeStep < 0.05, `camera eye jumped ${maxEyeStep.toFixed(3)} m in one step`)
    assert.ok(Math.abs(sim.feetY) < 0.05, `feet reached the floor at ${sim.feetY}`)
    sim.world.free()
  }
})
