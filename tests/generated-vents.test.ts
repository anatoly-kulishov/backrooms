import assert from 'node:assert/strict'
import test from 'node:test'
import { CELL, CEILING, WALL, coreCell } from '../src/level0/world/plan'
import {
  corridorLow,
  generatedCellKind,
  generatedCellSolids,
  generatedFurnitureLayout,
  generatedVentCell,
  generatedVentExitCell,
  isLevel0EdgeOpen,
} from '../src/level0/world/procedural'
import {
  ventRoofEndZ,
  ventRoofTop,
  ventShaftForCell,
  ventShaftSolids,
} from '../src/level0/render/set-piece-solids'
import { inVentInterior } from '../src/level0/game/vent-feedback'
import { survivalVentSafe } from '../src/level0/game/survival-hound'
import { configureWorld } from '../src/level0/world/world'

test('generated halls repeat raised vent shafts with carved hatch walls and ladder safety', () => {
  configureWorld('level0', 42)
  const vents: Array<[number, number]> = []
  for (let ix = -16; ix <= 16; ix++) {
    for (let iz = -16; iz <= 16; iz++) {
      if (generatedVentCell(ix, iz)) vents.push([ix, iz])
    }
  }
  assert.ok(vents.length >= 2, `expected recurring generated vents, got ${vents.length}`)
  for (const [ix, iz] of vents) {
    assert.equal(coreCell(ix, iz), false)
    assert.equal(isLevel0EdgeOpen(ix, iz, ix, iz - 1), false, 'hatch wall must be solid')
    assert.equal(isLevel0EdgeOpen(ix - 1, iz, ix, iz), false, 'west shell wall must be solid')
    assert.ok(generatedCellKind(ix, iz) !== 'corridor')
    assert.equal(generatedFurnitureLayout(ix, iz).length, 0, 'vent cell stays clear')
    assert.equal(generatedFurnitureLayout(ix, iz - 1).length, 0, 'exit room stays clear')
    assert.equal(generatedVentExitCell(ix, iz - 1), true)
    const shaft = ventShaftForCell(ix, iz)
    assert.ok(shaft.topY >= 1.45 && ventRoofTop(shaft) < CEILING - 0.15)
    const solids = generatedCellSolids(ix, iz)
    const shaftPieces = ventShaftSolids(shaft)
    assert.deepEqual(solids.slice(-shaftPieces.length), shaftPieces, 'vent colliders stay in generated solids')
    const exitSolids = generatedCellSolids(ix, iz - 1)
    const cx = (shaft.x0 + shaft.x1) / 2
    const wallZ = shaft.z0 - WALL / 2
    const atWall = (x: number, y: number) => exitSolids.some(([sx, sy, sz, w, h, d, finish]) =>
      finish === 'wall' &&
      Math.abs(x - sx) < w / 2 && Math.abs(y - sy) < h / 2 && Math.abs(wallZ - sz) < d / 2)
    assert.equal(atWall(cx, shaft.topY + 0.5), false, 'hatch opens through the wall')
    assert.equal(atWall(cx, (ventRoofTop(shaft) + CEILING) / 2), true, 'wall stays above the roof')
    const landingZ = shaft.landingZ
    assert.equal(inVentInterior(cx, shaft.topY, landingZ), true)
    assert.equal(inVentInterior(cx, 0, landingZ), false)
    assert.equal(survivalVentSafe(shaft.x1 + 2, landingZ, 0), false)
    assert.equal(survivalVentSafe(shaft.ladderX, shaft.ladderZ, 0), false, 'ladder foot is safe only raised')
    assert.equal(survivalVentSafe(shaft.ladderX, shaft.ladderZ, 0.9), true)
    for (const [ox, oz] of vents) {
      if (ox === ix && oz === iz) continue
      assert.ok(Math.max(Math.abs(ox - ix), Math.abs(oz - iz)) > 1, 'vents keep at least one cell apart')
    }
    assert.equal(corridorLow(ix, iz), false)
  }
  assert.ok(vents.some(([ix, iz]) => iz * CELL < 0))
})
