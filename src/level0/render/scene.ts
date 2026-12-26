import { level0Asset } from '../../app/assets/assets'
import { reducedFlashes } from '../../app/ui/comfort'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CELL, CEILING, WALL, cells, coreCell, dampSpot } from '../world/plan'
import type { Ladder, Motion } from '../../engine/physics/character'
import {
  CRAWL_HEIGHT,
  CHUNK_SIZE,
  GENERATED_MESSAGE_VARIANTS,
  corridorLow,
  generatedCeilingGlitches,
  generatedCellSolids,
  generatedFurnitureLayout,
  generatedLampPattern,
  generatedLandmark,
  generatedRegion,
  generatedRegions,
  generatedStructuralGlitches,
  generatedVentCell,
  type GeneratedFurnitureItem,
  type GeneratedFurnitureType,
  type GeneratedLandmark,
  type LampState,
} from '../world/procedural'
import { ceilingGlitchMeshes, structuralGlitchMeshes } from './glitch-view'
import { createFurnitureLayer, type FurnitureAssets } from './furniture'
import { createLampLayer, type LampPlacement } from './lamps'
import type { Level0Metrics } from '../game/metrics'
import { createLevel0Nav } from '../game/nav'
import { currentLayout } from '../world/layout'
import { buildLevel0Props } from './props'
import { buildPoleRoom } from './pole-room'
import { buildEndlessWindow, updateEndlessWindow } from './endless-window'
import { buildFilmSets } from './film-sets'
import {
  buildLevel0SetPieces,
  buildVentLadderInstances,
  buildVentShellGeometry,
  createVentTunnelMaterials,
  loadLevel0SetPieceAssets,
  prepareVentLadderTemplate,
  type SetPieceViewer,
} from './set-pieces'
import {
  ventExitLadder,
  ventExitLadderX,
  ventExitWallZ,
  ventLadder,
  ventShaftForCell,
  type VentShaft,
} from './set-piece-solids'
import { loadChairModels, loadLevel0Models } from './models'
import { buildLevel0Graffiti, paintGeneratedArrow, paintGeneratedTally, paintGeneratedWarning } from './graffiti'
import { buildLevel0Lore } from './lore'
import { buildPresenceMesh, presenceInCell, type PresenceCue, type PresenceSpot } from '../game/presences'
import { presenceRoute } from '../game/presence-ai'
import { createPresenceItem, resetPresenceItem, updatePresenceItem, type PresenceItem } from '../game/presence-runtime'
import { buildStandeeMesh, standeeInCell, standeeSolid, type StandeeSpot } from './standee'
import { buildEntity } from '../world/wing'
import { generatedNoclipInCell } from '../game/noclip'
import { applyRoomDarkness, setRoomDarkCells, setRoomDarkViewer } from './room-dark'
import { LEVEL0_FOG_COLOR, LEVEL0_FOG_DENSITY } from '../game/atmosphere'
import { buildGeneratedArmchairFallback, generatedArmchairInCell, generatedArmchairSolid, type GeneratedExtra } from './generated-extras'
import { cloneProp, loadPropModel, placeProp } from './prop-models'
import { WORLD_ANISOTROPY, tuneTexture } from '../../engine/render/materials'
import { loadKtx2Texture } from '../../engine/render/textures'
import { activeWorld, hashInt } from '../world/world'
import { LONG_FRAME_MS, profiles, type Quality } from '../../engine/render/quality'

const loader = new T.TextureLoader()

/** Full wallpaper motif size in metres (Sol: UV tied to world scale). */
const WALL_TILE = { u: 0.82, v: 1.15 }
/** Carpet grain tile in metres - finer than the old ~1.6 m repeat. */
const FLOOR_TILE = 0.62
/** Acoustic ceiling tile pitch in metres. */
const CEIL_TILE = 0.61

async function loadMap(url: string, srgb: boolean) {
  const source = level0Asset(url)
  let texture: T.Texture
  if (source.endsWith('.ktx2')) {
    try {
      texture = await loadKtx2Texture(source)
    } catch (error) {
      console.warn('Compressed texture unavailable, using WebP fallback', source, error)
      const fallback = source.replace(/\.ktx2$/, '.webp')
      texture = await loader.loadAsync(fallback)
    }
  } else {
    texture = await loader.loadAsync(source)
  }
  // Renderer clamps to capabilities.getMaxAnisotropy() at upload time.
  return tuneTexture(texture, { srgb, anisotropy: WORLD_ANISOTROPY, repeat: true })
}

/**
 * Project world-space metres onto box faces so shared materials stay at repeat 1,1
 * and floor, ceiling and wallpaper grids continue across cell and chunk seams.
 */
export function worldUvMeters(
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

function stopSignTexture() {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  const cx = 128, cy = 128, radius = 118
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const angle = Math.PI / 8 + i * Math.PI / 4
    const x = cx + Math.cos(angle) * radius
    const y = cy + Math.sin(angle) * radius
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fillStyle = '#a92a20'
  ctx.fill()
  ctx.lineWidth = 9
  ctx.strokeStyle = '#e5ded0'
  ctx.stroke()
  // Grime and scratches.
  const grad = ctx.createLinearGradient(0, 0, 256, 256)
  grad.addColorStop(0, 'rgba(30, 20, 14, 0)')
  grad.addColorStop(1, 'rgba(30, 20, 14, 0.3)')
  ctx.fillStyle = grad
  ctx.fill()
  ctx.fillStyle = '#ece7db'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 82px "Arial Narrow", Arial, sans-serif'
  ctx.fillText('STOP', cx, cy + 6)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  return tuneTexture(tex, { srgb: true, anisotropy: 4 })
}

type LandmarkMaterials = {
  arrow: T.MeshStandardMaterial
  messages: T.MeshStandardMaterial[]
  tallies: T.MeshStandardMaterial[]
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
  const arrow = paintedTexture(paintGeneratedArrow, 640, 378)
  const messages = Array.from({ length: GENERATED_MESSAGE_VARIANTS }, (_, variant) =>
    paintedTexture((c, w, h) => paintGeneratedWarning(c, w, h, variant), 1024, 357),
  )
  const tallies = Array.from({ length: 3 }, (_, variant) =>
    paintedTexture((c, w, h) => paintGeneratedTally(c, w, h, variant), 512, 512),
  )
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
  })
  landmarkMats = {
    arrow: painted(arrow),
    messages: messages.map(painted),
    tallies: tallies.map(painted),
  }
  return landmarkMats
}

function addLandmark(group: T.Group, mark: GeneratedLandmark) {
  const mats = landmarkMaterials()
  const material = mark.kind === 'arrow'
    ? mats.arrow
    : mark.kind === 'tally'
      ? mats.tallies[((mark.variant ?? 0) % mats.tallies.length + mats.tallies.length) % mats.tallies.length]
      : mats.messages[((mark.variant ?? 0) % mats.messages.length + mats.messages.length) % mats.messages.length]
  const mesh = new T.Mesh(new T.PlaneGeometry(mark.w, mark.h), material)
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

let lightNav: ReturnType<typeof createLevel0Nav> | undefined
let lightWorld: ReturnType<typeof activeWorld> | undefined

/** A detour around a closed wall must not turn on the lamp directly behind it. */
export function reachableLightCells(cx: number, cz: number, sealed: boolean) {
  if (!lightNav || lightWorld !== activeWorld()) {
    lightWorld = activeWorld()
    const { wing } = currentLayout()
    lightNav = createLevel0Nav(wing.cells, wing.links)
  }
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
        if (Math.abs(nx - cx) + Math.abs(nz - cz) !== depth + 1) continue
        if (seen.has(key) || !lightNav.linked([ix, iz], [nx, nz], sealed)) continue
        seen.add(key)
        next.push([nx, nz])
      }
    }
    frontier = next
  }
  return seen
}

type LampSight = (ax: number, az: number, bx: number, bz: number) => boolean

/** Share the nearest twelve sight probes between exposure and positional hum. */
export function sampleLamps(items: Iterable<LampPlacement>, x: number, z: number, sight: LampSight) {
  const nearest: { lamp: LampPlacement; d2: number }[] = []
  const ix = Math.round(x / CELL)
  const iz = Math.round(z / CELL)
  let sameRoom = false
  for (const lamp of items) {
    if (lamp.state === 'dead') continue
    const d2 = (lamp.x - x) ** 2 + (lamp.z - z) ** 2
    if (d2 <= 2 * CELL * CELL && Math.round(lamp.x / CELL) === ix && Math.round(lamp.z / CELL) === iz) sameRoom = true
    if (nearest.length === 12 && d2 >= nearest[11].d2) continue
    let index = nearest.length
    while (index && nearest[index - 1].d2 > d2) index--
    nearest.splice(index, 0, { lamp, d2 })
    if (nearest.length > 12) nearest.pop()
  }
  const checked = nearest.map(({ lamp }) => ({
    ...lamp,
    occluded: !sight(x, z, lamp.x, lamp.z),
  }))
  const visible = checked.filter(lamp => !lamp.occluded)
  return {
    locallyLit: sameRoom || litByLocalLamps(visible, x, z),
    lamps: visible.concat(checked.filter(lamp => lamp.occluded)).slice(0, 4),
  }
}

/** Build Level 0 visuals with Yasu wallpaper, amini ceiling and Carpet011 floor. */
export async function buildLevel0(
  scene: T.Scene,
  sim?: Motion,
  furniture?: FurnitureAssets,
  metrics?: Level0Metrics,
  deferChairs = false,
  ambientPresences = true,
  quality: Quality = 'balanced',
) {
  const profile = profiles[quality]
  const withNormals = profile.normalMaps
  const { solids: level0Layout, wing: level0Wing } = currentLayout()
  const [
    wallMap, wallNorm, wallRough,
    floorMap, floorNorm, floorRough,
    ceilMap, ceilNorm, ceilRough,
    stainMap,
  ] = await Promise.all([
    loadMap('/artwork/level0/surfaces/backrooms-wall-diffuse.ktx2', true),
    withNormals ? loadMap('/artwork/level0/surfaces/backrooms-wall-normal.ktx2', false) : undefined,
    loadMap('/artwork/level0/surfaces/backrooms-wall-roughness.ktx2', false),
    // ambientCG Carpet011 (CC0) - Sol A/B winner candidate vs amini carpet.
    loadMap('/artwork/level0/surfaces/carpet011-color.ktx2', true),
    withNormals ? loadMap('/artwork/level0/surfaces/carpet011-normal.ktx2', false) : undefined,
    loadMap('/artwork/level0/surfaces/carpet011-roughness.ktx2', false),
    loadMap('/artwork/level0/surfaces/backrooms-ceiling-tile-diffuse.ktx2', true),
    withNormals ? loadMap('/artwork/level0/surfaces/backrooms-ceiling-tile-normal.ktx2', false) : undefined,
    loadMap('/artwork/level0/surfaces/backrooms-ceiling-tile-roughness.ktx2', false),
    loadMap('/artwork/level0/decals/stain.webp', true),
  ])

  // Preload the standing human template once; chunks clone it synchronously.
  const presenceTemplate = await loadPropModel('/artwork/level0/setpieces/hazmat.glb').catch(err => {
    console.warn('Presence model unavailable, keeping fallback silhouettes', err)
    return undefined
  })

  const wallMat = new T.MeshStandardMaterial({
    map: wallMap,
    color: '#f8e6a2',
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
    normalScale: new T.Vector2(0.72, 0.72),
    roughnessMap: floorRough,
    // Slight ochre so Carpet011 sits in the yellow Backrooms grade.
    color: '#e8d9a8',
    roughness: 1,
    metalness: 0,
    dithering: true,
  })
  const ceilMat = new T.MeshStandardMaterial({
    map: ceilMap,
    color: '#fff0cc',
    normalMap: ceilNorm,
    normalScale: new T.Vector2(0.58, 0.58),
    roughnessMap: ceilRough,
    roughness: 1,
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
  const glitchPileMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    dithering: true,
  })
  const glitchDarkMat = new T.MeshStandardMaterial({
    color: '#0a0907',
    roughness: 1,
    metalness: 0,
    side: T.DoubleSide,
  })
  const glitchEmissiveMat = new T.MeshStandardMaterial({
    color: '#fff2d0',
    emissive: '#ffe8b0',
    emissiveIntensity: 1.1,
    roughness: 0.4,
    metalness: 0,
  })
  const stopSignMap = stopSignTexture()
  const stopSignMat = new T.MeshStandardMaterial({
    map: stopSignMap,
    color: stopSignMap ? '#ffffff' : '#a92a20',
    transparent: !!stopSignMap,
    alphaTest: stopSignMap ? 0.35 : 0,
    side: T.DoubleSide,
    roughness: 0.82,
    metalness: 0.04,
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
        normalScale: new T.Vector2(0.72, 0.72),
        roughnessMap: floorRough,
        color: region.floor,
        roughness: 1,
        metalness: 0,
        dithering: true,
      }),
      ceiling: new T.MeshStandardMaterial({
        map: ceilMap,
        normalMap: ceilNorm,
        normalScale: new T.Vector2(0.58, 0.58),
        roughnessMap: ceilRough,
        roughness: 1,
        metalness: 0,
        color: region.ceiling,
        dithering: true,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      }),
    }
  }
  for (const material of [wallMat, floorMat, ceilMat, metalMat, glitchPileMat, glitchDarkMat, glitchEmissiveMat, stopSignMat]) {
    applyRoomDarkness(material)
  }
  for (const mats of Object.values(regionMats)) {
    applyRoomDarkness(mats.wall)
    applyRoomDarkness(mats.floor)
    applyRoomDarkness(mats.ceiling)
  }

  function chunkMaterial(key: string): T.Material {
    if (key === 'metal') return metalMat
    if (key === 'glitch-pile') return glitchPileMat
    if (key === 'glitch-dark') return glitchDarkMat
    if (key === 'glitch-emissive') return glitchEmissiveMat
    if (key === 'glitch-metal') return metalMat
    if (key === 'stop-sign') return stopSignMat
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
  const stainGeometry = new T.PlaneGeometry(dampSpot.radius * 2.9, dampSpot.radius * 2.9)
  stainGeometry.rotateX(-Math.PI / 2)
  stainGeometry.rotateY(0.45)
  const stain = new T.Mesh(
    stainGeometry,
    new T.MeshStandardMaterial({
      map: stainMap,
      transparent: true,
      opacity: 0.86,
      roughness: 1,
      metalness: 0,
      depthWrite: false,
      alphaTest: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  stain.position.set(dampSpot.x, 0.011, dampSpot.z)
  scene.add(stain)

  scene.background = new T.Color(LEVEL0_FOG_COLOR)
  scene.fog = new T.FogExp2(LEVEL0_FOG_COLOR, LEVEL0_FOG_DENSITY)
  // Profiles without image-based lighting need ambient fill to match desktop brightness.
  // Low also carries the film pass, which darkens the frame through contrast and vignette.
  const AMBIENT_INTENSITY = profile.environment ? 0.42 : profile.post ? 0.62 : 0.48
  const ambient = new T.AmbientLight(0xffefb8, AMBIENT_INTENSITY)
  scene.add(ambient)
  let blackoutDim = 0

  // One cached overhead key casts furniture, prop and Being shadows without
  // the cost of shadow maps on every fluorescent point light. It follows the
  // nearest working ceiling fixture so wall shadows match the room lights.
  const SHADOW_REACH = 9
  const SHADOW_INTENSITY = 0.2
  const shadowKey = new T.DirectionalLight(0xfff0c8, SHADOW_INTENSITY)
  // Minimal profile drops the directional fill light to save fragment work.
  shadowKey.visible = quality !== 'minimal'
  let shadowTargetIntensity = SHADOW_INTENSITY
  /** Scale the fill light and shadow key while a local blackout is active. */
  function setBlackoutDim(value: number) {
    blackoutDim = Math.max(0, Math.min(1, value))
    ambient.intensity = AMBIENT_INTENSITY * (1 - 0.55 * blackoutDim)
  }
  function setShadowSize(size: number) {
    shadowKey.castShadow = size > 0
    const shadow = shadowKey.shadow
    if (shadow.mapSize.x === size) return
    shadow.map?.dispose()
    shadow.map = null
    if (size) shadow.mapSize.set(size, size)
  }
  function setShadowStrength(on: boolean) {
    shadowKey.shadow.intensity = on ? 1 : 0
  }
  shadowKey.shadow.camera.left = -SHADOW_REACH
  shadowKey.shadow.camera.right = SHADOW_REACH
  shadowKey.shadow.camera.top = SHADOW_REACH
  shadowKey.shadow.camera.bottom = -SHADOW_REACH
  shadowKey.shadow.camera.near = 0.5
  shadowKey.shadow.camera.far = 26
  shadowKey.shadow.bias = -0.0004
  shadowKey.shadow.normalBias = 0.035
  shadowKey.shadow.radius = 2
  shadowKey.shadow.camera.updateProjectionMatrix()
  scene.add(shadowKey, shadowKey.target)
  let shadowSignature = ''
  /** Place the key light under the nearest working lamp. Returns true when the anchor changed. */
  function shadows(px: number, pz: number) {
    let anchor: { x: number; y: number; z: number; state: LampState } | undefined
    let best = SHADOW_REACH
    const consider = (lamp: LampPlacement) => {
      if (lamp.state === 'dead') return
      const dist = Math.hypot(lamp.x - px, lamp.z - pz)
      if (dist >= best) return
      best = dist
      anchor = lamp
    }
    for (const lamp of coreLamps) consider(lamp)
    for (const chunk of chunks.values()) {
      for (const lamp of chunk.lamps) consider(lamp)
    }
    if (anchor) {
      shadowTargetIntensity = SHADOW_INTENSITY * (anchor.state === 'dim' ? 0.45 : 1)
      shadowKey.position.set(anchor.x - 1.6, anchor.y + 4.6, anchor.z - 1.1)
      shadowKey.target.position.set(anchor.x, 0, anchor.z)
    } else {
      shadowTargetIntensity = SHADOW_INTENSITY * 0.08
      shadowKey.position.set(px - 1.6, CEILING + 4.6, pz - 1.1)
      shadowKey.target.position.set(px, 0, pz)
    }
    shadowKey.target.updateMatrixWorld()
    shadowKey.updateMatrixWorld()
    const signature = anchor
      ? `${anchor.x},${anchor.z},${anchor.state}`
      : `free:${px.toFixed(1)},${pz.toFixed(1)}`
    const changed = signature !== shadowSignature
    shadowSignature = signature
    return changed
  }

  const shiftMeshes: T.Mesh[] = []

  for (const solid of level0Layout) {
    const [x, y, z, w, h, d, finish] = solid
    if (finish === 'prop') continue
    const mat = finish === 'floor' ? floorMat : finish === 'ceiling' ? ceilMat : wallMat
    const geo = new T.BoxGeometry(w, h, d)
    if (finish === 'floor') worldUvMeters(geo, FLOOR_TILE, FLOOR_TILE, x, y, z)
    else if (finish === 'ceiling') worldUvMeters(geo, CEIL_TILE, CEIL_TILE, x, y, z)
    else worldUvMeters(geo, WALL_TILE.u, WALL_TILE.v, x, y, z)
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.receiveShadow = finish === 'floor' || finish === 'wall' || finish === 'shift' || finish === 'noclip'
    mesh.castShadow = finish === 'wall' || finish === 'shift' || finish === 'noclip'
    if (finish === 'shift') {
      mesh.visible = false
      shiftMeshes.push(mesh)
    }
    scene.add(mesh)
  }

  const tapeMat = buildNoclipTape(scene)
  const beforeProps = new Set(scene.children)
  buildLevel0Props(scene)
  const poleRoom = buildPoleRoom(scene)
  const endlessWindow = buildEndlessWindow(scene)
  buildFilmSets(scene)
  const setPieceNav = createLevel0Nav(level0Wing.cells, level0Wing.links, {
    allowCell: (x, z) => !corridorLow(x, z),
    radius: 0.3,
    obstacleMargin: 0.28,
    furnitureMargin: 0.35,
  })
  const setPieces = buildLevel0SetPieces(scene, setPieceNav, undefined, wallMat, floorMat, ceilMat)
  const ventMaterials = createVentTunnelMaterials(wallMat, floorMat, ceilMat)
  let ventLadderTemplate: T.Group | undefined
  const setPiecesReady = loadLevel0SetPieceAssets()
    .then(assets => {
      setPieces.attach(assets)
      ventLadderTemplate = prepareVentLadderTemplate(assets.ladder)
      for (const chunk of chunks.values()) populateChunkVentLadders(chunk)
    })
    .catch(err => {
      console.warn('Level 0 set piece models unavailable', err)
    })
  for (const object of scene.children) {
    if (beforeProps.has(object)) continue
    object.traverse(obj => {
      if (!(obj instanceof T.Mesh)) return
      const material = Array.isArray(obj.material) ? obj.material[0] : obj.material
      obj.castShadow = !material.transparent
      obj.receiveShadow = true
    })
  }
  const graffitiReady = buildLevel0Graffiti(scene)
  const lore = buildLevel0Lore(scene)
  const modelsReady = loadLevel0Models(scene, sim).catch(err => {
    console.warn('Level 0 prop models unavailable', err)
  })
  const entity = buildEntity(scene, level0Wing, metrics)
  // Streamed chunks and start-room devices mount authored props during play.
  // Parse the prototypes under the loading overlay and keep hidden clones in the
  // scene so compileAsync precompiles their materials before the first step.
  const warmProps = new T.Group()
  warmProps.name = 'warm-props'
  warmProps.visible = false
  scene.add(warmProps)
  const propWarmup = Promise.all([
    '/artwork/level0/models/armchair.glb',
    '/artwork/level0/models/greeter.glb',
    '/artwork/level0/devices/radio.glb',
    '/artwork/level0/devices/crt.glb',
    '/artwork/level0/devices/switch.glb',
    '/artwork/level0/devices/outlet.glb',
  ].map(url => loadPropModel(url).then(template => {
    const clone = cloneProp(template)
    clone.position.set(0, -50, 0)
    clone.traverse(object => {
      if (!(object instanceof T.Mesh)) return
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of materials) {
        if (material instanceof T.MeshStandardMaterial) applyRoomDarkness(material)
      }
    })
    warmProps.add(clone)
  }).catch(err => {
    console.warn(`Prop warm-up unavailable: ${url}`, err)
  })))
  const assetsReady = Promise.all([
    deferChairs ? undefined : loadChairModels(scene),
    modelsReady,
    setPiecesReady,
    lore.ready,
    entity.dressedReady,
    propWarmup,
    graffitiReady,
    poleRoom.ready,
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
  // Temporary encounter blackouts darken the room and fade the fill light.
  // Switch circuits and the sealed room only kill their own lamps.
  const eventBlackouts = new Set<string>()
  const lampsOff = (key: string) => blackouts.has(key) || eventBlackouts.has(key)
  const syncDarkCells = () => setRoomDarkCells(new Set([...blackouts, ...eventBlackouts]))
  syncDarkCells()

  const { alteredCells } = activeWorld()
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
    const base = anchor ? (dim ? 0.42 : 1.35) : 0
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
  const CHUNK = CHUNK_SIZE
  const LOAD_RADIUS = profile.loadRadius
  const UNLOAD_RADIUS = profile.loadRadius + 1
  const LIGHT_POOL = profile.lights
  type Chunk = {
    key: string
    group: T.Group
    handles: number[]
    cells: Array<[number, number]>
    standees: StandeeSpot[]
    presences: PresenceSpot[]
    lamps: LampPlacement[]
    vents: VentShaft[]
    ladders: Ladder[]
    ventLaddersAdded: boolean
  }
  const chunks = new Map<string, Chunk>()

  function populateChunkVentLadders(chunk: Chunk) {
    if (chunk.ventLaddersAdded || !ventLadderTemplate || !chunk.vents.length) return
    chunk.ventLaddersAdded = true
    const mounts = chunk.vents.flatMap(shaft => [
      { x: shaft.x1 + shaft.wall, z: shaft.ladderZ, yaw: Math.PI / 2 },
      { x: ventExitLadderX(shaft), z: ventExitWallZ(shaft), yaw: Math.PI },
    ])
    const group = new T.Group()
    group.name = 'generated-vent-ladders'
    chunk.group.add(group)
    buildVentLadderInstances(ventLadderTemplate, mounts, group)
  }

  function addChunkVentVisuals(group: T.Group, shaft: VentShaft) {
    const geometry = buildVentShellGeometry(shaft)
    const shell = new T.Mesh(geometry.shell, ventMaterials.shell)
    shell.name = 'generated-vent-shell'
    shell.receiveShadow = true
    shell.castShadow = true
    const add = (name: string, geo: T.BufferGeometry, material: T.Material) => {
      const mesh = new T.Mesh(geo, material)
      mesh.name = name
      mesh.receiveShadow = true
      mesh.castShadow = true
      shell.add(mesh)
    }
    add('generated-vent-void-walls', geometry.walls, ventMaterials.walls)
    add('generated-vent-void-floor', geometry.floor, ventMaterials.floor)
    add('generated-vent-void-ceiling', geometry.ceiling, ventMaterials.ceiling)
    group.add(shell)
  }
  const presenceObjects = new Map<string, PresenceItem>()
  const hiddenPresences = new Set<string>()
  const standeeObjects: Array<{ mesh: T.Object3D; x: number; z: number }> = []
  const builtEmpty = new Set<string>()
  let pendingBuild: Array<{ key: string; chx: number; chz: number; dist: number }> = []
  let deferredChunk: { key: string; chx: number; chz: number } | undefined
  let pendingCooldown = 0
  let busySkips = 0
  let lastStream = ''
  const CORE_LAMPS_KEY = '__core__'
  const furnitureLayer = furniture ? createFurnitureLayer(scene, furniture, quality === 'minimal') : undefined
  const lampLayer = createLampLayer(scene)

  function coreLampPlacements(): LampPlacement[] {
    const list: LampPlacement[] = []
    for (const [ix, iz] of litCells) {
      const dark = lampsOff(`${ix},${iz}`)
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
  shadows(0, 0)

  function cellLampPlacements(ix: number, iz: number): LampPlacement[] {
    const low = corridorLow(ix, iz)
    const key = `${ix},${iz}`
    const dark = lampsOff(key) || alteredCells.has(key)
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
    const light = new T.PointLight(0xfff0c0, 0, 11.5, 1.55)
    light.position.set(0, CEILING - 0.35, 0)
    scene.add(light)
    return light
  })
  const lightKeys: (string | undefined)[] = []
  const lightTargets = new Float32Array(LIGHT_POOL)
  let lastPulse = 0
  let poolSealed = false

  function buildChunk(chx: number, chz: number): Chunk | null {
    const buildStart = performance.now()
    const chunkKey = `${chx},${chz}`
    const buckets: Record<string, T.BufferGeometry[]> = {}
    const handles: number[] = []
    const chunkCells: Array<[number, number]> = []
    const chunkStandees: StandeeSpot[] = []
    const chunkPresences: PresenceSpot[] = []
    const chunkMarks: GeneratedLandmark[] = []
    const chunkFurniture: GeneratedFurnitureItem[] = []
    const chunkLamps: LampPlacement[] = []
    const chunkArmchairs: GeneratedExtra[] = []
    const chunkVents: VentShaft[] = []
    const chunkLadders: Ladder[] = []
    for (let dx = 0; dx < CHUNK; dx++) {
      for (let dz = 0; dz < CHUNK; dz++) {
        const ix = chx * CHUNK + dx
        const iz = chz * CHUNK + dz
        if (coreCell(ix, iz)) continue
        chunkCells.push([ix, iz])
        if (generatedVentCell(ix, iz)) {
          const shaft = ventShaftForCell(ix, iz)
          chunkVents.push(shaft)
          if (sim) {
            const entry = ventLadder(shaft)
            const exit = ventExitLadder(shaft)
            sim.addLadder(entry)
            sim.addLadder(exit)
            chunkLadders.push(entry, exit)
          }
        }
        const region = generatedRegion(ix, iz)
        const standee = standeeInCell(ix, iz)
        if (standee) {
          chunkStandees.push(standee)
          if (sim) handles.push(sim.addSolid(standeeSolid(standee)))
        }
        const armchair = generatedArmchairInCell(ix, iz)
        if (armchair) {
          chunkArmchairs.push(armchair)
          if (sim) handles.push(sim.addSolid(generatedArmchairSolid(armchair)))
        }
        const presence = ambientPresences ? presenceInCell(ix, iz) : undefined
        if (presence) chunkPresences.push(presence)
        const mark = generatedLandmark(ix, iz)
        if (mark) chunkMarks.push(mark)
        if (furnitureLayer) chunkFurniture.push(...generatedFurnitureLayout(ix, iz))
        chunkLamps.push(...cellLampPlacements(ix, iz))
        for (const feature of generatedStructuralGlitches(ix, iz)) {
          for (const part of structuralGlitchMeshes(feature, region.id)) {
            ;(buckets[part.key] ??= []).push(part.geometry)
          }
        }
        for (const feature of generatedCeilingGlitches(ix, iz)) {
          for (const part of ceilingGlitchMeshes(feature, region.id)) {
            ;(buckets[part.key] ??= []).push(part.geometry)
          }
        }
        for (const solid of generatedCellSolids(ix, iz)) {
          const [x, y, z, w, h, d, finish] = solid
          if (sim && finish !== 'ceiling') handles.push(sim.addSolid(solid))
          if (finish === 'prop') continue
          if (finish.startsWith('furn-') && furnitureLayer) continue
          if (finish.startsWith('glitch-')) continue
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
      }
    }
    if (!chunkCells.length) return null
    const group = new T.Group()
    for (const [key, list] of Object.entries(buckets)) {
      if (!list.length) continue
      const merged = mergeGeometries(list, false)
      list.forEach(geo => geo.dispose())
      if (merged) {
        const family = key.includes(':') ? key.split(':')[0] : key
        const mesh = new T.Mesh(merged, chunkMaterial(key))
        mesh.receiveShadow = family === 'floor' || family === 'wall' || family === 'ceiling' ||
          key === 'metal' || key === 'glitch-pile' || key === 'glitch-metal' || key === 'stop-sign'
        mesh.castShadow = family === 'wall' || key === 'metal' || key === 'glitch-pile' || key === 'glitch-metal' || key === 'stop-sign'
        group.add(mesh)
      }
    }
    for (const shaft of chunkVents) addChunkVentVisuals(group, shaft)
    for (const [ix, iz] of chunkCells) {
      const spot = generatedNoclipInCell(ix, iz)
      if (!spot) continue
      const door = new T.Group()
      door.position.set(spot.decal.x, 0, spot.decal.z)
      door.rotation.y = spot.decal.yaw
      // Match the authored blue tape door so soft walls read as part of the same rule.
      const doorW = 1.02
      const doorH = 2.12
      const doorY = 0.06 + doorH / 2
      const strip = 0.048
      const over = 0.085
      const addTape = (w: number, h: number, x: number, y: number) => {
        const mesh = new T.Mesh(new T.BoxGeometry(w, h, 0.01), tapeMat)
        mesh.position.set(x, y, 0.016)
        door.add(mesh)
      }
      addTape(doorW + 2 * over, strip, 0, doorY + doorH / 2)
      addTape(doorW + 2 * over, strip, 0, doorY - doorH / 2)
      addTape(strip, doorH + 2 * over, -doorW / 2, doorY)
      addTape(strip, doorH + 2 * over, doorW / 2, doorY)
      group.add(door)
    }
    for (const mark of chunkMarks) addLandmark(group, mark)
    for (const standee of chunkStandees) {
      const model = buildStandeeMesh(standee)
      model.traverse(obj => {
        if (!(obj instanceof T.Mesh)) return
        obj.castShadow = true
        obj.receiveShadow = true
      })
      darkenMaterials(model)
      group.add(model)
      standeeObjects.push({ mesh: model, x: standee.x, z: standee.z })
    }
    const armchairFallbacks: Array<{ extra: GeneratedExtra; fallback: T.Group }> = []
    for (const extra of chunkArmchairs) {
      const fallback = buildGeneratedArmchairFallback()
      fallback.position.set(extra.x, 0, extra.z)
      fallback.rotation.y = extra.yaw
      darkenMaterials(fallback)
      group.add(fallback)
      armchairFallbacks.push({ extra, fallback })
    }
    for (const spot of chunkPresences) {
      const model = buildPresenceMesh(spot, presenceTemplate)
      model.visible = !hiddenPresences.has(spot.key)
      group.add(model)
      presenceObjects.set(spot.key, createPresenceItem(model, spot))
    }
    scene.add(group)
    const chunk: Chunk = {
      key: chunkKey,
      group,
      handles,
      cells: chunkCells,
      standees: chunkStandees,
      presences: chunkPresences,
      lamps: chunkLamps,
      vents: chunkVents,
      ladders: chunkLadders,
      ventLaddersAdded: false,
    }
    chunks.set(chunkKey, chunk)
    populateChunkVentLadders(chunk)
    metrics?.recordChunkBuild(performance.now() - buildStart)
    const furnitureStart = performance.now()
    furnitureLayer?.setChunk(chunkKey, chunkFurniture)
    if (furnitureLayer) metrics?.recordFurnitureUpdate(performance.now() - furnitureStart)
    const lampStart = performance.now()
    lampLayer.setChunk(chunkKey, chunkLamps)
    metrics?.recordLampUpdate(performance.now() - lampStart)
    invalidateLampCache()
    for (const { extra, fallback } of armchairFallbacks) {
      void placeProp(group, '/artwork/level0/models/armchair.glb', {
        x: extra.x,
        y: 0,
        z: extra.z,
        ry: extra.yaw,
        castShadow: true,
        receiveShadow: true,
      }).then(model => {
        if (!model) return
        if (chunks.get(chunkKey)?.group !== group) {
          model.removeFromParent()
          return
        }
        darkenMaterials(model)
        model.traverse(object => {
          if (object instanceof T.Mesh) object.userData.sharedGeometry = true
        })
        fallback.removeFromParent()
      })
    }
    return chunk
  }

  function disposeChunk(chunk: Chunk) {
    for (const spot of chunk.presences) presenceObjects.delete(spot.key)
    for (const standee of chunk.standees) {
      const index = standeeObjects.findIndex(item => item.x === standee.x && item.z === standee.z)
      if (index >= 0) standeeObjects.splice(index, 1)
    }
    const furnitureStart = performance.now()
    furnitureLayer?.removeChunk(chunk.key)
    if (furnitureLayer) metrics?.recordFurnitureUpdate(performance.now() - furnitureStart)
    const lampStart = performance.now()
    lampLayer.removeChunk(chunk.key)
    metrics?.recordLampUpdate(performance.now() - lampStart)
    invalidateLampCache()
    scene.remove(chunk.group)
    const owned = new Set<T.MeshStandardMaterial>()
    chunk.group.traverse(obj => {
      if (!(obj instanceof T.Mesh)) return
      if (!obj.userData.sharedGeometry) obj.geometry.dispose()
      if (obj.userData.ownedMaterial) owned.add(obj.material)
    })
    for (const material of owned) {
      if (!material.userData.sharedTextures) material.map?.dispose()
      material.dispose()
    }
    if (sim) {
      chunk.handles.forEach(handle => sim.removeSolid(handle))
      chunk.ladders.forEach(ladder => sim.removeLadder(ladder))
    }
  }

  function updateLightPool(cx: number, cz: number) {
    poolSealed = shiftMeshes.some(mesh => mesh.visible)
    const reachable = reachableLightCells(cx, cz, poolSealed)
    const nearest: Array<{
      key: string
      dist: number
      x: number
      y: number
      z: number
      dim: boolean
      base: number
    }> = []
    for (const [key, light] of coreLights) {
      if (!reachable.has(key) || lampsOff(key)) continue
      const dist = Math.max(Math.abs(light.ix - cx), Math.abs(light.iz - cz))
      if (dist > 3) continue
      nearest.push({
        key,
        dist,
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
        if (!reachable.has(key) || lampsOff(key) || alteredCells.has(key)) continue
        const { offsets } = generatedLampPattern(ix, iz)
        const anchor = fixtureLight(offsets, ix * CELL, iz * CELL, ix * 11 + iz * 17)
        if (!anchor) continue
        const dim = anchor.dim
        nearest.push({
          key,
          dist,
          x: anchor.x,
          y: corridorLow(ix, iz) ? CRAWL_HEIGHT - 0.18 : CEILING - 0.35,
          z: anchor.z,
          dim,
          base: dim ? 0.26 : 0.84,
        })
      }
    }
    nearest.sort(
      (a, b) =>
        a.dist - b.dist ||
        Number(a.dim) - Number(b.dim) ||
        a.key.localeCompare(b.key),
    )
    const soften = reducedFlashes()
    // Keep still-active fixtures in place. Fade the old source to zero
    // before lending its slot to the newly visible room.
    const wanted = nearest.slice(0, LIGHT_POOL)
    const keep = new Set(lightKeys.filter(key => wanted.some(cell => cell.key === key)))
    const replacements = wanted.filter(cell => !keep.has(cell.key))
    for (let i = 0; i < lightPool.length; i++) {
      const light = lightPool[i]
      const same = wanted.find(cell => cell.key === lightKeys[i])
      if (!same && soften && light.intensity > 0.01) {
        lightTargets[i] = 0
        continue
      }
      const cell = same ?? replacements.shift()
      lightKeys[i] = cell?.key
      lightTargets[i] = cell?.base ?? 0
      if (!cell) {
        light.intensity = 0
        continue
      }
      light.position.set(cell.x, cell.y, cell.z)
      light.color.set(cell.dim ? 0xd8c89a : 0xfff0c0)
      light.distance = cell.dim ? 7.5 : 11.5
      if (!soften || lastPulse === 0) light.intensity = cell.base
    }
  }

  /** Only temporary encounter blackouts drive the global dimmer and exposure. */
  function dimmedOut(ix: number, iz: number) {
    return eventBlackouts.has(`${ix},${iz}`)
  }

  function setBlackout(
    cells: readonly (readonly [number, number])[],
    dark: boolean,
    px?: number,
    pz?: number,
    source: 'lamps' | 'event' = 'lamps',
  ) {
    const keys = new Set<string>()
    const target = source === 'event' ? eventBlackouts : blackouts
    for (const [ix, iz] of cells) {
      const key = `${ix},${iz}`
      keys.add(key)
      if (dark) target.add(key)
      else target.delete(key)
    }
    if (!keys.size) return
    invalidateLampCache()
    syncDarkCells()
    let coreChanged = false
    for (const key of keys) {
      if (!coreLights.has(key)) continue
      coreChanged = true
    }
    if (coreChanged) {
      coreLamps = coreLampPlacements()
      const lampStart = performance.now()
      lampLayer.setChunk(CORE_LAMPS_KEY, coreLamps, reducedFlashes())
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

  // Lamp sight checks depend on the room, circuits and sealed gate, not on the
  // exact step inside a cell. Cache the window and invalidate on light changes.
  let lampCache: { key: string; result: ReturnType<typeof sampleLamps> } | undefined
  let lampCacheVersion = 0
  const invalidateLampCache = () => {
    lampCacheVersion++
    lampCache = undefined
  }

  function lampEnvironment(x: number, z: number, sight: LampSight) {
    setRoomDarkViewer(x, z)
    const cellKey = `${Math.round(x / CELL)},${Math.round(z / CELL)},${lampCacheVersion}`
    if (lampCache?.key === cellKey) return lampCache.result
    function* lamps() {
      yield* coreLamps
      for (const chunk of chunks.values()) yield* chunk.lamps
    }
    const result = sampleLamps(lamps(), x, z, sight)
    lampCache = { key: cellKey, result }
    return result
  }

  function rebuildLampChunks(touched: Chunk[]) {
    if (touched.length) invalidateLampCache()
    for (const chunk of touched) {
      const lamps: LampPlacement[] = []
      for (const [ix, iz] of chunk.cells) lamps.push(...cellLampPlacements(ix, iz))
      chunk.lamps = lamps
      const lampStart = performance.now()
      lampLayer.setChunk(chunk.key, lamps, reducedFlashes())
      metrics?.recordLampUpdate(performance.now() - lampStart)
    }
  }

  // Rebuild both the instanced and fallback models from the same layout as
  // the colliders. Alterations affect at most one 2x2 chunk per event.
  function rebuildAltered(keys: Set<string>, px?: number, pz?: number) {
    const touched = [...chunks.values()].filter(chunk =>
      chunk.cells.some(([x, z]) => keys.has(`${x},${z}`)),
    )
    if (!touched.length) return
    for (const chunk of touched) {
      const [x, z] = chunk.cells[0]
      disposeChunk(chunk)
      buildChunk(Math.floor(x / CHUNK), Math.floor(z / CHUNK))
    }
    updateLoadedMetrics()
    if (px !== undefined && pz !== undefined) updateLightPool(Math.round(px / CELL), Math.round(pz / CELL))
  }

  /** Rooms change off camera and stay dark and empty until the run resets. */
  function alterCell(ix: number, iz: number, px?: number, pz?: number) {
    if (coreCell(ix, iz) || activeWorld().storyIndex(ix, iz) !== undefined) return false
    const key = `${ix},${iz}`
    if (alteredCells.has(key)) return false
    alteredCells.add(key)
    rebuildAltered(new Set([key]), px, pz)
    return true
  }

  function resetAlterations(px?: number, pz?: number) {
    if (!alteredCells.size) return
    const cells = new Set(alteredCells)
    alteredCells.clear()
    rebuildAltered(cells, px, pz)
  }

  /** Keep generated halls around the player cell loaded, one chunk per frame. */
  function stream(px: number, pz: number, frameMs = 0) {
    const cx = Math.round(px / CELL)
    const cz = Math.round(pz / CELL)
    const centerKey = `${cx},${cz}`
    let changed = false
    let builtDeferred = false
    if (centerKey === lastStream && deferredChunk) {
      const next = deferredChunk
      deferredChunk = undefined
      if (!chunks.has(next.key) && !builtEmpty.has(next.key)) {
        const buildStart = performance.now()
        const builtChunk = buildChunk(next.chx, next.chz)
        const buildMs = performance.now() - buildStart
        pendingCooldown = buildMs > 8 ? 3 : buildMs > 3 ? 1 : 0
        if (!builtChunk) builtEmpty.add(next.key)
        else {
          changed = true
          builtDeferred = true
          updateLightPool(cx, cz)
        }
      }
    }
    if (centerKey !== lastStream) {
      lastStream = centerKey
      deferredChunk = undefined
      const viewStart = performance.now()
      const viewChanged = furnitureLayer?.setView(px, pz) ?? false
      if (furnitureLayer) metrics?.recordFurnitureUpdate(performance.now() - viewStart)
      if (viewChanged) changed = true
      const curChx = Math.floor(cx / CHUNK)
      const curChz = Math.floor(cz / CHUNK)
      const curKey = `${curChx},${curChz}`
      if (!chunks.has(curKey) && !builtEmpty.has(curKey)) {
        if (frameMs > LONG_FRAME_MS) deferredChunk = { key: curKey, chx: curChx, chz: curChz }
        else if (!buildChunk(curChx, curChz)) builtEmpty.add(curKey)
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
          // Remove all layers before the same key can be streamed in again.
          disposeChunk(chunk)
          changed = true
        }
      }
      updateLightPool(cx, cz)
    }
    if (poolSealed !== shiftMeshes.some(mesh => mesh.visible)) {
      invalidateLampCache()
      updateLightPool(cx, cz)
    }
    if (builtDeferred) {
      // One build per frame; the deferred player chunk already paid this frame's budget.
    } else if (pendingCooldown > 0) pendingCooldown--
    // Prefetch only on frames that already fit the budget. A long busy streak
    // still gets one fallback build so the ring cannot fall behind forever.
    else if (frameMs > 24 && busySkips++ < 10) {
      // Wait for a spare frame.
    } else {
      busySkips = 0
      const next = pendingBuild.shift()
      if (next && !chunks.has(next.key) && !builtEmpty.has(next.key)) {
        const buildStart = performance.now()
        const builtChunk = buildChunk(next.chx, next.chz)
        const buildMs = performance.now() - buildStart
        // Slow CPUs skip frames between prefetch builds instead of stalling each frame.
        pendingCooldown = buildMs > 8 ? 3 : buildMs > 3 ? 1 : 0
        if (!builtChunk) builtEmpty.add(next.key)
        else {
          changed = true
          updateLightPool(Math.round(px / CELL), Math.round(pz / CELL))
        }
      }
    }
    if (changed) updateLoadedMetrics()
  }

  // Give a nearby Being one chance per interval to disturb the player's circuit.
  // Use the light propagation graph so a sealed wall can block the disturbance.
  let dipIndex = 0, nextDip = 0
  let dip: { key: string; x: number; z: number; start: number; amount: number } | undefined
  function beingLights(time: number, px: number, pz: number, sealed: boolean) {
    if (time < nextDip || reducedFlashes()) return false
    const being = entity.body.position
    if (Math.hypot(px - being.x, pz - being.z) > 11) return false
    const ix = Math.round(px / CELL), iz = Math.round(pz / CELL)
    const key = `${ix},${iz}`
    if (!lightKeys.includes(key) || lampsOff(key) || alteredCells.has(key)) return false
    const nearby = reachableLightCells(ix, iz, sealed)
    if (!nearby.has(`${Math.round(being.x / CELL)},${Math.round(being.z / CELL)}`)) {
      nextDip = time + 0.5
      return false
    }
    const n = level0Wing.seed ^ Math.imul(++dipIndex, 0x37b13acd)
    nextDip = time + 13 + hashInt(n ^ 0x43f71b) * 13
    if (hashInt(n) >= 0.4) return false
    dip = { key, x: ix * CELL, z: iz * CELL, start: time, amount: 0 }
    return true
  }

  function resetBeingLights() {
    dipIndex = nextDip = 0
    dip = undefined
  }

  function pulse(time: number, viewer?: SetPieceViewer) {
    const soften = reducedFlashes()
    if (dip) {
      const age = time - dip.start
      if (soften || age >= 0.76 || lampsOff(dip.key)) dip = undefined
      else {
        const first = Math.max(0, 1 - Math.abs(age - 0.14) / 0.14)
        const second = Math.max(0, 1 - Math.abs(age - 0.55) / 0.21)
        dip.amount = 0.88 * first + 0.68 * second
      }
    }
    const phase = soften ? 0 : time
    const blend = soften ? 1 - Math.exp(-Math.min(0.1, Math.max(time - lastPulse, 0)) * 6) : 1
    lastPulse = time
    let refit = false
    const lightDim = 1 - 0.4 * blackoutDim
    for (let i = 0; i < lightPool.length; i++) {
      const light = lightPool[i]
      const voltage = dip && lightKeys[i] === dip.key ? 1 - dip.amount : 1
      light.intensity += (lightTargets[i] * lightDim * voltage - light.intensity) * blend
      if (lightKeys[i] && !lightTargets[i] && light.intensity <= 0.01) refit = true
    }
    shadowKey.intensity += (shadowTargetIntensity * (1 - 0.6 * blackoutDim) - shadowKey.intensity) * blend
    if (refit && lastStream) {
      const [x, z] = lastStream.split(',').map(Number)
      updateLightPool(x, z)
    }
    tapeMat.emissiveIntensity = 0.04 + 0.05 * (0.5 + 0.5 * Math.sin(phase * 1.4))
    furnitureLayer?.pulse(phase)
    lore.pulse(time)
    setPieces.update(time, soften, viewer)
    updateEndlessWindow(endlessWindow, time)
    lampLayer.pulse(time, soften, dip)
  }

  function standees() {
    const list: StandeeSpot[] = []
    for (const chunk of chunks.values()) list.push(...chunk.standees)
    return list
  }

  function onPresenceFade(key: string, item: PresenceItem, time: number) {
    if (!hiddenPresences.has(key)) hiddenPresences.add(key)
    // A short fluorescent dip covers the dissolve without touching blacked-out cells.
    if (reducedFlashes() || (dip && time - dip.start < 0.76)) return
    const ix = Math.round(item.group.position.x / CELL)
    const iz = Math.round(item.group.position.z / CELL)
    const cellKey = `${ix},${iz}`
    if (lampsOff(cellKey) || alteredCells.has(cellKey)) return
    dip = { key: cellKey, x: item.group.position.x, z: item.group.position.z, start: time, amount: 0 }
  }

  /**
   * Facelings and Smilers vanish when approached or stared at. Hounds follow
   * noisy footsteps and lose a quiet crouched target. Skin-Stealers mimic a
   * voice from the dark and vanish when cornered.
   */
  function updatePresences(
    px: number,
    pz: number,
    lookX: number,
    lookZ: number,
    time = 0,
    noise = 0,
    sight?: (ax: number, az: number, bx: number, bz: number) => boolean,
  ): PresenceCue[] {
    const cues: PresenceCue[] = []
    // Far LOD for heavy greeter standees: keep the silhouette only at close range.
    for (const item of standeeObjects) {
      item.mesh.visible = Math.hypot(item.x - px, item.z - pz) <= 26
    }
    for (const [key, item] of presenceObjects) {
      cues.push(...updatePresenceItem(item, {
        px, pz, lookX, lookZ, time, noise, sight,
        route: (from, to) => presenceRoute(from, to),
        canShow: dist => !hiddenPresences.has(key) && dist <= 34,
        onFade: () => onPresenceFade(key, item, time),
      }))
    }
    return cues
  }

  /** Build every chunk inside the load radius under the loading overlay. */
  function prewarmChunks(px: number, pz: number) {
    stream(px, pz)
    let guard = 0
    while (pendingBuild.length && guard++ < 64) {
      const next = pendingBuild.shift()!
      if (chunks.has(next.key) || builtEmpty.has(next.key)) continue
      if (!buildChunk(next.chx, next.chz)) builtEmpty.add(next.key)
    }
    pendingCooldown = 0
    updateLightPool(Math.round(px / CELL), Math.round(pz / CELL))
    updateLoadedMetrics()
  }

  function setFurnitureLod(type: GeneratedFurnitureType, geometry: T.BufferGeometry) {
    furnitureLayer?.setLod(type, geometry)
  }

  function resetPresences() {
    hiddenPresences.clear()
    for (const item of presenceObjects.values()) resetPresenceItem(item)
  }

  function setCrtPower(x: number, _y: number, z: number, on: boolean) {
    return furnitureLayer?.setCrtPower(x, z, on) ?? false
  }

  function resetCrtPower() {
    return furnitureLayer?.resetCrtPower() ?? false
  }

  const darkenMaterials = (root: T.Object3D) => {
    root.traverse(object => {
      if (!(object instanceof T.Mesh) || object instanceof T.SkinnedMesh) return
      const mats = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of mats) {
        if (material instanceof T.MeshStandardMaterial) applyRoomDarkness(material)
      }
    })
  }
  darkenMaterials(scene)

  return {
    rooms: cells.length + level0Wing.cells.length,
    shiftMeshes,
    pulse,
    entity,
    stream,
    prewarmChunks,
    standees,
    shadows,
    setShadowSize,
    setShadowStrength,
    setFurnitureLod,
    setBlackoutDim,
    modelsReady,
    assetsReady,
    setBlackout,
    dimmedOut,
    alterCell,
    resetAlterations,
    lampEnvironment,
    setCrtPower,
    resetCrtPower,
    updatePresences,
    resetPresences,
    beingLights,
    resetBeingLights,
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
