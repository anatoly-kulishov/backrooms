import test from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'
import { readFileSync } from 'node:fs'
import { InstancedMesh, Scene } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Motion, PLAYER_RADIUS } from '../src/engine/physics/character'
import { level0Wing, level0World } from '../src/level0/layout'
import { createLevel0Nav, NAV_CACHE_LIMIT } from '../src/level0/nav'
import { CELL, coreCell, shiftWalls } from '../src/level0/plan'
import { configureWorld, type WorldCell } from '../src/level0/world'
import {
  corridorLow, generatedCellSolids, generatedFurnitureLayout, storyCrtItem, isLevel0EdgeOpen,
  level0EdgeOpening, FURNITURE_CACHE_LIMIT, furnitureCacheSize, generatedFurniture,
} from '../src/level0/procedural'
import { standeeInCell, standeeSolid } from '../src/level0/standee'
import { level0Switches, wallPlatePoint } from '../src/level0/props'
import { createFurnitureLayer, loadLevel0Furniture, triangleCount } from '../src/level0/furniture'
import { buildStage } from '../src/level0/stages'

await RAPIER.init()

function navigation() {
  return createLevel0Nav(level0Wing.cells, level0Wing.links, { radius: PLAYER_RADIUS })
}

test('1000 seeds retain a walkable outbound and return route with either loop state', () => {
  const routes = new Set<string>()
  const targets = new Set<string>()
  for (let seed = 0; seed < 1000; seed++) {
    const world = configureWorld('level0', seed)
    const nav = navigation()
    routes.add(JSON.stringify(world.route))
    targets.add(world.storyCrt.join())
    const greeter = standeeInCell(...world.greeter)
    assert.ok(greeter && !greeter.silent)
    assert.deepEqual(generatedFurnitureLayout(...world.storyCrt), [storyCrtItem()])
    for (let i = 1; i < world.route.length; i++) {
      const a = world.route[i - 1], b = world.route[i]
      assert.equal(corridorLow(...b), false)
      for (const sealed of [false, true]) {
        assert.ok(nav.linked(a, b, sealed))
        assert.ok(nav.linked(b, a, sealed))
      }
      if (!coreCell(...a)) {
        const open = level0EdgeOpening(...a, ...b)
        assert.ok(open.width / 2 - Math.abs(open.offset) > PLAYER_RADIUS)
      }
    }
    const last = world.route[world.route.length - 1]
    assert.ok(nav.hasSight({ x: last[0] * CELL, z: last[1] * CELL }, storyCrtItem()))
    assert.ok(nav.hasSight({ x: world.greeter[0] * CELL, z: world.greeter[1] * CELL }, greeter))
  }
  assert.ok(routes.size >= 6 && targets.size >= 5)
})

test('old six-cell island connects to the core and every generated cell has an inward edge', () => {
  const world = configureWorld('level0', 42)
  const nav = navigation()
  for (let x = 11; x <= 12; x++) for (let z = -35; z <= -33; z++) {
    assert.ok(nav.routeCells([x, z], [0, 0], true))
  }
  const [gx, gz] = world.greeter
  for (let x = -50; x <= 50; x++) for (let z = -50; z <= 50; z++) {
    if (coreCell(x, z)) continue
    const distance = Math.abs(x - gx) + Math.abs(z - gz)
    const inward = [[0, 1], [1, 0], [0, -1], [-1, 0]].some(([dx, dz]) => {
      const a = x + dx, b = z + dz
      return (coreCell(a, b) || Math.abs(a - gx) + Math.abs(b - gz) < distance) &&
        isLevel0EdgeOpen(x, z, a, b)
    })
    assert.ok(inward, 'disconnected cell ' + [x, z])
  }
})

function walk(sim: Motion, [ix, iz]: WorldCell) {
  for (let frame = 0; frame < 110; frame++) {
    const { x, z } = sim.position
    const dx = ix * CELL - x, dz = iz * CELL - z
    if (Math.hypot(dx, dz) < 0.1) return
    sim.step({ forward: 1, right: 0, yaw: Math.atan2(-dx, -dz), sprint: false, jump: false })
  }
  assert.fail('capsule blocked approaching ' + [ix, iz] + ' at ' + JSON.stringify(sim.position))
}

test('Rapier capsule walks every story route, returns after sealing, and never needs crouch', () => {
  const tested = new Set<string>()
  for (let seed = 0; seed < 100 && tested.size < 6; seed++) {
    const world = configureWorld('level0', seed)
    const key = JSON.stringify(world.route)
    if (tested.has(key)) continue
    tested.add(key)
    const sim = new Motion(level0World)
    try {
      sim.setSolid(shiftWalls[0], false)
      const seen = new Set<string>()
      for (const [x, z] of world.route) for (let ix = x - 1; ix <= x + 1; ix++) {
        for (let iz = z - 1; iz <= z + 1; iz++) {
          const key = [ix, iz].join()
          if (seen.has(key)) continue
          seen.add(key)
          const spot = standeeInCell(ix, iz)
          if (spot) sim.addSolid(standeeSolid(spot))
          for (const solid of generatedCellSolids(ix, iz)) if (solid[6] !== 'ceiling') sim.addSolid(solid)
        }
      }
      sim.world.step()
      for (const cell of world.route) walk(sim, cell)
      const tv = storyCrtItem()
      assert.ok(Math.hypot(tv.x - sim.position.x, tv.z - sim.position.z, 1.65 - 0.78) < 2.4)
      sim.setSolid(shiftWalls[0], true)
      for (const cell of [...world.route].reverse()) walk(sim, cell)
      assert.ok(!sim.crouched)
    } finally {
      sim.world.free()
    }
  }
  assert.equal(tested.size, 6)
})

test('unloading 1000 cells restores both Rapier and JS counts and caps navigation caches', () => {
  configureWorld('level0', 42)
  const sim = new Motion(level0World)
  const before = sim.colliderCounts
  const nav = navigation()
  try {
    for (let x = 10; x < 1010; x++) {
      const handles = generatedCellSolids(x, 0).map(solid => sim.addSolid(solid))
      nav.clampPoint({ x: x * CELL, z: 0 })
      handles.forEach(handle => sim.removeSolid(handle))
    }
    assert.deepEqual(sim.colliderCounts, before)
    assert.ok(furnitureCacheSize() <= FURNITURE_CACHE_LIMIT)
    assert.ok(nav.cacheSizes().furniture <= NAV_CACHE_LIMIT)
    assert.ok(nav.cacheSizes().obstacles <= NAV_CACHE_LIMIT)
  } finally {
    sim.world.free()
  }
})

test('an opaque cabinet blocks sight but the STOP control remains reachable', () => {
  configureWorld('level0', 42)
  const nav = navigation()
  const stop = level0Switches.find(s => s.id === 'switch-stop')!
  const point = wallPlatePoint(stop.x, stop.y, stop.z, stop.axis)
  assert.ok(nav.hasSight({ x: point.x, z: point.z - 1 }, point))
  for (let x = -8; x < 8; x++) for (let z = -8; z < 8; z++) {
    const cabinet = generatedFurniture(x, z).find(s => s[6] === 'furn-dark' && s[4] > 1.2)
    if (!cabinet) continue
    const [cx, , cz] = cabinet
    if (Math.abs(cx - x * CELL) > 1.7 || Math.abs(cz - z * CELL) > 1.7) continue
    assert.equal(nav.hasSight({ x: cx - 0.8, z: cz }, { x: cx + 0.8, z: cz }), false)
    return
  }
  assert.fail('missing cabinet fixture')
})

test('campaign capsules reach every control, open the gates and walk to each exit', () => {
  for (const id of ['level1', 'level2', 'poolrooms', 'level3', 'level4'] as const) {
    for (const seed of [0, 1, 2, 3]) {
      const stage = configureWorld(id, seed).stage!
      const sim = new Motion(stage)
      const nav = navigation()
      const scene = new Scene()
      const rendered = buildStage(scene, sim)
      assert.equal(rendered.shiftMeshes.length, stage.gates.length)
      assert.ok(scene.children.length > 10)
      const target = (x: number, z: number) => walk(sim, [x / CELL, z / CELL])
      const travel = (x: number, z: number) => {
        const path = nav.findPath(nav.cellAt(sim.position.x, sim.position.z), nav.cellAt(x, z))
        assert.ok(path)
        for (const cell of path) walk(sim, cell)
        target(x, z)
      }
      try {
        assert.equal(nav.findPath([0, 0], [2, 2]), undefined)
        for (const action of stage.actions) {
          travel(action.checkpoint.x, action.checkpoint.z)
          assert.ok(nav.hasSight(sim.position, action))
          assert.ok(Math.hypot(action.x - sim.position.x, action.z - sim.position.z, action.y - sim.feetY - 1.65) < 2.4)
          if (action.id !== 'lift') stage.setPower(action.id, action.id !== 'light')
        }
        for (const [index, gate] of stage.gates.entries()) {
          stage.setGate(index, false)
          sim.setSolid(gate, false)
          rendered.shiftMeshes[index].visible = false
        }
        rendered.pulse(1)
        travel(stage.exit.x, stage.exit.z)
        assert.ok(!sim.crouched)
        if (id === 'poolrooms') assert.ok(sim.feetY > 0.32)
      } finally {
        sim.world.free()
      }
    }
  }
})

test('real GLB instances fit heavy retained windows and the worst cabinet cluster', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const assets = await loadLevel0Furniture({
    loadAsync: path => loader.parseAsync(Uint8Array.from(readFileSync('public' + path)).buffer, ''),
  })
  const scene = new Scene()
  const layer = createFurnitureLayer(scene, assets)
  function verifyBudget() {
    let triangles = 0
    for (const mesh of scene.children) {
      if (mesh instanceof InstancedMesh) triangles += triangleCount(mesh.geometry) * mesh.count
    }
    assert.ok(triangles > 0 && triangles < 200_000, 'furniture triangles ' + triangles)
    assert.ok(layer.counts().total <= 60)
  }
  for (const seed of [42, 0, 917, 0xffffffff]) {
    configureWorld('level0', seed)
    for (const [x, z] of [[90, -86], [90, -81], [-42, -32], [-10, 48], [20, 20], [40, 40]]) {
      layer.setView(x * CELL, z * CELL)
      const left = Math.floor((x - 5) / 2) * 2, top = Math.floor((z - 5) / 2) * 2
      for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) {
        layer.setChunk([i, j].join(), generatedFurnitureLayout(left + i, top + j))
      }
      verifyBudget()
    }
  }
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) layer.removeChunk([i, j].join())
  layer.setView(0, 0)
  layer.setChunk('worst', Array.from({ length: 60 }, (_, i) => ({
    type: 'cabinet', x: i % 10, y: 0, z: Math.floor(i / 10), yaw: 0, tiltX: 0, tiltZ: 0,
  })))
  assert.equal(layer.counts().total, 60)
  verifyBudget()
})
