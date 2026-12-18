import assert from 'node:assert/strict'
import test from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Motion, dt } from '../src/motion'
import { level0Ladder } from '../src/level0-models'
import { level0PropSolids, parlorChair } from '../src/level0-props'
import { level0Spawn } from '../src/level0-plan'

await RAPIER.init()

function level0() {
  const sim = new Motion(level0Spawn, 'level0')
  sim.addLadder(level0Ladder)
  return sim
}

test('parlor chair solid blocks the capsule instead of being walked through', () => {
  const sim = level0()
  sim.warp({ x: parlorChair.x, y: 0, z: parlorChair.z - 2.2 })
  for (let i = 0; i < 100; i++) {
    sim.step({ right: 0, forward: 1, yaw: Math.PI, sprint: false, jump: false })
  }
  const z = sim.position.z
  assert.ok(z < parlorChair.z - 0.45, `capsule stopped at ${z}`)
  assert.ok(z > parlorChair.z - 1.1, `capsule reached chair area at ${z}`)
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
