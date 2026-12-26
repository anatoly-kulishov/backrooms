import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Scene, Texture, Vector3 } from 'three'
import { createGltfLoader } from '../src/engine/render/gltf'
import { level0Layout, level0Wing } from '../src/level0/world/layout'
import { createLevel0Nav } from '../src/level0/game/nav'
import { CELL, CEILING, WALL, level0Spawn, noclip } from '../src/level0/world/plan'
import { corridorLow } from '../src/level0/world/procedural'
import {
  buildLevel0SetPieces,
  level0SetPieceSolids,
  loadLevel0SetPieceAssets,
  SETPIECE_MODEL_URLS,
  setPieceSpots,
  type SetPieceAssets,
} from '../src/level0/render/set-pieces'
import {
  LEVEL0_VENT_EXIT_LADDER,
  LEVEL0_VENT_LADDER,
  VENT_ROOF_END_Z,
  VENT_SHAFT,
  ventExitLadderX,
  ventExitLadderZ,
  ventExitWallZ,
  ventRoofEndZ,
  ventRoofTop,
  ventShaftSolids,
  ventShellStartZ,
} from '../src/level0/render/set-piece-solids'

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

function navigation() {
  return createLevel0Nav(level0Wing.cells, level0Wing.links, {
    allowCell: (x, z) => !corridorLow(x, z),
    radius: 0.3,
    obstacleMargin: 0.28,
    furnitureMargin: 0.35,
  })
}

function build(scene: Scene, pieces: SetPieceAssets) {
  return buildLevel0SetPieces(scene, navigation(), pieces)
}

function boxOf(object: ReturnType<Scene['getObjectByName']>) {
  assert.ok(object)
  object.updateMatrixWorld(true)
  return new Box3().setFromObject(object)
}

function ladderInstanceBounds(scene: Scene) {
  const boxes = [new Box3(), new Box3()]
  const matrix = new Matrix4()
  scene.traverse(part => {
    if (!(part instanceof InstancedMesh) || part.name !== 'set-ladder-mesh') return
    part.geometry.computeBoundingBox()
    const geoBox = part.geometry.boundingBox
    assert.ok(geoBox)
    assert.equal(part.count, boxes.length)
    for (let i = 0; i < part.count; i++) {
      part.getMatrixAt(i, matrix)
      boxes[i].union(geoBox.clone().applyMatrix4(matrix))
    }
  })
  return boxes
}

function ladderBounds(scene: Scene) {
  const box = new Box3()
  for (const part of ladderInstanceBounds(scene)) box.union(part)
  return box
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

test('Level 0 carries the ladder tunnel, furniture pile, hazmat pair and footprints', async () => {
  const scene = new Scene()
  const wallpaper = new Texture()
  const carpet = new Texture()
  const ceiling = new Texture()
  const wallMaterial = new MeshStandardMaterial({ map: wallpaper, color: '#f8e6a2', roughness: 0.95 })
  const floorMaterial = new MeshStandardMaterial({ map: carpet, color: '#e8d9a8', roughness: 1 })
  const ceilMaterial = new MeshStandardMaterial({ map: ceiling, color: '#fff0cc', roughness: 1 })
  const pieces = buildLevel0SetPieces(
    scene, navigation(), await assets(), wallMaterial, floorMaterial, ceilMaterial,
  )
  assert.equal(typeof pieces.update, 'function')

  const ladder = ladderBounds(scene)
  const [entryLadder, exitLadder] = ladderInstanceBounds(scene)
  const hatchCenterX = (VENT_SHAFT.x0 + VENT_SHAFT.x1) / 2
  const ladderFace = VENT_SHAFT.x1 + VENT_SHAFT.wall
  assert.ok(Math.abs((exitLadder.min.x + exitLadder.max.x) / 2 - hatchCenterX) < 0.06, 'exit ladder is centered under its hatch')
  assert.ok(exitLadder.min.x > VENT_SHAFT.x0 && exitLadder.max.x < VENT_SHAFT.x1, 'exit ladder fits inside the hatch width')
  assert.ok(Math.abs((entryLadder.min.z + entryLadder.max.z) / 2 - VENT_SHAFT.landingZ) < 0.06, 'entry ladder is centered under the landing opening')
  assert.ok(entryLadder.max.z < ventRoofEndZ(VENT_SHAFT), 'entry ladder fits inside the opening width')
  assert.ok(ladder.max.x >= ladderFace - 0.02, 'entry ladder stays off the east face of the shaft')
  assert.ok(ladder.max.x <= ladderFace + 0.9, 'entry ladder does not reach deep into the room')
  assert.ok(ladder.min.y >= 0 && ladder.max.y <= CEILING, `ladder height ${ladder.min.y}..${ladder.max.y}`)
  assert.ok(Math.abs(ladder.max.y - VENT_SHAFT.topY) < 0.03, `ladder ends at the hatch sill, got ${ladder.max.y}`)
  assert.ok(ladder.max.y < ventRoofTop(VENT_SHAFT), 'ladders stop below the hatch top')
  assert.equal(LEVEL0_VENT_EXIT_LADDER.x, ventExitLadderX(VENT_SHAFT))
  assert.equal(LEVEL0_VENT_EXIT_LADDER.x, hatchCenterX)
  assert.ok(ladder.min.z < ventExitWallZ(VENT_SHAFT), 'exit ladder hangs into the north room')
  assert.equal(VENT_SHAFT.ladderZ, VENT_SHAFT.landingZ, 'entry ladder stands under the opening center')
  assert.equal(LEVEL0_VENT_LADDER.x, VENT_SHAFT.ladderX)
  assert.equal(LEVEL0_VENT_LADDER.topSpot?.y, VENT_SHAFT.topY)
  assert.equal(LEVEL0_VENT_LADDER.topSpot?.crouch, true)
  assert.equal(LEVEL0_VENT_EXIT_LADDER.z, ventExitLadderZ(VENT_SHAFT))
  assert.equal(LEVEL0_VENT_EXIT_LADDER.topSpot?.y, VENT_SHAFT.topY)
  assert.equal(LEVEL0_VENT_EXIT_LADDER.topSpot?.crouch, true)

  assert.equal(scene.getObjectByName('set-vent-trim'), undefined, 'the hatch has no metal frame, grille or duct liner')
  const shaftMesh = scene.getObjectByName('set-tunnel-shell')
  assert.ok(shaftMesh instanceof Mesh)
  const shaftMat = Array.isArray(shaftMesh.material) ? shaftMesh.material[0] : shaftMesh.material
  assert.ok(shaftMat instanceof Object && 'vertexColors' in shaftMat && shaftMat.vertexColors === true)
  const shaft = boxOf(shaftMesh)
  assert.ok(Math.abs(shaft.max.y - CEILING) < 0.02, `shaft meets the ceiling at ${shaft.max.y}`)
  assert.ok(shaft.min.y > -0.05)
  assert.ok(shaft.min.x <= VENT_SHAFT.x0 - VENT_SHAFT.wall + 0.01)
  assert.ok(shaft.max.x >= VENT_SHAFT.x1 + VENT_SHAFT.wall - 0.01)
  assert.ok(Math.abs(shaft.min.z - ventShellStartZ(VENT_SHAFT)) < 0.02)
  assert.ok(shaft.max.z >= VENT_ROOF_END_Z - 0.02)
  // The wallpapered wall stays above a plain square-ish opening, like a bare hatch.
  assert.ok(VENT_SHAFT.topY >= 1.45, `hatch starts high on the wall: ${VENT_SHAFT.topY}`)
  assert.ok(ventRoofTop(VENT_SHAFT) < CEILING - 0.15, `hatch top leaves wall above it: ${ventRoofTop(VENT_SHAFT)}`)
  assert.ok(VENT_SHAFT.crawl < 1.4, 'crouch opening stays close to a square, not a tall tunnel')
  const voidGroup = scene.getObjectByName('set-tunnel-void')
  assert.ok(voidGroup instanceof Group, 'interior is a separate tunnel group')
  for (const [name, map] of [
    ['set-tunnel-void-walls', wallpaper],
    ['set-tunnel-void-floor', carpet],
    ['set-tunnel-void-ceiling', ceiling],
  ] as const) {
    const part = voidGroup.getObjectByName(name)
    assert.ok(part instanceof Mesh, `${name} interior surface exists`)
    const surface: MeshStandardMaterial = Array.isArray(part.material)
      ? part.material[0] as MeshStandardMaterial
      : part.material as MeshStandardMaterial
    assert.ok(surface instanceof MeshStandardMaterial)
    assert.equal(surface.map, map, `${name} reuses the room surface texture`)
  }
  assert.ok(scene.getObjectByName('set-ladder-tunnel'))

  const pile = boxOf(scene.getObjectByName('set-furniture-pile'))
  const pileSize = pile.getSize(new Vector3())
  assert.ok(pile.min.x > -CELL / 2 && pile.max.x < CELL / 2)
  assert.ok(pile.min.z > -CELL / 2 && pile.max.z < CELL / 2)
  assert.ok(pile.min.y > -0.12 && pile.max.y < CEILING, `pile vertical bounds ${pile.min.y}..${pile.max.y}`)
  assert.ok(pileSize.x > 2 && pileSize.x < 2.6, `pile width ${pileSize.x}`)
  assert.ok(pileSize.z > 1.5 && pileSize.z < 2.1, `pile depth ${pileSize.z}`)
  const pileTriangles = trianglesIn(scene.getObjectByName('set-furniture-pile'))
  assert.ok(pileTriangles > 300 && pileTriangles < 15_000, `pile triangles ${pileTriangles}`)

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
  const flightCase = leader.getObjectByName('set-hazmat-case')
  assert.ok(flightCase, 'carrying walker has the flight case')
  let carryingHand: { getWorldPosition(target: Vector3): Vector3; name: string } | undefined
  leader.traverse(part => {
    if (!carryingHand && (part as { isBone?: boolean }).isBone && /^hand_r_/.test(part.name)) {
      carryingHand = part as unknown as { getWorldPosition(target: Vector3): Vector3; name: string }
    }
  })
  assert.ok(carryingHand, 'right hand bone exists')
  scene.updateMatrixWorld(true)
  const handPoint = carryingHand.getWorldPosition(new Vector3())
  const caseBox = boxOf(flightCase)
  const caseTop = new Vector3((caseBox.min.x + caseBox.max.x) / 2, caseBox.max.y, (caseBox.min.z + caseBox.max.z) / 2)
  assert.ok(handPoint.distanceTo(caseTop) < 0.22, `flight case stays in the right hand, gap ${handPoint.distanceTo(caseTop).toFixed(2)} m`)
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
  const pieces = build(scene, await assets())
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

  const viewer = { x: liveLeader.position.x + 1.8, z: liveLeader.position.z + 0.6 }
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

  const away = { x: liveLeader.position.x + 20, z: liveLeader.position.z + 20 }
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
  build(scene, await assets())
  let meshes = 0
  let triangles = 0
  const materials = new Set<unknown>()
  scene.traverse(part => {
    if (!(part instanceof Mesh)) return
    meshes++
    const geometry = part.geometry
    const instances = part instanceof InstancedMesh ? part.count : 1
    triangles += instances * Math.floor(
      (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3,
    )
    const list = Array.isArray(part.material) ? part.material : [part.material]
    for (const material of list) materials.add(material)
  })
  assert.ok(meshes <= 20, `set piece draw calls ${meshes}`)
  assert.ok(materials.size <= 12, `set piece materials ${materials.size}`)
  assert.ok(triangles <= 30_000, `set piece triangles ${triangles}`)
  const hazmat = scene.getObjectByName('set-hazmat-pair')
  assert.ok(hazmat)
  let hazmatMeshes = 0
  hazmat.traverse(part => { if (part instanceof Mesh) hazmatMeshes++ })
  assert.equal(hazmatMeshes, 9, 'two rigged walkers plus the shared flight case')
})

test('set piece colliders cover the vent shaft, ladder and whole pile', async () => {
  const solids = level0SetPieceSolids()
  const shaft = ventShaftSolids()
  assert.ok(solids.length > shaft.length)
  assert.ok(solids.every(solid => solid[6] === 'prop'))
  assert.deepEqual(solids.slice(0, shaft.length), shaft)

  const cx = (VENT_SHAFT.x0 + VENT_SHAFT.x1) / 2
  const width = VENT_SHAFT.x1 - VENT_SHAFT.x0
  const landing = shaft.find(([x, y, z, w, h, d]) =>
    Math.abs(x - cx) < 0.01 && Math.abs(w - width) < 0.01 &&
    Math.abs(h - VENT_SHAFT.topY) < 0.01 && Math.abs(y - VENT_SHAFT.topY / 2) < 0.01 &&
    z - d / 2 <= VENT_SHAFT.z0 + 0.001 && z + d / 2 >= VENT_SHAFT.landingZ - 0.001)
  assert.ok(landing, 'landing base reaches the south wall and the first step')
  const rails = shaft.find(([x, y, z, w, h]) =>
    Math.abs(x - (VENT_SHAFT.x1 + 0.27)) < 0.02 && Math.abs(z - VENT_SHAFT.ladderZ) < 0.01 &&
    Math.abs(w - 0.42) < 0.02 && Math.abs(h - 1.78) < 0.02)
  assert.ok(rails, 'ladder rails block the foot without reaching the mount point')
  assert.ok(rails[0] + rails[3] / 2 <= LEVEL0_VENT_LADDER.x - 0.31, 'mount point stays clear of the rails')
  const exitRails = shaft.find(([x, y, z, w, h, d]) =>
    Math.abs(x - ventExitLadderX(VENT_SHAFT)) < 0.01 && Math.abs(z - (ventExitWallZ(VENT_SHAFT) - 0.27)) < 0.01 &&
    Math.abs(w - VENT_SHAFT.ladderWidth) < 0.02 && Math.abs(d - 0.42) < 0.02 &&
    Math.abs(h - 1.78) < 0.02)
  assert.ok(exitRails, 'exit ladder rails stand on the north neighbour wall')
  assert.ok(exitRails[2] - exitRails[5] / 2 >= LEVEL0_VENT_EXIT_LADDER.z + 0.15, 'exit mount point stays clear')
  const roof = shaft.find(([x, y, z, w, h, d]) =>
    Math.abs(x - cx) < 0.01 && Math.abs(w - (width + VENT_SHAFT.wall * 2)) < 0.02 &&
    Math.abs(y - (VENT_SHAFT.topY + VENT_SHAFT.crawl + VENT_SHAFT.roofThickness / 2)) < 0.01 &&
    Math.abs(z - (VENT_ROOF_END_Z + ventShellStartZ(VENT_SHAFT)) / 2) < 0.02)
  assert.ok(roof, 'flat low roof spans the raised passage')
  const stepTops = shaft.filter(([, y, , w, h]) =>
    Math.abs(w - width) < 0.01 && Math.abs(y + h / 2) > 0.01 &&
    Math.abs(y + h / 2 - VENT_SHAFT.topY) > 0.01)
  assert.deepEqual(stepTops, [], 'raised passage has no side steps')

  const pile = solids[solids.length - 1]
  assert.ok(pile[0] - pile[3] / 2 <= -1.1 && pile[0] + pile[3] / 2 >= 1.1)

  const scene = new Scene()
  build(scene, await assets())
  const bounds = boxOf(scene.getObjectByName('set-furniture-pile'))
  assert.ok(pile[0] - pile[3] / 2 <= bounds.min.x + 0.05, 'pile collider left')
  assert.ok(pile[0] + pile[3] / 2 >= bounds.max.x - 0.05, 'pile collider right')
  assert.ok(pile[2] - pile[5] / 2 <= bounds.min.z + 0.05, 'pile collider south')
  assert.ok(pile[2] + pile[5] / 2 >= bounds.max.z - 0.05, 'pile collider north')
  assert.ok(pile[1] - pile[4] / 2 <= bounds.min.y + 0.1, 'pile collider base')
  assert.ok(pile[1] + pile[4] / 2 >= bounds.max.y - 0.05, 'pile collider top')
  // Keep a walkable ring around the mound inside the entry room.
  assert.ok(pile[0] - pile[3] / 2 > -CELL / 2 + 0.8)
  assert.ok(pile[0] + pile[3] / 2 < CELL / 2 - 0.8)
  assert.ok(pile[2] - pile[5] / 2 > -CELL / 2 + 0.8)
  assert.ok(pile[2] + pile[5] / 2 < CELL / 2 - 0.8)
  // The spawn stands behind the mound and outside the blue tape trigger.
  assert.ok(pile[2] - pile[5] / 2 > level0Spawn.z + 0.6, 'pile leaves spawn clearance')
  assert.ok(
    Math.hypot(level0Spawn.x - noclip.trigger.x, level0Spawn.z - noclip.trigger.z) > noclip.trigger.radius,
    'spawn sits outside the blue tape trigger',
  )
})

test('vent wall opens into the north room while staying solid below and above', () => {
  const inWall = (x: number, y: number, z: number) =>
    level0Wing.solids.some(([wx, wy, wz, w, h, d, finish]) =>
      finish === 'wall' &&
      Math.abs(x - wx) < w / 2 && Math.abs(y - wy) < h / 2 && Math.abs(z - wz) < d / 2)
  const inSolid = (x: number, y: number, z: number) =>
    level0Layout.some(([wx, wy, wz, w, h, d]) =>
      Math.abs(x - wx) < w / 2 && Math.abs(y - wy) < h / 2 && Math.abs(z - wz) < d / 2)
  const wallZ = VENT_SHAFT.z0 - WALL / 2
  const cx = (VENT_SHAFT.x0 + VENT_SHAFT.x1) / 2
  assert.equal(inWall(cx, VENT_SHAFT.topY + 0.6, wallZ), false, 'raised opening goes through the wall')
  assert.equal(inSolid(cx, 0.4, wallZ), true, 'passage base stays solid below the opening')
  assert.equal(inWall(cx, (ventRoofTop(VENT_SHAFT) + CEILING) / 2, wallZ), true, 'wall stays solid above the roof')
  assert.equal(inWall(VENT_SHAFT.x0 - VENT_SHAFT.wall - 0.04, VENT_SHAFT.topY + 0.6, wallZ), true)
})

test('set piece model loader resolves all runtime assets from disk', async () => {
  const byUrl = await loadLevel0SetPieceAssets(async url => {
    const bytes = readFileSync('public' + url)
    return (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene
  })
  assert.deepEqual(Object.keys(byUrl).sort(), ['hazmat', 'hazmatCase', 'ladder', 'pile'])
  const mobile = await loadAssets(true)
  for (const key of Object.keys(byUrl) as Array<keyof SetPieceAssets>) {
    assert.ok(byUrl[key].isObject3D)
    assert.ok(mobile[key].isObject3D)
  }
})
