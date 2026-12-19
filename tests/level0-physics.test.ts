import assert from 'node:assert/strict'
import test from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motion, dt } from '../src/shared/motion'
import { level0Ladder } from '../src/level0/level0-models'
import { level0PropSolids, parlorChair } from '../src/level0/level0-props'
import { CELL, coreCell, level0Spawn } from '../src/level0/level0-plan'
import {
  corridorAxis,
  corridorLow,
  generatedCellKind,
  generatedCellSolids,
  generatedFurniture,
  generatedLoftLayout,
} from '../src/level0/level0-procedural'

await RAPIER.init()

function level0() {
  const sim = new Motion(level0Spawn, 'level0')
  sim.addLadder(level0Ladder)
  return sim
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

test('walking into the service ladder mounts it, climbs and descends', () => {
  const sim = level0()
  sim.warp({ x: level0Ladder.x, y: 0, z: 1.0 })
  for (let i = 0; i < 90; i++) {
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

test('generated loft ladder climbs and steps onto the raised platform', () => {
  let loft: NonNullable<ReturnType<typeof generatedLoftLayout>> | undefined
  let cell: [number, number] | undefined
  for (let x = -6; x <= 6 && !loft; x++) {
    for (let z = -6; z <= 6 && !loft; z++) {
      if (coreCell(x, z)) continue
      const found = generatedLoftLayout(x, z)
      if (found) {
        loft = found
        cell = [x, z]
      }
    }
  }
  assert.ok(loft && cell)
  const sim = level0()
  for (const solid of generatedCellSolids(cell[0], cell[1])) {
    if (solid[6] !== 'ceiling') sim.addSolid(solid)
  }
  sim.addLadder(loft.ladder)
  const ladder = loft.ladder
  sim.warp({ x: ladder.x + ladder.nx * 0.9, y: 0, z: ladder.z + ladder.nz * 0.9 })
  const yaw = Math.atan2(ladder.nx, ladder.nz)
  let mounted = false
  for (let i = 0; i < 400; i++) {
    sim.step({ forward: 1, right: 0, yaw, sprint: false, jump: false })
    if (sim.onLadder) mounted = true
    if (mounted && !sim.onLadder) break
  }
  assert.equal(mounted, true)
  assert.equal(sim.onLadder, false)
  const spot = ladder.topSpot!
  assert.ok(Math.abs(sim.position.x - spot.x) < 0.1)
  assert.ok(Math.abs(sim.position.z - spot.z) < 0.1)
  assert.ok(sim.position.y > spot.y + 0.8, `loft height ${sim.position.y}`)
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
