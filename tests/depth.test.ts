import test from 'node:test'
import assert from 'node:assert/strict'
import { configureWorld } from '../src/level0/world/world'
import { depthStage } from '../src/level0/world/depth'
import { generatedFurnitureLayout } from '../src/level0/world/procedural'

test('six progressively buried workstations survive chunk allocation on every route', () => {
  const routes = new Set<string>()
  for (let seed = 0; seed < 100; seed++) {
    const world = configureWorld('level0', seed)
    routes.add(JSON.stringify(world.route))
    const stages = []
    let previous = 1
    for (const cell of world.route) {
      const items = generatedFurnitureLayout(...cell)
      if (!items.length || items[0].type === 'crt') continue
      assert.deepEqual(items.map(item => item.type), ['table', 'chair'])
      stages.push(depthStage(...cell))
      assert.ok(items[0].y < previous)
      previous = items[0].y
    }
    assert.deepEqual(stages, [0, 1, 2, 3, 4, 5])
  }
  assert.equal(routes.size, 6)
})
