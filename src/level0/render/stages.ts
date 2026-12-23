import * as T from 'three'
import { createGltfLoader } from '../../engine/render/gltf'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { reducedFlashes } from '../../app/ui/comfort'
import { t, type CopyKey } from '../../app/content/i18n'
import type { Motion } from '../../engine/physics/character'
import type { LampPlacement } from './lamps'
import type { Level0Metrics } from '../game/metrics'
import { CELL, CEILING, WALL } from '../world/plan'
import { tuneTexture } from '../../engine/render/materials'
import { sampleLamps, worldUvMeters } from './scene'
import { buildEntity } from '../world/wing'
import { activeWorld, hashInt } from '../world/world'
import { buildStageVisitor } from '../game/visitors'
import { STAGE_RETURN } from '../world/stage-return'
import { isWarehouseOpenBay, warehouseWalkway } from '../world/stage-plan'
import { buildPresenceMesh, stagePresence, type PresenceCue } from '../game/presences'
import { gridRoute } from '../game/presence-ai'
import { createPresenceItem, resetPresenceItem, updatePresenceItem, type PresenceItem } from '../game/presence-runtime'

let finishCache: { map: T.DataTexture; normal: T.DataTexture; roughness: T.DataTexture } | undefined

const FINISH_SIZE = 512

function finishHash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

/** Seamless bilinear value noise; period is the tile size in lattice cells. */
function finishNoise(x: number, y: number, period: number, seed: number) {
  const fx = x / FINISH_SIZE * period
  const fy = y / FINISH_SIZE * period
  const x0 = Math.floor(fx), y0 = Math.floor(fy)
  const tx = fx - x0, ty = fy - y0
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty)
  const wrap = (v: number) => ((v % period) + period) % period
  const a = finishHash(wrap(x0), wrap(y0), seed)
  const b = finishHash(wrap(x0 + 1), wrap(y0), seed)
  const c = finishHash(wrap(x0), wrap(y0 + 1), seed)
  const d = finishHash(wrap(x0 + 1), wrap(y0 + 1), seed)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

/** Concrete maps built from one shared height field. */
function finishTextures() {
  if (finishCache) return finishCache
  const size = FINISH_SIZE
  const cell = 256
  const pixels = new Uint8Array(size * size * 4)
  const height = new Float32Array(size * size)
  const normalPixels = new Uint8Array(size * size * 4)
  const roughPixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x % cell, v = y % cell
    const edgeDist = Math.min(u, cell - 1 - u, v, cell - 1 - v)
    const panelX = Math.floor(x / cell), panelY = Math.floor(y / cell)
    const joint = edgeDist <= 1
    const chamfer = edgeDist <= 3 ? 1 - edgeDist / 3 : 0
    const grain = finishNoise(x, y, 16, 81) * 0.5 + finishNoise(x, y, 64, 83) * 0.3 + finishNoise(x, y, 128, 87) * 0.2
    const streak = finishNoise(x * 0.12, y * 0.45, 24, 89)
    const pore = finishHash(x >> 1, y >> 1, 97) > 0.992 ? 1 : 0
    const corner = Math.hypot(Math.min(u, cell - 1 - u) - 12, Math.min(v, cell - 1 - v) - 12)
    const tie = corner < 5.5 ? Math.cos(corner / 5.5 * Math.PI / 2) : 0
    const panelTone = (finishHash(panelX, panelY, 101) - 0.5) * 18
    const h = joint ? 0.12 : 0.55 + chamfer * 0.06 + (grain - 0.5) * 0.055 - tie * 0.22 - pore * 0.08
    let l = joint ? 112 : 204 + panelTone + (grain - 0.5) * 48 + (streak - 0.5) * 26
    l -= tie * 34 + pore * 26
    // Faint warm water stains collect in the formwork noise valleys.
    const stain = Math.max(0, finishNoise(x, y, 7, 107) - 0.55) * 65
    const r = l + stain * 0.42
    const g = l + stain * 0.16
    const b = l - stain * 0.35
    const rough = joint ? 0.92 : 0.78 + (grain - 0.5) * 0.18 + (streak - 0.5) * 0.1 + stain * 0.004
    const index = y * size + x
    pixels[index * 4] = Math.max(0, Math.min(255, Math.round(r)))
    pixels[index * 4 + 1] = Math.max(0, Math.min(255, Math.round(g)))
    pixels[index * 4 + 2] = Math.max(0, Math.min(255, Math.round(b)))
    pixels[index * 4 + 3] = 255
    const roughByte = Math.max(50, Math.min(250, Math.round(rough * 255)))
    roughPixels[index * 4] = roughByte
    roughPixels[index * 4 + 1] = roughByte
    roughPixels[index * 4 + 2] = roughByte
    roughPixels[index * 4 + 3] = 255
    height[index] = h
  }
  const strength = 3.6
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)]
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength
    const len = Math.hypot(dx, dy, 1)
    const index = (y * size + x) * 4
    normalPixels[index] = Math.round((-dx / len * 0.5 + 0.5) * 255)
    normalPixels[index + 1] = Math.round((-dy / len * 0.5 + 0.5) * 255)
    normalPixels[index + 2] = Math.round((1 / len * 0.5 + 0.5) * 255)
    normalPixels[index + 3] = 255
  }
  const result = {
    map: tuneTexture(new T.DataTexture(pixels, size, size), { srgb: true, repeat: true }),
    normal: tuneTexture(new T.DataTexture(normalPixels, size, size), { srgb: false, repeat: true }),
    roughness: tuneTexture(new T.DataTexture(roughPixels, size, size), { srgb: false, repeat: true }),
  }
  finishCache = result
  return result
}

function labelMaterial(read: () => string, accent: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 116
  const pen = canvas.getContext('2d')!
  const map = tuneTexture(new T.CanvasTexture(canvas), { srgb: true })
  function draw() {
    pen.fillStyle = '#131f21'
    pen.fillRect(0, 0, canvas.width, canvas.height)
    pen.fillStyle = accent
    pen.fillRect(0, 0, 14, canvas.height)
    pen.fillRect(498, 0, 14, canvas.height)
    pen.fillStyle = '#fff8db'
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    pen.font = 'bold 68px sans-serif'
    pen.fillText(read().toUpperCase(), 256, 61, 442)
    map.needsUpdate = true
  }
  draw()
  return { material: new T.MeshBasicMaterial({ map, side: T.DoubleSide }), map, draw }
}

function signLabel(key: CopyKey, accent: string) {
  const label = labelMaterial(() => t(key), accent)
  document.addEventListener('backrooms:lang', label.draw)
  label.map.addEventListener('dispose', () => document.removeEventListener('backrooms:lang', label.draw))
  return label.material
}

function textLabel(text: string, accent: string) {
  return labelMaterial(() => text, accent).material
}

const WALL_SIDES = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const

function closedSides(
  links: ReadonlyArray<readonly [number, number, number, number]>,
  ix: number,
  iz: number,
) {
  return WALL_SIDES.filter(([dx, dz]) => !links.some(([ax, az, bx, bz]) =>
    (ax === ix && az === iz && bx === ix + dx && bz === iz + dz) ||
    (bx === ix && bz === iz && ax === ix + dx && az === iz + dz),
  ))
}

function wallPoint(ix: number, iz: number, dx: number, dz: number, inset = 0.012) {
  return {
    x: ix * CELL + dx * (CELL / 2 - WALL - inset),
    z: iz * CELL + dz * (CELL / 2 - WALL - inset),
    yaw: Math.atan2(-dx, -dz),
  }
}

const WAREHOUSE_DRAINS: ReadonlyArray<readonly [number, number, number]> = [
  [CELL + 1.15, -0.9, 0.35],
  [1.1, CELL - 0.8, -0.25],
  [2 * CELL + 0.95, CELL + 0.15, 0.15],
]

type WarehouseModelKind =
  | 'barrel' | 'pallet_jack' | 'breaker_box' | 'drain' | 'leak_pipe'
  | 'pallet_stack' | 'storage_rack' | 'freight_lift'

type WarehouseModelSpot = {
  kind: WarehouseModelKind
  x: number
  y: number
  z: number
  ry: number
  scale?: readonly [number, number, number]
  fallback?: T.Group
}

/** Batch repeated GLB primitives so a row of racks costs one draw per material. */
async function loadWarehouseModels(scene: T.Scene, spots: readonly WarehouseModelSpot[]) {
  if (typeof window === 'undefined') return
  const loader = createGltfLoader()
  const byKind = new Map<WarehouseModelKind, WarehouseModelSpot[]>()
  for (const spot of spots) {
    if (!byKind.has(spot.kind)) byKind.set(spot.kind, [])
    byKind.get(spot.kind)!.push(spot)
  }

  await Promise.all([...byKind].map(async ([kind, placements]) => {
    try {
      const { scene: source } = await loader.loadAsync(`/artwork/level1/models/${kind}.glb`)
      source.updateMatrixWorld(true)
      const transforms = placements.map(spot => {
        const rotation = new T.Quaternion().setFromEuler(new T.Euler(0, spot.ry, 0))
        return new T.Matrix4().compose(
          new T.Vector3(spot.x, spot.y, spot.z),
          rotation,
          new T.Vector3(...(spot.scale ?? [1, 1, 1])),
        )
      })
      const instances = new T.Group()
      instances.name = `Freight Depot / ${kind}`
      source.traverse(object => {
        if (!(object instanceof T.Mesh)) return
        const batch = new T.InstancedMesh(object.geometry, object.material, placements.length)
        transforms.forEach((transform, index) => {
          batch.setMatrixAt(index, new T.Matrix4().multiplyMatrices(transform, object.matrixWorld))
        })
        batch.instanceMatrix.needsUpdate = true
        batch.receiveShadow = true
        batch.computeBoundingSphere()
        instances.add(batch)
      })
      if (!instances.children.length) return
      scene.add(instances)
      for (const spot of placements) {
        spot.fallback?.removeFromParent()
        spot.fallback?.traverse(object => {
          if (object instanceof T.Mesh) object.geometry.dispose()
        })
      }
    } catch (error) {
      console.warn(`Warehouse model unavailable: ${kind}`, error)
    }
  }))
}

export function buildStage(scene: T.Scene, sim: Motion, metrics?: Level0Metrics) {
  const stage = activeWorld().stage
  if (!stage) throw new Error('Expected a campaign stage')
  const ambient = new T.HemisphereLight(0xc8ecff, 0x8e8073, 0.85)
  scene.add(ambient)
  scene.background = new T.Color(0x1b2628)
  scene.fog = new T.FogExp2(scene.background, 0.072)
  const finish = finishTextures()
  const map = finish.map
  const normalMap = finish.normal
  const roughnessMap = finish.roughness
  const paint = (color: number, metalness = 0, roughness = 0.68) => new T.MeshStandardMaterial({ color, metalness, roughness })
  const wall = paint(0x9ba7ad)
  const floor = paint(0x858681)
  wall.map = floor.map = map
  wall.normalMap = floor.normalMap = normalMap
  wall.roughnessMap = floor.roughnessMap = roughnessMap
  wall.normalScale.set(0.45, 0.45)
  floor.normalScale.set(0.35, 0.35)
  wall.roughness = 1
  floor.roughness = 1
  const metal = paint(0x6f787a, 0.28)
  const edge = paint(0xf38b31, 0.16)
  const dark = paint(0x212529)
  const wood = paint(0xb8936e)
  const enamel = paint(0xffdaad, 0.06)
  const safety = new T.MeshBasicMaterial({ color: 0xf6a34d })
  const shadow = new T.MeshBasicMaterial({ color: 0x17140e, opacity: 0.42, transparent: true, depthWrite: false })
  const emission = new T.MeshBasicMaterial({ color: 0x87ffcc })
  const exitGlow = new T.MeshBasicMaterial({ color: 0x2dffb1 })
  const liftBeacon = new T.MeshBasicMaterial({ color: 0x2dffb1 })
  const batches = new Map<T.Material, T.BufferGeometry[]>()
  const modelSpots: WarehouseModelSpot[] = stage.decor.map(item => ({
    kind: item.kind,
    x: item.x,
    y: 0,
    z: item.z,
    ry: item.ry,
  }))
  for (const [x, z, ry] of WAREHOUSE_DRAINS) {
    modelSpots.push({ kind: 'drain', x, y: 0, z, ry }, { kind: 'leak_pipe', x, y: 0, z, ry })
  }
  for (const item of stage.decor) {
    const [, , , w, , d] = item.solid
    part(shadow, new T.PlaneGeometry(w + 0.22, d + 0.22).rotateX(-Math.PI / 2), item.x, 0.016, item.z)
  }
  const usedSides = new Set<string>()
  function takeClosedSide(ix: number, iz: number, prefer = 0) {
    const closed = closedSides(stage!.wing.links, ix, iz)
    const free = closed.filter(([dx, dz]) => !usedSides.has(`${ix},${iz},${dx},${dz}`))
    const choices = free.length ? free : closed
    if (!choices.length) return undefined
    const side = choices[prefer % choices.length]
    usedSides.add(`${ix},${iz},${side[0]},${side[1]}`)
    return side
  }
  function reserveClosedSide(ix: number, iz: number, prefer = 0) {
    const closed = closedSides(stage!.wing.links, ix, iz)
      .filter(([dx, dz]) => !usedSides.has(`${ix},${iz},${dx},${dz}`))
    if (!closed.length) return undefined
    const side = closed[prefer % closed.length]
    usedSides.add(`${ix},${iz},${side[0]},${side[1]}`)
    return side
  }
  function part(m: T.Material, g: T.BufferGeometry, x: number, y: number, z: number) {
    if (!batches.has(m)) batches.set(m, [])
    batches.get(m)!.push(g.translate(x, y, z))
  }
  function box(m: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    const geo = new T.BoxGeometry(w, h, d)
    if (m === floor || m === wall) worldUvMeters(geo, 2.4, 2.4, x, y, z)
    part(m, geo, x, y, z)
  }
  const dirtMat = new T.MeshBasicMaterial({
    color: 0x0b0a07,
    opacity: 0.14,
    transparent: true,
    depthWrite: false,
  })
  const dangerMat = paint(0xa33a2c, 0.2, 0.36)
  const hazardMat = new T.MeshBasicMaterial({ color: 0xc9862a })
  type WallFace = { x: number; z: number; yaw: number }

  function facePart(m: T.Material, g: T.BufferGeometry, face: WallFace, x: number, y: number, z: number) {
    g.translate(x, y, z)
    g.rotateY(face.yaw)
    g.translate(face.x, 0, face.z)
    if (!batches.has(m)) batches.set(m, [])
    batches.get(m)!.push(g)
  }

  function faceBox(
    m: T.Material, face: WallFace, x: number, y: number, z: number,
    w: number, h: number, d: number, rx = 0, ry = 0, rz = 0,
  ) {
    const g = new T.BoxGeometry(w, h, d)
    if (rx) g.rotateX(rx)
    if (ry) g.rotateY(ry)
    if (rz) g.rotateZ(rz)
    facePart(m, g, face, x, y, z)
  }

  function wallVent(face: WallFace, x: number, y: number, width: number, depth: number, frame: T.Material) {
    faceBox(dark, face, x, y, 0.008, width - 0.08, depth - 0.08, 0.016)
    faceBox(frame, face, x, y + depth / 2 - 0.025, 0.03, width, 0.05, 0.055)
    faceBox(frame, face, x, y - depth / 2 + 0.025, 0.03, width, 0.05, 0.055)
    faceBox(frame, face, x - width / 2 + 0.025, y, 0.03, 0.05, depth, 0.055)
    faceBox(frame, face, x + width / 2 - 0.025, y, 0.03, 0.05, depth, 0.055)
    for (let i = 0; i < 6; i++) {
      const sy = y - depth / 2 + 0.075 + i * (depth - 0.15) / 5
      const slat = new T.BoxGeometry(width - 0.12, 0.024, 0.036).rotateX(-0.42)
      facePart(frame, slat, face, x, sy, 0.032)
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      facePart(metal, new T.CylinderGeometry(0.012, 0.012, 0.014, 8).rotateX(Math.PI / 2),
        face, x + sx * (width / 2 - 0.025), y + sy * (depth / 2 - 0.025), 0.058)
    }
  }

  function breakerBox(face: WallFace, x: number, y: number) {
    faceBox(metal, face, x, y, 0.036, 0.44, 0.58, 0.072)
    faceBox(dark, face, x, y, 0.078, 0.35, 0.47, 0.016)
    faceBox(metal, face, x, y + 0.17, 0.088, 0.26, 0.13, 0.018)
    faceBox(safety, face, x, y - 0.24, 0.088, 0.27, 0.04, 0.014)
    for (let i = -1; i <= 1; i++) faceBox(dark, face, x + i * 0.08, y + 0.02, 0.091, 0.045, 0.085, 0.018)
    faceBox(metal, face, x + 0.13, y - 0.03, 0.091, 0.025, 0.18, 0.018)
  }

  function conduitRun(face: WallFace, x: number, yBottom: number, yTop: number, radius: number, pipe: T.Material) {
    const height = yTop - yBottom
    const middle = (yBottom + yTop) / 2
    facePart(pipe, new T.CylinderGeometry(radius, radius, height, 10), face, x, middle, 0.056)
    for (const y of [yBottom + 0.28, yTop - 0.28]) {
      faceBox(dark, face, x, y, 0.048, radius * 4.2, 0.036, 0.06)
    }
    faceBox(metal, face, x, yBottom + 0.2, 0.04, 0.17, 0.21, 0.08)
    faceBox(dark, face, x, yBottom + 0.2, 0.085, 0.12, 0.15, 0.014)
    faceBox(safety, face, x, yBottom + 0.115, 0.086, 0.1, 0.024, 0.01)
  }

  function fireExtinguisher(face: WallFace, x: number) {
    faceBox(dark, face, x, 1.22, 0.035, 0.16, 0.065, 0.07)
    facePart(dangerMat, new T.CylinderGeometry(0.06, 0.065, 0.36, 12), face, x, 1.2, 0.125)
    facePart(metal, new T.SphereGeometry(0.06, 10, 6), face, x, 1.385, 0.125)
    facePart(dark, new T.CylinderGeometry(0.02, 0.02, 0.09, 8), face, x, 1.44, 0.125)
    faceBox(metal, face, x - 0.085, 1.44, 0.13, 0.15, 0.024, 0.024)
    facePart(dark, new T.CylinderGeometry(0.014, 0.014, 0.25, 6).rotateZ(0.42), face, x - 0.075, 1.28, 0.155)
    facePart(safety, new T.CylinderGeometry(0.018, 0.018, 0.006, 10).rotateX(Math.PI / 2), face, x, 1.42, 0.127)
  }

  function addStageDetails() {
    const cells = stage?.wing.cells ?? []
    const links = stage?.wing.links ?? []
    for (const [ix, iz] of cells) {
      for (const side of closedSides(links, ix, iz)) {
        const key = `${ix},${iz},${side[0]},${side[1]}`
        if (usedSides.has(key)) continue
        const face = wallPoint(ix, iz, side[0], side[1], 0.004)
        const seed = Math.floor(ix * 131 + iz * 17 + side[0] * 7 + side[1] * 13 + activeWorld().seed * 3)
        const roll = hashInt(seed)
        const roll2 = hashInt(seed + 911)
        const detailX = (roll2 - 0.5) * 1.25
        faceBox(dark, face, 0, 2.86, 0.03, CELL - 0.18, 0.07, 0.06)
        if (roll < 0.16) {
          wallVent(face, detailX, 2.05, 0.68, 0.48, metal)
        } else if (roll < 0.3) {
          breakerBox(face, detailX, 1.65)
        } else if (roll < 0.44) {
          conduitRun(face, detailX, 0.24, 2.76, 0.028, metal)
        } else if (roll < 0.56) {
          fireExtinguisher(face, detailX)
        }
        if (roll >= 0.44 && roll2 > 0.66) {
          conduitRun(face, -detailX, 0.48, 2.58, 0.018, metal)
        }
      }
      for (let k = 0; k < 2; k++) {
        const seed = Math.floor(ix * 257 + iz * 71 + k * 193 + activeWorld().seed * 5)
        const sx = hashInt(seed) > 0.5 ? 1 : -1
        const sz = hashInt(seed + 31) > 0.5 ? 1 : -1
        const px = ix * CELL + sx * (CELL / 2 - 0.45 - hashInt(seed + 47) * 0.35)
        const pz = iz * CELL + sz * (CELL / 2 - 0.45 - hashInt(seed + 59) * 0.35)
        const radius = 0.16 + hashInt(seed + 73) * 0.24
        part(dirtMat, new T.CircleGeometry(radius, 12).rotateX(-Math.PI / 2), px, 0.018, pz)
      }
      for (const side of [-1, 1]) {
        part(hazardMat, new T.PlaneGeometry(0.08, 0.9).rotateX(-Math.PI / 2),
          ix * CELL + side * 2.18, 0.02, iz * CELL + side * 2.18)
      }
    }
  }
  const spinners: Array<{ group: T.Group; speed: number }> = []

  function overheadFan(
    x: number, y: number, z: number,
    radius: number, blades: number, speed: number,
  ) {
    box(metal, x, CEILING - 0.16, z, 0.05, 0.32, 0.05)
    const group = new T.Group()
    group.position.set(x, y, z)
    const hub = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.1, 10), dark)
    group.add(hub)
    for (let i = 0; i < blades; i++) {
      const angle = i * Math.PI * 2 / blades
      const blade = new T.Mesh(new T.BoxGeometry(radius, 0.022, 0.15), metal)
      blade.position.set(Math.cos(angle) * radius / 2, 0, Math.sin(angle) * radius / 2)
      blade.rotation.y = -angle
      group.add(blade)
    }
    const guard = new T.Mesh(new T.TorusGeometry(radius * 0.94, 0.014, 6, 24).rotateX(Math.PI / 2), dark)
    group.add(guard)
    scene.add(group)
    spinners.push({ group, speed })
  }

  for (const [x, y, z, w, h, d, finish] of stage.solids) {
    if (finish === 'prop') continue
    box(finish === 'floor' ? floor : wall, x, y, z, w, h, d)
    if (finish === 'wall' && y - h / 2 < 0.01) {
      box(edge, x, 1.03, z, w + 0.01, 0.074, d + 0.01)
      box(dark, x, 0.06, z, w + 0.018, 0.12, d + 0.018)
    }
  }

  const lamps: LampPlacement[] = []
  const lights: T.PointLight[] = []
  for (const [ax, az, bx, bz] of stage.wing.links) {
    if (isWarehouseOpenBay(ax, az, bx, bz)) continue
    const side = ax !== bx
    const x = (ax + bx) * CELL / 2 - (side ? WALL / 2 : 0)
    const z = (az + bz) * CELL / 2 - (side ? 0 : WALL / 2)
    const lintel = CEILING - 0.56
    const span = stage.doorWidth
    function jamb(material: T.Material, shift: number, y: number, width: number, height: number, depth: number) {
      if (side) box(material, x, y, z + shift, depth, height, width)
      else box(material, x + shift, y, z, width, height, depth)
    }
    jamb(metal, 0, lintel + 0.045, span + 0.24, 0.09, WALL + 0.08)
    for (const dir of [-1, 1]) {
      const plane = (span / 2 + 0.057) * dir
      jamb(metal, plane, lintel / 2, 0.115, lintel, WALL + 0.1)
      jamb(dark, plane, 0.55, 0.128, 1.1, WALL + 0.12)
      for (let i = 0; i < 5; i++) jamb(safety, plane, 0.18 + i * 0.19, 0.13, 0.08, WALL + 0.128)
      for (const y of [1.32, 2.3]) jamb(dark, plane, y, 0.122, 0.06, WALL + 0.11)
    }
  }
  for (const [ix, iz] of stage.wing.cells) {
    const x = ix * CELL, z = iz * CELL
    box(metal, x, CEILING - 0.11, z, 1.92, 0.09, 0.39)
    box(emission, x, CEILING - 0.165, z, 1.82, 0.03, 0.28)
    lamps.push({ x, z, y: CEILING - 0.2, state: 'lit' })
    if ((ix + iz) % 2 === 0) {
      const light = new T.PointLight(0xbfffea, 6, 9.5, 1.54)
      light.position.set(x, CEILING - 0.32, z)
      lights.push(light)
      scene.add(light)
    }
    for (const side of [-1, 1]) {
      box(metal, x, 2.87, z + side * 1.75, CELL, 0.24, 0.12)
      box(dark, x, 2.75, z + side * 1.75, CELL, 0.045, 0.21)
    }
    for (let i = -4; i <= 4; i++) box(metal, x + i * 0.2, CEILING - 0.19, z, 0.018, 0.02, 0.3)
    if ((ix + iz) % 2 === 1) {
      overheadFan(x - 1.08, CEILING - 0.52, z + 0.62, 0.6, 4, 1.5)
    }
  }
  function modelFallback(x: number, z: number) {
    const group = new T.Group()
    group.position.set(x, 0, z)
    scene.add(group)
    return {
      group,
      add(material: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
        const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material)
        mesh.position.set(x, y, z)
        mesh.receiveShadow = true
        group.add(mesh)
      },
    }
  }

  for (const { type, solid: [x, y, z, w, h, d] } of stage.props) {
    part(shadow, new T.PlaneGeometry(w + 0.24, d + 0.24).rotateX(-Math.PI / 2), x, 0.016, z)
    if (type === 'boxes') {
      const fallback = modelFallback(x, z)
      fallback.add(wood, 0, 0.1, 0, w, 0.2, d)
      fallback.add(wood, 0, 0.48, 0, w * 0.93, 0.54, d * 0.9)
      fallback.add(enamel, 0.04, 0.965, -0.01, 0.7, 0.45, d * 0.88)
      modelSpots.push({ kind: 'pallet_stack', x, y: 0, z, ry: 0, fallback: fallback.group })
      continue
    }
    if (type === 'pillar') {
      box(wall, x, y, z, w, h, d)
      box(edge, x, 0.34, z, w + 0.012, 0.15, d + 0.012)
      box(wall, x, 2.84, z, w + 0.36, 0.28, d + 0.36)
      box(wall, x, 2.66, z, w + 0.16, 0.09, d + 0.16)
      box(safety, x, 1.04, z, w + 0.022, 0.11, d + 0.022)
      box(dark, x, 0.18, z, w + 0.028, 0.2, d + 0.028)
      if (typeof document !== 'undefined') {
        const ix = Math.round(x / CELL), iz = Math.round(z / CELL)
        const bay = textLabel((ix + iz + activeWorld().seed) % 2 === 0 ? 'P1' : 'P2', '#ffc76a')
        const labelGeometry = () => new T.PlaneGeometry(Math.min(0.72, w * 0.74), 0.16)
        part(bay, labelGeometry(), x, 1.58, z + d / 2 + 0.014)
        part(bay, labelGeometry().rotateY(Math.PI), x, 1.58, z - d / 2 - 0.014)
      }
    } else {
      const fallback = modelFallback(x, z)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        fallback.add(metal, sx * (w / 2 - 0.05), y, sz * (d / 2 - 0.05), 0.07, h, 0.07)
      }
      for (const shelf of [0.18, 0.83, 1.48, 2.14]) {
        fallback.add(edge, 0, shelf, 0, w, 0.068, d)
      }
      fallback.add(wood, -w * 0.2, 0.436, 0.02, w * 0.306, 0.414, 0.54)
      fallback.add(enamel, w * 0.183, 0.398, -0.06, w * 0.281, 0.336, 0.52)
      modelSpots.push({
        kind: 'storage_rack', x, y: 0, z, ry: 0,
        scale: [w / 1.6, h / 2.45, d / 0.82],
        fallback: fallback.group,
      })
    }
  }
  {
    const walkwayPaint = new T.MeshBasicMaterial({ color: 0xebbf55 })
    const arrow = new T.Shape()
    arrow.moveTo(-0.25, 0.05)
    arrow.lineTo(0, -0.29)
    arrow.lineTo(0.25, 0.05)
    arrow.lineTo(0.099, 0.05)
    arrow.lineTo(0.099, 0.29)
    arrow.lineTo(-0.099, 0.29)
    arrow.lineTo(-0.099, 0.05)
    arrow.closePath()
    for (let i = 1; i < warehouseWalkway.length; i++) {
      const [ax, az] = warehouseWalkway[i - 1]
      const [bx, bz] = warehouseWalkway[i]
      const length = Math.hypot(bx - ax, bz - az)
      const yaw = Math.atan2(bx - ax, bz - az)
      for (const side of [-1, 1]) {
        const offset = side * 0.64
        part(walkwayPaint,
          new T.PlaneGeometry(0.08, length + 0.7).rotateX(-Math.PI / 2).rotateY(yaw),
          (ax + bx) / 2 + Math.cos(yaw) * offset, 0.025 + i * 0.0002,
          (az + bz) / 2 - Math.sin(yaw) * offset)
      }
      for (let d = 1.65; d < length - 0.3; d += 2.4) {
        part(walkwayPaint, new T.ShapeGeometry(arrow).rotateX(-Math.PI / 2).rotateY(yaw),
          ax + Math.sin(yaw) * d, 0.027, az + Math.cos(yaw) * d)
      }
    }
    if (typeof document !== 'undefined') {
      const sign = signLabel('stageSignExit', '#ffc76a')
      part(sign, new T.PlaneGeometry(1.42, 0.33).rotateY(Math.PI), 0, 2.72, 2.61)
      part(sign, new T.PlaneGeometry(1.42, 0.33).rotateY(-Math.PI / 2), 3 * CELL + 0.82, 2.57, CELL)
    }

    function wallFeature(ix: number, iz: number, side: readonly [number, number]) {
      const [dx, dz] = side
      const face = wallPoint(ix, iz, dx, dz, 0)
      return {
        x: face.x, z: face.z, dx, dz, yaw: face.yaw,
        nx: -dx, nz: -dz, tx: -dz, tz: dx,
        sideX: dx !== 0,
      }
    }

    const doorSide = takeClosedSide(0, 1, 1)
    if (doorSide) {
      const w = wallFeature(0, 1, doorSide)
      const px = w.x + w.nx * 0.045, pz = w.z + w.nz * 0.045
      box(dark, px, 1.06, pz, w.sideX ? 0.09 : 1.05, 2.12, w.sideX ? 1.05 : 0.09)
      box(metal, px - w.nx * 0.012, 1.11, pz - w.nz * 0.012,
        w.sideX ? 0.035 : 1.17, 2.22, w.sideX ? 1.17 : 0.035)
      box(safety, px + w.nx * 0.06 + w.tx * 0.36, 1.02, pz + w.nz * 0.06 + w.tz * 0.36,
        w.sideX ? 0.025 : 0.09, 0.14, w.sideX ? 0.09 : 0.025)
      if (typeof document !== 'undefined') {
        const sign = signLabel('stageSignMaintenance', '#ffc76a')
        part(sign, new T.PlaneGeometry(1.5, 0.34).rotateY(w.yaw),
          w.x + w.nx * 0.015, 2.34, w.z + w.nz * 0.015)
      }
    }

    const lockerSide = takeClosedSide(3, 0, 2)
    if (lockerSide) {
      const w = wallFeature(3, 0, lockerSide)
      for (const offset of [-0.78, 0, 0.78]) {
        const px = w.x + w.nx * 0.05 + w.tx * offset
        const pz = w.z + w.nz * 0.05 + w.tz * offset
        box(metal, px, 1.0, pz, w.sideX ? 0.095 : 0.72, 1.82, w.sideX ? 0.72 : 0.095)
        for (let i = 0; i < 5; i++) {
          box(dark, px + w.nx * 0.052, 0.42 + i * 0.28, pz + w.nz * 0.052,
            w.sideX ? 0.018 : 0.64, 0.032, w.sideX ? 0.64 : 0.018)
        }
        box(safety, px + w.nx * 0.058 + w.tx * 0.2, 0.92, pz + w.nz * 0.058 + w.tz * 0.2,
          w.sideX ? 0.025 : 0.09, 0.13, w.sideX ? 0.09 : 0.025)
      }
      if (typeof document !== 'undefined') {
        const sign = signLabel('stageSignStorage', '#ffc76a')
        part(sign, new T.PlaneGeometry(1.5, 0.34).rotateY(w.yaw),
          w.x + w.nx * 0.015, 2.34, w.z + w.nz * 0.015)
      }
    }
  }
  {
    const texts: readonly CopyKey[] = ['signFreightOnly', 'signBay', 'signNoSmoking']
    const cells = [[0, 0], [2, 0], [0, 2]] as const
    if (typeof document !== 'undefined') {
      cells.forEach(([ix, iz], index) => {
        const side = reserveClosedSide(ix, iz, index)
        if (!side) return
        const face = wallPoint(ix, iz, side[0], side[1])
        const material = signLabel(texts[index], '#ffc76a')
        part(material, new T.PlaneGeometry(1.24, 0.28).rotateY(face.yaw), face.x, 2.5, face.z)
      })
    }
    for (const [ix, iz] of stage.wing.cells) {
      const seed = Math.floor(ix * 131 + iz * 17 + activeWorld().seed * 3)
      if ((ix !== 0 || iz !== 0) && hashInt(seed + 71) > 0.4) continue
      const side = reserveClosedSide(ix, iz, ix === 0 && iz === 0 ? 1 : 0)
      if (!side) continue
      const face = wallPoint(ix, iz, side[0], side[1], 0.004)
      modelSpots.push({ kind: 'breaker_box', x: face.x, y: 1.66, z: face.z, ry: face.yaw })
    }
  }
  addStageDetails()
  {
    const z = stage.exit.z + 0.79
    const fallback = modelFallback(stage.exit.x, z)
    fallback.add(metal, 0, 1.25, 0, 2.24, 2.5, 0.13)
    for (const side of [-1, 1]) fallback.add(dark, side * 0.53, 1.2, -0.08, 1.03, 2.4, 0.05)
    modelSpots.push({ kind: 'freight_lift', x: stage.exit.x, y: 0, z, ry: 0, fallback: fallback.group })
  }
  for (const dx of [-1, 1]) box(exitGlow, stage.exit.x + dx * 1.056, 1.18, stage.exit.z + 0.55, 0.032, 2.32, 0.024)
  box(exitGlow, stage.exit.x, 2.35, stage.exit.z + 0.55, 2.14, 0.031, 0.024)
  {
    // Freight lift threshold: steel platform, hazard edge, overhead sheave and status beacon.
    box(metal, stage.exit.x, 0.012, stage.exit.z - 0.15, 2.5, 0.024, 1.6)
    box(dark, stage.exit.x, 0.026, stage.exit.z - 0.15, 2.28, 0.012, 1.38)
    for (const side of [-1, 1]) {
      box(safety, stage.exit.x + side * 1.3, 0.03, stage.exit.z - 0.15, 0.075, 0.02, 1.6)
      box(metal, stage.exit.x + side * 1.7, CEILING - 0.22, stage.exit.z + 0.26, 0.16, 0.16, 2.2)
      const cable = new T.CylinderGeometry(0.024, 0.024, 0.85, 6)
      part(dark, cable, stage.exit.x + side * 0.86, CEILING - 0.68, stage.exit.z + 0.38)
      box(metal, stage.exit.x + side * 0.86, CEILING - 1.12, stage.exit.z + 0.38, 0.16, 0.07, 0.16)
    }
    box(metal, stage.exit.x, CEILING - 0.2, stage.exit.z + 0.26, 3.6, 0.15, 0.22)
    for (let i = -3; i <= 3; i++) {
      box(safety, stage.exit.x + i * 0.34, 0.034, stage.exit.z - 0.86, 0.17, 0.012, 0.32)
    }
    if (typeof document !== 'undefined') {
      const sign = signLabel('stageFreightLift', '#ffc76a')
      part(sign, new T.PlaneGeometry(1.72, 0.39).rotateY(Math.PI), stage.exit.x, 2.72, stage.exit.z + 0.66)
    }
    const beacon = new T.Mesh(new T.SphereGeometry(0.105, 12, 8), liftBeacon)
    beacon.position.set(stage.exit.x + 1.14, 2.72, stage.exit.z + 0.66)
    scene.add(beacon)
  }
  {
    const white = new T.MeshStandardMaterial({ color: 0xe9ece4, roughness: 0.42, metalness: 0.04 })
    const green = new T.MeshBasicMaterial({ color: 0x39e08b })
    const door = new T.Group()
    door.position.set(STAGE_RETURN.x, 0, STAGE_RETURN.z)
    door.rotation.y = STAGE_RETURN.yaw
    const add = (mat: T.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
      const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
      mesh.position.set(x, y, z)
      mesh.castShadow = true
      mesh.receiveShadow = true
      door.add(mesh)
      return mesh
    }
    add(metal, 1.1, 2.28, 0.08, 0, 1.14, 0.02)
    add(white, 0.96, 2.12, 0.09, 0, 1.06, 0.06)
    add(dark, 0.05, 0.18, 0.05, 0.36, 1.04, 0.12)
    add(green, 0.64, 0.13, 0.04, 0, 2.44, 0.09)
    scene.add(door)
  }
  for (const [material, geometries] of batches) {
    const mesh = new T.Mesh(mergeGeometries(geometries, false), material)
    mesh.receiveShadow = true
    scene.add(mesh)
    geometries.forEach(geo => geo.dispose())
  }
  const visitor = buildStageVisitor(scene, stage.id)
  const entity = buildEntity(scene, stage.wing, metrics)
  const modelReady = loadWarehouseModels(scene, modelSpots)

  // The hound follows the same open paths as the player.
  const presenceSpot = stagePresence(stage.id)
  let presence: PresenceItem | undefined
  if (presenceSpot) {
    const group = buildPresenceMesh(presenceSpot)
    scene.add(group)
    presence = createPresenceItem(group, presenceSpot)
  }
  function updateStagePresence(
    px: number, pz: number, lookX: number, lookZ: number, time = 0, noise = 0,
  ): PresenceCue[] {
    if (!presence) return []
    return updatePresenceItem(presence, {
      px, pz, lookX, lookZ, time, noise,
      route: (from, to) => gridRoute(from, to, (ax, az, bx, bz) => stage!.linked(ax, az, bx, bz), 48),
    })
  }
  function resetStagePresence() {
    if (presence) resetPresenceItem(presence)
  }
  let flickerAt = -Infinity
  const pulse = (time: number) => {
    visitor?.update(time)
    const sinceFlicker = time - flickerAt
    let flicker = 0
    if (sinceFlicker >= 0 && sinceFlicker < 0.52) {
      if (reducedFlashes()) flicker = sinceFlicker < 0.28 ? 0.35 : 0
      else if (sinceFlicker < 0.06) flicker = 0.85
      else if (sinceFlicker < 0.13) flicker = 0.08
      else if (sinceFlicker < 0.21) flicker = 0.8
      else if (sinceFlicker < 0.29) flicker = 0.05
      else if (sinceFlicker < 0.4) flicker = 0.5
    }
    for (const light of lights) light.intensity = (1 - flicker) * 9
    ambient.intensity = 0.85 * (1 - flicker * 0.55)
    emission.color.set(0x87ffcc).multiplyScalar(1 - flicker * 0.5)
    const motionScale = reducedFlashes() ? 0.35 : 1
    for (const spinner of spinners) spinner.group.rotation.y = time * spinner.speed * motionScale
  }
  pulse(0)
  metrics?.setLoaded({ chunks: 0, furniture: stage.props.length, furnitureFull: stage.props.length,
    furnitureLod: 0, lamps: lamps.length, solids: sim.colliderCounts.retained, standees: 0 })
  const idle = () => {}
  return {
    rooms: stage.wing.cells.length, shiftMeshes: [] as T.Mesh[], pulse,
    triggerFlicker: (time: number) => { flickerAt = time },
    entity, stream: idle, standees: () => [],
    updatePresences: updateStagePresence, resetPresences: resetStagePresence,
    shadows: idle, setShadowSize: idle, setBlackoutDim: idle, modelsReady: entity.dressedReady,
    assetsReady: Promise.all([entity.dressedReady, modelReady]).then(() => undefined),
    setBlackout: idle, dimmedOut: () => false, alterCell: () => false, resetAlterations: idle,
    lampEnvironment: (x: number, z: number, sight: Parameters<typeof sampleLamps>[3]) =>
      sampleLamps(lamps, x, z, sight),
    setCrtPower: () => false, resetCrtPower: () => false,
  }
}
