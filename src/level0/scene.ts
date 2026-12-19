import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CELL, CEILING, WALL, cells, coreCell, dampSpot } from './plan'
import type { Motion } from '../shared/motion'
import {
  CRAWL_HEIGHT,
  corridorLow,
  generatedCellSolids,
  edgeHash,
  generatedFurnitureLayout,
  generatedLampPattern,
  generatedLandmark,
  generatedOutlet,
  generatedRegion,
  generatedRegions,
  generatedWetCell,
  type GeneratedFurnitureItem,
  type GeneratedLandmark,
  type LampState,
} from './procedural'
import { createFurnitureLayer, type FurnitureAssets } from './furniture'
import { createLampLayer, type LampPlacement } from './lamps'
import { level0Layout, level0Wing } from './layout'
import { buildLevel0Props } from './props'
import { loadLevel0Models } from './models'
import { buildLevel0Graffiti } from './graffiti'
import { buildStandeeMesh, standeeInCell, standeeSolid, type StandeeSpot } from './standee'
import { buildEntity } from './wing'

const loader = new T.TextureLoader()

/** Full wallpaper motif size in metres (Sol: UV tied to world scale). */
const WALL_TILE = { u: 0.82, v: 1.15 }
/** Carpet grain tile in metres - finer than the old ~1.6 m repeat. */
const FLOOR_TILE = 0.62
/** Acoustic ceiling tile pitch in metres. */
const CEIL_TILE = 0.61

function loadMap(url: string, srgb: boolean) {
  const tex = loader.load(url)
  if (srgb) tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  // Renderer clamps to capabilities.getMaxAnisotropy() at upload time.
  tex.anisotropy = 16
  return tex
}

/**
 * Bake world-metre tiling into BoxGeometry UVs so shared materials stay at repeat 1,1.
 * Face order matches Three.js BoxGeometry: +X -X +Y -Y +Z -Z.
 */
function boxUvMeters(geo: T.BoxGeometry, sx: number, sy: number, sz: number, tileU: number, tileV: number) {
  const uv = geo.attributes.uv as T.BufferAttribute
  const faces: Array<[number, number]> = [
    [sz, sy],
    [sz, sy],
    [sx, sz],
    [sx, sz],
    [sx, sy],
    [sx, sy],
  ]
  for (let f = 0; f < 6; f++) {
    const ru = faces[f][0] / tileU
    const rv = faces[f][1] / tileV
    const o = f * 4
    for (let i = 0; i < 4; i++) {
      const idx = o + i
      uv.setXY(idx, uv.getX(idx) * ru, uv.getY(idx) * rv)
    }
  }
  uv.needsUpdate = true
}

type LandmarkMaterials = {
  stain: T.MeshStandardMaterial
  arrow: T.MeshBasicMaterial
  message: T.MeshBasicMaterial
}
let landmarkMats: LandmarkMaterials | undefined

function paintedTexture(paint: (c: CanvasRenderingContext2D, w: number, h: number) => void, w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, w, h)
  paint(ctx, w, h)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function landmarkMaterials(): LandmarkMaterials {
  if (landmarkMats) return landmarkMats
  const arrow = paintedTexture((c, w, h) => {
    c.strokeStyle = 'rgba(46, 30, 18, 0.78)'
    c.fillStyle = 'rgba(46, 30, 18, 0.78)'
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.lineWidth = w * 0.11
    c.beginPath()
    c.moveTo(w * 0.5, h * 0.86)
    c.lineTo(w * 0.5, h * 0.18)
    c.moveTo(w * 0.24, h * 0.43)
    c.lineTo(w * 0.5, h * 0.15)
    c.lineTo(w * 0.76, h * 0.43)
    c.stroke()
    c.lineWidth = w * 0.02
    c.beginPath()
    c.moveTo(w * 0.42, h * 0.78)
    c.lineTo(w * 0.4, h * 0.3)
    c.moveTo(w * 0.57, h * 0.7)
    c.lineTo(w * 0.6, h * 0.28)
    c.stroke()
  }, 256, 320)
  const message = paintedTexture((c, w, h) => {
    c.fillStyle = 'rgba(42, 26, 16, 0.82)'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = `bold ${Math.round(h * 0.38)}px Georgia, serif`
    c.fillText("DON'T MOVE,", w / 2, h * 0.28)
    c.fillText('STAY STILL', w / 2, h * 0.72)
  }, 768, 256)
  const basic = (map: T.Texture) => new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: T.DoubleSide,
  })
  landmarkMats = {
    stain: new T.MeshStandardMaterial({
      color: '#41351f',
      transparent: true,
      opacity: 0.42,
      roughness: 1,
      metalness: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    arrow: basic(arrow),
    message: basic(message),
  }
  return landmarkMats
}

function addLandmark(group: T.Group, mark: GeneratedLandmark) {
  const mats = landmarkMaterials()
  if (mark.kind === 'stain') {
    const mesh = new T.Mesh(new T.CircleGeometry(mark.w / 2, 20), mats.stain)
    mesh.rotation.x = -Math.PI / 2
    mesh.rotation.z = mark.yaw
    mesh.position.set(mark.x, mark.y, mark.z)
    group.add(mesh)
    return
  }
  const mesh = new T.Mesh(new T.PlaneGeometry(mark.w, mark.h), mats[mark.kind])
  mesh.position.set(mark.x, mark.y, mark.z)
  mesh.rotation.y = mark.yaw
  group.add(mesh)
}

/** Build Level 0 visuals with Yasu wallpaper, amini ceiling and Carpet011 floor. */
export function buildLevel0(scene: T.Scene, sim?: Motion, furniture?: FurnitureAssets) {
  const wallMap = loadMap('/artwork/level0/backrooms-wall-diffuse.webp', true)
  const wallNorm = loadMap('/artwork/level0/backrooms-wall-normal.webp', false)
  const wallRough = loadMap('/artwork/level0/backrooms-wall-roughness.webp', false)
  // ambientCG Carpet011 (CC0) - Sol A/B winner candidate vs amini carpet.
  const floorMap = loadMap('/artwork/level0/carpet011-color.webp', true)
  const floorNorm = loadMap('/artwork/level0/carpet011-normal.webp', false)
  const ceilMap = loadMap('/artwork/level0/backrooms-ceiling-tile-diffuse.webp', true)

  const wallMat = new T.MeshStandardMaterial({
    map: wallMap,
    normalMap: wallNorm,
    normalScale: new T.Vector2(0.85, 0.85),
    roughnessMap: wallRough,
    roughness: 0.95,
    metalness: 0,
  })
  const floorMat = new T.MeshStandardMaterial({
    map: floorMap,
    normalMap: floorNorm,
    normalScale: new T.Vector2(0.55, 0.55),
    // Slight ochre so Carpet011 sits in the yellow Backrooms grade.
    color: '#e8d9a8',
    roughness: 0.96,
    metalness: 0,
  })
  const ceilMat = new T.MeshStandardMaterial({
    map: ceilMap,
    roughness: 0.86,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  })
  const metalMat = new T.MeshStandardMaterial({
    color: '#9a927a',
    roughness: 0.72,
    metalness: 0.12,
  })
  const furnitureMats: Record<string, T.MeshStandardMaterial> = {
    'furn-wood': new T.MeshStandardMaterial({ color: '#8f7544', roughness: 0.72, metalness: 0.04 }),
    'furn-fabric': new T.MeshStandardMaterial({ color: '#6f6a55', roughness: 0.95, metalness: 0 }),
    'furn-velvet': new T.MeshStandardMaterial({ color: '#4a2a5a', roughness: 0.85, metalness: 0 }),
    'furn-cardboard': new T.MeshStandardMaterial({ color: '#8a7348', roughness: 0.95, metalness: 0 }),
    'furn-dark': new T.MeshStandardMaterial({ color: '#2b2a23', roughness: 0.82, metalness: 0.08 }),
    'furn-screen': new T.MeshStandardMaterial({
      color: '#0b100d',
      emissive: '#1b2a22',
      emissiveIntensity: 0.18,
      roughness: 0.35,
      metalness: 0.12,
    }),
  }

  // District variants reuse the same maps and only shift the tint.
  const regionMats: Record<string, {
    wall: T.MeshStandardMaterial
    floor: T.MeshStandardMaterial
    ceiling: T.MeshStandardMaterial
  }> = {}
  for (const region of generatedRegions) {
    regionMats[region.id] = {
      wall: new T.MeshStandardMaterial({
        map: wallMap,
        normalMap: wallNorm,
        normalScale: new T.Vector2(0.85, 0.85),
        roughnessMap: wallRough,
        roughness: 0.95,
        metalness: 0,
        color: region.wall,
      }),
      floor: new T.MeshStandardMaterial({
        map: floorMap,
        normalMap: floorNorm,
        normalScale: new T.Vector2(0.55, 0.55),
        color: region.floor,
        roughness: 0.96,
        metalness: 0,
      }),
      ceiling: new T.MeshStandardMaterial({
        map: ceilMap,
        roughness: 0.86,
        metalness: 0,
        color: region.ceiling,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
    }
  }
  const puddleMat = new T.MeshStandardMaterial({
    color: '#34332a',
    roughness: 0.18,
    metalness: 0.08,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const outletMat = new T.MeshStandardMaterial({ color: '#d8cfb6', roughness: 0.78, metalness: 0.04 })
  const outletHoleMat = new T.MeshStandardMaterial({ color: '#28261f', roughness: 0.7, metalness: 0.1 })
  function chunkMaterial(key: string): T.Material {
    if (key === 'metal') return metalMat
    if (key === 'puddle') return puddleMat
    if (key === 'outlet') return outletMat
    if (key === 'outlet-hole') return outletHoleMat
    if (key.startsWith('furn-')) return furnitureMats[key] ?? wallMat
    const split = key.indexOf(':')
    if (split < 0) return wallMat
    const family = key.slice(0, split)
    const mats = regionMats[key.slice(split + 1)] ?? regionMats[generatedRegions[0].id]
    if (family === 'floor') return mats.floor
    if (family === 'ceiling') return mats.ceiling
    return mats.wall
  }

  // Landmark damp patch floating just above the carpet in the start room.
  const stain = new T.Mesh(
    new T.CircleGeometry(dampSpot.radius, 28),
    new T.MeshStandardMaterial({
      color: '#5a4828',
      transparent: true,
      opacity: 0.42,
      roughness: 1,
      metalness: 0,
      depthWrite: false,
    }),
  )
  stain.rotation.x = -Math.PI / 2
  stain.position.set(dampSpot.x, 0.01, dampSpot.z)
  scene.add(stain)

  scene.background = new T.Color('#16140e')
  scene.fog = new T.FogExp2(0x16140e, 0.038)
  scene.add(new T.AmbientLight(0xfff2c8, 0.28))

  // One cached overhead key casts furniture, prop and Being shadows without
  // the cost of shadow maps on every fluorescent point light.
  const shadowKey = new T.DirectionalLight(0xfff0c8, 0.32)
  shadowKey.castShadow = true
  shadowKey.shadow.mapSize.set(1024, 1024)
  shadowKey.shadow.camera.left = -14
  shadowKey.shadow.camera.right = 14
  shadowKey.shadow.camera.top = 14
  shadowKey.shadow.camera.bottom = -14
  shadowKey.shadow.camera.near = 0.5
  shadowKey.shadow.camera.far = 36
  shadowKey.shadow.bias = -0.0004
  shadowKey.shadow.normalBias = 0.035
  shadowKey.shadow.radius = 2
  shadowKey.shadow.camera.updateProjectionMatrix()
  scene.add(shadowKey, shadowKey.target)
  function shadows(px: number, pz: number) {
    shadowKey.position.set(px - 3.5, 12, pz - 2.5)
    shadowKey.target.position.set(px, 0, pz)
    shadowKey.target.updateMatrixWorld()
  }
  shadows(0, 0)

  const shiftMeshes: T.Mesh[] = []

  for (const solid of level0Layout) {
    const [x, y, z, w, h, d, finish] = solid
    if (finish === 'prop') continue
    const mat =
      finish === 'floor' ? floorMat : finish === 'ceiling' ? ceilMat : wallMat
    const geo = new T.BoxGeometry(w, h, d)
    if (finish === 'floor') boxUvMeters(geo, w, h, d, FLOOR_TILE, FLOOR_TILE)
    else if (finish === 'ceiling') boxUvMeters(geo, w, h, d, CEIL_TILE, CEIL_TILE)
    else boxUvMeters(geo, w, h, d, WALL_TILE.u, WALL_TILE.v)
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.receiveShadow = finish === 'floor' || finish === 'wall' || finish === 'shift' || finish === 'noclip'
    mesh.castShadow = finish === 'shift' || finish === 'noclip'
    if (finish === 'shift') {
      mesh.visible = false
      shiftMeshes.push(mesh)
    }
    scene.add(mesh)
  }

  const tapeMat = buildNoclipTape(scene)
  const beforeProps = new Set(scene.children)
  buildLevel0Props(scene)
  for (const object of scene.children) {
    if (beforeProps.has(object)) continue
    object.traverse(obj => {
      if (!(obj instanceof T.Mesh)) return
      const material = Array.isArray(obj.material) ? obj.material[0] : obj.material
      obj.castShadow = !material.transparent
      obj.receiveShadow = true
    })
  }
  buildLevel0Graffiti(scene)
  void loadLevel0Models(scene, sim).catch(err => console.warn('Level 0 prop models unavailable', err))
  const entity = buildEntity(scene, level0Wing)

  /** Put a cell's practical light on a real working fixture, never in empty air. */
  function fixtureLight(
    offsets: Array<[number, number, LampState]>,
    baseX: number,
    baseZ: number,
    seed: number,
  ) {
    const lit = offsets.filter(item => item[2] === 'lit')
    const dim = offsets.filter(item => item[2] === 'dim')
    const pool = lit.length ? lit : dim
    if (!pool.length) return undefined
    const [ox, oz, state] = pool[Math.abs(seed) % pool.length]
    return { x: baseX + ox, z: baseZ + oz, dim: state === 'dim' }
  }

  const litCells = [...cells, ...level0Wing.cells]
  function coreLampOffsets(ix: number, iz: number): Array<[number, number, LampState]> {
    const dimCell = (ix === 0 && iz === 2) || ix >= 4
    if (dimCell) {
      return [
        [-1.05, -0.85, 'dim'],
        [1.05, -0.85, 'dead'],
        [-1.05, 0.85, 'dead'],
        [1.05, 0.85, 'dead'],
      ]
    }
    return [
      [-1.05, -0.85, 'lit'],
      [1.05, -0.85, 'lit'],
      [-1.05, 0.85, 'lit'],
      [1.05, 0.85, (ix + iz) % 2 === 0 ? 'lit' : 'dim'],
    ]
  }
  for (const [ix, iz] of litCells) {
    const cx = ix * CELL
    const cz = iz * CELL
    const anchor = fixtureLight(coreLampOffsets(ix, iz), cx, cz, ix * 7 + iz * 13)
    const dim = anchor?.dim ?? true
    const lamp = new T.PointLight(
      dim ? 0xc4b48a : 0xfff3d0,
      anchor ? (dim ? 0.38 : 1.05) : 0,
      dim ? 7 : 9.5,
      1.55,
    )
    lamp.position.set(anchor?.x ?? cx, CEILING - 0.35, anchor?.z ?? cz)
    scene.add(lamp)
  }

  // Streamed infinite halls: 2x2-cell chunks merged per material.
  const CHUNK = 2
  const LOAD_RADIUS = 4
  const UNLOAD_RADIUS = 5
  const LIGHT_POOL = 4
  type Chunk = {
    group: T.Group
    handles: number[]
    cells: Array<[number, number]>
    standees: StandeeSpot[]
  }
  const chunks = new Map<string, Chunk>()
  const builtEmpty = new Set<string>()
  let pendingBuild: Array<{ key: string; chx: number; chz: number; dist: number }> = []
  const pendingDispose: Chunk[] = []
  let lastStream = ''
  const furnitureLayer = furniture ? createFurnitureLayer(scene, furniture) : undefined
  const lampLayer = createLampLayer(scene)

  function refreshFurniture() {
    if (!furnitureLayer) return
    const items: GeneratedFurnitureItem[] = []
    for (const chunk of chunks.values()) {
      for (const [ix, iz] of chunk.cells) items.push(...generatedFurnitureLayout(ix, iz))
    }
    furnitureLayer.update(items)
  }

  function refreshLamps() {
    const items: LampPlacement[] = []
    const y = CEILING - 0.05
    for (const [ix, iz] of litCells) {
      for (const [ox, oz, state] of coreLampOffsets(ix, iz)) {
        items.push({ x: ix * CELL + ox, y, z: iz * CELL + oz, state })
      }
    }
    for (const chunk of chunks.values()) {
      for (const [ix, iz] of chunk.cells) {
        const low = corridorLow(ix, iz)
        const { offsets } = generatedLampPattern(ix, iz)
        for (const [ox, oz, state] of offsets) {
          items.push({
            x: ix * CELL + ox,
            y: low ? CRAWL_HEIGHT : y,
            z: iz * CELL + oz,
            state,
            scale: low ? 0.72 : 1,
          })
        }
      }
    }
    lampLayer.update(items)
  }
  refreshLamps()

  // Constant light pool: Three.js recompiles materials whenever the visible light count changes.
  const lightPool = Array.from({ length: LIGHT_POOL }, () => {
    const light = new T.PointLight(0xfff3d0, 0, 9.5, 1.55)
    light.position.set(0, CEILING - 0.35, 0)
    scene.add(light)
    return light
  })

  function buildChunk(chx: number, chz: number): Chunk | null {
    const buckets: Record<string, T.BufferGeometry[]> = {}
    const handles: number[] = []
    const chunkCells: Array<[number, number]> = []
    const chunkStandees: StandeeSpot[] = []
    const chunkMarks: GeneratedLandmark[] = []
    for (let dx = 0; dx < CHUNK; dx++) {
      for (let dz = 0; dz < CHUNK; dz++) {
        const ix = chx * CHUNK + dx
        const iz = chz * CHUNK + dz
        if (coreCell(ix, iz)) continue
        chunkCells.push([ix, iz])
        const region = generatedRegion(ix, iz)
        const standee = standeeInCell(ix, iz)
        if (standee) {
          chunkStandees.push(standee)
          if (sim) handles.push(sim.addSolid(standeeSolid(standee)))
        }
        const mark = generatedLandmark(ix, iz)
        if (mark) chunkMarks.push(mark)
        for (const solid of generatedCellSolids(ix, iz)) {
          const [x, y, z, w, h, d, finish] = solid
          if (finish === 'prop') continue
          if (sim && finish !== 'ceiling') handles.push(sim.addSolid(solid))
          if (finish.startsWith('furn-') && furnitureLayer) continue
          const geo = new T.BoxGeometry(w, h, d)
          const key = finish === 'floor'
            ? `floor:${region.id}`
            : finish === 'ceiling' || finish === 'low-ceiling'
              ? `ceiling:${region.id}`
              : finish === 'metal'
                ? 'metal'
                : finish.startsWith('furn-')
                  ? finish
                  : `wall:${region.id}`
          const family = key.split(':')[0]
          if (family === 'floor') boxUvMeters(geo, w, h, d, FLOOR_TILE, FLOOR_TILE)
          else if (family === 'ceiling') boxUvMeters(geo, w, h, d, CEIL_TILE, CEIL_TILE)
          else if (family === 'wall') boxUvMeters(geo, w, h, d, WALL_TILE.u, WALL_TILE.v)
          geo.translate(x, y, z)
          ;(buckets[key] ??= []).push(geo)
        }
        if (generatedWetCell(ix, iz)) {
          for (let k = 0; k < 2; k++) {
            const angle = edgeHash(ix, iz, ix, iz, 301 + k) * Math.PI * 2
            const reach = 0.35 + edgeHash(ix, iz, ix, iz, 311 + k) * 0.9
            const radius = 0.4 + edgeHash(ix, iz, ix, iz, 321 + k) * 0.42
            const geo = new T.CircleGeometry(radius, 16)
            geo.rotateX(-Math.PI / 2)
            geo.translate(
              ix * CELL + Math.cos(angle) * reach,
              0.008 + k * 0.001,
              iz * CELL + Math.sin(angle) * reach,
            )
            ;(buckets.puddle ??= []).push(geo)
          }
        }
        const outlet = generatedOutlet(ix, iz)
        if (outlet) {
          const plate = new T.BoxGeometry(0.13, 0.19, 0.022)
          plate.rotateY(outlet.yaw)
          plate.translate(outlet.x, outlet.y, outlet.z)
          ;(buckets.outlet ??= []).push(plate)
          for (const oy of [-0.032, 0.032]) {
            const hole = new T.BoxGeometry(0.036, 0.046, 0.008)
            hole.rotateY(outlet.yaw)
            hole.translate(
              outlet.x + outlet.nx * 0.012,
              outlet.y + oy,
              outlet.z + outlet.nz * 0.012,
            )
            ;(buckets['outlet-hole'] ??= []).push(hole)
          }
        }
      }
    }
    if (!chunkCells.length) return null
    const group = new T.Group()
    for (const [key, list] of Object.entries(buckets)) {
      if (!list.length) continue
      const merged = mergeGeometries(list, false)
      list.forEach(geo => geo.dispose())
      if (merged) {
        const family = key.split(':')[0]
        const mesh = new T.Mesh(merged, chunkMaterial(key))
        mesh.receiveShadow = family === 'floor' || family === 'wall' || family === 'ceiling' || key === 'metal'
        mesh.castShadow = false
        group.add(mesh)
      }
    }
    for (const mark of chunkMarks) addLandmark(group, mark)
    for (const standee of chunkStandees) {
      const model = buildStandeeMesh(standee)
      model.traverse(obj => {
        if (!(obj instanceof T.Mesh)) return
        obj.castShadow = true
        obj.receiveShadow = true
      })
      group.add(model)
    }
    scene.add(group)
    const chunk: Chunk = { group, handles, cells: chunkCells, standees: chunkStandees }
    chunks.set(`${chx},${chz}`, chunk)
    return chunk
  }

  function disposeChunk(chunk: Chunk) {
    scene.remove(chunk.group)
    chunk.group.traverse(obj => {
      if (obj instanceof T.Mesh) obj.geometry.dispose()
    })
    if (sim) {
      chunk.handles.forEach(handle => sim.removeSolid(handle))
    }
  }

  function updateLightPool(cx: number, cz: number) {
    const nearest: Array<{
      ix: number
      iz: number
      dist: number
      anchor: { x: number; z: number; dim: boolean }
      low: boolean
    }> = []
    for (const chunk of chunks.values()) {
      for (const [ix, iz] of chunk.cells) {
        const dist = Math.max(Math.abs(ix - cx), Math.abs(iz - cz))
        if (dist > 2) continue
        const { offsets } = generatedLampPattern(ix, iz)
        const anchor = fixtureLight(offsets, ix * CELL, iz * CELL, ix * 11 + iz * 17)
        if (!anchor) continue
        nearest.push({ ix, iz, dist, anchor, low: corridorLow(ix, iz) })
      }
    }
    nearest.sort((a, b) => a.dist - b.dist)
    for (let i = 0; i < lightPool.length; i++) {
      const light = lightPool[i]
      const cell = nearest[i]
      if (!cell) {
        light.intensity = 0
        continue
      }
      const dim = cell.anchor.dim
      const lightY = cell.low ? CRAWL_HEIGHT - 0.18 : CEILING - 0.35
      light.position.set(cell.anchor.x, lightY, cell.anchor.z)
      light.color.set(dim ? 0xc4b48a : 0xfff3d0)
      light.distance = dim ? 7 : 9.5
      light.intensity = dim ? 0.38 : 1.05
    }
  }

  /** Keep generated halls around the player cell loaded, one chunk per frame. */
  function stream(px: number, pz: number) {
    const cx = Math.round(px / CELL)
    const cz = Math.round(pz / CELL)
    const centerKey = `${cx},${cz}`
    let furnitureDirty = false
    if (centerKey !== lastStream) {
      lastStream = centerKey
      const curChx = Math.floor(cx / CHUNK)
      const curChz = Math.floor(cz / CHUNK)
      const curKey = `${curChx},${curChz}`
      if (!chunks.has(curKey) && !builtEmpty.has(curKey)) {
        if (!buildChunk(curChx, curChz)) builtEmpty.add(curKey)
        else furnitureDirty = true
      }
      const minX = Math.floor((cx - LOAD_RADIUS) / CHUNK)
      const maxX = Math.floor((cx + LOAD_RADIUS) / CHUNK)
      const minZ = Math.floor((cz - LOAD_RADIUS) / CHUNK)
      const maxZ = Math.floor((cz + LOAD_RADIUS) / CHUNK)
      pendingBuild = []
      for (let chx = minX; chx <= maxX; chx++) {
        for (let chz = minZ; chz <= maxZ; chz++) {
          const key = `${chx},${chz}`
          if (chunks.has(key) || builtEmpty.has(key)) continue
          const mx = chx * CHUNK + (CHUNK - 1) / 2
          const mz = chz * CHUNK + (CHUNK - 1) / 2
          pendingBuild.push({ key, chx, chz, dist: Math.max(Math.abs(mx - cx), Math.abs(mz - cz)) })
        }
      }
      pendingBuild.sort((a, b) => a.dist - b.dist)
      for (const [key, chunk] of [...chunks]) {
        let nearest = Infinity
        for (const [ix, iz] of chunk.cells) {
          nearest = Math.min(nearest, Math.max(Math.abs(ix - cx), Math.abs(iz - cz)))
        }
        if (nearest > UNLOAD_RADIUS) {
          chunks.delete(key)
          pendingDispose.push(chunk)
          furnitureDirty = true
        }
      }
      updateLightPool(cx, cz)
    }
    const next = pendingBuild.shift()
    if (next && !chunks.has(next.key) && !builtEmpty.has(next.key)) {
      if (!buildChunk(next.chx, next.chz)) builtEmpty.add(next.key)
      else {
        furnitureDirty = true
        updateLightPool(Math.round(px / CELL), Math.round(pz / CELL))
      }
    }
    if (pendingDispose.length) {
      disposeChunk(pendingDispose.shift()!)
      furnitureDirty = true
    }
    if (furnitureDirty) {
      refreshFurniture()
      refreshLamps()
    }
  }

  function pulse(time: number) {
    tapeMat.emissiveIntensity = 0.04 + 0.05 * (0.5 + 0.5 * Math.sin(time * 1.4))
    lampLayer.pulse(time)
  }

  function standees() {
    const list: StandeeSpot[] = []
    for (const chunk of chunks.values()) list.push(...chunk.standees)
    return list
  }

  return { rooms: cells.length + level0Wing.cells.length, shiftMeshes, pulse, entity, stream, standees, shadows }
}

/**
 * Kane Pixels cue: blue painter's tape door on ordinary wallpaper.
 * Strips cross past the corners so the outline reads as tape, not a frame.
 */
function buildNoclipTape(scene: T.Scene) {
  const tapeMat = new T.MeshStandardMaterial({
    color: '#2f62c4',
    emissive: '#1a3f8a',
    emissiveIntensity: 0.06,
    roughness: 0.9,
    metalness: 0.02,
  })
  const wallZ = -CELL / 2 + WALL / 2
  const faceZ = wallZ + WALL / 2 + 0.014
  const doorW = 1.02
  const doorH = 2.12
  const doorY = 0.06 + doorH / 2
  const strip = 0.048
  const over = 0.085
  const depth = 0.01

  const add = (w: number, h: number, x: number, y: number) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, depth), tapeMat)
    mesh.position.set(x, y, faceZ)
    scene.add(mesh)
  }
  add(doorW + 2 * over, strip, 0, doorY + doorH / 2)
  add(doorW + 2 * over, strip, 0, doorY - doorH / 2)
  add(strip, doorH + 2 * over, -doorW / 2, doorY)
  add(strip, doorH + 2 * over, doorW / 2, doorY)
  return tapeMat
}
