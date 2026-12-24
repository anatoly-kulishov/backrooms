import assert from 'node:assert/strict'
import test from 'node:test'
import { buildLevelMapSvg } from '../src/level0/game/level-map'
import { configureWorld } from '../src/level0/world/world'
import { cells, wingCells } from '../src/level0/world/plan'

test('map draws the authored Level 0 rooms with a dark floor-plan style', () => {
  configureWorld('level0', 42)
  const svg = buildLevelMapSvg()
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
  assert.match(svg, /viewBox="0 0 \d+ \d+"/)
  assert.ok(svg.includes('fill="#2b2b2b"'), 'dark canvas background')
  for (const [ix, iz] of [...cells, ...wingCells]) {
    assert.ok(svg.includes(`data-room="${ix},${iz}"`), `authored room ${ix},${iz}`)
  }
  assert.match(svg, /class="map-room-label"/)
  assert.ok(svg.includes('class="map-start"'), 'spawn marker in the first room')
  assert.ok(svg.includes('START'), 'start room label')
  assert.match(svg, /data-origin-x="/)
  assert.ok(svg.includes('The currently mapped areas of Level 0'))
  assert.ok(svg.includes('seed 42'))
  assert.equal(svg.includes('map-player'), false)
})

test('explored cells are added to the map without changing the authored core', () => {
  configureWorld('level0', 42)
  const base = buildLevelMapSvg()
  const baseRooms = (base.match(/data-room=/g) ?? []).length
  const explored = new Set(['2,-1', '2,-2', '1,-1', '3,1', '2,-3'])
  const svg = buildLevelMapSvg({ explored, elapsed: 125 })
  const rooms = (svg.match(/data-room=/g) ?? []).length
  assert.ok(rooms > baseRooms, 'mapped rooms grow with exploration')
  for (const key of explored) {
    assert.ok(svg.includes(`data-room="${key}"`), `explored room ${key}`)
  }
  for (const [ix, iz] of [...cells, ...wingCells]) {
    assert.ok(svg.includes(`data-room="${ix},${iz}"`), `authored room ${ix},${iz} stays visible`)
  }
  assert.ok(svg.includes('02:05'), 'elapsed run time is stamped on the map')
  assert.equal(buildLevelMapSvg({ explored }).includes('seed 42'), true)
  assert.equal(svg, buildLevelMapSvg({ explored, elapsed: 125 }), 'same snapshot yields the same drawing')
})

test('map includes the reality stockroom prologue and its live player marker', () => {
  configureWorld('level0', 42)
  const svg = buildLevelMapSvg({ prologue: { x: 0, z: 3.85, yaw: Math.PI / 2 } })
  assert.ok(svg.includes('map-world'), 'Level 0 plan moved beside the prologue panel')
  assert.ok(svg.includes('Stockroom · Prologue'), 'stockroom panel title')
  assert.ok(svg.includes('LEVEL 0'), 'yellow room beyond the service door')
  assert.ok(svg.includes('map-player-prologue'), 'prologue player marker')
  assert.match(svg, /data-player-x="[0-9.-]+" data-player-y="[0-9.-]+"/)
})

test('player marker is drawn at the scaled world position and heading', () => {
  configureWorld('level0', 42)
  const svg = buildLevelMapSvg({ player: { x: 0, z: -1.55, yaw: Math.PI } })
  assert.ok(svg.includes('class="map-player"'))
  assert.ok(svg.includes('fill="#e23b2e"'))
  assert.match(svg, /data-player-x="[0-9.-]+" data-player-y="[0-9.-]+"/)
  assert.match(svg, /transform="rotate\(-180\.0\)"/)
  assert.equal(svg.includes('map-player'), true)
})
