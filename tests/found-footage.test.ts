import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { CAMCORDER_STAMP, batteryLevel, camcorderState, formatTimecode, handheldSway, tapeJitter } from '../src/app/ui/found-footage'
import { createPrologue } from '../src/level0/render/prologue'
import type { Mixer } from '../src/app/audio/audio'

test('camcorder timecode stays stable and handles bad input', () => {
  assert.equal(CAMCORDER_STAMP.length > 0, true)
  assert.equal(formatTimecode(0), '00:00:00')
  assert.equal(formatTimecode(61.9), '00:01:01')
  assert.equal(formatTimecode(3661.99), '01:01:01')
  assert.equal(formatTimecode(-5), '00:00:00')
  assert.equal(formatTimecode(Number.NaN), '00:00:00')
})

test('handheld sway stays subtle and turns off for reduced motion', () => {
  assert.deepEqual(handheldSway(2, 1, true), { yaw: 0, pitch: 0, roll: 0 })
  const still = handheldSway(4.3, 0, false)
  const moving = handheldSway(4.3, 1, false)
  for (const value of [still, moving]) {
    assert.ok(Math.abs(value.yaw) < 0.02)
    assert.ok(Math.abs(value.pitch) < 0.02)
    assert.ok(Math.abs(value.roll) < 0.025)
  }
  assert.ok(Math.abs(moving.yaw) >= Math.abs(still.yaw))
  assert.equal(handheldSway(Number.NaN, 1, false).yaw, 0)
})

test('stockroom prologue lets the player walk through the service door and fall', () => {
  let cues = 0
  const audio = { cue: () => { cues++ } } as unknown as Mixer
  const prologue = createPrologue(audio)
  const camera = new PerspectiveCamera(72, 1, 0.04, 60)
  const input = {
    dt: 1 / 60, forward: 1, right: 0, sprint: true, yaw: 0, pitch: 0, time: 0,
    sway: { yaw: 0, pitch: 0, roll: 0 },
  }
  let result = { done: false, falling: false }
  let minY = Infinity
  for (let i = 0; i < 600 && !result.done; i++) {
    input.time = i / 60
    result = prologue.update(camera, input)
    minY = Math.min(minY, camera.position.y)
    assert.ok(camera.position.z > -12, 'player never leaves the building bounds')
  }
  assert.equal(result.done, true)
  assert.ok(minY < -0.5, `camera fell below the floor, min y ${minY}`)
  assert.ok(cues > 0, 'walking and falling emit cues')
  prologue.reset()
  input.time = 0
  prologue.update(camera, { ...input, forward: 0, sprint: false })
  assert.equal(camera.position.z > 3, true)
  assert.equal(new Vector3(0, camera.position.y, camera.position.z).y > 1, true)
})

test('camcorder battery drains slowly and tape artifacts follow danger', () => {
  assert.equal(batteryLevel(0), 1)
  assert.equal(batteryLevel(900), 0.5)
  assert.equal(batteryLevel(99999), 0)
  assert.equal(batteryLevel(Number.NaN), 1)
  const calm = camcorderState(60, false, false)
  const chase = camcorderState(60, true, false)
  const hurt = camcorderState(60, true, true)
  assert.ok(calm.instability === 0)
  assert.ok(chase.instability > 0.4)
  assert.ok(hurt.instability > chase.instability)
  assert.ok(chase.noise > calm.noise)
  const low = camcorderState(1700, false, false)
  assert.equal(low.lowBattery, true)
  assert.ok(low.instability > 0)
  assert.equal(camcorderState(60, true, true, true).instability, 0)
  assert.ok(tapeJitter(1.2, 0.8).roll !== 0)
  assert.deepEqual(tapeJitter(1.2, 0), { roll: 0, jitter: 0, opacity: 0 })
})
