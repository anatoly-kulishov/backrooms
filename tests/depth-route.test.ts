import test from 'node:test'
import assert from 'node:assert/strict'
import { depthStage } from '../src/level0/world/depth'
import { screenNoclipHit } from '../src/level0/game/noclip'
import { CELL } from '../src/level0/world/plan'
import { storyCrtItem } from '../src/level0/world/procedural'
import { configureWorld } from '../src/level0/world/world'

test('the signal route crosses every depth phase and folds only from the front of the CRT', () => {
  for (let seed = 0; seed < 100; seed++) {
    const world = configureWorld('level0', seed)
    assert.deepEqual([...new Set(world.route.map(cell => depthStage(...cell)))], [0, 1, 2, 3, 4, 5])
    const { x, z } = storyCrtItem()
    const front = { x, z: z + 0.72 }
    assert.equal(screenNoclipHit(front, 1), undefined)
    assert.equal(screenNoclipHit({ x, z: z - 0.5 }, -1), undefined)
    assert.equal(screenNoclipHit({ x: x + 1, z: front.z }, -1), undefined)
    const landing = screenNoclipHit(front, -1)?.exit
    assert.ok(landing)
    assert.equal(world.storyIndex(Math.round(landing.x / CELL), Math.round(landing.z / CELL)), world.route.length - 6)
  }
})
