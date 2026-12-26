import assert from 'node:assert/strict'
import test from 'node:test'
import { CAMERA_SHAKE_DECAY, CameraShake } from '../src/level0/game/camera-shake'
import {
  VENT_LANDING_DUST,
  VENT_LANDING_TRAUMA,
  VENT_RUNG_SPACING,
  VentFeedback,
  inVentInterior,
} from '../src/level0/game/vent-feedback'
import { currentVentShaft, ventRoofEndZ, ventShellStartZ } from '../src/level0/render/set-piece-solids'
import { configureWorld } from '../src/level0/world/world'
import { createDustPuffs } from '../src/level0/render/dust'
import { Level0Ambience } from '../src/level0/game/ambience'
import type { Mixer } from '../src/app/audio/audio'

const noEvents = { climbed: 0, dismountedLadder: false, ladderDismount: undefined }

test('vent ladder climb places rung ticks at a fixed spacing and dismount lands softly', () => {
  const feedback = new VentFeedback()
  const rungs = []
  for (let i = 0; i < 40; i++) {
    for (const cue of feedback.step({ ...noEvents, climbed: 0.05 }, true, 0, 0, 0)) {
      if (cue.kind === 'rung') rungs.push(cue)
    }
  }
  assert.equal(rungs.length, Math.floor((40 * 0.05 + VENT_RUNG_SPACING / 2) / VENT_RUNG_SPACING))
  assert.ok(rungs.every(cue => Math.abs(cue.pan) <= 0.1201 && cue.variant >= 0 && cue.variant <= 3))
  assert.ok(rungs.some(cue => cue.pan > 0) && rungs.some(cue => cue.pan < 0))

  const landing = feedback.step({ ...noEvents, dismountedLadder: true, ladderDismount: 'top' }, true, 1, 1.15, 2)
  assert.equal(landing.length, 1)
  const cue = landing[0]
  assert.equal(cue.kind, 'landing')
  assert.equal(cue.trauma, VENT_LANDING_TRAUMA)
  assert.equal(cue.trauma, 0, 'the hatch landing must not jolt the camera')
  assert.equal(cue.dip, 0, 'the hatch landing must not dip the camera')
  assert.equal(cue.dust, VENT_LANDING_DUST)
  assert.ok(cue.y === 1.15 && cue.x === 1 && cue.z === 2)

  assert.deepEqual(
    feedback.step({ ...noEvents, dismountedLadder: true, ladderDismount: 'bottom' }, true, 1, 0, 2),
    [],
  )
  assert.deepEqual(
    feedback.step({ ...noEvents, dismountedLadder: true, ladderDismount: 'top' }, false, 1, 1.15, 2),
    [],
  )
})

test('vent interior floor is metal only on the raised passage', () => {
  configureWorld('level0', 42)
  const shaft = currentVentShaft()
  const cx = (shaft.x0 + shaft.x1) / 2
  assert.equal(inVentInterior(cx, shaft.topY, shaft.landingZ), true)
  assert.equal(inVentInterior(cx, shaft.topY, ventShellStartZ(shaft) + 0.1), true)
  assert.equal(inVentInterior(cx, 0, shaft.landingZ), false)
  assert.equal(inVentInterior(cx, shaft.topY, ventRoofEndZ(shaft) + 0.4), false)
  assert.equal(inVentInterior(shaft.x1 + 0.4, shaft.topY, shaft.landingZ), false)
})

test('camera shake overlaps trauma, ignores strength at zero and decays to rest', () => {
  const shake = new CameraShake()
  shake.add(0.4)
  shake.add(0.4)
  assert.equal(shake.trauma, 0.8)
  const active = shake.update(0.02, 1)
  assert.ok(Math.abs(active.x) + Math.abs(active.y) + Math.abs(active.z) + Math.abs(active.roll) > 0)

  const zero = shake.update(0.02, 0)
  assert.deepEqual(zero, { x: 0, y: 0, z: 0, roll: 0 })
  assert.ok(shake.trauma < 0.8 && shake.trauma > 0, 'trauma still decays while shake strength is zero')

  shake.reset()
  assert.equal(shake.trauma, 0)
  shake.add(1)
  for (let i = 0; i < 100; i++) shake.update(1 / CAMERA_SHAKE_DECAY, 1)
  assert.equal(shake.trauma, 0)
  assert.deepEqual(shake.update(1, 1), { x: 0, y: 0, z: 0, roll: 0 })
})

test('dust puffs spawn at the impact, settle back out of view and share one draw call', () => {
  const puffs = createDustPuffs(8)
  const attr = puffs.points.geometry.getAttribute('position')
  puffs.burst(1, 2, 3, 8)
  let visible = 0
  for (let i = 0; i < attr.count; i++) {
    if (attr.getY(i) > -100) {
      visible++
      assert.ok(Math.hypot(attr.getX(i) - 1, attr.getZ(i) - 3) < 0.3)
      assert.ok(attr.getY(i) >= 2 && attr.getY(i) <= 2.2)
    }
  }
  assert.equal(visible, 8)
  puffs.update(2)
  for (let i = 0; i < attr.count; i++) assert.equal(attr.getY(i), -999)
  puffs.dispose()
})

test('metal vent floor uses alloy footsteps instead of carpet cues', () => {
  const cues: string[] = []
  const mix = {
    cue(name: string) { cues.push(name) },
    squelch() {},
    listen() {},
    loop() {},
    finishFrame() {},
    thump() {},
  } as unknown as Mixer
  const ambience = new Level0Ambience(mix)
  ambience.travel(
    { x: 0, y: 1.15, z: 0 },
    { x: 1.8, y: 1.15, z: 0 },
    true,
    { moved: 1.8, jumped: false, sprinting: false },
    'metal',
    0.45,
  )
  assert.equal(cues.length, 1)
  assert.match(cues[0], /^alloy[0-3]$/)
})

test('Being attack and capture recovery add camera trauma that respects shake strength', async () => {
  const { readFileSync } = await import('node:fs')
  const { HIT_TRAUMA } = await import('../src/level0/game/camera-shake')
  const source = readFileSync('src/level0/main.ts', 'utf8')
  assert.match(source, /entityState\.cue === 'attack'\) \{[\s\S]{0,160}cameraShakeState\.add\(HIT_TRAUMA\)/)
  assert.match(source, /trace\('recover'\)\s+respawn\(\)\s+cameraShakeState\.add\(HIT_TRAUMA \* 0\.6\)/)
  const shake = new CameraShake()
  shake.add(HIT_TRAUMA)
  assert.ok(Math.abs(shake.update(0.02, 1).y) > 0)
  shake.reset()
  shake.add(HIT_TRAUMA)
  assert.deepEqual(shake.update(0.02, 0), { x: 0, y: 0, z: 0, roll: 0 })
})
