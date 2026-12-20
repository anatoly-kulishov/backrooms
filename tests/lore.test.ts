import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene } from 'three'
import {
  LEVEL0_LORE,
  REALITY_EXIT_ID,
  SURVIVOR_ID,
  TRUTH_LORE_IDS,
  buildLevel0Lore,
  canUseRealityExit,
  loreById,
  loreInteractId,
  realExitProgress,
} from '../src/level0/lore'
import { buildLevel0Interactables } from '../src/level0/interact'
import { Level0Run } from '../src/level0/run'
import { configureWorld, GENERATOR_VERSION } from '../src/level0/world'
import { isCampaignProgress } from '../src/app/campaign'
import { loreEntries } from '../src/shared/run-report'

test('lore records cover the core and wing and build human-readable props', () => {
  assert.deepEqual(LEVEL0_LORE.map(item => item.id).sort(), [...loreEntries].sort())
  const scene = new Scene()
  const before = scene.children.length
  const built = buildLevel0Lore(scene)
  assert.ok(scene.children.length >= before + 10)
  built.pulse(1.2)
  for (const item of LEVEL0_LORE) {
    assert.ok(loreById(item.id))
    assert.ok(Math.abs(item.x) < 35 && Math.abs(item.z) < 15, item.id)
    assert.ok(item.radius >= 2 && item.radius <= 3)
    assert.equal(loreInteractId(item.id), 'lore-' + item.id)
  }
  assert.equal(realExitProgress(['meg-notice']), 1)
  assert.equal(canUseRealityExit(['meg-notice', 'async-log']), false)
  assert.equal(canUseRealityExit([...TRUTH_LORE_IDS]), true)
})

test('reading records fills the journal once and survives save/load', () => {
  const world = configureWorld('level0', 42)
  const interact = buildLevel0Interactables(new Scene())
  const game = new Level0Run()
  const item = LEVEL0_LORE.find(entry => entry.id === 'meg-notice')!
  assert.ok(interact.position(loreInteractId(item.id)))
  const result = interact.use(loreInteractId(item.id))
  assert.equal(result.kind, 'lore')
  assert.equal(result.message, 'loreFound')
  assert.equal(interact.use(loreInteractId(item.id)).message, 'loreAlready')
  assert.equal(game.collectLore(item.id), true)
  assert.equal(game.collectLore(item.id), false)
  assert.deepEqual(game.lore, ['meg-notice'])
  const saved = { ...world, ...game.saveStats(), checkpoint: 'spawn' }
  assert.equal(isCampaignProgress(saved, 'level0'), true)
  assert.equal(isCampaignProgress({ ...saved, lore: ['not-a-record'] } as never, 'level0'), false)
  const reloaded = new Level0Run()
  reloaded.loadStats(saved)
  assert.deepEqual(reloaded.lore, ['meg-notice'])
  assert.equal(reloaded.log.some(entry => entry.event === 'loreMeg'), true)
  interact.reset()
  assert.equal(interact.use(loreInteractId(item.id)).message, 'loreFound')
})

test('white door stays locked until the three truth records, then opens the reality ending', () => {
  const world = configureWorld('level0', 42)
  const interact = buildLevel0Interactables(new Scene())
  assert.ok(interact.position(REALITY_EXIT_ID))
  assert.equal(interact.hint(REALITY_EXIT_ID), 'useRealityExit')
  const locked = interact.use(REALITY_EXIT_ID)
  assert.equal(locked.kind, 'exit')
  assert.equal(locked.on, false)
  assert.equal(locked.message, 'realityLocked')
  for (const id of TRUTH_LORE_IDS) interact.use(loreInteractId(id))
  const open = interact.use(REALITY_EXIT_ID)
  assert.equal(open.on, true)
  assert.equal(open.message, 'realityExit')
  const game = new Level0Run()
  for (const id of TRUTH_LORE_IDS) game.collectLore(id)
  const hud = game.hud(world, false, false, false)
  const report = game.report(world, hud, 'escaped', true)
  assert.equal(report.realExit, true)
  assert.ok(report.badges.includes('returned'))
  const normal = game.report(world, hud, 'escaped')
  assert.equal(normal.realExit, undefined)
  assert.equal(normal.badges.includes('returned'), false)
})

test('survivor is a talkable spot with looping lines', () => {
  const interact = buildLevel0Interactables(new Scene())
  const point = interact.position(SURVIVOR_ID)
  assert.ok(point)
  assert.equal(interact.hint(SURVIVOR_ID), 'talkSurvivor')
  const result = interact.use(SURVIVOR_ID)
  assert.equal(result.kind, 'npc')
  assert.equal(result.message, 'talkSurvivor')
  assert.ok(GENERATOR_VERSION > 0)
})
