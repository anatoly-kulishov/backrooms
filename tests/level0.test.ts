import assert from 'node:assert/strict'
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { CELL, WALL, cells, level0Solids, noclip, noclipWall, shiftWalls } from '../src/level0-plan'
import { level0Layout, level0Wing } from '../src/layout'
import { level0PropSolids } from '../src/level0-props'
import { CATCH_RADIUS, CHASE_SPEED } from '../src/level0-wing'
import { createLevel0Nav } from '../src/level0-nav'
import {
  furnitureTypes,
  generatedCellKind,
  generatedCellSolids,
  generatedCorruption,
  generatedFurniture,
  generatedFurnitureLayout,
  generatedLampPattern,
  isFullyOpenEdge,
  isLevel0EdgeOpen,
  tunnelIsStraight,
  tunnelWidth,
} from '../src/level0-procedural'
import { coreCell } from '../src/level0-plan'
import { ARCHETYPE_WEIGHTS, generateLevel0ModuleGraph } from '../src/level0-archetypes'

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

test('seed 42 module graph is reproducible with 14 modules, a loop, a pocket and one landmark', () => {
  const a = generateLevel0ModuleGraph(42)
  const b = generateLevel0ModuleGraph(42)
  assert.deepEqual(a, b)
  assert.ok(a.modules.length >= 12 && a.modules.length <= 16)
  assert.equal(a.modules[0].archetype, 'yellow')
  assert.equal(a.modules[1].archetype, 'yellow')
  assert.equal(a.modules.filter(m => m.archetype === 'pocket').length, 1)
  assert.equal(a.modules.filter(m => m.archetype === 'landmark').length, 1)
  assert.deepEqual(a.usedLandmarks, ['mirrored-stop'])
  assert.ok(a.modules.some(m => m.archetype === 'step' && m.floorDrop === -0.45))
  assert.ok(a.modules.some(m => m.archetype === 'columns'))
  assert.ok(a.modules.some(m => m.archetype === 'perspective'))
  assert.ok(a.modules.some(m => m.archetype === 'corridor'))
  assert.equal(Object.values(ARCHETYPE_WEIGHTS).slice(0, 7).reduce((s, w) => s + w, 0), 100)
  const cells = new Set(a.modules.flatMap(m => m.cells.map(([x, z]) => `${x},${z}`)))
  assert.equal(cells.size, a.modules.reduce((sum, m) => sum + m.cells.length, 0))
  for (const module of a.modules) {
    for (const port of module.ports) {
      assert.ok(port.clearWidth >= 1.35 && port.clearWidth <= 4.5)
      assert.ok(port.clearHeight >= 2.15 && port.clearHeight <= 2.55)
    }
  }
})

test('infinite generated halls open from core gateways and stay connected', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  assert.equal(nav.linked([0, 1], [-1, 1], false), true)
  assert.equal(nav.linked([0, 2], [-1, 2], false), true)
  const path = nav.findPath([0, 1], [-5, 1], false)
  assert.ok(path && path.length >= 5)
  for (let x = -8; x <= 8; x++) {
    for (let z = -8; z <= 8; z++) {
      if (coreCell(x, z)) continue
      const exits = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .filter(([dx, dz]) => isLevel0EdgeOpen(x, z, x + dx, z + dz)).length
      assert.ok(exits >= 2, `generated cell ${x},${z} has ${exits} exits`)
      assert.ok(generatedCellSolids(x, z).some(solid => solid[6] === 'floor'))
    }
  }
})

test('generated space mixes ordinary rooms, merged halls and narrow tunnels', () => {
  const kinds = new Set<string>()
  let hallsMerged = 0
  let straightTunnels = 0
  for (let x = -10; x <= 10; x++) {
    for (let z = -10; z <= 10; z++) {
      if (coreCell(x, z)) continue
      const kind = generatedCellKind(x, z)
      kinds.add(kind)
      if (isFullyOpenEdge(x, z, x + 1, z)) {
        assert.equal(isLevel0EdgeOpen(x, z, x + 1, z), true)
        hallsMerged++
      }
      if (kind === 'tunnel' && tunnelIsStraight(x, z)) {
        straightTunnels++
        const width = tunnelWidth(x, z)
        assert.ok(width >= 1.8 && width <= 2.3)
        const offset = width / 2 + WALL / 2
        const sideWalls = generatedCellSolids(x, z).filter(
          solid =>
            solid[6] === 'wall' &&
            solid[3] === CELL &&
            Math.abs(Math.abs(solid[2] - z * CELL) - offset) < 0.02,
        )
        assert.equal(sideWalls.length, 2)
      }
    }
  }
  assert.ok(kinds.has('room') && kinds.has('hall') && kinds.has('tunnel'))
  assert.ok(hallsMerged > 0, 'expected at least one merged hall pair')
  assert.ok(straightTunnels > 0, 'expected at least one straight tunnel')
})

test('every generated room and hall gets random furniture while tunnels stay clear', () => {
  const finishes = new Set<string>()
  for (let x = -10; x <= 10; x++) {
    for (let z = -10; z <= 10; z++) {
      if (coreCell(x, z)) continue
      const kind = generatedCellKind(x, z)
      const furniture = generatedFurniture(x, z)
      if (kind === 'tunnel') {
        assert.equal(furniture.length, 0)
        continue
      }
      assert.ok(furniture.length > 0, `cell ${x},${z} (${kind}) has no furniture`)
      for (const solid of furniture) {
        assert.ok(solid[6].startsWith('furn-'))
        assert.ok(solid[3] > 0 && solid[4] > 0 && solid[5] > 0)
        finishes.add(solid[6])
      }
    }
  }
  assert.ok(finishes.size >= 5, `only ${finishes.size} furniture finishes observed`)
})

test('furniture layout uses only exported Blender models and quarter-turn yaws', () => {
  const dir = join(process.cwd(), 'public', 'artwork', 'level0', 'furniture')
  for (const type of furnitureTypes) {
    const file = join(dir, `${type}.glb`)
    assert.ok(existsSync(file), `missing ${file}`)
    assert.ok(statSync(file).size > 1000, `empty ${file}`)
  }
  for (let x = -10; x <= 10; x++) {
    for (let z = -10; z <= 10; z++) {
      if (coreCell(x, z) || generatedCellKind(x, z) === 'tunnel') continue
      const items = generatedFurnitureLayout(x, z)
      assert.ok(items.length >= 1 && items.length <= 3, `cell ${x},${z} has ${items.length} items`)
      for (const item of items) {
        assert.ok(furnitureTypes.includes(item.type))
        assert.ok(Math.abs(item.x - x * CELL) <= CELL / 2)
        assert.ok(Math.abs(item.z - z * CELL) <= CELL / 2)
        assert.ok(item.y <= 0 && item.y >= -0.31)
        assert.ok(Math.abs(item.tiltX) <= 0.17 && Math.abs(item.tiltZ) <= 0.17)
        const sin = Math.round(Math.sin(item.yaw))
        const cos = Math.round(Math.cos(item.yaw))
        assert.ok(Math.abs(item.yaw - Math.atan2(sin, cos)) < 1e-6)
      }
    }
  }
})

test('furniture corruption grows gradually away from the authored core', () => {
  assert.equal(generatedCorruption(0, 0), 0)
  assert.ok(generatedCorruption(-10, 0) > generatedCorruption(-3, 0))
  let nearAll = 0, nearGlitched = 0, farAll = 0, farGlitched = 0
  for (let x = -16; x <= 16; x++) {
    for (let z = -16; z <= 16; z++) {
      if (coreCell(x, z) || generatedCellKind(x, z) === 'tunnel') continue
      const severity = generatedCorruption(x, z)
      const items = generatedFurnitureLayout(x, z)
      const glitched = items.filter(item =>
        item.y < -0.001 || Math.abs(item.tiltX) > 0.001 || Math.abs(item.tiltZ) > 0.001,
      ).length
      if (severity <= 0.15) {
        nearAll += items.length
        nearGlitched += glitched
      } else if (severity >= 0.85) {
        farAll += items.length
        farGlitched += glitched
      }
    }
  }
  assert.ok(nearAll > 0 && farAll > 0)
  assert.ok(farGlitched / farAll > 0.8, `far glitch ratio ${farGlitched / farAll}`)
  assert.ok(
    farGlitched / farAll > nearGlitched / nearAll + 0.5,
    `near ${nearGlitched}/${nearAll}, far ${farGlitched}/${farAll}`,
  )
})

test('generated lamps mix working, dim and dead fixtures', () => {
  const states = new Set<string>()
  for (let x = -8; x <= 8; x++) {
    for (let z = -8; z <= 8; z++) {
      if (coreCell(x, z)) continue
      for (const [, , state] of generatedLampPattern(x, z).offsets) states.add(state)
    }
  }
  assert.deepEqual([...states].sort(), ['dead', 'dim', 'lit'])
})

test('Being navigation respects tunnel width and merged hall openings', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  let tunnel: [number, number] | undefined
  let hallEdge: [[number, number], [number, number]] | undefined
  for (let x = -8; x <= 8 && (!tunnel || !hallEdge); x++) {
    for (let z = -8; z <= 8 && (!tunnel || !hallEdge); z++) {
      if (coreCell(x, z)) continue
      if (!tunnel && generatedCellKind(x, z) === 'tunnel' && tunnelIsStraight(x, z)) {
        tunnel = [x, z]
      }
      if (!hallEdge && isFullyOpenEdge(x, z, x + 1, z)) {
        hallEdge = [[x, z], [x + 1, z]]
      }
    }
  }
  assert.ok(tunnel && hallEdge)
  const [tx, tz] = tunnel
  const cx = tx * CELL
  const cz = tz * CELL
  assert.equal(nav.isWalkable({ x: cx - 1.5, z: cz }, { x: cx + 1.5, z: cz }, false), true)
  const outside = tunnelWidth(tx, tz) / 2 + 0.1
  assert.equal(nav.isWalkable({ x: cx, z: cz }, { x: cx, z: cz + outside }, false), false)
  const [[ax, az], [bx, bz]] = hallEdge
  assert.equal(
    nav.isWalkable(
      { x: ax * CELL + 1.2, z: az * CELL + 2.3 },
      { x: bx * CELL - 1.2, z: bz * CELL + 2.3 },
      false,
    ),
    true,
  )
})
