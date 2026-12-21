import assert from 'node:assert/strict'
import test from 'node:test'
import { createStagePlan, type StageId } from '../src/level0/stage-plan'
import { STAGE_CONTENT, stageContent } from '../src/level0/stage-content'

test('stage content rows match each generated stage plan', () => {
  const ids: StageId[] = ['level1', 'level2', 'poolrooms', 'level3', 'level4']
  assert.deepEqual(Object.keys(STAGE_CONTENT).sort(), [...ids].sort())
  for (const id of ids) {
    const plan = createStagePlan(id, 42)
    const content = stageContent(id)
    const actions = new Set(plan.actions.map(action => action.id))
    for (const action of content.required) assert.ok(actions.has(action), `${id}: required ${action}`)
    for (const action of content.gateControls) assert.ok(actions.has(action), `${id}: gate control ${action}`)
    for (const action of content.defaultOn) assert.ok(actions.has(action), `${id}: default ${action}`)
    assert.ok(content.gateControls.length >= plan.gates.length, `${id}: control for every gate`)
  }
})
