import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, MeshBasicMaterial, BoxGeometry } from 'three'
import { CELL } from '../src/level0/world/plan'
import { createPresenceItem, resetPresenceItem, updatePresenceItem } from '../src/level0/game/presence-runtime'
import type { PresenceSpot } from '../src/level0/game/presences'

function item(kind: PresenceSpot['kind'], x: number, z: number) {
  const spot: PresenceSpot = { kind, x, z, yaw: 0, key: `${kind}:${x}:${z}` }
  const group = new Group()
  group.add(new Mesh(new BoxGeometry(0.2, 0.2, 0.2), new MeshBasicMaterial()))
  group.position.set(x, 0, z)
  return createPresenceItem(group, spot)
}

test('presence runtime fades an approached faceling and resets it cleanly', () => {
  const faceling = item('faceling', CELL * 5, CELL * 5)
  const context = {
    px: CELL * 5 + 2, pz: CELL * 5, lookX: 1, lookZ: 0, time: 0, noise: 0,
    route: () => [],
  }
  assert.deepEqual(updatePresenceItem(faceling, context), [])
  assert.ok(faceling.fade, 'approach starts the dissolve')
  assert.equal(faceling.materials[0].transparent, true)
  updatePresenceItem(faceling, { ...context, time: 2 })
  assert.equal(faceling.group.visible, false)
  resetPresenceItem(faceling)
  assert.equal(faceling.group.visible, true)
  assert.equal(faceling.fade, undefined)
  assert.deepEqual(faceling.group.position.toArray(), [CELL * 5, 0, CELL * 5])
  assert.equal(faceling.materials[0].opacity, 1)
})

test('presence runtime hound follows a noisy target and emits hunt cues', () => {
  const hound = item('hound', CELL * 5, CELL * 5)
  const context = {
    px: CELL * 5 + 6, pz: CELL * 5, lookX: 1, lookZ: 0, time: 0, noise: 0.6,
    route: (_from: readonly [number, number], to: readonly [number, number]) => [to],
  }
  const before = Math.hypot(hound.group.position.x - context.px, hound.group.position.z - context.pz)
  const cues = updatePresenceItem(hound, { ...context, time: 0.1 })
  const after = Math.hypot(hound.group.position.x - context.px, hound.group.position.z - context.pz)
  assert.ok(after < before, 'hound closes distance on loud steps')
  assert.ok(cues.some(cue => cue.cue === 'hunt'))
})

test('hound does not lunge through walls', () => {
  const hound = item('hound', CELL * 5, CELL * 5)
  const px = CELL * 5 + 3, pz = CELL * 5
  const houndCtx = {
    px, pz, lookX: 1, lookZ: 0, time: 0.1, noise: 0.6,
    route: (_from: readonly [number, number], to: readonly [number, number]) => [to],
    sight: () => false,
  }
  const houndCues = updatePresenceItem(hound, houndCtx)
  assert.equal(houndCues.some(cue => cue.cue === 'lunge'), false)
  assert.equal(hound.fade, undefined, 'hound stays present behind a wall')
  assert.ok(updatePresenceItem(item('hound', CELL * 5, CELL * 5), { ...houndCtx, sight: () => true })
    .some(cue => cue.cue === 'lunge'))
})

test('moving presence hound emits footstep cues alongside hunt cues', () => {
  const hound = item('hound', CELL * 5, CELL * 5)
  const context = {
    px: CELL * 5 + 6, pz: CELL * 5, lookX: 1, lookZ: 0, noise: 0.6,
    route: (_from: readonly [number, number], to: readonly [number, number]) => [to],
  }
  let steps = 0
  for (let i = 1; i <= 180; i++) {
    const cues = updatePresenceItem(hound, { ...context, time: i / 60 })
    steps += cues.filter(cue => cue.cue === 'step').length
  }
  assert.ok(steps > 0, 'hound footfalls produce step cues while it runs')
  assert.ok(hound.gaitWeight > 0.5)
})

test('presence pathfinding retries on a timer when no route exists', () => {
  const hound = item('hound', CELL * 5, CELL * 5)
  let routes = 0
  const context = {
    px: CELL * 5 + 6, pz: CELL * 5, lookX: 1, lookZ: 0, noise: 0.6,
    route: () => {
      routes++
      return undefined
    },
  }
  for (let i = 0; i < 60; i++) updatePresenceItem(hound, { ...context, time: i / 60 })
  assert.equal(routes, 1, 'a fully failed route is not retried every frame')
  updatePresenceItem(hound, { ...context, time: 1.6 })
  assert.equal(routes, 2, 'retry happens after the 1.5 s timer')
})
