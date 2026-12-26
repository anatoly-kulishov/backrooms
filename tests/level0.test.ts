import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { CELL, CEILING, WALL, WALL_H, cells, gateClear, level0Solids, level0Spawn, noclip, noclipWall, shiftGate, shiftWalls } from '../src/level0/world/plan'
import { LEVEL0_GRAFFITI } from '../src/level0/render/graffiti'
import { level0Layout, level0Wing } from '../src/level0/world/layout'
import { level0PropSolids } from '../src/level0/render/props'
import { poleRoomSolids } from '../src/level0/render/pole-room'
import { filmSetSolids } from '../src/level0/render/film-sets'
import { level0SetPieceSolids } from '../src/level0/render/set-pieces'
import { BoxGeometry, InstancedMesh, Scene, Vector3 } from 'three'
import { CATCH_RADIUS, CHASE_SPEED, buildEntity } from '../src/level0/world/wing'
import {
  FURNITURE_FULL_DISTANCE,
  FURNITURE_LOD_DISTANCE,
  FURNITURE_LOD_RATIO,
  createFurnitureLayer,
  type FurnitureAssets,
} from '../src/level0/render/furniture'
import { createLevel0Metrics } from '../src/level0/game/metrics'
import { createLevel0Nav } from '../src/level0/game/nav'
import { BEING_RADIUS } from '../src/level0/game/being'
import {
  CRAWL_HEIGHT,
  FORCED_EDGE_CACHE_LIMIT,
  FURNITURE_HALF,
  corridorAxis,
  corridorIsStraight,
  corridorLow,
  corridorProfile,
  corridorTunnel,
  corridorWidth,
  forcedEdgeCacheSize,
  furnitureTypes,
  generatedCeilingProfile,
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
  generatedRegion,
  generatedRegions,
  generatedStructureSolids,
  isFullyOpenEdge,
  isLevel0EdgeOpen,
  level0EdgeOpening,
} from '../src/level0/world/procedural'
import { coreCell } from '../src/level0/world/plan'
import { activeWorld, configureWorld } from '../src/level0/world/world'
import { ARCHETYPE_WEIGHTS, generateLevel0ModuleGraph } from '../src/level0/world/archetypes'
import { StandeeVoice, buildStandeeMesh, greetings, standeeInCell } from '../src/level0/render/standee'
import { Level0Ambience } from '../src/level0/game/ambience'
import { buildPresenceMesh, presenceInCell } from '../src/level0/game/presences'
import { presenceRoute } from '../src/level0/game/presence-ai'
import { buildLevel0Interactables } from '../src/level0/game/interact'
import type { Mixer } from '../src/app/audio/audio'
import voiceCues from '../src/app/audio/greeter.json'

test('Level 0 has eight hand-authored rooms', () => {
  assert.equal(cells.length, 8)
})

test('Level 0 solids include floors, walls and ceilings', () => {
  const solids = level0Solids()
  assert.equal(solids.filter(s => s[6] === 'floor').length, 8)
  assert.equal(solids.filter(s => s[6] === 'ceiling').length, 8)
  assert.ok(solids.filter(s => s[6] === 'wall').length >= 16)
})

test('layout includes shift walls, props and procedural wing without ducts', () => {
  assert.equal(shiftWalls.length, 1)
  assert.equal(shiftWalls[0][6], 'shift')
  assert.ok(level0Wing.cells.length >= 4)
  assert.ok(level0PropSolids().length >= 3)
  assert.equal(level0Solids().some(solid => solid[6] === 'vent'), false)
  assert.equal(
    level0Layout.length,
    level0Solids().length + shiftWalls.length + level0Wing.solids.length +
      level0PropSolids().length + poleRoomSolids().length + filmSetSolids().length + level0SetPieceSolids().length,
  )
})

test('film pole room keeps the straight path from the entry to STOP open', () => {
  const poles = poleRoomSolids()
  assert.equal(poles.length, 4)
  for (const pole of poles) {
    assert.equal(pole[6], 'prop')
    assert.ok(Math.abs(pole[0]) > 1.2 && Math.abs(pole[0]) < CELL / 2 - 0.3)
    assert.ok(pole[2] > CELL / 2 && pole[2] < CELL * 1.5)
  }
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  assert.equal(nav.hasSight({ x: 0, z: 3.2 }, { x: 0, z: 7.6 }, false), true)
  assert.equal(nav.isWalkable({ x: 0, z: 3.2 }, { x: 0, z: 7.6 }, false), true)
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
  const start = { x: level0Spawn.x, z: level0Spawn.z }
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
  assert.equal(nav.hasSight({ x: CELL, z: 0 }, { x: 2 * CELL, z: 0 }, false), true)
  assert.equal(nav.hasSight({ x: CELL, z: 0 }, { x: 2 * CELL, z: 2 * CELL }, false), false)
  assert.equal(nav.hasSight({ x: 1.75, z: 1.6 }, { x: 1.75, z: 3.8 }, false), false)
  assert.equal(
    nav.hasSight({ x: -1.6, z: 1.6 }, { x: CELL - 1.5, z: 1.6 }, false),
    true,
    'the double-width entry hall stays open between (0,0) and (1,0)',
  )
  assert.equal(nav.isWalkable({ x: CELL, z: 0 }, { x: 2 * CELL, z: 2 * CELL }, false), false)
  assert.equal(nav.isWalkable({ x: CELL, z: 0 }, { x: 2 * CELL, z: 0 }, false), true)
  const restrictedPatrol = createLevel0Nav(level0Wing.cells, level0Wing.links, {
    allowCell: (x, z) => x === 1 && z === 0,
  })
  assert.equal(
    restrictedPatrol.hasSight({ x: CELL, z: 0 }, { x: 2 * CELL, z: 0 }, false),
    true,
    'patrol bounds must not block sight through an open doorway',
  )
  const lowBlocked = createLevel0Nav(level0Wing.cells, level0Wing.links, {
    sightCell: (x, z) => !(x === 1 && z === 0),
  })
  assert.equal(lowBlocked.hasSight({ x: CELL, z: 0 }, { x: 2 * CELL, z: 0 }, false), false)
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
        else if (corridorTunnel(x, z)) assert.ok(width >= 1.42 && width <= 1.7)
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

test('generated space adds long corridor runs, narrow tunnels and frame rooms without dead-end stairs', () => {
  const styles = new Set<string>()
  const profiles = new Set<string>()
  let longestRun = 0
  let frames: [number, number] | undefined
  for (let x = -30; x <= 30; x++) {
    for (let z = -30; z <= 30; z++) {
      if (coreCell(x, z)) continue
      const style = generatedCellStyle(x, z)
      styles.add(style)
      if (style === 'frames' && !frames) frames = [x, z]
      if (generatedCellKind(x, z) !== 'corridor') continue
      profiles.add(corridorProfile(x, z)!)
      const axis = corridorAxis(x, z)
      if (!axis || axis === 'j' || !corridorIsStraight(x, z)) continue
      for (const sign of [1, -1]) {
        let run = 1
        let cx = x
        let cz = z
        while (true) {
          const nx = cx + (axis === 'h' ? sign : 0)
          const nz = cz + (axis === 'v' ? sign : 0)
          if (coreCell(nx, nz)) break
          if (generatedCellKind(nx, nz) !== 'corridor' || corridorAxis(nx, nz) !== axis) break
          if (!corridorIsStraight(nx, nz) || !isLevel0EdgeOpen(cx, cz, nx, nz)) break
          run++
          cx = nx
          cz = nz
        }
        longestRun = Math.max(longestRun, run)
      }
    }
  }
  assert.ok(longestRun >= 5, `longest straight corridor run ${longestRun}`)
  assert.ok(profiles.has('hallway') && profiles.has('tunnel'))
  assert.ok(styles.has('frames'))
  assert.equal(styles.has('steps'), false)
  assert.ok(frames)

  const frameObstacles = generatedInteriorObstacles(frames[0], frames[1])
  assert.equal(frameObstacles.length, 4)
  assert.ok(frameObstacles.every(solid => solid[6] === 'wall'))
  const frameLintels = generatedStructureSolids(frames[0], frames[1])
  assert.equal(frameLintels.length, 4)
  assert.ok(frameLintels.every(solid => solid[6] === 'ceiling'))
})

test('generated districts include long room runs, hall blocks and varied ceilings', () => {
  let longRoomRun = 0
  let hallBlock = 0
  let beams = 0
  let soffits = 0
  let gappedWalls = 0
  for (let x = -20; x <= 20; x++) {
    for (let z = -20; z <= 20; z++) {
      if (coreCell(x, z)) continue
      const kind = generatedCellKind(x, z)
      if (kind === 'room' && generatedCellKind(x + 1, z) === 'room' && generatedCellKind(x + 2, z) === 'room') {
        longRoomRun++
      }
      if (kind === 'hall' && generatedCellKind(x + 1, z) === 'hall' && generatedCellKind(x, z + 1) === 'hall') {
        hallBlock++
      }
      const profile = generatedCeilingProfile(x, z)
      if (profile === 'beam') beams++
      if (profile === 'soffit') soffits++
      for (const solid of generatedCellSolids(x, z)) {
        if (solid[6] === 'wall' && solid[4] < WALL_H && solid[4] > 2.4) gappedWalls++
      }
    }
  }
  assert.ok(longRoomRun > 10, `room runs ${longRoomRun}`)
  assert.ok(hallBlock > 5, `hall blocks ${hallBlock}`)
  assert.ok(beams > 0 && soffits > 0, `ceilings ${beams}/${soffits}`)
  assert.ok(gappedWalls > 0, 'expected walls that stop just short of the ceiling')
})

test('generated district zones form connected room rows and open hall blocks', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  let roomZone: [number, number] | undefined
  let hallZone: [number, number] | undefined
  outer: for (let dz = -10; dz <= 10; dz++) {
    for (let dx = -10; dx <= 10; dx++) {
      const bx = dx * 5
      const bz = dz * 5
      if (bx <= 8 && bx + 4 >= -4 && bz <= 6 && bz + 4 >= -4) continue
      let allRoom = true
      let allHall = true
      for (let ox = 0; ox < 5; ox++) {
        for (let oz = 0; oz < 5; oz++) {
          const kind = generatedCellKind(bx + ox, bz + oz)
          if (kind !== 'room') allRoom = false
          if (kind !== 'hall') allHall = false
        }
      }
      if (allRoom && !roomZone) roomZone = [dx, dz]
      if (allHall && !hallZone) hallZone = [dx, dz]
      if (roomZone && hallZone) break outer
    }
  }
  assert.ok(roomZone && hallZone, 'expected dedicated 5x5 room and hall zones')
  const [rdx, rdz] = roomZone
  const roomX = rdx * 5
  const roomZ = rdz * 5
  for (let z = roomZ; z < roomZ + 5; z++) {
    for (let x = roomX; x < roomX + 4; x++) {
      assert.equal(generatedCellKind(x, z), 'room')
      assert.equal(generatedCellKind(x + 1, z), 'room', 'room row must stay continuous')
    }
  }
  const [hdx, hdz] = hallZone
  const hallX = hdx * 5
  const hallZ = hdz * 5
  for (let z = hallZ; z < hallZ + 5; z++) {
    for (let x = hallX; x < hallX + 5; x++) {
      assert.equal(generatedCellKind(x, z), 'hall')
      for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
        if (x + dx > hallX + 4 || z + dz > hallZ + 4) continue
        assert.equal(isFullyOpenEdge(x, z, x + dx, z + dz), true)
        assert.equal(isLevel0EdgeOpen(x, z, x + dx, z + dz), true)
        assert.equal(nav.linked([x, z], [x + dx, z + dz], false), true)
      }
    }
  }
  const sample = [
    generatedCellKind(hallX, hallZ),
    generatedCellKind(roomX, roomZ),
    generatedCeilingProfile(hallX, hallZ),
  ]
  assert.deepEqual(
    [generatedCellKind(hallX, hallZ), generatedCellKind(roomX, roomZ), generatedCeilingProfile(hallX, hallZ)],
    sample,
    'district structure stays deterministic across reads',
  )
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

test('generated rooms stay sparse while tunnels stay clear', () => {
  const finishes = new Set<string>()
  let cells = 0
  let items = 0
  let empty = 0
  for (let x = -10; x <= 10; x++) {
    for (let z = -10; z <= 10; z++) {
      if (coreCell(x, z)) continue
      const kind = generatedCellKind(x, z)
      const layout = generatedFurnitureLayout(x, z)
      const furniture = generatedFurniture(x, z)
      if (kind === 'corridor') {
        assert.equal(furniture.length, 0)
        continue
      }
      cells++
      items += layout.length
      if (!layout.length) empty++
      for (const solid of furniture) {
        assert.ok(solid[6].startsWith('furn-'))
        assert.ok(solid[3] > 0 && solid[4] > 0 && solid[5] > 0)
        finishes.add(solid[6])
      }
    }
  }
  assert.ok(finishes.size >= 5, `only ${finishes.size} furniture finishes observed`)
  assert.ok(items / cells < 0.8, `average furniture density ${(items / cells).toFixed(2)} is too high`)
  assert.ok(empty / cells > 0.45, `only ${empty}/${cells} rooms are empty`)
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
      assert.ok(items.length <= 3, `cell ${x},${z} has ${items.length} items`)
      for (const item of items) {
        assert.ok(furnitureTypes.includes(item.type))
        assert.ok(Math.abs(item.x - x * CELL) <= CELL / 2)
        assert.ok(Math.abs(item.z - z * CELL) <= CELL / 2)
        assert.ok(item.y <= 0 ? item.y >= -1.38 : item.y >= CEILING && item.y <= CEILING + 1.38)
        assert.ok(Math.abs(Math.sin(item.tiltX)) <= 0.17 && Math.abs(item.tiltZ) <= 0.17)
        const sin = Math.round(Math.sin(item.yaw))
        const cos = Math.round(Math.cos(item.yaw))
        assert.ok(Math.abs(item.yaw - Math.atan2(sin, cos)) < 1e-6)
      }
    }
  }
})

test('corrupted furniture stays inside its cell and never crosses into a neighbour', () => {
  const previous = activeWorld()
  try {
    for (const seed of [42, 1, 7, 281]) {
      configureWorld('level0', seed)
      for (let x = -16; x <= 16; x++) {
        for (let z = -16; z <= 16; z++) {
          if (coreCell(x, z)) continue
          for (const item of generatedFurnitureLayout(x, z)) {
            const [halfX, halfZ] = FURNITURE_HALF[item.type]
            const swap = Math.abs(Math.sin(item.yaw)) > 0.5
            const hx = swap ? halfZ : halfX
            const hz = swap ? halfX : halfZ
            assert.ok(
              Math.abs(item.x - x * CELL) + hx <= CELL / 2,
              `${seed}: ${item.type} at ${x},${z} crosses the x cell boundary`,
            )
            assert.ok(
              Math.abs(item.z - z * CELL) + hz <= CELL / 2,
              `${seed}: ${item.type} at ${x},${z} crosses the z cell boundary`,
            )
          }
        }
      }
    }
  } finally {
    configureWorld(previous.levelId, previous.seed, previous.version)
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
      if (severity === 0) {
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

test('generated chairs sink with the room and buried colliders disappear', () => {
  let chairs = 0
  for (let x = -16; x <= 16; x++) {
    for (let z = -16; z <= 16; z++) {
      for (const item of generatedFurnitureLayout(x, z)) {
        if (item.type === 'chair' && generatedCorruption(x, z) === 1) {
          assert.ok(item.y < -1.2 || item.y > CEILING + 1.2)
          chairs++
        }
      }
      for (const [, y, , , h] of generatedFurniture(x, z)) {
        assert.ok(y + h / 2 > 0 && y - h / 2 < CEILING)
      }
    }
  }
  assert.ok(chairs > 0)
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

test('generated space mixes unlit and office cells', () => {
  let dark = false
  let office = false
  const officeTypes = new Set(['table', 'chair', 'crt', 'cabinet', 'boxes', 'carton'])
  for (let x = -18; x <= 18; x++) {
    for (let z = -18; z <= 18; z++) {
      if (coreCell(x, z)) continue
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
  assert.ok(dark && office, `dark=${dark} office=${office}`)
})

test('authored graffiti sits on one flat wall face and never crosses corners', () => {
  const walls = level0Layout.filter(solid => solid[6] === 'wall')
  for (const mark of LEVEL0_GRAFFITI) {
    const nx = mark.axis === 'x' ? (mark.flip ? -1 : 1) : 0
    const nz = mark.axis === 'z' ? (mark.flip ? -1 : 1) : 0
    const minX = mark.x - (mark.axis === 'x' ? 0 : mark.w / 2)
    const maxX = mark.x + (mark.axis === 'x' ? 0 : mark.w / 2)
    const minZ = mark.z - (mark.axis === 'z' ? 0 : mark.w / 2)
    const maxZ = mark.z + (mark.axis === 'z' ? 0 : mark.w / 2)
    const minY = mark.y - mark.h / 2
    const maxY = mark.y + mark.h / 2
    const supportX = mark.x - nx * 0.01
    const supportZ = mark.z - nz * 0.01
    const backing = walls.some(([x, , z, w, h, d]) => {
      const inside = mark.axis === 'x'
        ? (Math.abs((nx > 0 ? x + w / 2 : x - w / 2) - supportX) < 1e-5 &&
          minZ >= z - d / 2 - 1e-5 && maxZ <= z + d / 2 + 1e-5)
        : (Math.abs((nz > 0 ? z + d / 2 : z - d / 2) - supportZ) < 1e-5 &&
          minX >= x - w / 2 - 1e-5 && maxX <= x + w / 2 + 1e-5)
      return inside && minY >= 0 && maxY <= h
    })
    assert.ok(backing, `graffiti at ${mark.x},${mark.z} needs a single backing wall face`)
    const box = mark.axis === 'x'
      ? [Math.min(supportX, supportX + nx * 0.04), Math.max(supportX, supportX + nx * 0.04), minY, maxY, minZ, maxZ]
      : [minX, maxX, minY, maxY, Math.min(supportZ, supportZ + nz * 0.04), Math.max(supportZ, supportZ + nz * 0.04)]
    for (const [x, y, z, w, h, d] of walls) {
      const overlap =
        Math.min(box[1], x + w / 2) - Math.max(box[0], x - w / 2) > 1e-5 &&
        Math.min(box[3], y + h / 2) - Math.max(box[2], y - h / 2) > 1e-5 &&
        Math.min(box[5], z + d / 2) - Math.max(box[4], z - d / 2) > 1e-5
      assert.equal(overlap, false, `graffiti at ${mark.x},${mark.z} is buried in a wall`)
    }
  }
})

test('generated landmarks include arrows, stay still warnings and survivor tallies', () => {
  let arrows = 0
  let messages = 0
  let tallies = 0
  for (let x = -20; x <= 20; x++) {
    for (let z = -20; z <= 20; z++) {
      const mark = generatedLandmark(x, z)
      if (!mark) continue
      assert.ok(mark.y > 1, `${mark.kind} should hang on a wall`)
      const lx = mark.x - x * CELL
      const lz = mark.z - z * CELL
      const half = CELL / 2
      if (Math.abs(lx) > Math.abs(lz)) {
        const expected = lx > 0 ? half - WALL - 0.014 : half - 0.014
        assert.ok(Math.abs(Math.abs(lx) - expected) < 1e-6, `${mark.kind} at ${x},${z} floats off x wall`)
      } else {
        const expected = lz > 0 ? half - WALL - 0.014 : half - 0.014
        assert.ok(Math.abs(Math.abs(lz) - expected) < 1e-6, `${mark.kind} at ${x},${z} floats off z wall`)
      }
      if (mark.kind === 'arrow') arrows++
      else if (mark.kind === 'tally') tallies++
      else messages++
    }
  }
  assert.ok(arrows > 0 && messages > 0 && tallies > 0, `arrows=${arrows} messages=${messages} tallies=${tallies}`)
})


test('low crawl corridors stay unlit without ceiling fixtures', () => {
  let low = 0
  for (let x = -12; x <= 12; x++) {
    for (let z = -12; z <= 12; z++) {
      if (coreCell(x, z) || !corridorLow(x, z)) continue
      low++
      assert.deepEqual(generatedLampPattern(x, z).offsets, [], `low passage ${x},${z} has a lamp`)
    }
  }
  assert.ok(low > 0)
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

test('distant movement noise skips hearing route searches', () => {
  const entity = buildEntity(new Scene(), level0Wing)
  const eye = new Vector3(75 * CELL, 1.65, 0)
  const look = new Vector3(0, 0, -1)
  const start = performance.now()
  for (let i = 0; i < 20; i++) {
    const result = entity.update(eye, look, 1 / 60, i / 60, {
      player: { x: 75 * CELL, z: 0, vx: 4.5, vz: 0, speed: 4.5, sprinting: true },
    })
    assert.equal(result.state, 'roam')
  }
  const elapsed = performance.now() - start
  assert.ok(elapsed < 50, `20 distant Being updates took ${elapsed.toFixed(1)} ms`)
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

test('Being has a walkable route past the parlor armchair from the north doorway', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links, {
    radius: BEING_RADIUS,
    furnitureMargin: BEING_RADIUS * 0.6,
    obstacleMargin: BEING_RADIUS * 0.7,
  })
  const north = { x: CELL, z: 7.92 }
  const south = { x: 5.2, z: 4 }
  assert.equal(nav.pointFree(north.x, north.z, false), true)
  assert.equal(nav.pointFree(south.x, south.z, false), true)
  const route = nav.waypoints(north, south, false)
  assert.ok(route && route.length > 0, 'no route around the armchair')
  let cursor = north
  for (const point of route) {
    assert.equal(nav.isWalkable(cursor, point, false), true, `blocked from ${cursor.x},${cursor.z} to ${point.x},${point.z}`)
    cursor = point
  }
})

test('Being leaves the north doorway and reaches a player behind the parlor armchair', () => {
  const being = buildEntity(new Scene(), level0Wing)
  being.body.position.set(CELL, 0, 7.8)
  const player = { x: 5.2, z: 4 }
  const eye = new Vector3(player.x, 1.65, player.z)
  const look = new Vector3(-1, 0, 0)
  let caught = false
  let moved = 0
  let prevX = being.body.position.x
  let prevZ = being.body.position.z
  for (let i = 0; i < 60 * 12; i++) {
    const result = being.update(eye, look, 1 / 60, i / 60, {
      player: { ...player, speed: i < 30 ? 4.5 : 0, sprinting: i < 30 },
    })
    moved += Math.hypot(being.body.position.x - prevX, being.body.position.z - prevZ)
    prevX = being.body.position.x
    prevZ = being.body.position.z
    if (result.caught) {
      caught = true
      break
    }
  }
  assert.ok(moved > 2, `Being moved only ${moved.toFixed(2)} m`)
  assert.equal(caught, true, 'Being stayed stuck behind the armchair')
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
  const radioEye = new Vector3(-0.6, 1.65, -0.9)
  const radioLook = new Vector3(-1.3, -1.03, -1.05).normalize()
  assert.equal(interact.target(radioEye, radioLook), 'radio')
  const radioOn = interact.use('radio')
  assert.equal(radioOn.on, true)
  assert.equal(radioOn.cue, 'tune')
  assert.equal(radioOn.message, 'radioOn')
  const radioOff = interact.use('radio')
  assert.equal(radioOff.on, false)
  assert.equal(radioOff.cue, 'click')

  const crtEye = new Vector3(0.55, 1.65, -0.9)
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
  const spots = []
  for (let x = -12; x <= 12; x++) {
    for (let z = -12; z <= 12; z++) {
      if (coreCell(x, z)) continue
      cells++
      const spot = standeeInCell(x, z)
      if (spot) spots.push(spot)
    }
  }
  assert.ok(spots.length >= 2 && spots.length < cells * 0.15, `unexpected standee count ${spots.length}/${cells}`)
  for (let i = 0; i < spots.length; i++) {
    for (let j = i + 1; j < spots.length; j++) {
      const distance = Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z)
      assert.ok(distance > CELL * 3, `standees stand too close: ${distance.toFixed(1)} m`)
    }
  }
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
  for (const greeting of greetings) {
    const cue = (voiceCues as Record<string, number[]>)[greeting.code]
    assert.ok(cue, `missing recorded voice for ${greeting.code}`)
    assert.ok(cue[1] >= 1 && cue[1] <= 4, `unexpected clip length for ${greeting.code}`)
  }
})

test('greeter plays four languages on approach, then repeats while the player stays near', () => {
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
  assert.equal(voice.update(near, [spot], 15, false).spot, undefined)
  const repeat = voice.update(near, [spot], 16.5, false)
  assert.equal(repeat.spot, spot)
  assert.equal(repeat.caption, '')
  const nextLine = voice.update(near, [spot], 17.4, false)
  assert.ok(nextLine.caption.length > 0)
  voice.silence()
  assert.equal(voice.update(near, [spot], 18, false).spot, spot, 're-approach starts immediately without a global cooldown')
  voice.reset()
  assert.equal(voice.update(near, [spot], 19, false).spot, spot)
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

test('gate waits until doorway is clear', () => {
  const playerRadius = 0.32
  const beingRadius = 0.62
  assert.equal(gateClear([{ x: shiftGate.x, z: shiftGate.z, radius: playerRadius }]), false)
  assert.equal(gateClear([{ x: shiftGate.x, z: shiftGate.z, radius: beingRadius }]), false)
  assert.equal(gateClear([{ x: shiftGate.x + 1.2, z: shiftGate.z, radius: playerRadius }]), true)
  assert.equal(gateClear([{ x: shiftGate.x, z: shiftGate.z + 0.6, radius: playerRadius }]), true)
  assert.equal(
    gateClear([
      { x: shiftGate.x, z: shiftGate.z, radius: playerRadius },
      { x: shiftGate.x + 2, z: shiftGate.z + 2, radius: beingRadius },
    ]),
    false,
  )
  assert.equal(
    gateClear([
      { x: shiftGate.x + 1.4, z: shiftGate.z, radius: playerRadius },
      { x: shiftGate.x - 1.4, z: shiftGate.z, radius: beingRadius },
    ]),
    true,
  )
})

test('crouch sprint does not increase hearing radius', () => {
  const eye = new Vector3(8.2, 1.65, 0)
  const look = new Vector3(1, 0, 0)
  const listen = (player: { speed: number; sprint?: boolean; sprinting?: boolean }) => {
    const entity = buildEntity(new Scene(), level0Wing)
    entity.body.position.set(0, 0, 0)
    return entity.update(eye, look, 1 / 60, 0, { player: { x: 8.2, z: 0, ...player } }).state
  }
  assert.equal(listen({ speed: 2.8, sprint: true }), 'roam')
  assert.equal(listen({ speed: 2.8, sprinting: false }), 'roam')
  assert.equal(listen({ speed: 7.5, sprinting: true }), 'investigate')
})

test('closed wall blocks capture even within catch radius', () => {
  const entity = buildEntity(new Scene(), level0Wing)
  const eye = new Vector3(0, 1.65, -2.95)
  const look = new Vector3(1, 0, 0)
  // Enter chase inside the start room first.
  entity.body.position.set(0, 0, 0)
  let started = entity.update(eye, look, 1 / 60, 0, {
    player: { x: 1.2, z: 0, speed: 0 },
  })
  for (let i = 1; i < 4; i++) {
    started = entity.update(eye, look, 1 / 60, 0, {
      player: { x: 1.2, z: 0, speed: 0 },
    })
  }
  assert.equal(started.state, 'chase')
  // Now place the pair on opposite sides of the closed south wall, 0.85 m apart.
  entity.body.position.set(0, 0, -2.1)
  let caught = false
  for (let i = 0; i < 40; i++) {
    const result = entity.update(eye, look, 1 / 60, (i + 1) / 60, {
      player: { x: 0, z: -2.95, speed: 0 },
    })
    if (result.caught) caught = true
  }
  assert.equal(caught, false, 'Being captured the player through a closed wall')
})

test('crawl entrance follows explicit capture rule', () => {
  let low: [number, number] | undefined
  let neighbor: [number, number] | undefined
  for (let x = -12; x <= 12 && !low; x++) {
    for (let z = -12; z <= 12 && !low; z++) {
      if (coreCell(x, z) || !corridorLow(x, z) || corridorAxis(x, z) !== 'h') continue
      for (const dx of [1, -1]) {
        const nx = x + dx
        if (corridorLow(nx, z) || coreCell(nx, z)) continue
        if (!isLevel0EdgeOpen(x, z, nx, z)) continue
        low = [x, z]
        neighbor = [nx, z]
        break
      }
    }
  }
  assert.ok(low && neighbor)
  const [lx, lz] = low
  const [nx, nz] = neighbor
  const direction = Math.sign(nx - lx)
  const boundary = ((lx + nx) / 2) * CELL
  const z = lz * CELL
  const entity = buildEntity(new Scene(), level0Wing)
  entity.body.position.set(nx * CELL, 0, nz * CELL)
  const visibleEye = new Vector3(boundary + direction * 1.3, 1.65, z)
  const look = new Vector3(0, 0, 1)
  let started = entity.update(visibleEye, look, 1 / 60, 0, {
    player: { x: boundary + direction * 1.3, z, speed: 0 },
  })
  for (let i = 1; i < 4; i++) {
    started = entity.update(visibleEye, look, 1 / 60, 0, {
      player: { x: boundary + direction * 1.3, z, speed: 0 },
    })
  }
  assert.equal(started.state, 'chase')
  // Player centre is 5 cm inside the low crawl passage; the Being stays outside.
  entity.body.position.set(boundary + direction * 0.85, 0, z)
  const player = { x: boundary - direction * 0.05, z }
  const eye = new Vector3(player.x, 1.65, z)
  let caught = false
  for (let i = 0; i < 40; i++) {
    const result = entity.update(eye, look, 1 / 60, (i + 1) / 60, {
      player: { ...player, speed: 0 },
    })
    if (result.caught) caught = true
    const cell = [Math.round(entity.body.position.x / CELL), Math.round(entity.body.position.z / CELL)]
    assert.equal(corridorLow(cell[0], cell[1]), false, 'Being entered the crawl passage')
  }
  assert.equal(caught, false, 'Being captured the player inside the crawl passage')
})

test('Being movement stays consistent across frame rates', () => {
  const player = { x: -2.2, z: -3.2 }
  const results: Array<{ x: number; z: number; moved: number }> = []
  for (const fps of [30, 60, 120]) {
    const entity = buildEntity(new Scene(), level0Wing)
    entity.body.position.set(0.5, 0, -4)
    const eye = new Vector3(player.x, 1.65, player.z)
    const look = new Vector3(0, 0, 1)
    const step = 1 / fps
    let moved = 0
    let prevX = entity.body.position.x
    let prevZ = entity.body.position.z
    for (let i = 0; i < Math.round(fps * 1.2); i++) {
      entity.update(eye, look, step, i * step, { player: { ...player, speed: 0 } })
      moved += Math.hypot(entity.body.position.x - prevX, entity.body.position.z - prevZ)
      prevX = entity.body.position.x
      prevZ = entity.body.position.z
    }
    results.push({ x: prevX, z: prevZ, moved })
  }
  const [at30, at60, at120] = results
  for (const other of [at60, at120]) {
    const delta = Math.hypot(at30.x - other.x, at30.z - other.z)
    assert.ok(delta < 0.25, `frame-rate position drift ${delta.toFixed(3)} m`)
    assert.ok(Math.abs(at30.moved - other.moved) < 0.35, `frame-rate distance drift ${at30.moved} vs ${other.moved}`)
  }
})

test('forced edge cache stays bounded during long exploration', () => {
  for (let x = 1000; x < 1000 + FORCED_EDGE_CACHE_LIMIT + 512; x++) {
    isLevel0EdgeOpen(x, 1000, x + 1, 1000)
  }
  assert.ok(forcedEdgeCacheSize() > 0)
  assert.ok(
    forcedEdgeCacheSize() <= FORCED_EDGE_CACHE_LIMIT,
    `edge cache grew to ${forcedEdgeCacheSize()}`,
  )
})

test('furniture layer updates chunks incrementally and switches LOD by distance', () => {
  const assets = {} as FurnitureAssets
  for (const type of furnitureTypes) {
    assets[type] = {
      full: new BoxGeometry(1, 1, 1),
      lod: new BoxGeometry(1, 1, 1),
      fullTriangles: 12,
      lodTriangles: 4,
    }
  }
  const scene = new Scene()
  const layer = createFurnitureLayer(scene, assets)
  layer.setView(0, 0)
  const item = (x: number, z: number) => ({
    type: 'chair' as const,
    x,
    y: 0,
    z,
    yaw: 0,
    tiltX: 0,
    tiltZ: 0,
  })
  layer.setChunk('near', [item(2, 0)])
  assert.deepEqual(layer.counts(), { total: 1, full: 1, lod: 0 })
  layer.setChunk('far', [item(FURNITURE_LOD_DISTANCE + 5, 0)])
  assert.deepEqual(layer.counts(), { total: 2, full: 1, lod: 1 })
  const meshes = scene.children.filter((obj): obj is InstancedMesh => obj instanceof InstancedMesh)
  assert.equal(meshes.length, furnitureTypes.length * 2)
  assert.ok(meshes.some(mesh => mesh.castShadow && mesh.count > 0))
  assert.ok(meshes.some(mesh => !mesh.castShadow && mesh.count > 0))
  assert.ok(meshes.every(mesh => mesh.frustumCulled))
  assert.ok(meshes.every(mesh => mesh.geometry.getAttribute('aPbr')), 'furniture keeps per-vertex roughness/metalness')
  assert.ok(meshes.every(mesh => mesh.geometry.getAttribute('aSurface')), 'furniture carries material-family detail ids')
  const forcedScene = new Scene()
  const forced = createFurnitureLayer(forcedScene, assets, true)
  forced.setView(0, 0)
  forced.setChunk('near', [item(2, 0)])
  assert.deepEqual(forced.counts(), { total: 1, full: 0, lod: 1 })
  const lodMesh = forcedScene.children.find(
    (obj): obj is InstancedMesh => obj instanceof InstancedMesh && obj.count > 0,
  )!
  const oldGeometry = lodMesh.geometry
  forced.setLod('chair', new BoxGeometry(2, 2, 2))
  assert.notEqual(lodMesh.geometry, oldGeometry)
  assert.ok(lodMesh.geometry.getAttribute('aPowered'))
  forced.removeChunk('near')
  const furnitureMaterial = meshes[0].material
  assert.equal(typeof (furnitureMaterial as { onBeforeCompile?: unknown }).onBeforeCompile, 'function')

  for (const mesh of meshes) mesh.instanceMatrix.clearUpdateRanges()
  layer.setChunk('third', [item(3, 0)])
  const appendRanges = meshes.flatMap(mesh => mesh.instanceMatrix.updateRanges)
  assert.equal(appendRanges.reduce((sum, range) => sum + range.count, 0), 16)

  for (const mesh of meshes) mesh.instanceMatrix.clearUpdateRanges()
  layer.removeChunk('near')
  const removalRanges = meshes.flatMap(mesh => mesh.instanceMatrix.updateRanges)
  assert.equal(removalRanges.reduce((sum, range) => sum + range.count, 0), 16)
  assert.deepEqual(layer.counts(), { total: 2, full: 1, lod: 1 })

  assert.equal(layer.setView(FURNITURE_LOD_DISTANCE + 5, 0), true)
  assert.deepEqual(layer.counts(), { total: 2, full: 1, lod: 1 })
  assert.equal(layer.setView(FURNITURE_LOD_DISTANCE + 5, 0), false)
  layer.removeChunk('far')
  layer.removeChunk('third')
  assert.deepEqual(layer.counts(), { total: 0, full: 0, lod: 0 })
})

test('control windows stay within furniture triangle budget', () => {
  const dir = join(process.cwd(), 'public', 'artwork', 'level0', 'furniture')
  const modelTriangles = {} as Record<string, number>
  for (const type of furnitureTypes) {
    const file = join(dir, `${type}.glb`)
    const buffer = readFileSync(file)
    const jsonLength = buffer.readUInt32LE(12)
    const json = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8'))
    let triangles = 0
    for (const mesh of json.meshes ?? []) {
      for (const primitive of mesh.primitives ?? []) {
        const accessor = primitive.indices !== undefined
          ? json.accessors[primitive.indices]
          : json.accessors[primitive.attributes?.POSITION]
        if (accessor) triangles += Math.floor(accessor.count / 3)
      }
    }
    modelTriangles[type] = triangles
  }
  for (const [cx, cz] of [[20, 20], [40, 40]] as const) {
    let items = 0
    let fullItems = 0
    let lodItems = 0
    let triangles = 0
    const px = cx * CELL
    const pz = cz * CELL
    for (let chx = Math.floor((cx - 4) / 2); chx <= Math.floor((cx + 4) / 2); chx++) {
      for (let chz = Math.floor((cz - 4) / 2); chz <= Math.floor((cz + 4) / 2); chz++) {
        for (let dx = 0; dx < 2; dx++) {
          for (let dz = 0; dz < 2; dz++) {
            const ix = chx * 2 + dx
            const iz = chz * 2 + dz
            if (coreCell(ix, iz)) continue
            for (const item of generatedFurnitureLayout(ix, iz)) {
              items++
              const near = (item.x - px) ** 2 + (item.z - pz) ** 2 <= FURNITURE_FULL_DISTANCE ** 2
              if (near) {
                fullItems++
                triangles += modelTriangles[item.type]
              } else {
                lodItems++
                triangles += modelTriangles[item.type] * FURNITURE_LOD_RATIO
              }
            }
          }
        }
      }
    }
    assert.ok(items <= 60, `window ${cx},${cz} has ${items} furniture items`)
    assert.ok(lodItems > fullItems, `window ${cx},${cz} renders too much full detail`)
    assert.ok(triangles < 200_000, `window ${cx},${cz} sends ${Math.round(triangles)} triangles`)
  }
})

test('Being routes through freshly streamed generated chunks', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  const from = { x: 18 * CELL, z: 20 * CELL }
  const to = { x: 20 * CELL, z: 20 * CELL }
  const route = nav.waypoints(from, to, false)
  assert.ok(route && route.length > 0)
  let cursor = from
  for (const point of route) {
    assert.equal(nav.isWalkable(cursor, point, false), true)
    cursor = point
  }
  assert.ok(Math.hypot(cursor.x - to.x, cursor.z - to.z) < 0.05)
})

test('telemetry records frame, streaming and navigation samples', () => {
  const metrics = createLevel0Metrics()
  metrics.recordFrame(16, { calls: 12, triangles: 340 })
  metrics.recordFrame(32, { calls: 14, triangles: 500 })
  metrics.recordChunkBuild(4)
  metrics.recordFurnitureUpdate(1.5)
  metrics.recordLampUpdate(0.5)
  metrics.recordNav(0.2)
  metrics.setLoaded({
    chunks: 1,
    furniture: 3,
    furnitureFull: 1,
    furnitureLod: 2,
    lamps: 10,
    solids: 20,
    standees: 0,
  })
  const snapshot = metrics.snapshot()
  assert.equal(snapshot.frame.lastMs, 32)
  assert.equal(snapshot.frame.samples, 2)
  assert.equal(snapshot.frame.p95Ms, 32)
  assert.equal(snapshot.render.calls, 14)
  assert.equal(snapshot.render.triangles, 500)
  assert.equal(snapshot.stream.builds, 1)
  assert.equal(snapshot.stream.lastFurnitureMs, 1.5)
  assert.equal(snapshot.nav.samples, 1)
  assert.equal(snapshot.loaded.furnitureLod, 2)
})

test('presence route follows open generated edges and skips authored core cells', () => {
  assert.deepEqual(presenceRoute([6, 6], [6, 6]), [])
  assert.equal(presenceRoute([0, 0], [6, 6]), undefined)
  assert.equal(presenceRoute([6, 6], [0, 0]), undefined)
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
  let checked = 0
  for (let x = 5; x <= 10 && checked === 0; x++) {
    for (let z = 5; z <= 10 && checked === 0; z++) {
      if (coreCell(x, z)) continue
      for (const [dx, dz] of dirs) {
        const nx = x + dx
        const nz = z + dz
        if (coreCell(nx, nz) || !isLevel0EdgeOpen(x, z, nx, nz)) continue
        const route = presenceRoute([x, z], [nx, nz])
        assert.ok(route && route.length >= 1, 'open neighbour must be reachable')
        assert.deepEqual(route.at(-1), [nx, nz])
        for (const cell of route) assert.equal(coreCell(cell[0], cell[1]), false)
        let ax = x
        let az = z
        for (const [bx, bz] of route) {
          assert.equal(isLevel0EdgeOpen(ax, az, bx, bz), true, `closed edge ${ax},${az} -> ${bx},${bz}`)
          ax = bx
          az = bz
        }
        checked++
        break
      }
    }
  }
  assert.ok(checked > 0, 'expected an open generated edge to test')
  const long = presenceRoute([30, 30], [30, 31], 2)
  assert.equal(long, undefined, 'node budget stops long searches')
})

test('generated halls host rare spaced facelings, smilers and hounds outside the story route', () => {
  const counts: Record<string, number> = {}
  const spots: Array<[number, number]> = []
  for (let x = -16; x <= 16; x++) {
    for (let z = -16; z <= 16; z++) {
      const spot = presenceInCell(x, z)
      if (!spot) continue
      assert.equal(coreCell(x, z), false, `presence in core cell ${x},${z}`)
      assert.equal(corridorLow(x, z), false, `presence in low corridor ${x},${z}`)
      assert.ok(Math.abs(spot.x - x * CELL) < CELL / 2)
      assert.ok(Math.abs(spot.z - z * CELL) < CELL / 2)
      const group = buildPresenceMesh(spot)
      assert.ok(group.children.length >= 3)
      counts[spot.kind] = (counts[spot.kind] ?? 0) + 1
      spots.push([x, z])
    }
  }
  for (const kind of ['faceling', 'smiler', 'hound']) {
    assert.ok((counts[kind] ?? 0) > 0, `expected at least one ${kind}`)
  }
  assert.equal(counts['skin-stealer'], undefined, 'the raw skin-stealer model is removed')
  for (const [x, z] of spots) {
    for (const [ox, oz] of spots) {
      if (x === ox && z === oz) continue
      assert.ok(Math.max(Math.abs(x - ox), Math.abs(z - oz)) > 1, 'ambient watchers keep at least one cell apart')
    }
  }
})
