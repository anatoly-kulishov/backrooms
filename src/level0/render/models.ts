import { level0Asset } from '../../app/assets/assets'
import * as T from 'three'
import { createGltfLoader } from '../../engine/render/gltf'
import { CELL, WALL } from '../world/plan'
import { currentParlorChair, officeChair, placeSunkChair } from './props'
import { activeWorld } from '../world/world'
import { applyRoomDarkness } from './room-dark'
import { prepareModel } from '../../engine/render/materials'
import type { Motion } from '../../engine/physics/character'

const loader = createGltfLoader()

/**
 * The supplied STOP model has a post poking through the sign centre and a
 * thin untextured back. Trim the post to the sign bottom and add a textured
 * face on the rear so the sign reads from both sides of the room.
 */
export function repairMirroredStop(root: T.Object3D) {
  const post = root.getObjectByName('post')
  const octagon = root.getObjectByName('octagon')
  const face = root.getObjectByName('mirrored_face')
  if (!(octagon instanceof T.Mesh)) return root
  octagon.geometry.computeBoundingBox()
  const octBox = octagon.geometry.boundingBox
  if (!octBox) return root
  if (post instanceof T.Mesh) {
    post.geometry.computeBoundingBox()
    const postBox = post.geometry.boundingBox
    if (postBox) {
      const signBottom = octagon.position.y + octBox.min.y * octagon.scale.y
      const height = postBox.max.y - postBox.min.y
      if (height > 0 && signBottom > 0) {
        post.scale.y = signBottom / height
        post.position.y = -postBox.min.y * post.scale.y
      }
    }
  }
  if (face instanceof T.Mesh) {
    const back = face.clone(true)
    back.name = 'mirrored_face_back'
    back.rotation.y = Math.PI
    back.position.z = octagon.position.z + octBox.min.z * octagon.scale.z - 0.001
    face.parent?.add(back)
  }
  return root
}

function darkenModel(root: T.Object3D) {
  root.traverse(object => {
    if (!(object instanceof T.Mesh)) return
    const mats = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of mats) {
      if (material instanceof T.MeshStandardMaterial) applyRoomDarkness(material)
    }
  })
  return root
}

/** Small authored GLB props: all bases sit at y = 0. */
export async function loadLevel0Models(scene: T.Scene, sim?: Motion) {
  const [stop, fieldCase, windowModel] = await Promise.all([
    loader.loadAsync(level0Asset('/artwork/level0/models/mirrored_stop.glb')),
    loader.loadAsync(level0Asset('/artwork/level0/models/field_case.glb')),
    loader.loadAsync(level0Asset('/artwork/level0/models/window.glb')),
  ])

  // Mirrored STOP in the dim north room, ~2.5 m beyond the south doorway.
  // Model faces +Z, rotate to face the doorway (toward -Z).
  repairMirroredStop(stop.scene)
  darkenModel(prepareModel(stop.scene))
  const stopSite = activeWorld().locations.site('stop')
  stop.scene.position.set(stopSite.x + 0.25, 0, stopSite.z - 0.18)
  stop.scene.rotation.y = Math.PI
  scene.add(stop.scene)
  addBoxCollider(sim, stop.scene)

  // Dark field case left at the lower-right end of the blue tape door frame.
  const wallFace = -CELL / 2 + WALL
  darkenModel(prepareModel(fieldCase.scene, { castShadow: true, receiveShadow: true }))
  fieldCase.scene.position.set(0.72, 0, wallFace + 0.3)
  fieldCase.scene.rotation.y = -0.42
  scene.add(fieldCase.scene)
  addBoxCollider(sim, fieldCase.scene)

  // Four-pane window with a tall silhouette pressed against the glass, on the
  // solid west wall of the start room. GLB front faces +Z with the wall at z = 0.
  darkenModel(prepareModel(windowModel.scene))
  windowModel.scene.position.set(-CELL / 2 + WALL, 0, -0.45)
  windowModel.scene.rotation.y = Math.PI / 2
  scene.add(windowModel.scene)
}

/** Physics uses authored solids, so all three visual replacements can wait. */
export async function loadChairModels(scene: T.Scene) {
  const chair = currentParlorChair()
  await Promise.all([
    swapChair(scene, '/artwork/level0/models/armchair.glb', 'parlor-fallback', chair.x, chair.z, chair.yaw),
    swapChair(scene, '/artwork/level0/models/ladderback_chair.glb', 'office-fallback', officeChair.x, officeChair.z, officeChair.yaw),
    swapSunkChair(scene),
  ])
}

function plant(object: T.Object3D, x: number, z: number, yaw: number, y = 0) {
  prepareModel(object)
  object.position.set(x, y, z)
  object.rotation.y = yaw
  object.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(object)
  object.position.y += y - box.min.y
  object.updateMatrixWorld(true)
  return object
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
    const gltf = await loader.loadAsync(level0Asset(url))
    darkenModel(plant(gltf.scene, x, z, yaw))
    scene.add(gltf.scene)
    scene.getObjectByName(fallback)?.removeFromParent()
  } catch (err) {
    console.warn(`Chair model unavailable: ${url}`, err)
  }
}

async function swapSunkChair(scene: T.Scene) {
  try {
    const gltf = await loader.loadAsync(level0Asset('/artwork/level0/models/sunk_chair.glb'))
    const chair = darkenModel(prepareModel(gltf.scene))
    placeSunkChair(chair)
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
