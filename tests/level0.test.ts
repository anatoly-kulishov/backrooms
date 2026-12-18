import assert from 'node:assert/strict'
import test from 'node:test'
import { CELL, cells, level0Solids, noclip, noclipWall, shiftWalls } from '../src/level0-plan'
import { level0Layout, level0Wing } from '../src/layout'
import { level0PropSolids } from '../src/level0-props'
import { CATCH_RADIUS, CHASE_SPEED } from '../src/level0-wing'
import { createLevel0Nav } from '../src/level0-nav'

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

test('Being chase speed stays near player walk speed', () => {
  assert.ok(CHASE_SPEED > 3 && CHASE_SPEED < 5)
  assert.ok(CATCH_RADIUS > 0.6 && CATCH_RADIUS < 1.3)
})

test('Level 0 navigation routes through doorways across main rooms and wing', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  assert.equal(nav.cells.length, cells.length + level0Wing.cells.length)
  const start = { x: 0, z: 0 }
  const wingTarget = { x: 5 * CELL, z: CELL }
  const route = nav.waypoints(start, wingTarget, false)
  assert.ok(route && route.length >= 5)
  const path = nav.findPath([0, 0], [5, 1], false)
  assert.ok(path)
  for (let i = 1; i < path.length; i++) assert.ok(nav.linked(path[i - 1], path[i], false))
})

test('sealed shift doorway forces the Being to detour around the loop', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  const open = nav.findPath([1, 0], [1, 1], false)
  const sealed = nav.findPath([1, 0], [1, 1], true)
  assert.equal(open?.length, 2)
  assert.ok(sealed && sealed.length >= 4)
  assert.equal(nav.hasSight({ x: CELL, z: 0 }, { x: CELL, z: CELL }, false), true)
  assert.equal(nav.hasSight({ x: CELL, z: 0 }, { x: CELL, z: CELL }, true), false)
})

test('Being sight is blocked by walls and open through aligned doorways', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  assert.equal(nav.hasSight({ x: 0, z: 0 }, { x: CELL, z: 0 }, false), true)
  assert.equal(nav.hasSight({ x: 0, z: 0 }, { x: 2 * CELL, z: 2 * CELL }, false), false)
  assert.equal(nav.hasSight({ x: -1.6, z: 1.6 }, { x: CELL - 1.5, z: 1.6 }, false), false)
  assert.equal(nav.isWalkable({ x: 0, z: 0 }, { x: 2 * CELL, z: 2 * CELL }, false), false)
  assert.equal(nav.isWalkable({ x: 0, z: 0 }, { x: CELL, z: 0 }, false), true)
})

test('every Level 0 room has at least two exits, even after the shift seal', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  for (const cell of nav.cells) {
    const open = nav.cells.filter(other => nav.linked(cell, other, false)).length
    const sealed = nav.cells.filter(other => nav.linked(cell, other, true)).length
    assert.ok(open >= 2, `cell ${cell} has ${open} exits`)
    assert.ok(sealed >= 2, `cell ${cell} has ${sealed} exits when sealed`)
  }
})
