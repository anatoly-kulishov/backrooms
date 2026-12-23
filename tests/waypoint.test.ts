import assert from 'node:assert/strict'
import test from 'node:test'
import { copy } from '../src/app/content/i18n'
import { resolveWaypoint, waypointHiddenByRange, type WaypointState } from '../src/level0/game/waypoint'

const base: WaypointState = {
  stage: false,
  signals: [],
  sealed: false,
  radioOn: false,
  crtOn: false,
  voice: { x: 1, z: 2 },
  screen: { x: 30, z: -40 },
  radio: { x: 5, z: 6 },
  crt: { x: 7, z: 8 },
  exit: { x: 9, z: 10 },
}

test('waypoint follows progress in order from voice to screen to the exit', () => {
  assert.deepEqual(resolveWaypoint(base), { id: 'voice', x: 1, z: 2, label: 'useVoice' })
  assert.deepEqual(resolveWaypoint({ ...base, signals: ['voice'] }), {
    id: 'screen', x: 30, z: -40, label: 'useSignalTv',
  })
})

test('recorded screen keeps the exit as the target without renaming it for danger', () => {
  const state: WaypointState = { ...base, signals: ['voice', 'screen'] }
  assert.deepEqual(resolveWaypoint(state), { id: 'exit', x: 9, z: 10, label: 'objectiveSeal' })
  assert.equal(Object.hasOwn(copy.en, 'farWaypoint'), false)
  assert.equal(Object.hasOwn(copy.ru, 'farWaypoint'), false)
})

test('sealed loop points at the radio, then the TV, then the exit', () => {
  const sealed: WaypointState = { ...base, signals: ['voice', 'screen'], sealed: true }
  assert.deepEqual(resolveWaypoint(sealed), { id: 'radio', x: 5, z: 6, label: 'waypointRadio' })
  assert.deepEqual(resolveWaypoint({ ...sealed, radioOn: true }), {
    id: 'crt', x: 7, z: 8, label: 'waypointCrt',
  })
  assert.deepEqual(resolveWaypoint({ ...sealed, radioOn: true, crtOn: true }), {
    id: 'exit', x: 9, z: 10, label: 'objectiveExit',
  })
})

test('stage and survival targets stay outside Level 0 progress', () => {
  assert.equal(resolveWaypoint({ ...base, stage: true }), undefined)
})

test('label and distance hide together at the same range threshold', () => {
  assert.equal(waypointHiddenByRange(15.9, 0, 0), true)
  assert.equal(waypointHiddenByRange(16, 0, 0), false)
  assert.equal(waypointHiddenByRange(7.9, 20, 20), true)
  assert.equal(waypointHiddenByRange(8, 20, 20), false)
})

test('waypoint copy exists in both languages', () => {
  for (const key of ['objectiveSeal', 'objectiveExit', 'waypointRadio', 'waypointCrt', 'useVoice', 'useSignalTv'] as const) {
    assert.ok(copy.en[key].trim(), `en ${key}`)
    assert.ok(copy.ru[key].trim(), `ru ${key}`)
  }
})
