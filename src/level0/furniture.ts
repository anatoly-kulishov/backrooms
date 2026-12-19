import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { furnitureTypes, type GeneratedFurnitureItem, type GeneratedFurnitureType } from './procedural'

export type FurnitureAssets = Record<GeneratedFurnitureType, T.BufferGeometry>
export type FurnitureLayer = { update(items: readonly GeneratedFurnitureItem[]): void }

const FILES: Record<GeneratedFurnitureType, string> = {
  chair: '/artwork/level0/furniture/chair.glb',
  carton: '/artwork/level0/furniture/carton.glb',
  boxes: '/artwork/level0/furniture/boxes.glb',
  sofa: '/artwork/level0/furniture/sofa.glb',
  table: '/artwork/level0/furniture/table.glb',
  crt: '/artwork/level0/furniture/crt.glb',
  cabinet: '/artwork/level0/furniture/cabinet.glb',
  dresser: '/artwork/level0/furniture/dresser.glb',
}

const fallbackColor = new T.Color('#7a6d52')

/** Collapse a GLB model into one vertex-coloured geometry for instancing. */
function bakeGeometry(root: T.Object3D) {
  root.updateMatrixWorld(true)
  const parts: T.BufferGeometry[] = []
  root.traverse(obj => {
    if (!(obj instanceof T.Mesh)) return
    const source = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone()
    source.applyMatrix4(obj.matrixWorld)
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
    const color = mat && 'color' in mat ? (mat as T.MeshStandardMaterial).color : fallbackColor
    if (!source.getAttribute('normal')) source.computeVertexNormals()
    const position = source.getAttribute('position')
    for (const name of Object.keys(source.attributes)) {
      if (name !== 'position' && name !== 'normal') source.deleteAttribute(name)
    }
    const colors = new Float32Array(position.count * 3)
    for (let i = 0; i < position.count; i++) {
      colors[i * 3] = color.r
      colors[i * 3 + 1] = color.g
      colors[i * 3 + 2] = color.b
    }
    source.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(source)
  })
  if (!parts.length) throw new Error('Empty furniture model')
  const merged = mergeGeometries(parts, false)
  parts.forEach(part => part.dispose())
  if (!merged) throw new Error('Cannot merge furniture model')
  merged.computeBoundingSphere()
  return merged
}

export async function loadLevel0Furniture(): Promise<FurnitureAssets> {
  const loader = new GLTFLoader()
  const entries = await Promise.all(
    furnitureTypes.map(async type => {
      const gltf = await loader.loadAsync(FILES[type])
      return [type, bakeGeometry(gltf.scene)] as const
    }),
  )
  return Object.fromEntries(entries) as FurnitureAssets
}

/** One instanced draw call per furniture type across all streamed chunks. */
export function createFurnitureLayer(scene: T.Scene, assets: FurnitureAssets): FurnitureLayer {
  const CAPACITY = 512
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.03,
  })
  const meshes = {} as Record<GeneratedFurnitureType, T.InstancedMesh>
  for (const type of furnitureTypes) {
    const mesh = new T.InstancedMesh(assets[type], material, CAPACITY)
    mesh.count = 0
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    meshes[type] = mesh
  }
  const matrix = new T.Matrix4()
  const position = new T.Vector3()
  const quaternion = new T.Quaternion()
  const euler = new T.Euler()
  const scale = new T.Vector3(1, 1, 1)
  const counts = {} as Record<GeneratedFurnitureType, number>
  const overflow = new Set<GeneratedFurnitureType>()

  function update(items: readonly GeneratedFurnitureItem[]) {
    for (const type of furnitureTypes) counts[type] = 0
    for (const item of items) {
      const index = counts[item.type]
      if (index >= CAPACITY) {
        if (!overflow.has(item.type)) {
          overflow.add(item.type)
          console.warn(`Furniture instance capacity reached for ${item.type}`)
        }
        continue
      }
      counts[item.type] = index + 1
      position.set(item.x, item.y, item.z)
      euler.set(item.tiltX, item.yaw, item.tiltZ, 'YXZ')
      quaternion.setFromEuler(euler)
      matrix.compose(position, quaternion, scale)
      meshes[item.type].setMatrixAt(index, matrix)
    }
    for (const type of furnitureTypes) {
      const mesh = meshes[type]
      mesh.count = counts[type]
      mesh.visible = mesh.count > 0
      if (mesh.count > 0) mesh.instanceMatrix.needsUpdate = true
    }
  }

  return { update }
}
