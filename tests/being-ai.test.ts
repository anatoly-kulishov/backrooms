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
