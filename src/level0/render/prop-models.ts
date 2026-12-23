import { level0Asset } from '../../app/assets/assets'
import * as T from 'three'
import { createGltfLoader } from '../../engine/render/gltf'
import { prepareModel } from '../../engine/render/materials'

const loader = createGltfLoader()
const prototypes = new Map<string, Promise<T.Group>>()

export type PropPlacement = {
  x?: number
  y?: number
  z?: number
  rx?: number
  ry?: number
  rz?: number
  scale?: number
  sx?: number
  sy?: number
  sz?: number
  castShadow?: boolean
  receiveShadow?: boolean
  name?: string
}

/** Load a compact authored prop once and reuse the parsed template for clones. */
export function loadPropModel(url: string) {
  let pending = prototypes.get(url)
  if (!pending) {
    pending = loader.loadAsync(level0Asset(url)).then(gltf => {
      prepareModel(gltf.scene)
      return gltf.scene
    })
    pending.catch(() => prototypes.delete(url))
    prototypes.set(url, pending)
  }
  return pending
}

export function cloneProp(template: T.Object3D, placement: PropPlacement = {}) {
  const model = template.clone(true)
  const scale = placement.scale ?? 1
  model.position.set(placement.x ?? 0, placement.y ?? 0, placement.z ?? 0)
  model.rotation.set(placement.rx ?? 0, placement.ry ?? 0, placement.rz ?? 0, 'YXZ')
  model.scale.set(placement.sx ?? scale, placement.sy ?? scale, placement.sz ?? scale)
  if (placement.name) model.name = placement.name
  if (placement.castShadow !== undefined || placement.receiveShadow !== undefined) {
    model.traverse(object => {
      if (!(object instanceof T.Mesh)) return
      if (placement.castShadow !== undefined) object.castShadow = placement.castShadow
      if (placement.receiveShadow !== undefined) object.receiveShadow = placement.receiveShadow
    })
  }
  return model
}

/** Add one textured prop to a parent. Resolves to undefined when the model cannot load. */
export async function placeProp(
  parent: T.Object3D,
  url: string,
  placement: PropPlacement = {},
) {
  if (typeof document === 'undefined') return undefined
  try {
    const model = cloneProp(await loadPropModel(url), placement)
    parent.add(model)
    return model
  } catch (err) {
    console.warn(`Prop model unavailable: ${url}`, err)
    return undefined
  }
}

/** Replace a procedural placeholder once its textured model arrives. */
export function swapProp(
  parent: T.Object3D,
  url: string,
  placement: PropPlacement,
  fallback?: T.Object3D | readonly T.Object3D[],
) {
  return placeProp(parent, url, placement).then(model => {
    if (!model) return undefined
    if (fallback) {
      for (const object of Array.isArray(fallback) ? fallback : [fallback]) object.removeFromParent()
    }
    return model
  })
}
