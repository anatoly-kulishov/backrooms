import assert from 'node:assert/strict'
import test from 'node:test'
import { CELL, cells, level0Solids, noclip, noclipWall, shiftWalls } from '../src/level0-plan'
import { level0Layout, level0Wing } from '../src/layout'
import { level0PropSolids } from '../src/level0-props'
import { CATCH_RADIUS, CHASE_SPEED } from '../src/level0-wing'

test('Level 0 has eight hand-authored rooms', () => {
  assert.equal(cells.length, 8)
})

test('Level 0 solids include floors, walls and ceilings', () => {
  const solids = level0Solids()
  assert.equal(solids.filter(s => s[6] === 'floor').length, 8)
  assert.equal(solids.filter(s => s[6] === 'ceiling').length, 8)
  assert.ok(solids.filter(s => s[6] === 'wall').length >= 16)
})

test('layout includes shift walls, props and procedural wing', () => {
  assert.equal(shiftWalls.length, 1)
  assert.equal(shiftWalls[0][6], 'shift')
  assert.ok(level0Wing.cells.length >= 4)
  assert.ok(level0PropSolids().length >= 3)
  assert.equal(
    level0Layout.length,
    level0Solids().length + shiftWalls.length + level0Wing.solids.length + level0PropSolids().length,
  )
})

test('cells sit on the module grid', () => {
  for (const [x, z] of cells) {
    assert.ok(x >= 0 && x <= 2)
    assert.ok(z >= 0 && z <= 2)
    assert.equal(x * CELL + z * CELL, (x + z) * CELL)
  }
})

test('noclip panel sits on the start-room south wall', () => {
  assert.equal(noclipWall[6], 'noclip')
  assert.ok(level0Layout.includes(noclipWall))
  assert.ok(noclip.trigger.z > noclip.wall.z)
  assert.ok(Math.hypot(noclip.exit.x - 2 * CELL, noclip.exit.z - CELL) < 0.01)
})

test('procedural wing attaches east of the noclip exit cell', () => {
  assert.ok(level0Wing.cells.some(([x, z]) => x === 3 && z === 1))
  assert.ok(level0Wing.entity.x > 4 * CELL)
})

test('Being chase speed stays between walk and sprint', () => {
  assert.ok(CHASE_SPEED > 1 && CHASE_SPEED < 1.8)
  assert.ok(CATCH_RADIUS > 0.6 && CATCH_RADIUS < 1.3)
})
