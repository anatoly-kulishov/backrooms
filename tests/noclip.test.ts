import test from 'node:test'
import assert from 'node:assert/strict'
import { CELL, WALL, coreCell } from '../src/level0/world/plan'
import { configureWorld, activeWorld } from '../src/level0/world/world'
import { generatedCellKind, corridorLow, isLevel0EdgeOpen } from '../src/level0/world/procedural'
import { generatedNoclipInCell, generatedNoclipHit } from '../src/level0/game/noclip'

function scan(seed: number, radius = 24) {
  configureWorld('level0', seed)
  const spots = []
  for (let ix = -radius; ix <= radius; ix++) {
    for (let iz = -radius; iz <= radius; iz++) {
      const spot = generatedNoclipInCell(ix, iz)
      if (spot) spots.push(spot)
    }
  }
  return spots
}

test('generated soft walls are deterministic per seed and absent around the core', () => {
  const a = scan(42)
  const b = scan(42)
  assert.ok(a.length > 0, 'expected soft walls in the generated halls')
  assert.deepEqual(a.map(s => [s.cell, s.next, s.dx, s.dz]), b.map(s => [s.cell, s.next, s.dx, s.dz]))
  for (const spot of a) {
    const [ix, iz] = spot.cell
    const [nx, nz] = spot.next
    assert.equal(coreCell(ix, iz), false)
    assert.equal(coreCell(nx, nz), false)
    assert.equal(activeWorld().storyIndex(ix, iz), undefined)
    assert.equal(activeWorld().storyIndex(nx, nz), undefined)
    const kind = generatedCellKind(ix, iz)
    const nextKind = generatedCellKind(nx, nz)
    assert.ok(kind === 'room' || kind === 'hall')
    assert.ok(nextKind === 'room' || nextKind === 'hall')
    assert.equal(corridorLow(nx, nz), false)
    // The pick is a real closed wall edge.
    assert.equal(isLevel0EdgeOpen(ix, iz, nx, nz), false)
  }
})

test('soft wall trigger sits in front of the wall and exits just inside the neighbour', () => {
  const spot = scan(7, 16)[0]
  assert.ok(spot)
  const [ix, iz] = spot.cell
  const [nx, nz] = spot.next
  const cx = ix * CELL, cz = iz * CELL
  // Trigger is inside the source cell, roughly 0.6 m in front of the shared wall.
  assert.ok(Math.abs(spot.trigger.x - cx) <= CELL / 2)
  assert.ok(Math.abs(spot.trigger.z - cz) <= CELL / 2)
  // Exit lands inside the neighbouring cell.
  assert.ok(Math.abs(spot.exit.x - nx * CELL) <= CELL / 2)
  assert.ok(Math.abs(spot.exit.z - nz * CELL) <= CELL / 2)
  // Facing into the wall hits the trigger; facing away does not.
  const hit = generatedNoclipHit(spot.trigger.x, spot.trigger.z, spot.dx, spot.dz)
  assert.ok(hit)
  assert.deepEqual(hit.cell, spot.cell)
  assert.equal(generatedNoclipHit(spot.trigger.x, spot.trigger.z, -spot.dx, -spot.dz), undefined)
})


test('generated tape door decals sit on the room face of both positive and negative walls', () => {
  for (const spot of scan(42)) {
    const [ix, iz] = spot.cell
    const cx = ix * CELL, cz = iz * CELL
    const x = spot.decal.x - cx
    const z = spot.decal.z - cz
    if (spot.dx > 0) assert.ok(x <= CELL / 2 - WALL, `x decal ${x} buried in positive wall`)
    if (spot.dx < 0) assert.ok(x >= -CELL / 2, `x decal ${x} behind negative wall`)
    if (spot.dz > 0) assert.ok(z <= CELL / 2 - WALL, `z decal ${z} buried in positive wall`)
    if (spot.dz < 0) assert.ok(z >= -CELL / 2, `z decal ${z} behind negative wall`)
    assert.ok(Math.abs(x) < CELL / 2 && Math.abs(z) < CELL / 2)
  }
})
