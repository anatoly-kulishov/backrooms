import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, Mesh, Scene, Texture, Vector3 } from 'three'
import { createGltfLoader } from '../src/engine/render/gltf'
import { CELL, CEILING, WALL } from '../src/level0/plan'
import {
  buildLevel0SetPieces,
  level0SetPieceSolids,
  loadLevel0SetPieceAssets,
  SETPIECE_MODEL_URLS,
  setPieceSpots,
  type SetPieceAssets,
} from '../src/level0/set-pieces'

const loader = createGltfLoader().register(() => ({
  name: 'EXT_texture_webp',
  loadTexture: async () => new Texture(),
}))

/** Load the optimized runtime GLBs from disk, matching the browser prop cache. */
async function loadAssets(mobile = false): Promise<SetPieceAssets> {
  const entries = await Promise.all(
    (Object.entries(SETPIECE_MODEL_URLS) as Array<[keyof SetPieceAssets, string]>).map(async ([key, url]) => {
      const path = `public${mobile ? '/mobile' + url : url}`
      const bytes = readFileSync(path)
      const gltf = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
      return [key, gltf.scene] as const
    }),
  )
  return Object.fromEntries(entries) as SetPieceAssets
}

let assetsPromise: Promise<SetPieceAssets> | undefined
function assets() {
  assetsPromise ??= loadAssets()
  return assetsPromise
}

function boxOf(object: ReturnType<Scene['getObjectByName']>) {
  assert.ok(object)
  object.updateMatrixWorld(true)
  return new Box3().setFromObject(object)
}

function trianglesIn(object: ReturnType<Scene['getObjectByName']>) {
  assert.ok(object)
  let triangles = 0
  object.traverse(part => {
    if (!(part instanceof Mesh)) return
    const geometry = part.geometry
    triangles += Math.floor(
      (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3,
    )
  })
  return triangles
}

test('Level 0 carries the ladder hatch, furniture pile, hazmat pair and footprints', async () => {
  const scene = new Scene()
  const pieces = buildLevel0SetPieces(scene, await assets())
  assert.equal(typeof pieces.update, 'function')

  const hatch = boxOf(scene.getObjectByName('set-ladder-hatch'))
  const hatchCellX = 4 * CELL
  const hatchCellZ = 2 * CELL
  const wallFace = hatchCellX - CELL / 2 + WALL
  assert.ok(hatch.min.x >= wallFace - 0.02, `hatch stays on the west wall face ${hatch.min.x}..${hatch.max.x}`)
  assert.ok(hatch.max.x <= wallFace + 0.75, 'hatch does not reach into the room')
  assert.ok(hatch.min.y >= 0 && hatch.max.y <= CEILING, `hatch height ${hatch.min.y}..${hatch.max.y}`)
  assert.ok(Math.abs((hatch.min.z + hatch.max.z) / 2 - hatchCellZ) < 0.02)

  const pile = boxOf(scene.getObjectByName('set-furniture-pile'))
  const pileSize = pile.getSize(new Vector3())
  const pileCellX = 5 * CELL
  assert.ok(pile.min.x > pileCellX - CELL / 2 && pile.max.x < pileCellX + CELL / 2)
  assert.ok(pile.min.z > -CELL / 2 && pile.max.z < CELL / 2)
  assert.ok(pile.min.y > -0.12 && pile.max.y < CEILING, `pile vertical bounds ${pile.min.y}..${pile.max.y}`)
  assert.ok(pileSize.x > 1 && pileSize.x < 2.2, `pile width ${pileSize.x}`)
  assert.ok(pileSize.z > 1.5 && pileSize.z < 2.6, `pile depth ${pileSize.z}`)
  const pileTriangles = trianglesIn(scene.getObjectByName('set-furniture-pile'))
  assert.ok(pileTriangles > 300 && pileTriangles < 12_000, `pile triangles ${pileTriangles}`)

  const hazmat = boxOf(scene.getObjectByName('set-hazmat-pair'))
  const hazmatHeight = hazmat.max.y - hazmat.min.y
  assert.ok(Math.abs(hazmat.min.y) < 0.08, `hazmat floor contact ${hazmat.min.y}`)
  assert.ok(hazmatHeight > 1.6 && hazmatHeight < 2.05, `hazmat height ${hazmatHeight}`)

  const prints = scene.getObjectByName('set-footprints')
  assert.ok(prints)
  assert.equal(trianglesIn(prints), 144)
  const printBox = boxOf(prints)
  assert.ok(printBox.min.x > CELL - CELL / 2 && printBox.max.x < CELL + CELL / 2)
  assert.ok(printBox.min.z > CELL - CELL / 2 && printBox.max.z < CELL + CELL / 2)
  assert.ok(printBox.max.y < 0.05)

  // The pair walks a visible route with animated limbs, and the TV emission breathes.
  const pair = scene.getObjectByName('set-hazmat-pair')
  const leader = pair?.children[0]
  assert.ok(leader)
  const before = leader.position.clone()
  const boneQuats = (root: NonNullable<typeof leader>) => {
    const values: number[] = []
    root.traverse(part => {
      if ((part as { isBone?: boolean }).isBone) values.push(...part.quaternion.toArray())
    })
    return values
  }
  const bonesBefore = boneQuats(leader)
  assert.ok(bonesBefore.length > 0)
  let tvBefore = 0
  scene.traverse(part => {
    if (part instanceof Mesh && part.material instanceof Object && 'emissiveIntensity' in part.material) {
      const material = part.material as { color?: { getHexString(): string }; emissiveIntensity?: number }
      if (material.color?.getHexString() === '12120f') tvBefore = material.emissiveIntensity ?? 0
    }
  })
  pieces.update(1.3)
  assert.ok(leader.position.distanceTo(before) > 0.2, 'hazmat pair should move')
  assert.ok(Math.abs(leader.position.x - 4 * CELL) <= CELL / 2 - WALL)
  assert.ok(Math.abs(leader.position.z - CELL) <= CELL / 2 - WALL)
  assert.ok(setPieceSpots.hazmat.a.x !== setPieceSpots.hazmat.b.x)
  assert.notDeepEqual(boneQuats(leader), bonesBefore, 'hazmat limbs should animate')
  let tvAfter = tvBefore
  scene.traverse(part => {
    if (part instanceof Mesh && part.material instanceof Object && 'emissiveIntensity' in part.material) {
      const material = part.material as { color?: { getHexString(): string }; emissiveIntensity?: number }
      if (material.color?.getHexString() === '12120f') tvAfter = material.emissiveIntensity ?? 0
    }
  })
  assert.notEqual(tvAfter, tvBefore)
})

test('hazmat pair keeps separate lanes and stops to face a nearby player', async () => {
  const scene = new Scene()
  const pieces = buildLevel0SetPieces(scene, await assets())
  const livePair = scene.getObjectByName('set-hazmat-pair')
  assert.ok(livePair)
  const liveLeader = livePair.children[0]
  const liveFollower = livePair.children[1]
  let time = 0
  let minGap = Infinity
  for (let i = 0; i < 300; i++) {
    time += 0.05
    pieces.update(time)
    minGap = Math.min(minGap, liveLeader.position.distanceTo(liveFollower.position))
  }
  assert.ok(minGap > 0.9, `hazmat walkers overlap at ${minGap.toFixed(2)} m`)

  const viewer = { x: 4 * CELL, z: CELL }
  for (let i = 0; i < 80; i++) {
    time += 0.05
    pieces.update(time, false, viewer)
  }
  const heldLeader = liveLeader.position.clone()
  const heldFollower = liveFollower.position.clone()
  for (let i = 0; i < 20; i++) {
    time += 0.05
    pieces.update(time, false, viewer)
  }
  assert.ok(liveLeader.position.distanceTo(heldLeader) < 0.05, 'leader should stop near player')
  assert.ok(liveFollower.position.distanceTo(heldFollower) < 0.05, 'follower should stop near player')
  for (const figure of [liveLeader, liveFollower]) {
    const dx = viewer.x - figure.position.x
    const dz = viewer.z - figure.position.z
    const distance = Math.hypot(dx, dz)
    const facing = (Math.sin(figure.rotation.y) * dx + Math.cos(figure.rotation.y) * dz) / distance
    assert.ok(facing > 0.9, `walker should face player, dot ${facing.toFixed(2)}`)
  }

  const away = { x: 4 * CELL + 20, z: CELL + 20 }
  const resumeFrom = liveLeader.position.clone()
  for (let i = 0; i < 60; i++) {
    time += 0.05
    pieces.update(time, false, away)
  }
  assert.ok(liveLeader.position.distanceTo(resumeFrom) > 0.15, 'walkers resume after player leaves')
  assert.ok(liveLeader.position.distanceTo(liveFollower.position) > 0.9)
})

test('set pieces stay within low-end draw call and triangle budgets', async () => {
  const scene = new Scene()
  buildLevel0SetPieces(scene, await assets())
  let meshes = 0
  let triangles = 0
  const materials = new Set<unknown>()
  scene.traverse(part => {
    if (!(part instanceof Mesh)) return
    meshes++
    const geometry = part.geometry
    triangles += Math.floor(
      (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3,
    )
    const list = Array.isArray(part.material) ? part.material : [part.material]
    for (const material of list) materials.add(material)
  })
  assert.ok(meshes <= 18, `set piece draw calls ${meshes}`)
  assert.ok(materials.size <= 10, `set piece materials ${materials.size}`)
  assert.ok(triangles <= 24_000, `set piece triangles ${triangles}`)
  const hazmat = scene.getObjectByName('set-hazmat-pair')
  assert.ok(hazmat)
  let hazmatMeshes = 0
  hazmat.traverse(part => { if (part instanceof Mesh) hazmatMeshes++ })
  assert.equal(hazmatMeshes, 9, 'two rigged walkers plus the shared flight case')
})

test('set piece colliders cover the ladder foot and the whole pile', async () => {
  const solids = level0SetPieceSolids()
  assert.equal(solids.length, 2)
  assert.ok(solids.every(solid => solid[6] === 'prop'))

  const [ladder, pile] = solids
  const wallFace = 4 * CELL - CELL / 2 + WALL
  assert.ok(ladder[0] - ladder[3] / 2 >= wallFace - 0.02, 'ladder collider stays off the wall')
  assert.ok(ladder[0] + ladder[3] / 2 <= wallFace + 0.7, 'ladder collider covers the foot only')
  assert.ok(Math.abs(ladder[2] - 2 * CELL) <= 0.05)
  assert.ok(ladder[1] - ladder[4] / 2 <= 0.1 && ladder[1] + ladder[4] / 2 >= 1.7)

  const scene = new Scene()
  buildLevel0SetPieces(scene, await assets())
  const bounds = boxOf(scene.getObjectByName('set-furniture-pile'))
  assert.ok(pile[0] - pile[3] / 2 <= bounds.min.x + 0.05, 'pile collider left')
  assert.ok(pile[0] + pile[3] / 2 >= bounds.max.x - 0.05, 'pile collider right')
  assert.ok(pile[2] - pile[5] / 2 <= bounds.min.z + 0.05, 'pile collider south')
  assert.ok(pile[2] + pile[5] / 2 >= bounds.max.z - 0.05, 'pile collider north')
  assert.ok(pile[1] - pile[4] / 2 <= bounds.min.y + 0.1, 'pile collider base')
  assert.ok(pile[1] + pile[4] / 2 >= bounds.max.y - 0.05, 'pile collider top')
  // Keep a walkable ring around the mound inside cell (5,0).
  assert.ok(pile[0] - pile[3] / 2 > 5 * CELL - CELL / 2 + 1)
  assert.ok(pile[0] + pile[3] / 2 < 5 * CELL + CELL / 2 - 1)
  assert.ok(pile[2] - pile[5] / 2 > -CELL / 2 + 1)
  assert.ok(pile[2] + pile[5] / 2 < CELL / 2 - 1)
})

test('set piece model loader resolves all runtime assets from disk', async () => {
  const byUrl = await loadLevel0SetPieceAssets(async url => {
    const bytes = readFileSync('public' + url)
    return (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene
  })
  assert.deepEqual(Object.keys(byUrl).sort(), ['hatch', 'hazmat', 'hazmatCase', 'ladder', 'pile'])
  const mobile = await loadAssets(true)
  for (const key of Object.keys(byUrl) as Array<keyof SetPieceAssets>) {
    assert.ok(byUrl[key].isObject3D)
    assert.ok(mobile[key].isObject3D)
  }
})
