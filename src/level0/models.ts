import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { CELL, CEILING, WALL } from './plan'
import { officeChair, parlorChair } from './props'
import type { Motion } from '../shared/motion'

const loader = new GLTFLoader()

/** Climbable service ladder in the start room, on the north wall's east return. */
export const level0Ladder = {
  x: 1.75,
  z: CELL / 2 - WALL - 0.54,
  nx: 0,
  nz: -1,
  width: 0.512,
  bottomY: 0.915,
  topY: CEILING - 0.92,
}

/** Small authored GLB props: all bases sit at y = 0. */
export async function loadLevel0Models(scene: T.Scene, sim?: Motion) {
  const [stop, ladder, fieldCase] = await Promise.all([
    loader.loadAsync('/artwork/level0/mirrored_stop.glb'),
    loader.loadAsync('/artwork/level0/service_ladder.glb'),
    loader.loadAsync('/artwork/level0/field_case.glb'),
  ])

  // Mirrored STOP in the dim north room, ~2.5 m beyond the south doorway.
  // Model faces +Z, rotate to face the doorway (toward -Z).
  stop.scene.position.set(0.25, 0, CELL * 2 - 0.18)
  stop.scene.rotation.y = Math.PI
  shadowize(stop.scene)
  scene.add(stop.scene)
  addBoxCollider(sim, stop.scene)

  // Dark field case left at the lower-right end of the blue tape door frame.
  const wallFace = -CELL / 2 + WALL
  fieldCase.scene.position.set(0.72, 0, wallFace + 0.3)
  fieldCase.scene.rotation.y = -0.42
  shadowize(fieldCase.scene)
  scene.add(fieldCase.scene)
  addBoxCollider(sim, fieldCase.scene)

  // Service ladder on a solid north-wall return in the start room.
  const northFace = CELL / 2 - WALL
  ladder.scene.position.set(level0Ladder.x, 0.02, northFace - 0.2)
  ladder.scene.rotation.y = Math.PI
  shadowize(ladder.scene)
  scene.add(ladder.scene)
  addHighNiche(scene, level0Ladder.x, northFace)

  await Promise.all([
    swapChair(scene, '/artwork/level0/armchair.glb', 'parlor-fallback', parlorChair.x, parlorChair.z, parlorChair.yaw),
    swapChair(scene, '/artwork/level0/ladderback_chair.glb', 'office-fallback', officeChair.x, officeChair.z, officeChair.yaw),
    swapSunkChair(scene),
  ])
}

function shadowize(object: T.Object3D) {
  object.traverse(obj => {
    if (!(obj instanceof T.Mesh)) return
    obj.castShadow = true
    obj.receiveShadow = true
  })
  return object
}

function plant(object: T.Object3D, x: number, z: number, yaw: number, y = 0) {
  object.position.set(x, y, z)
  object.rotation.y = yaw
  object.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(object)
  object.position.y += y - box.min.y
  object.updateMatrixWorld(true)
  return shadowize(object)
}

async function swapChair(
  scene: T.Scene,
  url: string,
  fallback: string,
  x: number,
  z: number,
  yaw: number,
) {
  try {
    const gltf = await loader.loadAsync(url)
    plant(gltf.scene, x, z, yaw)
    scene.add(gltf.scene)
    scene.getObjectByName(fallback)?.removeFromParent()
  } catch (err) {
    console.warn(`Chair model unavailable: ${url}`, err)
  }
}

async function swapSunkChair(scene: T.Scene) {
  try {
    const gltf = await loader.loadAsync('/artwork/level0/movie_chair.glb')
    const chair = gltf.scene
    chair.position.set(CELL * 1.15, -0.12, -CELL / 2 + 0.08)
    chair.rotation.set(0.38, 0.2, 0.04)
    shadowize(chair)
    scene.add(chair)
    scene.getObjectByName('sunk-fallback')?.removeFromParent()
  } catch (err) {
    console.warn('Sunk chair model unavailable', err)
  }
}

/** Solid AABB matching a placed mesh, for chairs, cases and other props. */
export function addBoxCollider(sim: Motion | undefined, object: T.Object3D, pad = 0) {
  if (!sim) return
  object.updateWorldMatrix(true, true)
  const box = new T.Box3().setFromObject(object)
  const size = box.getSize(new T.Vector3())
  const center = box.getCenter(new T.Vector3())
  sim.addSolid([
    center.x,
    center.y,
    center.z,
    size.x + pad * 2,
    size.y + pad * 2,
    size.z + pad * 2,
    'prop',
  ])
}

/** Dark recessed-looking opening above the ladder: ladder stops at its lip. */
function addHighNiche(scene: T.Scene, x: number, wallFace: number) {
  const height = 0.56
  const width = 0.94
  const y = CEILING - 0.32
  const back = new T.Mesh(
    new T.PlaneGeometry(width, height),
    new T.MeshStandardMaterial({ color: '#14120c', roughness: 1, metalness: 0 }),
  )
  back.position.set(x, y, wallFace - 0.006)
  back.rotation.y = Math.PI
  const ledge = new T.Mesh(
    new T.BoxGeometry(width + 0.06, 0.035, 0.06),
    new T.MeshStandardMaterial({ color: '#8f845e', roughness: 0.9, metalness: 0 }),
  )
  ledge.position.set(x, y - height / 2, wallFace - 0.03)
  const jambMat = new T.MeshStandardMaterial({ color: '#6f6649', roughness: 0.92, metalness: 0 })
  const jambs = [-1, 1].map(side => {
    const jamb = new T.Mesh(new T.BoxGeometry(0.035, height, 0.05), jambMat)
    jamb.position.set(x + side * (width / 2), y, wallFace - 0.025)
    return jamb
  })
  scene.add(back, ledge, ...jambs)
}
