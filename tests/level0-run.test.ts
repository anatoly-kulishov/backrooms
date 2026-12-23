import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene } from 'three'
import { Level0Run, canExitLevel, doorRefusal, formatRunTime } from '../src/level0/game/run'
import { buildLevel0Interactables } from '../src/level0/game/interact'
import { createLevel0Nav } from '../src/level0/game/nav'
import { CELL } from '../src/level0/world/plan'
import { level0Wing } from '../src/level0/world/layout'

test('ending requires a sealed loop, powered radio and powered CRT', () => {
  const run = new Level0Run()
  assert.equal(canExitLevel(false, true, true), false)
  assert.equal(canExitLevel(true, false, true), false)
  assert.equal(canExitLevel(true, true, false), false)
  assert.equal(run.update(false, true, true), false)
  assert.equal(run.exitReady, false)
  assert.equal(run.update(true, true, true), true)
  assert.equal(run.exitReady, true)
  assert.equal(run.update(true, true, true), false, 'ending signal is announced once')
  assert.equal(run.update(true, false, true), false)
  assert.equal(run.exitReady, false)
})

test('existing radio and CRT props satisfy the ending goal', () => {
  const interact = buildLevel0Interactables(new Scene())
  const run = new Level0Run()
  assert.equal(run.update(true, interact.isOn('radio'), interact.isOn('crt')), false)
  interact.use('radio')
  assert.equal(run.update(true, interact.isOn('radio'), interact.isOn('crt')), false)
  interact.use('crt')
  assert.equal(run.update(true, interact.isOn('radio'), interact.isOn('crt')), true)
})

test('missed rare events do not create an ending dead end', () => {
  const run = new Level0Run()
  run.tick(42)
  run.visit(0, 0)
  run.visit(CELL, 0)
  assert.equal(run.update(true, true, true), true)
  assert.deepEqual(run.finish(), { elapsed: 42, rooms: 2, events: 0 })
})

test('sealed loop still leaves a route back to the start room', () => {
  const nav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  const route = nav.findPath([0, 2], [0, 0], true)
  assert.ok(route && route.length >= 3)
})

test('restart clears ending readiness and run statistics', () => {
  const run = new Level0Run()
  run.tick(90)
  run.visit(0, 0)
  run.visit(2 * CELL, CELL)
  run.recordEvent()
  run.update(true, true, true)
  run.finish()
  run.reset()
  assert.equal(run.exitReady, false)
  assert.deepEqual(run.snapshot(), { elapsed: 0, rooms: 0, events: 0 })
  run.tick(5)
  run.visit(0, 0)
  assert.equal(run.update(true, true, true), true)
  assert.deepEqual(run.snapshot(), { elapsed: 5, rooms: 1, events: 0 })
})

test('run time formatting is deterministic', () => {
  assert.equal(formatRunTime(0), '00:00')
  assert.equal(formatRunTime(9.9), '00:09')
  assert.equal(formatRunTime(65), '01:05')
  assert.equal(formatRunTime(3600), '60:00')
})

test('tape door refusal names remaining signal, gate or power requirements', () => {
  assert.equal(doorRefusal(0, false, false, false), 'signalNeed')
  assert.equal(doorRefusal(1, false, false, false), 'signalNeed')
  assert.equal(doorRefusal(2, false, true, true), 'turnAway')
  assert.equal(doorRefusal(2, true, false, false), 'doorNeedPower')
  assert.equal(doorRefusal(2, true, true, false), 'doorNeedCrt')
  assert.equal(doorRefusal(3, true, false, true), 'doorNeedRadio')
})
