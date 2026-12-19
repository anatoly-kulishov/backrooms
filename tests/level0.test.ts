import assert from 'node:assert/strict'
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { CELL, WALL, cells, level0Solids, noclip, noclipWall, shiftWalls } from '../src/level0/plan'
import { level0Layout, level0Wing } from '../src/level0/layout'
import { level0PropSolids } from '../src/level0/props'
import { Scene, Vector3 } from 'three'
import { CATCH_RADIUS, CHASE_SPEED, buildEntity } from '../src/level0/wing'
import { createLevel0Nav } from '../src/level0/nav'
import {
  CRAWL_HEIGHT,
  corridorAxis,
  corridorIsStraight,
  corridorLow,
  corridorWidth,
  furnitureTypes,
  generatedCellKind,
  generatedCellSolids,
  generatedCellStyle,
  generatedCorruption,
  generatedDarkCell,
  generatedFurniture,
  generatedFurnitureLayout,
  generatedInteriorObstacles,
  generatedLampPattern,
  generatedLandmark,
  generatedOfficeCell,
  generatedOutlet,
  generatedRegion,
  generatedRegions,
  generatedWetCell,
  isFullyOpenEdge,
  isLevel0EdgeOpen,
  level0EdgeOpening,
} from '../src/level0/procedural'
import { coreCell } from '../src/level0/plan'
import { ARCHETYPE_WEIGHTS, generateLevel0ModuleGraph } from '../src/level0/archetypes'
import { StandeeVoice, buildStandeeMesh, greetings, standeeInCell } from '../src/level0/standee'
import { Level0Ambience } from '../src/level0/ambience'
import { buildLevel0Interactables } from '../src/level0/interact'
import type { Mixer } from '../src/app/audio'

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
  assert.ok(route && route.length >= 1)
  let cursor = start
  for (const point of route) {
    assert.equal(nav.isWalkable(cursor, point, false), true)
    cursor = point
  }
  assert.ok(Math.hypot(cursor.x - wingTarget.x, cursor.z - wingTarget.z) < 0.05)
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

test('generated space mixes ordinary rooms, pillar halls, partitions and corridors', () => {
  const kinds = new Set<string>()
  const styles = new Set<string>()
  const axes = new Set<string>()
  let hallsMerged = 0
  let straightCorridors = 0
  for (let x = -10; x <= 10; x++) {
    for (let z = -10; z <= 10; z++) {
      if (coreCell(x, z)) continue
      const kind = generatedCellKind(x, z)
      kinds.add(kind)
      styles.add(generatedCellStyle(x, z))
      if (isFullyOpenEdge(x, z, x + 1, z)) {
        assert.equal(isLevel0EdgeOpen(x, z, x + 1, z), true)
        hallsMerged++
      }
      if (kind === 'corridor') {
        const axis = corridorAxis(x, z)!
        axes.add(axis)
        if (!corridorIsStraight(x, z)) continue
        straightCorridors++
        const width = corridorWidth(x, z)
        if (corridorLow(x, z)) assert.ok(width >= 1.15 && width <= 1.47)
        else assert.ok(width >= 1.7 && width <= 2.85)
        const offset = width / 2 + WALL / 2
        const sideWalls = generatedCellSolids(x, z).filter(
          solid =>
            solid[6] === 'wall' &&
            (axis === 'h'
              ? solid[3] === CELL && Math.abs(Math.abs(solid[2] - z * CELL) - offset) < 0.02
              : solid[5] === CELL && Math.abs(Math.abs(solid[0] - x * CELL) - offset) < 0.02),
        )
        assert.equal(sideWalls.length, 2)
      }
    }
  }
  assert.ok(kinds.has('room') && kinds.has('hall') && kinds.has('corridor'))
  assert.ok(styles.has('plain') && styles.has('pillars') && styles.has('partition'))
  assert.ok(axes.has('h') && axes.has('v') && axes.has('j'))
  assert.ok(hallsMerged > 0, 'expected at least one merged hall pair')
  assert.ok(straightCorridors > 0, 'expected at least one straight corridor')
})

test('generated doorways vary in width and sideways offset while keeping wall returns solid', () => {
  const widths = new Set<string>()
  let offsetDoors = 0
  for (let x = -10; x <= 10; x++) {
    for (let z = -10; z <= 10; z++) {
      if (coreCell(x, z)) continue
      const solids = generatedCellSolids(x, z)
      for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
        const nx = x + dx
        const nz = z + dz
        if (coreCell(nx, nz) || !isLevel0EdgeOpen(x, z, nx, nz) || isFullyOpenEdge(x, z, nx, nz)) continue
        const { width, offset } = level0EdgeOpening(x, z, nx, nz)
        widths.add(width.toFixed(1))
        assert.ok(width >= 1.1 && width <= CELL - 0.9)
        assert.ok(Math.abs(offset) < (CELL - width) / 2)
        if (Math.abs(offset) > 0.05) offsetDoors++
        const midX = ((x + nx) / 2) * CELL - (dx * WALL) / 2 + (dx ? 0 : offset)
        const midZ = ((z + nz) / 2) * CELL - (dz * WALL) / 2 + (dx ? offset : 0)
        const lintels = solids.filter(solid =>
          solid[6] === 'wall' &&
          solid[4] >= 0.56 - 1e-6 &&
          Math.abs(solid[0] - midX) < 0.02 &&
          Math.abs(solid[2] - midZ) < 0.02,
        )
        assert.equal(lintels.length, 1, `cell ${x},${z} edge ${dx},${dz} lintel`)
        const lintel = lintels[0]
        assert.ok(dx ? Math.abs(lintel[5] - width) < 1e-6 : Math.abs(lintel[3] - width) < 1e-6)
        if (corridorLow(x, z) !== corridorLow(nx, nz)) {
          assert.ok(Math.abs(lintel[1] - lintel[4] / 2 - CRAWL_HEIGHT) < 1e-6, 'crawl header bottom')
        }
      }
    }
  }
  assert.ok(widths.size >= 3, `only widths ${[...widths]}`)
  assert.ok(offsetDoors > 0, 'expected offset generated doors')
})

test('generated pillars and partition stubs leave the cell center route clear', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  const pillars = new Map<string, [number, number]>()
  const partitions = new Map<string, [number, number]>()
  for (let x = -8; x <= 8; x++) {
    for (let z = -8; z <= 8; z++) {
      if (coreCell(x, z)) continue
      const style = generatedCellStyle(x, z)
      if (style === 'pillars' && pillars.size < 3) pillars.set(`${x},${z}`, [x, z])
      if (style === 'partition' && partitions.size < 3) partitions.set(`${x},${z}`, [x, z])
    }
  }
  assert.ok(pillars.size && partitions.size)
  for (const [x, z] of pillars.values()) {
    const obstacles = generatedInteriorObstacles(x, z)
    assert.equal(obstacles.length, 4)
    const cx = x * CELL
    const cz = z * CELL
    assert.equal(nav.isWalkable({ x: cx, z: cz }, { x: cx + 1.2, z: cz + 1.2 }, false), false)
    const clamped = nav.clampPoint({ x: cx + 1.35, z: cz + 1.35 })
    assert.ok(Math.abs(clamped.x - cx) < 1e-6 && Math.abs(clamped.z - cz) < 1e-6)
  }
  for (const [x, z] of partitions.values()) {
    const obstacles = generatedInteriorObstacles(x, z)
    assert.equal(obstacles.length, 2)
    const cx = x * CELL
    const cz = z * CELL
    const wall = obstacles[0]
    const point = {
      x: cx + Math.sign(wall[0] - cx) * 1.8,
      z: cz + Math.sign(wall[2] - cz) * 1.8,
    }
    assert.equal(nav.isWalkable({ x: cx, z: cz }, point, false), false)
    const clamped = nav.clampPoint(point)
    assert.ok(Math.abs(clamped.x - cx) < 1e-6 && Math.abs(clamped.z - cz) < 1e-6)
  }
})

test('every generated room and hall gets random furniture while tunnels stay clear', () => {
  const finishes = new Set<string>()
  for (let x = -10; x <= 10; x++) {
    for (let z = -10; z <= 10; z++) {
      if (coreCell(x, z)) continue
      const kind = generatedCellKind(x, z)
      const furniture = generatedFurniture(x, z)
      if (kind === 'corridor') {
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
      if (coreCell(x, z) || generatedCellKind(x, z) === 'corridor') continue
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
      if (coreCell(x, z) || generatedCellKind(x, z) === 'corridor') continue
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

test('generated halls rotate wallpaper and carpet tint by district', () => {
  const seen = new Set<string>()
  for (let x = -24; x <= 24; x++) {
    for (let z = -24; z <= 24; z++) {
      if (coreCell(x, z)) continue
      seen.add(generatedRegion(x, z).id)
    }
  }
  assert.ok(seen.size >= 3, `only ${seen.size} region variants observed`)
  assert.equal(generatedRegion(0, 0), generatedRegions[0])
})

test('generated space mixes wet, unlit and office cells', () => {
  let wet = false
  let dark = false
  let office = false
  const officeTypes = new Set(['table', 'chair', 'crt', 'cabinet', 'boxes', 'carton'])
  for (let x = -18; x <= 18; x++) {
    for (let z = -18; z <= 18; z++) {
      if (coreCell(x, z)) continue
      if (generatedWetCell(x, z)) wet = true
      if (generatedDarkCell(x, z)) dark = true
      if (generatedOfficeCell(x, z)) {
        office = true
        for (const item of generatedFurnitureLayout(x, z)) {
          assert.ok(officeTypes.has(item.type), `unexpected office item ${item.type}`)
        }
      }
      if (generatedDarkCell(x, z) && generatedCellKind(x, z) !== 'corridor') {
        assert.equal(
          generatedLampPattern(x, z).offsets.some(([, , state]) => state === 'lit'),
          false,
          `lit fixture in dark cell ${x},${z}`,
        )
      }
    }
  }
  assert.ok(wet && dark && office, `wet=${wet} dark=${dark} office=${office}`)
})

test('generated landmarks include damp carpet, arrows and stay still warnings', () => {
  let stains = 0
  let arrows = 0
  let messages = 0
  for (let x = -20; x <= 20; x++) {
    for (let z = -20; z <= 20; z++) {
      const mark = generatedLandmark(x, z)
      if (!mark) continue
      if (mark.kind === 'stain') {
        stains++
        assert.ok(mark.y < 0.05, 'carpet stain should lie on the floor')
      } else {
        assert.ok(mark.y > 1, `${mark.kind} should hang on a wall`)
        if (mark.kind === 'arrow') arrows++
        else messages++
      }
    }
  }
  assert.ok(stains > 0 && arrows > 0 && messages > 0, `stains=${stains} arrows=${arrows} messages=${messages}`)
})

test('generated rooms scatter electrical outlets on closed walls', () => {
  let outlets = 0
  for (let x = -12; x <= 12; x++) {
    for (let z = -12; z <= 12; z++) {
      const outlet = generatedOutlet(x, z)
      if (!outlet) continue
      outlets++
      assert.ok(outlet.y > 0.2 && outlet.y < 0.5)
      assert.ok(Math.abs(outlet.x - x * CELL) <= CELL / 2)
      assert.ok(Math.abs(outlet.z - z * CELL) <= CELL / 2)
    }
  }
  assert.ok(outlets > 20, `only ${outlets} outlets observed`)
})

test('low crawl corridors exist without loft clutter in generated space', () => {
  let low: [number, number] | undefined
  for (let x = -10; x <= 10; x++) {
    for (let z = -10; z <= 10; z++) {
      if (coreCell(x, z)) continue
      if (!low && corridorLow(x, z)) low = [x, z]
      assert.equal(
        generatedInteriorObstacles(x, z).some(solid => solid[6] === 'metal'),
        false,
        `unexpected loft platform in ${x},${z}`,
      )
    }
  }
  assert.ok(low)
  const lowCeiling = generatedCellSolids(low[0], low[1]).find(solid => solid[6] === 'low-ceiling')
  assert.ok(lowCeiling)
  assert.ok(Math.abs(lowCeiling[1] - lowCeiling[4] / 2 - CRAWL_HEIGHT) < 1e-6)
})

test('Being navigation respects corridor width and merged hall openings', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  let corridor: [number, number] | undefined
  let hallEdge: [[number, number], [number, number]] | undefined
  for (let x = -8; x <= 8 && (!corridor || !hallEdge); x++) {
    for (let z = -8; z <= 8 && (!corridor || !hallEdge); z++) {
      if (coreCell(x, z)) continue
      if (
        !corridor &&
        generatedCellKind(x, z) === 'corridor' &&
        corridorIsStraight(x, z) &&
        corridorAxis(x, z) === 'h'
      ) {
        corridor = [x, z]
      }
      if (!hallEdge && isFullyOpenEdge(x, z, x + 1, z)) {
        hallEdge = [[x, z], [x + 1, z]]
      }
    }
  }
  assert.ok(corridor && hallEdge)
  const [tx, tz] = corridor
  const cx = tx * CELL
  const cz = tz * CELL
  assert.equal(nav.isWalkable({ x: cx - 1.5, z: cz }, { x: cx + 1.5, z: cz }, false), true)
  const outside = corridorWidth(tx, tz) / 2 + 0.1
  assert.equal(nav.isWalkable({ x: cx, z: cz }, { x: cx, z: cz + outside }, false), false)
  const [[ax, az], [bx, bz]] = hallEdge
  let hallOpen = false
  for (let dz = -2.2; dz <= 2.2; dz += 0.2) {
    if (
      nav.isWalkable(
        { x: ax * CELL + 1.2, z: az * CELL + dz },
        { x: bx * CELL - 1.2, z: bz * CELL + dz },
        false,
      )
    ) {
      hallOpen = true
      break
    }
  }
  assert.equal(hallOpen, true)
})

test('Being routes out of the sofa pocket toward the east doorway', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  const from = { x: 1.44, z: -3.71 }
  const door = { x: 2.7, z: -5.4 }
  const route = nav.waypoints(from, door, false)
  assert.ok(route && route.length > 0)
  assert.equal(nav.isWalkable(from, route[0], false), true)
  let cursor = from
  for (const point of route) {
    assert.equal(nav.isWalkable(cursor, point, false), true)
    cursor = point
  }
})

test('Being walks around the sofa and pillar instead of freezing in front of them', () => {
  const entity = buildEntity(new Scene(), level0Wing)
  // Pillar hall (0,-1): sofa blocks the straight line, the Being still faces the player.
  const player = { x: -2.2, z: -3.8 }
  entity.body.position.set(0.95, 0, -3.15)
  const eye = new Vector3(player.x, 1.65, player.z)
  // Look away so the stare freeze does not stop the chase.
  const look = new Vector3(1, 0, 0)
  const dt = 1 / 60
  let caught = false
  let chasing = false
  let dist = Infinity
  let moved = 0
  let prevX = entity.body.position.x
  let prevZ = entity.body.position.z
  for (let i = 0; i < 60 * 8; i++) {
    const result = entity.update(eye, look, dt, i * dt, { player: { ...player, speed: 0 } })
    dist = result.dist
    chasing = chasing || result.chasing
    moved += Math.hypot(entity.body.position.x - prevX, entity.body.position.z - prevZ)
    prevX = entity.body.position.x
    prevZ = entity.body.position.z
    if (result.caught) {
      caught = true
      break
    }
  }
  assert.equal(chasing, true, 'Being never started the chase')
  assert.ok(moved > 1.2, `Being moved only ${moved.toFixed(2)} m`)
  assert.ok(caught || dist < CATCH_RADIUS + 0.15, `Being stayed ${dist.toFixed(2)} m from the player`)
})

test('Being claws over furniture when the player is visible but blocked just out of reach', () => {
  const entity = buildEntity(new Scene(), level0Wing)
  const player = { x: -2.2, z: -3.8 }
  entity.body.position.set(0.95, 0, -3.15)
  const eye = new Vector3(player.x, 1.65, player.z)
  const look = new Vector3(1, 0, 0)
  let caught = false
  let caughtAt = 0
  for (let i = 0; i < 60 * 5; i++) {
    const result = entity.update(eye, look, 1 / 60, i / 60, { player: { ...player, speed: 0 } })
    if (result.caught) {
      caught = true
      caughtAt = i / 60
      break
    }
  }
  assert.equal(caught, true, 'Being froze behind the obstacle instead of reaching over it')
  assert.ok(caughtAt < 4, `Being took ${caughtAt.toFixed(2)} s to reach the player`)
})

test('Being follows noise out of the authored core into generated halls', () => {
  const entity = buildEntity(new Scene(), level0Wing)
  const player = { x: 6 * CELL, z: CELL }
  const eye = new Vector3(player.x, 1.65, player.z)
  const look = new Vector3(0, 0, -1)
  let leftCore = false
  let caught = false
  for (let i = 0; i < 60 * 8; i++) {
    const result = entity.update(eye, look, 1 / 60, i / 60, {
      player: { x: player.x, z: player.z, speed: 7, sprint: true },
    })
    const cell = [Math.round(entity.body.position.x / CELL), Math.round(entity.body.position.z / CELL)]
    if (!coreCell(cell[0], cell[1])) leftCore = true
    if (result.caught) {
      caught = true
      break
    }
  }
  assert.equal(leftCore, true, 'Being never left the core toward the noisy player')
  assert.ok(
    caught || Math.hypot(entity.body.position.x - player.x, entity.body.position.z - player.z) < 4,
    'Being did not close distance on the noise',
  )
})

test('Being hears walking through an open doorway but not through a sealed wall', () => {
  const from = { x: CELL, z: 0 }
  const player = { x: CELL, z: CELL }
  const eye = new Vector3(player.x, 1.65, player.z)
  const look = new Vector3(1, 0, 0)

  const closed = buildEntity(new Scene(), level0Wing)
  closed.body.position.set(from.x, 0, from.z)
  const closedResult = closed.update(eye, look, 1 / 60, 0, {
    player: { x: player.x, z: player.z, speed: 6, sealed: true },
  })
  assert.equal(closedResult.state, 'roam', 'Being heard a walk through a sealed wall')

  const open = buildEntity(new Scene(), level0Wing)
  open.body.position.set(from.x, 0, from.z)
  const openResult = open.update(eye, look, 1 / 60, 0, {
    player: { x: player.x, z: player.z, speed: 6 },
  })
  assert.equal(openResult.state, 'investigate', 'Being did not hear a walk through the doorway')
})

test('route length grows around walls while direct doorway distance stays short', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  const from = { x: CELL, z: 0 }
  const to = { x: CELL, z: CELL }
  const open = nav.routeLength(from, to, false)
  const sealed = nav.routeLength(from, to, true)
  assert.ok(open !== undefined && Math.abs(open - CELL) < 0.05, `open route ${open}`)
  assert.ok(sealed !== undefined && sealed > CELL * 1.5, `sealed route ${sealed}`)
})

test('Being patrol stays inside authored rooms and wing instead of leaving into unloaded space', () => {
  const entity = buildEntity(new Scene(), level0Wing)
  const allowed = new Set([...cells, ...level0Wing.cells].map(([x, z]) => `${x},${z}`))
  const eye = new Vector3(60, 1.65, 60)
  const look = new Vector3(0, 0, -1)
  const visited = new Set<string>()
  const dt = 1 / 60
  for (let i = 0; i < 60 * 120; i++) {
    entity.update(eye, look, dt, i * dt, { player: { x: 60, z: 60, speed: 0 } })
    const cell = `${Math.round(entity.body.position.x / CELL)},${Math.round(entity.body.position.z / CELL)}`
    assert.ok(allowed.has(cell), `Being left authored space at ${cell}`)
    visited.add(cell)
  }
  assert.ok(visited.size >= 2, 'Being never patrolled')
})

test('interactive radio and CRT target and toggle from the start room', () => {
  const interact = buildLevel0Interactables(new Scene())
  const radioEye = new Vector3(-0.6, 1.65, -0.5)
  const radioLook = new Vector3(-1.3, -1.03, -1.05).normalize()
  assert.equal(interact.target(radioEye, radioLook), 'radio')
  const radioOn = interact.use('radio')
  assert.equal(radioOn.on, true)
  assert.equal(radioOn.cue, 'tune')
  assert.equal(radioOn.message, 'radioOn')
  const radioOff = interact.use('radio')
  assert.equal(radioOff.on, false)
  assert.equal(radioOff.cue, 'click')

  const crtEye = new Vector3(0.55, 1.65, -0.5)
  const crtLook = new Vector3(1.3, -1.03, -1.05).normalize()
  assert.equal(interact.target(crtEye, crtLook), 'crt')
  const crtOn = interact.use('crt')
  assert.equal(crtOn.on, true)
  assert.equal(crtOn.cue, 'signal')
  assert.equal(crtOn.message, 'crtOn')
  interact.reset()
  assert.equal(interact.use('crt').on, true)
})

test('Being body rig leans and sways while chasing', () => {
  const entity = buildEntity(new Scene(), level0Wing)
  const rig = entity.body.children[0]
  const player = { x: -2.2, z: -3.8 }
  entity.body.position.set(0.95, 0, -3.15)
  const eye = new Vector3(player.x, 1.65, player.z)
  const look = new Vector3(1, 0, 0)
  let maxLean = 0
  let maxSway = 0
  for (let i = 0; i < 60; i++) {
    entity.update(eye, look, 1 / 60, i / 60, { player: { ...player, speed: 0 } })
    maxLean = Math.max(maxLean, Math.abs(rig.rotation.x))
    maxSway = Math.max(maxSway, Math.abs(rig.rotation.z))
  }
  assert.ok(maxLean > 0.04, `Being rig lean ${maxLean}`)
  assert.ok(maxSway > 0.01, `Being rig sway ${maxSway}`)
})

test('Being refuses to enter low crawl corridors even when the player is noisy inside', () => {
  let low: [number, number] | undefined
  let neighbor: [number, number] | undefined
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
  for (let x = -12; x <= 12 && !low; x++) {
    for (let z = -12; z <= 12 && !low; z++) {
      if (coreCell(x, z) || !corridorLow(x, z)) continue
      for (const [dx, dz] of dirs) {
        const nx = x + dx
        const nz = z + dz
        if (corridorLow(nx, nz) || !isLevel0EdgeOpen(x, z, nx, nz)) continue
        low = [x, z]
        neighbor = [nx, nz]
        break
      }
    }
  }
  assert.ok(low && neighbor)
  const entity = buildEntity(new Scene(), level0Wing)
  entity.body.position.set(neighbor[0] * CELL, 0, neighbor[1] * CELL)
  const player = { x: low[0] * CELL, z: low[1] * CELL }
  const eye = new Vector3(player.x, 1.65, player.z)
  const look = new Vector3(1, 0, 0)
  for (let i = 0; i < 60 * 8; i++) {
    entity.update(eye, look, 1 / 60, i / 60, {
      player: { x: player.x, z: player.z, speed: 7, sprint: true },
    })
    const cell = [Math.round(entity.body.position.x / CELL), Math.round(entity.body.position.z / CELL)]
    assert.equal(corridorLow(cell[0], cell[1]), false, `Being folded into low cell ${cell}`)
  }
})

test('cardboard greeter stands in a free corner near the core and rarely in generated rooms', () => {
  const fixed = standeeInCell(2, -1)
  assert.ok(fixed, 'expected the fixed greeter north of the core')
  assert.deepEqual(standeeInCell(2, -1), fixed)
  const cx = 2 * CELL
  const cz = -CELL
  assert.ok(Math.hypot(fixed.x - cx, fixed.z - cz) < CELL / 2)
  for (const solid of generatedCellSolids(2, -1)) {
    if (solid[1] + solid[4] / 2 <= 0.05 || solid[1] - solid[4] / 2 >= 1.9) continue
    const overlap: boolean =
      Math.abs(fixed.x - solid[0]) < solid[3] / 2 + 0.2 &&
      Math.abs(fixed.z - solid[2]) < solid[5] / 2 + 0.2
    assert.equal(overlap, false, 'greeter overlaps a solid')
  }
  let cells = 0
  let standees = 0
  for (let x = -12; x <= 12; x++) {
    for (let z = -12; z <= 12; z++) {
      if (coreCell(x, z)) continue
      cells++
      if (standeeInCell(x, z)) standees++
    }
  }
  assert.ok(standees >= 2 && standees < cells * 0.15, `unexpected standee count ${standees}/${cells}`)
  const mesh = buildStandeeMesh(fixed)
  assert.ok(mesh.children.length >= 10)
})

test('greeter speaks welcomes in many languages', () => {
  assert.ok(greetings.length >= 12)
  assert.equal(new Set(greetings.map(greeting => greeting.code)).size, greetings.length)
  for (const greeting of greetings) {
    assert.ok(greeting.text.length > 0)
    assert.ok(greeting.translation.en.length > 0)
    assert.ok(greeting.translation.ru.length > 0)
  }
  for (const prefix of ['en', 'es', 'fr', 'de', 'ru', 'ja', 'zh', 'ar']) {
    assert.ok(greetings.some(greeting => greeting.code.startsWith(prefix)), `missing ${prefix}`)
  }
})

test('greeter plays four languages on approach, then waits for a cooldown', () => {
  const voice = new StandeeVoice()
  const spot = standeeInCell(2, -1)!
  const near = { x: spot.x + 0.8, z: spot.z + 0.8 }
  const start = voice.update(near, [spot], 0, false)
  assert.equal(start.spot, spot)
  assert.equal(start.caption, '')
  const lines = new Set<string>()
  for (const time of [0.8, 3.2, 5.6, 8.0]) {
    const step = voice.update(near, [spot], time, false)
    assert.equal(step.spot, undefined)
    assert.ok(step.caption.length > 0)
    lines.add(step.caption)
  }
  assert.equal(lines.size, 4)
  assert.equal(voice.update(near, [spot], 10, false).spot, undefined)
  assert.equal(voice.update(near, [spot], 30, false).spot, spot)
  voice.reset()
  assert.equal(voice.update(near, [spot], 31, false).spot, spot)
})

test('distant sounds stay quiet before a gap and chime toward nearby landmarks', () => {
  const calls: Array<{ kind: string; volume: number; pan: number }> = []
  const mix = {
    distant(kind: string, volume: number, pan: number) {
      calls.push({ kind, volume, pan })
    },
  } as unknown as Mixer
  const ambience = new Level0Ambience(mix)
  const listener = { x: 0, y: 1.65, z: 0 }
  ambience.distant(listener, 0, 0, [], () => 0.2)
  assert.equal(calls.length, 0)
  ambience.distant(listener, 0, 10, [], () => 0.2)
  assert.equal(calls.length, 1)
  assert.ok(calls[0].volume > 0)
  ambience.distant(listener, 0, 10.5, [], () => 0.2)
  assert.equal(calls.length, 1)
  ambience.distant(listener, 0, 20, [{ x: 8, z: 0 }], () => 0.05)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].kind, 'chime')
  assert.ok(calls[1].pan > 0.5)
})
