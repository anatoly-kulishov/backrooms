import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, Vector3 } from 'three'
import { buildEntity } from '../src/level0/world/wing'
import { createLevel0Nav, type NavCell } from '../src/level0/game/nav'
import { level0Wing } from '../src/level0/world/layout'
import { CELL } from '../src/level0/world/plan'

test('routeCells matches breadth-first shortest paths on the Level 0 cell graph', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  let seed = 0x9e3779b9
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 0x100000000
  }
  let compared = 0
  for (let i = 0; i < 60; i++) {
    const a: NavCell = [Math.floor(next() * 41) - 20, Math.floor(next() * 41) - 20]
    const b: NavCell = [Math.floor(next() * 41) - 20, Math.floor(next() * 41) - 20]
    if (a[0] === b[0] && a[1] === b[1]) continue
    for (const sealed of [false, true]) {
      const bfs = nav.findPath(a, b, sealed, false)
      if (!bfs) continue
      const astar = nav.routeCells(a, b, sealed, false, 16000)
      assert.ok(Array.isArray(astar), `no A* path ${a} -> ${b}`)
      assert.equal(astar.length - 1, bfs.length - 1, `suboptimal ${a} -> ${b}, sealed=${sealed}`)
      compared++
    }
  }
  assert.ok(compared >= 20, `only compared ${compared} routes`)
})

test('Being FSM does not flicker during a show-and-hide run', () => {
  const being = buildEntity(new Scene(), level0Wing)
  being.reset()
  const look = new Vector3(0, 0, -1)
  const dt = 1 / 60
  const transitions: number[] = []
  let last = 'roam'
  for (let i = 0; i < 60 * 20; i++) {
    const time = i * dt
    // 0.6 s in plain sight 3 m away, then 2.4 s hidden far across the halls.
    const hidden = i % 180 >= 36
    const player = hidden
      ? { x: 60 * CELL, z: 60 * CELL, speed: 0 }
      : { x: being.body.position.x + 3, z: being.body.position.z, speed: 0 }
    const eye = new Vector3(player.x, 1.65, player.z)
    const result = being.update(eye, look, dt, time, { player })
    if (result.state !== last) {
      transitions.push(time)
      last = result.state
    }
  }
  assert.ok(transitions.length >= 4, `expected several transitions, saw ${transitions.length}`)
  for (const start of transitions) {
    const inWindow = transitions.filter(at => at >= start && at < start + 1).length
    assert.ok(inWindow <= 2, `${inWindow} transitions within 1 s at ${start.toFixed(2)} s`)
  }
})

test('Being keeps moving toward reachable investigation targets without stalling', () => {
  for (const [cx, cz] of [[20, 0], [-20, 0], [0, 20], [0, -20]]) {
    const being = buildEntity(new Scene(), level0Wing)
    being.reset()
    const px = cx * CELL
    const pz = cz * CELL
    assert.equal(being.investigate(px, pz, 0, false), true, `target ${cx},${cz} must be reachable`)
    const eye = new Vector3(px, 1.65, pz)
    const look = new Vector3(0, 0, -1)
    const dt = 1 / 60
    let time = 0
    let lastX = being.body.position.x
    let lastZ = being.body.position.z
    let arrived = false
    for (let i = 0; i < 60 * 70; i++) {
      const result = being.update(eye, look, dt, time, {
        player: { x: px, z: pz, speed: 0, protected: true },
      })
      time += dt
      if (result.caught) break
      if (Math.hypot(being.body.position.x - px, being.body.position.z - pz) < 1.2) {
        arrived = true
        break
      }
      if ((i + 1) % 120 === 0) {
        const moved = Math.hypot(being.body.position.x - lastX, being.body.position.z - lastZ)
        lastX = being.body.position.x
        lastZ = being.body.position.z
        assert.ok(moved >= 0.5, `Being moved only ${moved.toFixed(2)} m in 2 s toward ${cx},${cz}`)
      }
    }
    assert.equal(arrived, true, `Being never reached ${cx},${cz}`)
  }
})

test('chase re-entry keeps lunge cooldown and repeat-lunge count', async () => {
  const { readFileSync } = await import('node:fs')
  const source = readFileSync('src/level0/world/wing.ts', 'utf8')
  const enterChase = source.slice(source.indexOf('function enterChase('), source.indexOf('function walkToward('))
  assert.equal(enterChase.includes('lungeCool'), false, 'enterChase must not zero lungeCool')
  assert.equal(enterChase.includes('lungeCount'), false, 'enterChase must not zero lungeCount')
  assert.ok(source.includes('lungeCool = 0\n    lungeCount = 0'), 'reset still clears the cooldown')
})

test('Being routes around the entry pile instead of twitching behind it', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links, {
    radius: 0.5,
    furnitureMargin: 0.5 * 0.6,
    obstacleMargin: 0.5 * 0.7,
    allowCell: () => true,
    sightCell: () => true,
  })
  for (const [from, to] of [
    [{ x: 0, z: 2.52 }, { x: 0, z: -1.2 }],
    [{ x: 0, z: -1.2 }, { x: 0, z: 2.52 }],
  ]) {
    const route = nav.waypoints(from, to, false)
    assert.ok(route && route.length > 0, `no route ${from.x},${from.z} -> ${to.x},${to.z}`)
    let cursor = from
    for (const point of route) {
      assert.equal(
        nav.isWalkable(cursor, point, false),
        true,
        `blocked segment ${cursor.x.toFixed(2)},${cursor.z.toFixed(2)} -> ${point.x.toFixed(2)},${point.z.toFixed(2)}`,
      )
      cursor = point
    }
  }

  const being = buildEntity(new Scene(), level0Wing)
  being.body.position.set(0, 0, 2)
  const px = 0
  const pz = -1.2
  assert.equal(being.investigate(px, pz, 0, false), true)
  const eye = new Vector3(px, 1.65, pz)
  const look = new Vector3(0, 0, -1)
  const dt = 1 / 60
  let time = 0
  let arrived = false
  let lastX = being.body.position.x
  let lastZ = being.body.position.z
  for (let i = 0; i < 60 * 12; i++) {
    being.update(eye, look, dt, time, { player: { x: px, z: pz, speed: 0, protected: true } })
    time += dt
    if (Math.hypot(being.body.position.x - px, being.body.position.z - pz) < 1.2) {
      arrived = true
      break
    }
    if ((i + 1) % 60 === 0) {
      const moved = Math.hypot(being.body.position.x - lastX, being.body.position.z - lastZ)
      lastX = being.body.position.x
      lastZ = being.body.position.z
      assert.ok(moved >= 0.5, `Being twitched in place, moved ${moved.toFixed(2)} m in 1 s`)
    }
  }
  assert.equal(arrived, true, 'Being stayed stuck in the entry pile')
})

test('Being catches a player circling the entry pile instead of losing the chase', () => {
  for (const speed of [4.3, 7.4]) {
    const being = buildEntity(new Scene(), level0Wing)
    being.reset()
    being.body.position.set(1.9, 0, 0.6)
    const eye = new Vector3(2, 1.65, 2)
    const look = new Vector3(0, 0, -1)
    const dt = 1 / 60
    const rx = 2.15
    const rz = 1.62
    const cz = 0.55
    const omega = speed / ((rx + rz) / 2)
    let caught = false
    let listened = false
    for (let i = 0; i < 60 * 12; i++) {
      const time = i * dt
      const angle = time * omega
      const x = rx * Math.cos(angle)
      const z = cz + rz * Math.sin(angle)
      const vx = -rx * omega * Math.sin(angle)
      const vz = rz * omega * Math.cos(angle)
      eye.set(x, 1.65, z)
      look.set(x - being.body.position.x, 0, z - being.body.position.z).normalize()
      const result = being.update(eye, look, dt, time, {
        player: {
          x, z, vx, vz, speed: Math.hypot(vx, vz),
          sprinting: speed > 6,
          chaseRest: false,
        },
      })
      if (result.state === 'listen') listened = true
      if (result.caught) {
        caught = true
        break
      }
    }
    assert.equal(caught, true, `Being lost a ${speed} m/s player circling the pile`)
    assert.equal(listened, false, 'Being dropped the chase around the pile')
  }
})
