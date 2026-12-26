import { level0Asset } from '../../app/assets/assets'
import * as T from 'three'
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createGltfLoader } from '../../engine/render/gltf'
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { furnitureTypes, type GeneratedFurnitureItem, type GeneratedFurnitureType } from '../world/procedural'

export const FURNITURE_FULL_DISTANCE = 9
export const FURNITURE_LOD_DISTANCE = 11
// Even 60 instances of the heaviest model must fit at their far LOD.
export const FURNITURE_LOD_RATIO = 0.31
export const FURNITURE_TRIANGLE_LIMIT = 200_000

export type FurnitureGeometry = {
  full: T.BufferGeometry
  lod: T.BufferGeometry
  fullTriangles: number
  lodTriangles: number
}
export type FurnitureAssets = Record<GeneratedFurnitureType, FurnitureGeometry>
export type FurnitureCounts = { total: number; full: number; lod: number }
export type FurnitureLayer = {
  setChunk(key: string, items: readonly GeneratedFurnitureItem[]): void
  removeChunk(key: string): void
  /** Swap in a simplified far-LOD geometry after the first frame. */
  setLod(type: GeneratedFurnitureType, geometry: T.BufferGeometry): void
  /** Re-evaluate near/far LOD threshold after the player moves. Returns true when anything changed. */
  setView(px: number, pz: number): boolean
  counts(): FurnitureCounts
  pulse(time: number): void
  /** Toggle the screen emission of one generated CRT instance. */
  setCrtPower(x: number, z: number, on: boolean): boolean
  /** Read the overridden or default CRT emission state. */
  crtPower(x: number, z: number): boolean | undefined
  /** Restore every generated CRT to its default glowing state. */
  resetCrtPower(): boolean
}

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
const FALLBACK_ROUGHNESS = 0.84
const FALLBACK_METALNESS = 0.03
export const FURNITURE_PBR_KEY = 'level0-furniture-pbr'

export function triangleCount(geometry: T.BufferGeometry) {
  const count = geometry.index ? geometry.index.count : geometry.getAttribute('position').count
  return Math.floor(count / 3)
}

/** Two normalized bytes per vertex keep the source material's roughness and metalness. */
function pbrAttribute(count: number, roughness: number, metalness: number) {
  const data = new Uint8Array(count * 2)
  const r = Math.round(Math.max(0, Math.min(1, roughness)) * 255)
  const m = Math.round(Math.max(0, Math.min(1, metalness)) * 255)
  for (let i = 0; i < count; i++) {
    data[i * 2] = r
    data[i * 2 + 1] = m
  }
  return new T.BufferAttribute(data, 2, true)
}

function glowAttribute(count: number, lit: boolean) {
  const data = new Uint8Array(count)
  if (lit) data.fill(255)
  return new T.BufferAttribute(data, 1, true)
}

/** Surface families: 0 plain, 1 wood, 2 fabric/velvet, 3 cardboard, 4 metal, 5 screen. */
function surfaceFamily(name: string) {
  if (name.includes('wood') || name.includes('leather')) return 1
  if (name.includes('fabric') || name.includes('velvet')) return 2
  if (name.includes('cardboard') || name.includes('tape') || name.includes('paper')) return 3
  if (name.includes('metal') || name.includes('brass')) return 4
  if (name.includes('screen')) return 5
  return 0
}

function surfaceAttribute(count: number, family: number) {
  const data = new Uint8Array(count)
  data.fill(family)
  return new T.BufferAttribute(data, 1, true)
}

/** Copy a geometry into packed float attributes so transforms cannot wrap quantized data. */
function floatGeometry(geometry: T.BufferGeometry) {
  const positionSource = geometry.getAttribute('position')
  const normalSource = geometry.getAttribute('normal')
  const source = new T.BufferGeometry()
  const positions = new Float32Array(positionSource.count * 3)
  for (let i = 0; i < positionSource.count; i++) {
    positions[i * 3] = positionSource.getX(i)
    positions[i * 3 + 1] = positionSource.getY(i)
    positions[i * 3 + 2] = positionSource.getZ(i)
  }
  source.setAttribute('position', new T.BufferAttribute(positions, 3))
  if (normalSource) {
    const normals = new Float32Array(normalSource.count * 3)
    for (let i = 0; i < normalSource.count; i++) {
      normals[i * 3] = normalSource.getX(i)
      normals[i * 3 + 1] = normalSource.getY(i)
      normals[i * 3 + 2] = normalSource.getZ(i)
    }
    source.setAttribute('normal', new T.BufferAttribute(normals, 3))
  }
  return source
}

/** Collapse a GLB model into one vertex-coloured geometry for instancing. */
function bakeGeometry(root: T.Object3D) {
  root.updateMatrixWorld(true)
  const parts: T.BufferGeometry[] = []
  root.traverse(obj => {
    if (!(obj instanceof T.Mesh)) return
    const indexed = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry
    const source = floatGeometry(indexed)
    if (indexed !== obj.geometry) indexed.dispose()
    source.applyMatrix4(obj.matrixWorld)
    const raw = Array.isArray(obj.material) ? obj.material[0] : obj.material
    const mat = raw as (T.Material & {
      color?: T.Color
      roughness?: number
      metalness?: number
    }) | undefined
    const color = mat?.color ?? fallbackColor
    const roughness = typeof mat?.roughness === 'number' ? mat.roughness : FALLBACK_ROUGHNESS
    const metalness = typeof mat?.metalness === 'number' ? mat.metalness : FALLBACK_METALNESS
    const name = (mat as T.Material & { name?: string })?.name?.toLowerCase() ?? ''
    const glowing = name.includes('screen')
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
    source.setAttribute('aPbr', pbrAttribute(position.count, roughness, metalness))
    source.setAttribute('aGlow', glowAttribute(position.count, glowing))
    source.setAttribute('aSurface', surfaceAttribute(position.count, surfaceFamily(name)))
    parts.push(source)
  })
  if (!parts.length) throw new Error('Empty furniture model')
  const merged = mergeGeometries(parts, false)
  parts.forEach(part => part.dispose())
  if (!merged) throw new Error('Cannot merge furniture model')
  merged.computeBoundingSphere()
  return merged
}

function withFurnitureAttributes(geometry: T.BufferGeometry) {
  if (geometry.getAttribute('aPbr') && geometry.getAttribute('aGlow') && geometry.getAttribute('aSurface')) return geometry
  const count = geometry.getAttribute('position').count
  const clone = geometry.clone()
  if (!clone.getAttribute('aPbr')) {
    clone.setAttribute('aPbr', pbrAttribute(count, FALLBACK_ROUGHNESS, FALLBACK_METALNESS))
  }
  if (!clone.getAttribute('aGlow')) clone.setAttribute('aGlow', glowAttribute(count, false))
  if (!clone.getAttribute('aSurface')) clone.setAttribute('aSurface', surfaceAttribute(count, 0))
  return clone
}

export async function simplifyFurnitureLod(full: T.BufferGeometry) {
  return simplifyGeometry(full, FURNITURE_LOD_RATIO)
}

async function simplifyGeometry(full: T.BufferGeometry, ratio: number) {
  // SimplifyModifier counts vertices after welding, not source non-indexed vertices.
  const welded = mergeVertices(full.clone())
  const weldedVertices = welded.getAttribute('position').count
  welded.dispose()
  const remove = Math.floor(weldedVertices * (1 - ratio))
  if (remove <= 0) return full.clone()
  const source = full.clone()
  try {
    const modifier = new SimplifyModifier()
    const lod = await modifier.modify(source, remove)
    if (!lod.getAttribute('normal')) lod.computeVertexNormals()
    lod.computeBoundingSphere()
    return lod
  } catch (err) {
    console.warn('Furniture LOD simplification failed, using full geometry', err)
    return full.clone()
  } finally {
    source.dispose()
  }
}

export async function loadLevel0Furniture(
  loader: Pick<GLTFLoader, 'loadAsync'> = createGltfLoader(),
  options: { deferLod?: boolean } = {},
): Promise<FurnitureAssets> {
  const entries = await Promise.all(
    furnitureTypes.map(async type => {
      const gltf = await loader.loadAsync(level0Asset(FILES[type]))
      const full = bakeGeometry(gltf.scene)
      const lod = options.deferLod ? full : await simplifyGeometry(full, FURNITURE_LOD_RATIO)
      const asset: FurnitureGeometry = {
        full,
        lod,
        fullTriangles: triangleCount(full),
        lodTriangles: triangleCount(lod),
      }
      return [type, asset] as const
    }),
  )
  return Object.fromEntries(entries) as FurnitureAssets
}

type Lod = 'full' | 'lod'
type ItemRecord = {
  chunk: string
  type: GeneratedFurnitureType
  lod: Lod
  item: GeneratedFurnitureItem
  pool: SlotPool
  slot: number
  powered: boolean
}
type SlotPool = {
  mesh: T.InstancedMesh
  entries: ItemRecord[]
  dirty: Set<number>
  powered: T.InstancedBufferAttribute
  overflowWarned: boolean
}

function crtKey(x: number, z: number) {
  return `${x.toFixed(2)},${z.toFixed(2)}`
}

/** Chunk-aware instanced furniture with incremental range uploads and distance LOD. */
export function createFurnitureLayer(scene: T.Scene, assets: FurnitureAssets, forceLod = false): FurnitureLayer {
  const CAPACITY = 512
  const glowUniform = { value: 0.85 }
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    dithering: true,
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.uFurnitureGlow = glowUniform
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 aPbr;\nattribute float aGlow;\nattribute float aPowered;\nattribute float aSurface;\nvarying vec2 vPbr;\nvarying float vGlow;\nvarying float vPowered;\nvarying float vSurface;\nvarying vec3 vFurnPos;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPbr = aPbr;\nvGlow = aGlow;\nvPowered = aPowered;\nvSurface = aSurface;\nvFurnPos = position;',
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uFurnitureGlow;
varying vec2 vPbr;
varying float vGlow;
varying float vPowered;
varying float vSurface;
varying vec3 vFurnPos;
float furnHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float furnNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(furnHash(i), furnHash(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(furnHash(i + vec3(0.0, 1.0, 0.0)), furnHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(furnHash(i + vec3(0.0, 0.0, 1.0)), furnHash(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(furnHash(i + vec3(0.0, 1.0, 1.0)), furnHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float furnRough = clamp(vPbr.x, 0.08, 1.0);
float furnGrain = 0.0;
if (vSurface > 0.5 && vSurface < 1.5) {
  float warp = furnNoise(vFurnPos * vec3(3.0, 11.0, 3.0)) - 0.5;
  float lines = sin((vFurnPos.x + warp * 0.35 + vFurnPos.z * 0.15) * 46.0 + vFurnPos.y * 8.0);
  furnGrain = (lines * 0.5 + 0.5) * 0.07 + furnNoise(vFurnPos * 24.0) * 0.04;
} else if (vSurface > 1.5 && vSurface < 2.5) {
  float weave = sin(vFurnPos.x * 240.0) * sin(vFurnPos.y * 240.0 + vFurnPos.z * 90.0);
  furnGrain = (weave * 0.5 + 0.5) * 0.05 + furnNoise(vFurnPos * 18.0) * 0.045;
} else if (vSurface > 2.5 && vSurface < 3.5) {
  float flute = sin((vFurnPos.y + vFurnPos.z * 0.35) * 190.0);
  furnGrain = (flute * 0.5 + 0.5) * 0.045 + furnNoise(vFurnPos * 20.0) * 0.05;
} else if (vSurface > 4.5) {
  float scan = sin(vFurnPos.y * 420.0) * 0.5 + 0.5;
  furnGrain = scan * 0.1;
}
diffuseColor.rgb *= 1.0 - furnGrain * smoothstep(0.2, 0.75, furnRough);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor *= clamp(vPbr.x, 0.08, 1.0) * (1.0 + (furnNoise(vFurnPos * 9.0 + 7.0) - 0.5) * 0.2);',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        '#include <metalnessmap_fragment>\nmetalnessFactor *= clamp(vPbr.y, 0.0, 1.0);',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\nfloat furnScan = 0.84 + 0.16 * (sin(vFurnPos.y * 380.0) * 0.5 + 0.5);\ntotalEmissiveRadiance += vec3(0.11, 0.27, 0.18) * vGlow * vPowered * uFurnitureGlow * furnScan;',
      )
  }
  material.customProgramCacheKey = () => FURNITURE_PBR_KEY
  const matrix = new T.Matrix4()
  const position = new T.Vector3()
  const quaternion = new T.Quaternion()
  const euler = new T.Euler()
  const scale = new T.Vector3(1, 1, 1)

  function createPool(type: GeneratedFurnitureType, lod: Lod): SlotPool {
    const base = withFurnitureAttributes(lod === 'full' ? assets[type].full : assets[type].lod)
    const geometry = base.clone()
    const powered = new T.InstancedBufferAttribute(new Float32Array(CAPACITY).fill(1), 1)
    powered.setUsage(T.DynamicDrawUsage)
    geometry.setAttribute('aPowered', powered)
    const mesh = new T.InstancedMesh(geometry, material, CAPACITY)
    mesh.count = 0
    mesh.visible = false
    mesh.frustumCulled = true
    // Only near furniture casts into the cached shadow map; far LOD does not.
    mesh.castShadow = lod === 'full'
    mesh.receiveShadow = true
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    return { mesh, entries: [], dirty: new Set(), powered, overflowWarned: false }
  }

  const pools = {} as Record<GeneratedFurnitureType, Record<Lod, SlotPool>>
  for (const type of furnitureTypes) {
    pools[type] = { full: createPool(type, 'full'), lod: createPool(type, 'lod') }
  }
  const chunkRecords = new Map<string, ItemRecord[]>()
  const crtOverrides = new Map<string, boolean>()
  let viewX = 0
  let viewZ = 0

  function writeMatrix(pool: SlotPool, record: ItemRecord, slot: number) {
    const item = record.item
    position.set(item.x, item.y, item.z)
    euler.set(item.tiltX, item.yaw, item.tiltZ, 'YXZ')
    quaternion.setFromEuler(euler)
    matrix.compose(position, quaternion, scale)
    pool.mesh.setMatrixAt(slot, matrix)
    pool.powered.setX(slot, record.powered ? 1 : 0)
    pool.dirty.add(slot)
  }

  function flushPool(pool: SlotPool) {
    const count = pool.entries.length
    pool.mesh.count = count
    pool.mesh.visible = count > 0
    if (count > 0) {
      pool.mesh.computeBoundingSphere()
      if (pool.dirty.size) {
        const attribute = pool.mesh.instanceMatrix
        for (const slot of pool.dirty) {
          if (slot < count) attribute.addUpdateRange(slot * 16, 16)
        }
        attribute.needsUpdate = true
        pool.powered.needsUpdate = true
      }
    }
    pool.dirty.clear()
  }

  function flushPools(touched: Set<SlotPool>) {
    for (const pool of touched) flushPool(pool)
  }

  function addRecord(
    chunk: string,
    item: GeneratedFurnitureItem,
    lod: Lod,
    touched: Set<SlotPool>,
  ): ItemRecord | undefined {
    const pool = pools[item.type][lod]
    if (pool.entries.length >= CAPACITY) {
      if (!pool.overflowWarned) {
        pool.overflowWarned = true
        console.warn(`Furniture instance capacity reached for ${item.type} (${lod})`)
      }
      return undefined
    }
    const slot = pool.entries.length
    const powered = item.type === 'crt' ? (crtOverrides.get(crtKey(item.x, item.z)) ?? true) : true
    const record: ItemRecord = { chunk, type: item.type, lod, item, pool, slot, powered }
    pool.entries.push(record)
    writeMatrix(pool, record, slot)
    touched.add(pool)
    return record
  }

  function removeRecord(record: ItemRecord, touched: Set<SlotPool>) {
    const pool = record.pool
    const last = pool.entries.pop()
    if (!last) return
    if (last !== record) {
      pool.entries[record.slot] = last
      last.slot = record.slot
      writeMatrix(pool, last, record.slot)
    }
    record.slot = -1
    touched.add(pool)
  }

  function removeChunkRecords(key: string, touched: Set<SlotPool>) {
    const records = chunkRecords.get(key)
    if (!records) return false
    for (const record of [...records]) removeRecord(record, touched)
    chunkRecords.delete(key)
    return true
  }

  function removeChunk(key: string) {
    const touched = new Set<SlotPool>()
    if (!removeChunkRecords(key, touched)) return
    flushPools(touched)
  }

  function setLod(type: GeneratedFurnitureType, geometry: T.BufferGeometry) {
    const pool = pools[type].lod
    const base = withFurnitureAttributes(geometry)
    const next = base.clone()
    if (base !== geometry) base.dispose()
    next.setAttribute('aPowered', pool.powered)
    const old = pool.mesh.geometry
    pool.mesh.geometry = next
    old.dispose()
    if (pool.entries.length) pool.mesh.computeBoundingSphere()
  }

  function setChunk(key: string, items: readonly GeneratedFurnitureItem[]) {
    const touched = new Set<SlotPool>()
    removeChunkRecords(key, touched)
    const records: ItemRecord[] = []
    for (const item of items) {
      const dx = item.x - viewX
      const dz = item.z - viewZ
      const lod: Lod = !forceLod && dx * dx + dz * dz <= FURNITURE_FULL_DISTANCE ** 2 ? 'full' : 'lod'
      const record = addRecord(key, item, lod, touched)
      if (record) records.push(record)
    }
    chunkRecords.set(key, records)
    enforceTriangleLimit(touched)
    flushPools(touched)
  }

  function changeDetail(record: ItemRecord, next: Lod, touched: Set<SlotPool>) {
    const target = pools[record.type][next]
    if (target.entries.length >= CAPACITY) return
    removeRecord(record, touched)
    record.lod = next
    record.pool = target
    record.slot = target.entries.length
    target.entries.push(record)
    writeMatrix(target, record, record.slot)
    touched.add(target)
  }

  function enforceTriangleLimit(touched: Set<SlotPool>) {
    let triangles = 0
    for (const type of furnitureTypes) {
      triangles += pools[type].full.entries.length * assets[type].fullTriangles
      triangles += pools[type].lod.entries.length * assets[type].lodTriangles
    }
    if (triangles < FURNITURE_TRIANGLE_LIMIT) return
    const distance = ({ item }: ItemRecord) => (item.x - viewX) ** 2 + (item.z - viewZ) ** 2
    const near = furnitureTypes.flatMap(type => pools[type].full.entries)
    near.sort((a, b) => distance(b) - distance(a))
    for (const record of near) {
      changeDetail(record, 'lod', touched)
      triangles -= assets[record.type].fullTriangles - assets[record.type].lodTriangles
      if (triangles < FURNITURE_TRIANGLE_LIMIT) break
    }
  }

  function setView(px: number, pz: number) {
    viewX = px
    viewZ = pz
    if (forceLod) return false
    const touched = new Set<SlotPool>()
    let changed = false
    for (const records of chunkRecords.values()) {
      for (const record of records) {
        const dx = record.item.x - viewX
        const dz = record.item.z - viewZ
        const d2 = dx * dx + dz * dz
        const next: Lod = record.lod === 'full'
          ? (d2 > FURNITURE_LOD_DISTANCE ** 2 ? 'lod' : 'full')
          : (d2 < FURNITURE_FULL_DISTANCE ** 2 ? 'full' : 'lod')
        if (next === record.lod) continue
        changeDetail(record, next, touched)
        changed = true
      }
    }
    if (changed) {
      enforceTriangleLimit(touched)
      flushPools(touched)
    }
    return changed
  }

  function counts(): FurnitureCounts {
    let full = 0
    let lod = 0
    for (const type of furnitureTypes) {
      full += pools[type].full.entries.length
      lod += pools[type].lod.entries.length
    }
    return { total: full + lod, full, lod }
  }

  function setCrtPower(x: number, z: number, on: boolean) {
    const key = crtKey(x, z)
    const changedOverride = crtOverrides.get(key) !== on
    crtOverrides.set(key, on)
    let changed = changedOverride
    for (const records of chunkRecords.values()) {
      for (const record of records) {
        if (record.type !== 'crt' || crtKey(record.item.x, record.item.z) !== key) continue
        if (record.powered === on) continue
        record.powered = on
        record.pool.powered.setX(record.slot, on ? 1 : 0)
        record.pool.powered.needsUpdate = true
        changed = true
      }
    }
    return changed
  }

  function crtPower(x: number, z: number) {
    const key = crtKey(x, z)
    const override = crtOverrides.get(key)
    if (override !== undefined) return override
    for (const records of chunkRecords.values()) {
      for (const record of records) {
        if (record.type === 'crt' && crtKey(record.item.x, record.item.z) === key) {
          return record.powered
        }
      }
    }
    return undefined
  }

  function resetCrtPower() {
    let changed = crtOverrides.size > 0
    crtOverrides.clear()
    for (const records of chunkRecords.values()) {
      for (const record of records) {
        if (record.type !== 'crt' || record.powered) continue
        record.powered = true
        record.pool.powered.setX(record.slot, 1)
        record.pool.powered.needsUpdate = true
        changed = true
      }
    }
    return changed
  }

  function pulse(time: number) {
    glowUniform.value = 0.82 + Math.sin(time * 7.1) * 0.12 + Math.sin(time * 19.3) * 0.06
  }

  return { setChunk, removeChunk, setLod, setView, counts, pulse, setCrtPower, crtPower, resetCrtPower }
}
