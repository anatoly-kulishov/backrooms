import assert from 'node:assert/strict'
import { Mesh, Scene } from 'three'
import test from 'node:test'
import { filmSetSolids, filmSetSpots, buildFilmSets } from '../src/level0/render/film-sets'
import { buildEndlessWindow, updateEndlessWindow } from '../src/level0/render/endless-window'
import { glitchSolids, type StructuralGlitch } from '../src/level0/render/glitches'
import { ceilingGlitchMeshes, structuralGlitchMeshes } from '../src/level0/render/glitch-view'
import { CELL, coreCell, wingCells } from '../src/level0/world/plan'
import { configureWorld } from '../src/level0/world/world'
import {
  generatedCeilingGlitches,
  generatedCellKind,
  generatedFurnitureLayout,
  generatedInteriorObstacles,
  generatedStructuralGlitches,
} from '../src/level0/world/procedural'
import { createLevel0Nav } from '../src/level0/game/nav'
import { level0Wing } from '../src/level0/world/layout'

function findFeature(kind: StructuralGlitch['kind']) {
  for (let x = -24; x <= 24; x++) {
    for (let z = -24; z <= 24; z++) {
      if (coreCell(x, z)) continue
      for (const feature of generatedStructuralGlitches(x, z)) {
        if (feature.kind === kind) return { cell: [x, z] as const, feature }
      }
    }
  }
  assert.fail(`missing generated glitch ${kind}`)
}

test('film wing sets keep doorway lanes open and add the chute, dinner room and showroom', () => {
  configureWorld('level0', 42)
  const solids = filmSetSolids()
  assert.ok(solids.length >= 3)
  assert.ok(solids.every(solid => solid[6] === 'prop'))
  const cells = new Set(solids.map(solid => `${Math.round(solid[0] / CELL)},${Math.round(solid[2] / CELL)}`))
  assert.ok(cells.has('4,0') && cells.has('5,2'))

  // The dinner table hugs the corner and leaves the wing path through (5,2) center clear.
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  assert.equal(nav.linked([5, 1], [5, 2], false), true)
  const dinner = { x: 5 * CELL, z: 2 * CELL }
  assert.equal(nav.isWalkable(dinner, { x: dinner.x, z: dinner.z + 2.4 }, false), true)
  assert.equal(nav.isWalkable(dinner, { x: dinner.x + 2.5, z: dinner.z }, false), true)
  assert.equal(nav.isWalkable(dinner, { x: dinner.x - 2.5, z: dinner.z }, false), true)

  // Every solid sits inside an authored wing cell.
  for (const solid of solids) {
    assert.ok(wingCells.some(([x, z]) =>
      Math.abs(solid[0] - x * CELL) <= CELL / 2 && Math.abs(solid[2] - z * CELL) <= CELL / 2,
    ))
  }
  assert.ok(filmSetSpots.chute && filmSetSpots.slopedCorridor)

  const scene = new Scene()
  const group = buildFilmSets(scene)
  buildEndlessWindow(scene)
  assert.ok(scene.getObjectByName('film-laundry-chute'))
  assert.ok(scene.getObjectByName('film-sloped-corridor'))
  assert.ok(scene.getObjectByName('film-dinner-room'))
  assert.ok(scene.getObjectByName('film-dinner-fridge'))
  assert.ok(scene.getObjectByName('film-dinner-fridge-door'))
  assert.ok(scene.getObjectByName('film-dinner-head-fallback'))
  assert.ok(scene.getObjectByName('film-dinner-table'))
  for (const index of [1, 2, 3]) {
    const figure = scene.getObjectByName(`film-dinner-simulacrum-${index}`)
    assert.ok(figure, `missing dinner simulacrum ${index}`)
    let parts = 0
    figure.traverse(part => { if (part instanceof Mesh) parts++ })
    assert.ok(parts >= 8, `simulacrum ${index} should be built from detailed materials`)
  }
  let chairFallbacks = 0
  group.traverse(part => { if (part.name === 'film-dinner-chair-fallback') chairFallbacks++ })
  assert.equal(chairFallbacks, 4, 'four ladderback chair slots wait for the authored GLB')
  assert.equal(scene.getObjectByName('film-mural'), undefined)
  assert.ok(scene.getObjectByName('film-showroom-fragment'))
  assert.ok(scene.getObjectByName('film-endless-window'))
  assert.ok(scene.getObjectByName('film-endless-window-glass'))
  const silhouette = scene.getObjectByName('film-endless-silhouette')!
  assert.ok(silhouette)
  const window = scene.getObjectByName('film-endless-window')!
  window.userData.endlessWindow.nextAt = 0
  updateEndlessWindow(window, 0)
  updateEndlessWindow(window, 1.7)
  assert.equal(silhouette.visible, true)
  assert.ok(((silhouette as Mesh).material as { opacity: number }).opacity > 0)
  updateEndlessWindow(window, 5)
  assert.equal(silhouette.visible, false)
  let meshes = 0
  group.traverse(part => {
    if (part instanceof Mesh) meshes++
  })
  assert.ok(meshes >= 30)
})

test('generated glitches cover piled furniture, tilted walls, arches, stop signs and ceiling damage', () => {
  configureWorld('level0', 42)
  const kinds = new Set<string>()
  const geometryKeys = new Set<string>()
  let cellsWithFurniture = 0
  for (let x = -24; x <= 24; x++) {
    for (let z = -24; z <= 24; z++) {
      if (coreCell(x, z)) continue
      const structural = generatedStructuralGlitches(x, z)
      if (structural.length) {
        assert.notEqual(generatedCellKind(x, z), 'corridor')
        if (generatedFurnitureLayout(x, z).length || generatedInteriorObstacles(x, z).length) cellsWithFurniture++
        for (const feature of structural) {
          kinds.add(feature.kind)
          for (const solid of glitchSolids(feature)) {
            assert.equal(solid[6], 'glitch-prop')
            assert.ok(solid[3] > 0 && solid[4] > 0 && solid[5] > 0)
          }
          for (const part of structuralGlitchMeshes(feature, 'yellow')) {
            geometryKeys.add(part.key)
            assert.ok(part.geometry.getAttribute('position').count > 0)
          }
        }
      }
      for (const feature of generatedCeilingGlitches(x, z)) {
        kinds.add(feature.kind)
        for (const part of ceilingGlitchMeshes(feature, 'yellow')) {
          geometryKeys.add(part.key)
          assert.ok(part.geometry.getAttribute('position').count > 0)
        }
      }
    }
  }
  assert.equal(cellsWithFurniture, 0, 'glitches must not share a cell with props or partitions')
  for (const kind of ['fused-pile', 'tilt-wall', 'arch', 'stop-sign', 'ceiling-hole', 'hanging-tile', 'bare-tube']) {
    assert.ok(kinds.has(kind), `missing ${kind}`)
  }
  assert.ok(geometryKeys.has('glitch-pile'))
  assert.ok(geometryKeys.has('stop-sign'))
  assert.ok(geometryKeys.has('glitch-emissive'))

  const a = findFeature('fused-pile')
  const b = findFeature('fused-pile')
  assert.deepEqual(a, b, 'glitch placement is deterministic per seed')
  configureWorld('level0', 7)
  const other = findFeature('fused-pile')
  assert.notDeepEqual(other.feature, a.feature)
  configureWorld('level0', 42)
})
