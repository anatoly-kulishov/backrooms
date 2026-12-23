import assert from 'node:assert/strict'
import test from 'node:test'
import { BoxGeometry, Mesh, MeshBasicMaterial, Scene } from 'three'
import { campaignLevels } from '../src/app/campaign/campaign'
import { GENERATOR_VERSION } from '../src/shared/run-report'
import { allLevelDefinitions, levelDefinition } from '../src/level0/world/level-definitions'

test('level definitions expose a lazy module, save schema and asset manifest', async () => {
  assert.deepEqual(allLevelDefinitions().map(def => def.id), [...campaignLevels])
  for (const id of campaignLevels) {
    const definition = levelDefinition(id)
    assert.equal(definition.id, id)
    assert.equal(typeof definition.title, 'string')
    assert.ok(definition.title.length > 0)
    const assets = definition.assets
    assert.ok(
      assets.stills.length + assets.models.length + assets.textures.length + assets.props.length > 0,
      `${id} has assets`,
    )
    assert.equal(definition.saveVersion, GENERATOR_VERSION)
    const valid = { levelId: id, version: GENERATOR_VERSION, seed: 42, elapsed: 1, checkpoint: 'stop' }
    assert.equal(definition.saveSchema.safeParse(valid).success, true)
    assert.equal(definition.saveSchema.safeParse({ ...valid, elapsed: -1 }).success, false)
  }
  const first = await levelDefinition('level1').load()
  const second = await levelDefinition('level1').load()
  assert.equal(first, second, 'dynamic module is cached per level')
  assert.equal(typeof first.build, 'function')
  assert.equal(typeof (await levelDefinition('level0').load()).build, 'function')
})

test('disposing a level releases scene meshes and clears the scene', () => {
  const scene = new Scene()
  const geometry = new BoxGeometry(1, 1, 1)
  const material = new MeshBasicMaterial()
  scene.add(new Mesh(geometry, material))
  let geometryDisposed = false
  let materialDisposed = false
  geometry.dispose = () => { geometryDisposed = true }
  material.dispose = () => { materialDisposed = true }
  levelDefinition('level0').dispose(scene)
  assert.equal(scene.children.length, 0)
  assert.equal(geometryDisposed, true)
  assert.equal(materialDisposed, true)
})
