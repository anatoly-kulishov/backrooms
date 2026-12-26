import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene } from 'three'
import { CELL, cells, isLevel0Gateway, wingCells } from '../src/level0/world/plan'
import { createLocationPlan, type SiteId } from '../src/level0/world/locations'
import { activeWorld, configureWorld } from '../src/level0/world/world'
import { buildWing } from '../src/level0/world/wing'
import { createLevel0Nav } from '../src/level0/game/nav'
import { poleRoomSolids } from '../src/level0/render/pole-room'
import { filmSetSolids, filmSetSpotsFor } from '../src/level0/render/film-sets'
import { currentVentLadders, currentVentShaft, ventShaftSolids } from '../src/level0/render/set-piece-solids'
import { currentLevel0Switches, currentParlorChair, wallPlatePoint } from '../src/level0/render/props'
import { currentLevel0Lore, currentRealityExit, loreInteractId, REALITY_EXIT_ID } from '../src/level0/render/lore'
import { buildLevel0Interactables, STOP } from '../src/level0/game/interact'
import { buildLevelMapSvg } from '../src/level0/game/level-map'

function inside(x: number, z: number, ix: number, iz: number) {
  return Math.abs(x - ix * CELL) <= CELL / 2 + 1e-6 && Math.abs(z - iz * CELL) <= CELL / 2 + 1e-6
}

function labelX(svg: string, label: string) {
  const match = new RegExp(`<text class="map-room-label" x="([^"]+)"[^>]*>${label}</text>`).exec(svg)
  assert.ok(match, `missing map label ${label}`)
  return Number(match[1])
}

test('named Level 0 locations stay unique and shuffle across seeds', () => {
  const canonical = createLocationPlan(42)
  assert.deepEqual(canonical.list.map(site => `${site.id}:${site.cell.join(',')}`), [
    'entry:0,0',
    'poles:0,1',
    'stop:0,2',
    'armchair:1,1',
    'chute:4,0',
    'hub:4,1',
    'vent:4,2',
    'showroom:5,0',
    'dinner:5,2',
  ])
  const authored = new Set([...cells, ...wingCells].map(([x, z]) => `${x},${z}`))
  const signatures = new Set<string>()
  for (let seed = 0; seed < 500; seed++) {
    const plan = createLocationPlan(seed)
    const keys = plan.list.map(site => `${site.cell[0]},${site.cell[1]}`)
    assert.equal(new Set(keys).size, plan.list.length, `duplicate site cell at seed ${seed}`)
    for (const site of plan.list) {
      assert.ok(authored.has(`${site.cell[0]},${site.cell[1]}`), `site ${site.id} left authored rooms at seed ${seed}`)
      assert.equal(site.x, site.cell[0] * CELL)
      assert.equal(site.z, site.cell[1] * CELL)
    }
    const wing = new Set(wingCells.map(([x, z]) => `${x},${z}`))
    assert.ok(wing.has(`${plan.site('dinner').cell.join(',')}`), 'white door stays in the east wing')
    const chute = plan.site('chute').cell
    assert.equal(isLevel0Gateway(chute[0], chute[1], chute[0], chute[1] + 1), false, 'chute +z wall stays solid')
    const poles = plan.site('poles').cell
    assert.equal(isLevel0Gateway(poles[0], poles[1], poles[0] + 1, poles[1]), false, 'window +x wall stays solid')
    if (seed !== 42) {
      assert.notDeepEqual(
        plan.list.filter(site => site.id !== 'entry').map(site => [site.id, site.cell]),
        canonical.list.filter(site => site.id !== 'entry').map(site => [site.id, site.cell]),
        `seed ${seed} should move named locations`,
      )
    }
    signatures.add(plan.list.map(site => `${site.id}:${site.cell.join(',')}`).join('|'))
  }
  assert.ok(signatures.size >= 450, `expected varied layouts, got ${signatures.size}`)
})

test('seed-specific locations drive props, lore, switches, vent and map labels', () => {
  for (const seed of [7, 486903830, 3447508467]) {
    const world = configureWorld('level0', seed)
    const plan = world.locations
    const wing = buildWing(seed)
    const nav = createLevel0Nav(wing.cells, wing.links)
    const sites = new Map<SiteId, readonly [number, number]>()
    for (const site of plan.list) {
      const [ix, iz] = site.cell
      sites.set(site.id, site.cell)
      assert.equal(world.core.obstacles(ix, iz).length, 0, `${site.id} shares its room with a pillar`)
      assert.ok(nav.findPath([0, 0], [ix, iz], false), `${site.id} unreachable at seed ${seed}`)
      assert.ok(nav.findPath([0, 0], [ix, iz], true), `${site.id} unreachable when sealed at seed ${seed}`)
    }

    const poles = poleRoomSolids()
    assert.equal(poles.length, 4)
    const [px, pz] = sites.get('poles')!
    for (const solid of poles) assert.ok(inside(solid[0], solid[2], px, pz))

    const [ax, az] = sites.get('armchair')!
    const chair = currentParlorChair()
    assert.ok(inside(chair.x, chair.z, ax, az))

    const film = filmSetSolids()
    const [cx, cz] = sites.get('chute')!
    const [dx, dz] = sites.get('dinner')!
    assert.ok(inside(film[0][0], film[0][2], cx, cz))
    assert.ok(inside(film[1][0], film[1][2], dx, dz))
    assert.ok(inside(film[2][0], film[2][2], dx, dz))
    const spots = filmSetSpotsFor(plan)
    assert.ok(inside(spots.chute.x, spots.chute.z, cx, cz))
    assert.ok(inside(spots.dinner.x, spots.dinner.z, dx, dz))

    const [vx, vz] = sites.get('vent')!
    const shaft = currentVentShaft()
    const centerX = (shaft.x0 + shaft.x1) / 2
    assert.ok(inside(centerX, shaft.z0 + 0.1, vx, vz))
    const vent = ventShaftSolids()
    assert.ok(vent.length >= 8)
    assert.ok(vent.every(solid =>
      inside(solid[0], solid[2], vx, vz) || inside(solid[0], solid[2], vx, vz - 1)))
    const ladders = currentVentLadders()
    assert.equal(ladders.length, 2)
    assert.ok(inside(ladders[0].x, ladders[0].z, vx, vz))
    assert.ok(inside(ladders[1].x, ladders[1].z, vx, vz - 1))

    const switches = currentLevel0Switches()
    const stopSwitch = switches.find(item => item.id === STOP)!
    const [sx, sz] = sites.get('stop')!
    assert.deepEqual(stopSwitch.cell, [sx, sz])
    const plate = wallPlatePoint(stopSwitch.x, stopSwitch.y, stopSwitch.z, stopSwitch.axis)
    assert.ok(inside(plate.x, plate.z, sx, sz))

    const lore = currentLevel0Lore()
    const diary = lore.find(item => item.id === 'diary')!
    assert.ok(inside(diary.x, diary.z, ax, az))
    const asyncLog = lore.find(item => item.id === 'async-log')!
    assert.ok(inside(asyncLog.x, asyncLog.z, cx, cz))
    const exit = currentRealityExit()
    assert.ok(inside(exit.x, exit.z, dx, dz))

    const interact = buildLevel0Interactables(new Scene())
    const stopPoint = interact.position(STOP)
    assert.ok(stopPoint && inside(stopPoint.x, stopPoint.z, sx, sz))
    const asyncPoint = interact.position(loreInteractId('async-log'))
    assert.ok(asyncPoint && inside(asyncPoint.x, asyncPoint.z, cx, cz))
    const exitPoint = interact.position(REALITY_EXIT_ID)
    assert.ok(exitPoint && inside(exitPoint.x, exitPoint.z, dx, dz))

    const svg = buildLevelMapSvg()
    const polesLabelX = labelX(svg, 'POLES')
    assert.ok(Number.isFinite(polesLabelX))
    assert.equal(svg.includes('class="map-start"'), true, 'entry spawn marker stays on the map')
  }

  configureWorld('level0', 42)
  const base = buildLevelMapSvg()
  configureWorld('level0', 7)
  const moved = buildLevelMapSvg()
  const basePoles = createLocationPlan(42).site('poles').cell
  const seedPoles = activeWorld().locations.site('poles').cell
  const delta = (seedPoles[0] - basePoles[0]) * 100
  assert.ok(Math.abs(labelX(moved, 'POLES') - labelX(base, 'POLES') - delta) < 0.2)
  configureWorld('level0', 42)
})
