import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CELL, CEILING, WALL, cells, coreCell, dampSpot, isLevel0Gateway, level0Links } from './plan'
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
  isLevel0EdgeOpen,
  type GeneratedFurnitureItem,
  type GeneratedLandmark,
  type LampState,
} from './procedural'
import { createFurnitureLayer, type FurnitureAssets } from './furniture'
import { createLampLayer, type LampPlacement } from './lamps'
import type { Level0Metrics } from './metrics'
import { level0Layout, level0Wing } from './layout'
import { buildLevel0Props } from './props'
import { loadLevel0Models } from './models'
import { buildLevel0Graffiti } from './graffiti'
import { buildStandeeMesh, standeeInCell, standeeSolid, type StandeeSpot } from './standee'
import { buildEntity } from './wing'
import { WORLD_ANISOTROPY, tuneTexture } from './quality'

const loader = new T.TextureLoader()

/** Full wallpaper motif size in metres (Sol: UV tied to world scale). */
const WALL_TILE = { u: 0.82, v: 1.15 }
/** Carpet grain tile in metres - finer than the old ~1.6 m repeat. */
const FLOOR_TILE = 0.62
/** Acoustic ceiling tile pitch in metres. */
const CEIL_TILE = 0.61

function loadMap(url: string, srgb: boolean, onSettled?: () => void) {
  const tex = loader.load(url, () => onSettled?.(), undefined, () => onSettled?.())
  // Renderer clamps to capabilities.getMaxAnisotropy() at upload time.
  return tuneTexture(tex, { srgb, anisotropy: WORLD_ANISOTROPY, repeat: true })
}

/**
 * Project world-space metres onto box faces so shared materials stay at repeat 1,1
 * and floor, ceiling and wallpaper grids continue across cell and chunk seams.
 */
function worldUvMeters(
  geo: T.BufferGeometry,
  tileU: number,
  tileV: number,
  originX = 0,
  originY = 0,
  originZ = 0,
) {
  const position = geo.getAttribute('position')
  const normal = geo.getAttribute('normal')
  const uv = geo.getAttribute('uv') as T.BufferAttribute
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) + originX
    const y = position.getY(i) + originY
    const z = position.getZ(i) + originZ
    const nx = Math.abs(normal.getX(i))
    const ny = Math.abs(normal.getY(i))
    const nz = Math.abs(normal.getZ(i))
    if (ny >= nx && ny >= nz) uv.setXY(i, x / tileU, z / tileV)
    else if (nx >= nz) uv.setXY(i, z / tileU, y / tileV)
    else uv.setXY(i, x / tileU, y / tileV)
  }
  uv.needsUpdate = true
}

type LandmarkMaterials = {
  stain: T.MeshStandardMaterial
  arrow: T.MeshStandardMaterial
  message: T.MeshStandardMaterial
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
  return tuneTexture(tex, { srgb: true, anisotropy: 8 })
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
  const painted = (map: T.Texture) => new T.MeshStandardMaterial({
    map,
    transparent: true,
    depthWrite: false,
    roughness: 1,
    metalness: 0,
    dithering: true,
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
      dithering: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    arrow: painted(arrow),
    message: painted(message),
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

/** Local illumination ignores working lamps hidden behind closed walls. */
export function litByLocalLamps(
  lamps: Iterable<LampPlacement>,
  x: number,
  z: number,
  sight?: (ax: number, az: number, bx: number, bz: number) => boolean,
) {
  const ix = Math.round(x / CELL)
  const iz = Math.round(z / CELL)
  const maxD2 = (CELL * 1.45) ** 2
  for (const lamp of lamps) {
    if (lamp.state === 'dead') continue
    const lix = Math.round(lamp.x / CELL)
    const liz = Math.round(lamp.z / CELL)
    if (lix === ix && liz === iz) return true
    const dx = lamp.x - x
    const dz = lamp.z - z
    if (dx * dx + dz * dz > maxD2) continue
    if (!sight || sight(x, z, lamp.x, lamp.z)) return true
  }
  return false
}

/** Build Level 0 visuals with Yasu wallpaper, amini ceiling and Carpet011 floor. */
export function buildLevel0(
  scene: T.Scene,
  sim?: Motion,
  furniture?: FurnitureAssets,
  metrics?: Level0Metrics,
) {
  const textureLoads: Promise<void>[] = []
  const loadTexture = (url: string, srgb: boolean) => {
    let settle!: () => void
    textureLoads.push(new Promise<void>(resolve => { settle = resolve }))
    return loadMap(url, srgb, settle)
  }
  const wallMap = loadTexture('/artwork/level0/backrooms-wall-diffuse.webp', true)
  const wallNorm = loadTexture('/artwork/level0/backrooms-wall-normal.webp', false)
  const wallRough = loadTexture('/artwork/level0/backrooms-wall-roughness.webp', false)
  // ambientCG Carpet011 (CC0) - Sol A/B winner candidate vs amini carpet.
  const floorMap = loadTexture('/artwork/level0/carpet011-color.webp', true)
  const floorNorm = loadTexture('/artwork/level0/carpet011-normal.webp', false)
  const ceilMap = loadTexture('/artwork/level0/backrooms-ceiling-tile-diffuse.webp', true)
  const texturesReady = Promise.all(textureLoads).then(() => undefined)

  const wallMat = new T.MeshStandardMaterial({
    map: wallMap,
    normalMap: wallNorm,
    normalScale: new T.Vector2(0.85, 0.85),
    roughnessMap: wallRough,
    roughness: 0.95,
    metalness: 0,
    dithering: true,
  })
  const floorMat = new T.MeshStandardMaterial({
    map: floorMap,
    normalMap: floorNorm,
    normalScale: new T.Vector2(0.55, 0.55),
    // Slight ochre so Carpet011 sits in the yellow Backrooms grade.
    color: '#e8d9a8',
    roughness: 0.96,
    metalness: 0,
    dithering: true,
  })
  const ceilMat = new T.MeshStandardMaterial({
    map: ceilMap,
    roughness: 0.86,
    metalness: 0,
    dithering: true,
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
        dithering: true,
      }),
      floor: new T.MeshStandardMaterial({
        map: floorMap,
        normalMap: floorNorm,
        normalScale: new T.Vector2(0.55, 0.55),
        color: region.floor,
        roughness: 0.96,
        metalness: 0,
        dithering: true,
      }),
      ceiling: new T.MeshStandardMaterial({
        map: ceilMap,
        roughness: 0.86,
        metalness: 0,
        color: region.ceiling,
        dithering: true,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
    }
  }
  const puddleMat = new T.MeshPhysicalMaterial({
    color: '#26261f',
    roughness: 0.14,
    metalness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    dithering: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const outletMap = loadTexture('/artwork/level0/outlet.webp', true)
  const outletMat = new T.MeshStandardMaterial({
    map: outletMap,
    alphaTest: 0.35,
    roughness: 0.62,
    metalness: 0.04,
    dithering: true,
    side: T.DoubleSide,
  })
  function chunkMaterial(key: string): T.Material {
    if (key === 'metal') return metalMat
    if (key === 'puddle') return puddleMat
    if (key === 'outlet') return outletMat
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
    if (finish === 'floor') worldUvMeters(geo, FLOOR_TILE, FLOOR_TILE, x, y, z)
    else if (finish === 'ceiling') worldUvMeters(geo, CEIL_TILE, CEIL_TILE, x, y, z)
    else worldUvMeters(geo, WALL_TILE.u, WALL_TILE.v, x, y, z)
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
  const propsReady = buildLevel0Props(scene)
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
  const modelsReady = loadLevel0Models(scene, sim).catch(err => {
    console.warn('Level 0 prop models unavailable', err)
  })
  const entity = buildEntity(scene, level0Wing, metrics)
  const assetsReady = Promise.all([
    texturesReady,
    propsReady,
    modelsReady,
    entity.dressedReady,
  ]).then(() => undefined)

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
  const blackouts = new Set<string>()
  const alteredCells = new Set<string>()
  type CoreLight = {
    ix: number
    iz: number
    x: number
    y: number
    z: number
    dim: boolean
    base: number
  }
  const coreLights = new Map<string, CoreLight>()
  for (const [ix, iz] of litCells) {
    const cx = ix * CELL
    const cz = iz * CELL
    const anchor = fixtureLight(coreLampOffsets(ix, iz), cx, cz, ix * 7 + iz * 13)
    const dim = anchor?.dim ?? true
    const base = anchor ? (dim ? 0.38 : 1.05) : 0
    if (!anchor || base <= 0) continue
    coreLights.set(`${ix},${iz}`, {
      ix,
      iz,
      x: anchor.x,
      y: CEILING - 0.35,
      z: anchor.z,
      dim,
      base,
    })
  }

  // Streamed infinite halls: 2x2-cell chunks merged per material.
  const CHUNK = 2
  const LOAD_RADIUS = 4
  const UNLOAD_RADIUS = 5
  const LIGHT_POOL = 6
  type Chunk = {
    key: string
    group: T.Group
    handles: number[]
    cells: Array<[number, number]>
    standees: StandeeSpot[]
    lamps: LampPlacement[]
  }
  const chunks = new Map<string, Chunk>()
  const builtEmpty = new Set<string>()
  let pendingBuild: Array<{ key: string; chx: number; chz: number; dist: number }> = []
  const pendingDispose: Chunk[] = []
  let lastStream = ''
  const CORE_LAMPS_KEY = '__core__'
  const furnitureLayer = furniture ? createFurnitureLayer(scene, furniture) : undefined
  const lampLayer = createLampLayer(scene)

  function coreLampPlacements(): LampPlacement[] {
    const list: LampPlacement[] = []
    for (const [ix, iz] of litCells) {
      const dark = blackouts.has(`${ix},${iz}`)
      for (const [ox, oz, state] of coreLampOffsets(ix, iz)) {
        list.push({
          x: ix * CELL + ox,
          y: CEILING - 0.05,
          z: iz * CELL + oz,
          state: dark ? 'dead' : state,
        })
      }
    }
    return list
  }
  let coreLamps = coreLampPlacements()
  const coreLampStart = performance.now()
  lampLayer.setChunk(CORE_LAMPS_KEY, coreLamps)
  metrics?.recordLampUpdate(performance.now() - coreLampStart)

  function cellLampPlacements(ix: number, iz: number): LampPlacement[] {
    const low = corridorLow(ix, iz)
    const key = `${ix},${iz}`
    const dark = blackouts.has(key) || alteredCells.has(key)
    const { offsets } = generatedLampPattern(ix, iz)
    return offsets.map(([ox, oz, state]) => ({
      x: ix * CELL + ox,
      y: low ? CRAWL_HEIGHT : CEILING - 0.05,
      z: iz * CELL + oz,
      state: dark ? 'dead' : state,
      scale: low ? 0.72 : 1,
    }))
  }

  function updateLoadedMetrics() {
    if (!metrics) return
    let solids = 0
    let standeeCount = 0
    for (const chunk of chunks.values()) {
      solids += chunk.handles.length
      standeeCount += chunk.standees.length
    }
    const furnitureCounts = furnitureLayer?.counts()
    metrics.setLoaded({
      chunks: chunks.size,
      furniture: furnitureCounts?.total ?? 0,
      furnitureFull: furnitureCounts?.full ?? 0,
      furnitureLod: furnitureCounts?.lod ?? 0,
      lamps: lampLayer.count(),
      solids,
      standees: standeeCount,
    })
  }

  // Constant light pool: Three.js recompiles materials whenever the visible light count changes.
  const lightPool = Array.from({ length: LIGHT_POOL }, () => {
    const light = new T.PointLight(0xfff3d0, 0, 9.5, 1.55)
    light.position.set(0, CEILING - 0.35, 0)
    scene.add(light)
    return light
  })
  const coreLinks = new Set(
    [...level0Links, ...level0Wing.links].map(([ax, az, bx, bz]) =>
      ax < bx || (ax === bx && az < bz)
        ? `${ax},${az}-${bx},${bz}`
        : `${bx},${bz}-${ax},${az}`,
    ),
  )
  function lightEdgeOpen(ax: number, az: number, bx: number, bz: number) {
    const aCore = coreCell(ax, az)
    const bCore = coreCell(bx, bz)
    if (aCore && bCore) {
      const key = ax < bx || (ax === bx && az < bz)
        ? `${ax},${az}-${bx},${bz}`
        : `${bx},${bz}-${ax},${az}`
      return coreLinks.has(key)
    }
    if (aCore || bCore) return isLevel0Gateway(ax, az, bx, bz)
    return isLevel0EdgeOpen(ax, az, bx, bz)
  }
  function reachableLightCells(cx: number, cz: number) {
    const start = `${cx},${cz}`
    const seen = new Set<string>([start])
    let frontier: Array<[number, number]> = [[cx, cz]]
    for (let depth = 0; depth < 3; depth++) {
      const next: Array<[number, number]> = []
      for (const [ix, iz] of frontier) {
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = ix + dx
          const nz = iz + dz
          const key = `${nx},${nz}`
          if (seen.has(key) || !lightEdgeOpen(ix, iz, nx, nz)) continue
          seen.add(key)
          next.push([nx, nz])
        }
      }
      frontier = next
    }
    return seen
  }

  function buildChunk(chx: number, chz: number): Chunk | null {
    const buildStart = performance.now()
    const chunkKey = `${chx},${chz}`
    const buckets: Record<string, T.BufferGeometry[]> = {}
    const handles: number[] = []
    const chunkCells: Array<[number, number]> = []
    const chunkStandees: StandeeSpot[] = []
    const chunkMarks: GeneratedLandmark[] = []
    const chunkFurniture: GeneratedFurnitureItem[] = []
    const chunkLamps: LampPlacement[] = []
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
        if (furnitureLayer) chunkFurniture.push(...generatedFurnitureLayout(ix, iz))
        chunkLamps.push(...cellLampPlacements(ix, iz))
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
          if (family === 'floor') worldUvMeters(geo, FLOOR_TILE, FLOOR_TILE, x, y, z)
          else if (family === 'ceiling') worldUvMeters(geo, CEIL_TILE, CEIL_TILE, x, y, z)
          else if (family === 'wall') worldUvMeters(geo, WALL_TILE.u, WALL_TILE.v, x, y, z)
          geo.translate(x, y, z)
          ;(buckets[key] ??= []).push(geo)
        }
        if (generatedWetCell(ix, iz)) {
          for (let k = 0; k < 2; k++) {
            const angle = edgeHash(ix, iz, ix, iz, 301 + k) * Math.PI * 2
            const reach = 0.35 + edgeHash(ix, iz, ix, iz, 311 + k) * 0.9
            const radius = 0.4 + edgeHash(ix, iz, ix, iz, 321 + k) * 0.42
            const geo = new T.CircleGeometry(radius, 18)
            const shape = geo.getAttribute('position')
            const phaseA = edgeHash(ix, iz, ix, iz, 331 + k) * Math.PI * 2
            const phaseB = edgeHash(ix, iz, ix, iz, 341 + k) * Math.PI * 2
            for (let v = 1; v < shape.count; v++) {
              const vx = shape.getX(v)
              const vy = shape.getY(v)
              const angle = Math.atan2(vy, vx)
              const wobble = 0.86 + Math.sin(angle * 3 + phaseA) * 0.17 + Math.sin(angle * 5 + phaseB) * 0.09
              shape.setXY(v, vx * wobble, vy * wobble)
            }
            shape.needsUpdate = true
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
          const plate = new T.PlaneGeometry(0.12, 0.17)
          plate.rotateY(outlet.yaw)
          plate.translate(
            outlet.x + outlet.nx * 0.006,
            outlet.y,
            outlet.z + outlet.nz * 0.006,
          )
          ;(buckets.outlet ??= []).push(plate)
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
    const chunk: Chunk = {
      key: chunkKey,
      group,
      handles,
      cells: chunkCells,
      standees: chunkStandees,
      lamps: chunkLamps,
    }
    chunks.set(chunkKey, chunk)
    metrics?.recordChunkBuild(performance.now() - buildStart)
    const furnitureStart = performance.now()
    furnitureLayer?.setChunk(chunkKey, chunkFurniture)
    if (furnitureLayer) metrics?.recordFurnitureUpdate(performance.now() - furnitureStart)
    const lampStart = performance.now()
    lampLayer.setChunk(chunkKey, chunkLamps)
    metrics?.recordLampUpdate(performance.now() - lampStart)
    return chunk
  }

  function disposeChunk(chunk: Chunk) {
    const furnitureStart = performance.now()
    furnitureLayer?.removeChunk(chunk.key)
    if (furnitureLayer) metrics?.recordFurnitureUpdate(performance.now() - furnitureStart)
    const lampStart = performance.now()
    lampLayer.removeChunk(chunk.key)
    metrics?.recordLampUpdate(performance.now() - lampStart)
    scene.remove(chunk.group)
    chunk.group.traverse(obj => {
      if (obj instanceof T.Mesh && !obj.userData.sharedGeometry) obj.geometry.dispose()
    })
    if (sim) {
      chunk.handles.forEach(handle => sim.removeSolid(handle))
    }
  }

  function updateLightPool(cx: number, cz: number) {
    const reachable = reachableLightCells(cx, cz)
    const nearest: Array<{
      key: string
      dist: number
      reachable: boolean
      x: number
      y: number
      z: number
      dim: boolean
      base: number
    }> = []
    for (const [key, light] of coreLights) {
      if (blackouts.has(key)) continue
      const dist = Math.max(Math.abs(light.ix - cx), Math.abs(light.iz - cz))
      if (dist > 3) continue
      nearest.push({
        key,
        dist,
        reachable: reachable.has(key),
        x: light.x,
        y: light.y,
        z: light.z,
        dim: light.dim,
        base: light.base,
      })
    }
    for (const chunk of chunks.values()) {
      for (const [ix, iz] of chunk.cells) {
        const dist = Math.max(Math.abs(ix - cx), Math.abs(iz - cz))
        if (dist > 3) continue
        const key = `${ix},${iz}`
        if (blackouts.has(key) || alteredCells.has(key)) continue
        const { offsets } = generatedLampPattern(ix, iz)
        const anchor = fixtureLight(offsets, ix * CELL, iz * CELL, ix * 11 + iz * 17)
        if (!anchor) continue
        const dim = anchor.dim
        nearest.push({
          key,
          dist,
          reachable: reachable.has(key),
          x: anchor.x,
          y: corridorLow(ix, iz) ? CRAWL_HEIGHT - 0.18 : CEILING - 0.35,
          z: anchor.z,
          dim,
          base: dim ? 0.38 : 1.05,
        })
      }
    }
    nearest.sort(
      (a, b) =>
        Number(b.reachable) - Number(a.reachable) ||
        a.dist - b.dist ||
        Number(a.dim) - Number(b.dim) ||
        a.key.localeCompare(b.key),
    )
    for (let i = 0; i < lightPool.length; i++) {
      const light = lightPool[i]
      const cell = nearest[i]
      if (!cell) {
        light.intensity = 0
        continue
      }
      light.position.set(cell.x, cell.y, cell.z)
      light.color.set(cell.dim ? 0xc4b48a : 0xfff3d0)
      light.distance = cell.dim ? 7 : 9.5
      light.intensity = cell.base
    }
  }

  function setBlackout(
    cells: readonly (readonly [number, number])[],
    dark: boolean,
    px?: number,
    pz?: number,
  ) {
    const keys = new Set<string>()
    for (const [ix, iz] of cells) {
      const key = `${ix},${iz}`
      keys.add(key)
      if (dark) blackouts.add(key)
      else blackouts.delete(key)
    }
    if (!keys.size) return
    let coreChanged = false
    for (const key of keys) {
      if (!coreLights.has(key)) continue
      coreChanged = true
    }
    if (coreChanged) {
      coreLamps = coreLampPlacements()
      const lampStart = performance.now()
      lampLayer.setChunk(CORE_LAMPS_KEY, coreLamps)
      metrics?.recordLampUpdate(performance.now() - lampStart)
      if (px !== undefined && pz !== undefined) {
        updateLightPool(Math.round(px / CELL), Math.round(pz / CELL))
      }
    }
    const touched: Chunk[] = []
    for (const chunk of chunks.values()) {
      if (chunk.cells.some(([ix, iz]) => keys.has(`${ix},${iz}`))) touched.push(chunk)
    }
    rebuildLampChunks(touched)
    if (touched.length) {
      updateLoadedMetrics()
      if (px !== undefined && pz !== undefined) {
        updateLightPool(Math.round(px / CELL), Math.round(pz / CELL))
      }
    }
  }

  function lampSources(
    x: number,
    z: number,
    limit = 4,
    sight?: (ax: number, az: number, bx: number, bz: number) => boolean,
  ) {
    const ranked: Array<{
      x: number
      y: number
      z: number
      state: LampState
      d2: number
    }> = []
    const consider = (lamp: LampPlacement) => {
      if (lamp.state === 'dead') return
      const dx = lamp.x - x
      const dz = lamp.z - z
      ranked.push({ x: lamp.x, y: lamp.y, z: lamp.z, state: lamp.state, d2: dx * dx + dz * dz })
    }
    for (const lamp of coreLamps) consider(lamp)
    for (const chunk of chunks.values()) {
      for (const lamp of chunk.lamps) consider(lamp)
    }
    ranked.sort((a, b) => a.d2 - b.d2)
    // Spatial prefilter first: sight traces only run for a bounded candidate set.
    const probes = ranked.slice(0, Math.min(ranked.length, Math.max(limit, 12)))
    const checked = probes.map(({ x: lx, y, z: lz, state, d2 }) => ({
      x: lx,
      y,
      z: lz,
      state,
      d2,
      occluded: sight ? !sight(x, z, lx, lz) : false,
    }))
    checked.sort((a, b) => Number(a.occluded) - Number(b.occluded) || a.d2 - b.d2)
    return checked.slice(0, limit).map(({ x: lx, y, z: lz, state, occluded }) => ({
      x: lx,
      y,
      z: lz,
      state,
      occluded,
    }))
  }

  /** True when a working local fixture or one seen through an opening lights the spot. */
  function localIllumination(
    x: number,
    z: number,
    sight?: (ax: number, az: number, bx: number, bz: number) => boolean,
  ) {
    const lamps = function* () {
      yield* coreLamps
      for (const chunk of chunks.values()) yield* chunk.lamps
    }
    return litByLocalLamps(lamps(), x, z, sight)
  }

  function rebuildLampChunks(touched: Chunk[]) {
    for (const chunk of touched) {
      const lamps: LampPlacement[] = []
      for (const [ix, iz] of chunk.cells) lamps.push(...cellLampPlacements(ix, iz))
      chunk.lamps = lamps
      const lampStart = performance.now()
      lampLayer.setChunk(chunk.key, lamps)
      metrics?.recordLampUpdate(performance.now() - lampStart)
    }
  }

  /** Persistent room alteration: returning later reveals the lights are different. */
  function alterCell(ix: number, iz: number, px?: number, pz?: number) {
    if (coreCell(ix, iz)) return false
    const key = `${ix},${iz}`
    if (alteredCells.has(key)) return false
    alteredCells.add(key)
    const touched = [...chunks.values()].filter(chunk =>
      chunk.cells.some(([cx, cz]) => cx === ix && cz === iz),
    )
    rebuildLampChunks(touched)
    if (touched.length) {
      updateLoadedMetrics()
      if (px !== undefined && pz !== undefined) {
        updateLightPool(Math.round(px / CELL), Math.round(pz / CELL))
      }
    }
    return true
  }

  function resetAlterations(px?: number, pz?: number) {
    if (!alteredCells.size) return
    const cells = new Set(alteredCells)
    alteredCells.clear()
    const touched: Chunk[] = []
    for (const chunk of chunks.values()) {
      if (chunk.cells.some(([ix, iz]) => cells.has(`${ix},${iz}`))) touched.push(chunk)
    }
    rebuildLampChunks(touched)
    if (touched.length) {
      updateLoadedMetrics()
      if (px !== undefined && pz !== undefined) {
        updateLightPool(Math.round(px / CELL), Math.round(pz / CELL))
      }
    }
  }

  /** Keep generated halls around the player cell loaded, one chunk per frame. */
  function stream(px: number, pz: number) {
    const cx = Math.round(px / CELL)
    const cz = Math.round(pz / CELL)
    const centerKey = `${cx},${cz}`
    let changed = false
    if (centerKey !== lastStream) {
      lastStream = centerKey
      const viewStart = performance.now()
      const viewChanged = furnitureLayer?.setView(px, pz) ?? false
      if (furnitureLayer) metrics?.recordFurnitureUpdate(performance.now() - viewStart)
      if (viewChanged) changed = true
      const curChx = Math.floor(cx / CHUNK)
      const curChz = Math.floor(cz / CHUNK)
      const curKey = `${curChx},${curChz}`
      if (!chunks.has(curKey) && !builtEmpty.has(curKey)) {
        if (!buildChunk(curChx, curChz)) builtEmpty.add(curKey)
        else changed = true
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
        }
      }
      updateLightPool(cx, cz)
    }
    const next = pendingBuild.shift()
    if (next && !chunks.has(next.key) && !builtEmpty.has(next.key)) {
      if (!buildChunk(next.chx, next.chz)) builtEmpty.add(next.key)
      else {
        changed = true
        updateLightPool(Math.round(px / CELL), Math.round(pz / CELL))
      }
    }
    if (pendingDispose.length) {
      disposeChunk(pendingDispose.shift()!)
      changed = true
    }
    if (changed) updateLoadedMetrics()
  }

  function pulse(time: number) {
    tapeMat.emissiveIntensity = 0.04 + 0.05 * (0.5 + 0.5 * Math.sin(time * 1.4))
    furnitureLayer?.pulse(time)
    lampLayer.pulse(time)
  }

  function standees() {
    const list: StandeeSpot[] = []
    for (const chunk of chunks.values()) list.push(...chunk.standees)
    return list
  }

  function setCrtPower(x: number, _y: number, z: number, on: boolean) {
    return furnitureLayer?.setCrtPower(x, z, on) ?? false
  }

  function resetCrtPower() {
    return furnitureLayer?.resetCrtPower() ?? false
  }

  return {
    rooms: cells.length + level0Wing.cells.length,
    shiftMeshes,
    pulse,
    entity,
    stream,
    standees,
    shadows,
    modelsReady,
    assetsReady,
    setBlackout,
    alterCell,
    resetAlterations,
    lampSources,
    localIllumination,
    setCrtPower,
    resetCrtPower,
  }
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
