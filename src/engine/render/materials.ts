import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

export const WORLD_ANISOTROPY = 16
export const MODEL_ANISOTROPY = 8

let textureLimit = WORLD_ANISOTROPY
let normalMapsOn = true

export function setTextureAnisotropyLimit(limit: number) {
  textureLimit = limit
}

/** Minimal profile trades normal-map detail for fill-rate and memory. */
export function setNormalMapsEnabled(enabled: boolean) {
  normalMapsOn = enabled
}

export function normalMapsEnabled() {
  return normalMapsOn
}

export type TextureQuality = {
  srgb?: boolean
  anisotropy?: number
  repeat?: boolean
}

/** Shared texture setup so world surfaces, plates and imported models match. */
export function tuneTexture<M extends T.Texture>(texture: M, options: TextureQuality = {}): M {
  if (options.srgb) texture.colorSpace = T.SRGBColorSpace
  else if (options.srgb === false) texture.colorSpace = T.NoColorSpace
  if (options.repeat) texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.anisotropy = Math.min(textureLimit, Math.max(texture.anisotropy, options.anisotropy ?? MODEL_ANISOTROPY))
  // Loader textures upload themselves once their image arrives; avoid early warnings.
  if ((texture as T.Texture & { image?: unknown }).image) texture.needsUpdate = true
  return texture
}

/** Keep PBR materials consistent and readable in low light. */
export function tuneMaterial<M extends T.Material>(
  material: M,
  anisotropy = MODEL_ANISOTROPY,
): M {
  const pbr = material as T.Material & {
    map?: T.Texture | null
    emissiveMap?: T.Texture | null
    normalMap?: T.Texture | null
    roughnessMap?: T.Texture | null
    metalnessMap?: T.Texture | null
    aoMap?: T.Texture | null
  }
  if (pbr.map) tuneTexture(pbr.map, { srgb: true, anisotropy })
  if (pbr.emissiveMap) tuneTexture(pbr.emissiveMap, { srgb: true, anisotropy })
  if (pbr.normalMap) {
    if (normalMapsOn) tuneTexture(pbr.normalMap, { srgb: false, anisotropy })
    else pbr.normalMap = null
  }
  if (pbr.roughnessMap) tuneTexture(pbr.roughnessMap, { srgb: false, anisotropy })
  if (pbr.metalnessMap) tuneTexture(pbr.metalnessMap, { srgb: false, anisotropy })
  if (pbr.aoMap) tuneTexture(pbr.aoMap, { srgb: false, anisotropy })
  if (material instanceof T.MeshStandardMaterial) {
    material.dithering = true
    material.roughness = Math.max(0.08, Math.min(1, material.roughness))
    material.metalness = Math.max(0, Math.min(0.85, material.metalness))
  }
  material.needsUpdate = true
  return material
}

/** Image-based lighting so metal and wet surfaces pick up soft reflections. */
export function applyEnvironment(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  intensity: number,
) {
  const pmrem = new T.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const target = pmrem.fromScene(room, 0.04)
  room.dispose()
  pmrem.dispose()
  scene.environment = target.texture
  scene.environmentIntensity = intensity
  return {
    setIntensity(value: number) {
      scene.environmentIntensity = value
    },
    dispose() {
      if (scene.environment === target.texture) scene.environment = null
      target.dispose()
    },
  }
}

export type ModelPrepareOptions = {
  castShadow?: boolean
  receiveShadow?: boolean
  anisotropy?: number
}

/** Normalize imported GLB materials, mip filtering and shadow flags. */
export function prepareModel<O extends T.Object3D>(
  root: O,
  options: ModelPrepareOptions = {},
): O {
  const materials = new Set<T.Material>()
  root.traverse(obj => {
    if (!(obj instanceof T.Mesh)) return
    obj.castShadow = options.castShadow ?? true
    obj.receiveShadow = options.receiveShadow ?? true
    const list = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const material of list) {
      if (!material || materials.has(material)) continue
      materials.add(material)
      tuneMaterial(material, options.anisotropy)
    }
  })
  root.updateMatrixWorld(true)
  return root
}
