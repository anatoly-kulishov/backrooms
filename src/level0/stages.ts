import * as T from 'three'
import { createGltfLoader } from '../engine/render/gltf'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { reducedFlashes } from '../app/comfort'
import { t, type CopyKey } from '../app/i18n'
import type { Motion } from '../engine/physics/character'
import type { LampPlacement } from './lamps'
import type { Level0Metrics } from './metrics'
import { CELL, CEILING, WALL } from './plan'
import { tuneTexture } from '../engine/render/materials'
import { sampleLamps, worldUvMeters } from './scene'
import { stageLabels } from './stage-run'
import { buildEntity } from './wing'
import { activeWorld, hashInt } from './world'
import { buildStageVisitor } from './visitors'
import { STAGE_RETURN } from './stage-return'
import { placeProp } from './prop-models'
import { buildPresenceMesh, stagePresence, type PresenceCue } from './presences'
import { gridRoute } from './presence-ai'
import { createPresenceItem, resetPresenceItem, updatePresenceItem, type PresenceItem } from './presence-runtime'

type FinishKind = 'concrete' | 'steel' | 'pool'
const finishCache = new Map<FinishKind, { map: T.DataTexture; normal: T.DataTexture; roughness: T.DataTexture }>()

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

/** Detailed tile, steel plate and concrete maps built from one shared height field. */
function finishTextures(kind: FinishKind) {
  const cached = finishCache.get(kind)
  if (cached) return cached
  const size = FINISH_SIZE
  const cell = kind === 'pool' ? 64 : kind === 'steel' ? 128 : 256
  const pixels = new Uint8Array(size * size * 4)
  const height = new Float32Array(size * size)
  const normalPixels = new Uint8Array(size * size * 4)
  const roughPixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x % cell, v = y % cell
    const edgeDist = Math.min(u, cell - 1 - u, v, cell - 1 - v)
    const panelX = Math.floor(x / cell), panelY = Math.floor(y / cell)
    let h = 0.55
    let rough = 0.8
    let r = 0, g = 0, b = 0
    if (kind === 'pool') {
      const joint = edgeDist <= 1
      const bevel = edgeDist <= 4 ? 1 - edgeDist / 4 : 0
      const tileTone = finishHash(panelX, panelY, 19) - 0.5
      const glaze = finishNoise(x, y, 8, 41) * 0.65 + finishNoise(x, y, 32, 43) * 0.35
      h = joint ? 0.08 : 0.55 + bevel * 0.18 + (glaze - 0.5) * 0.05
      const base = 214 + tileTone * 20 + (glaze - 0.5) * 28
      const grime = Math.max(0, finishNoise(x, y, 6, 53) - 0.62) * 140
      const l = joint ? 104 : Math.max(0, base - grime)
      r = l * 0.96 + tileTone * 8
      g = l * 0.99
      b = l * 1.01
      rough = joint ? 0.88 : 0.2 + grime * 0.0025 + (1 - glaze) * 0.08
    } else if (kind === 'steel') {
      const joint = edgeDist <= 1
      const chamfer = edgeDist <= 4 ? 1 - edgeDist / 4 : 0
      const brushed = finishNoise(x * 0.25, y * 1.8, 48, 61)
      const mottle = finishNoise(x, y, 6, 67)
      const corner = Math.hypot(Math.min(u, cell - 1 - u) - 9, Math.min(v, cell - 1 - v) - 9)
      const bolt = corner < 4.2 ? Math.cos(corner / 4.2 * Math.PI / 2) : 0
      const rust = Math.max(0, finishNoise(x, y, 5, 71) - 0.58) * Math.max(0, 1 - v / cell) * 170
      h = joint ? 0.1 : 0.55 + chamfer * 0.08 + bolt * 0.24 + (brushed - 0.5) * 0.035
      const panelTone = (finishHash(panelX, panelY, 73) - 0.5) * 14
      const base = 205 + panelTone + (brushed - 0.5) * 24 + (mottle - 0.5) * 16
      const l = joint ? 108 : bolt > 0.25 ? 92 + bolt * 112 : base
      r = l + rust * 0.55
      g = l - rust * 0.22
      b = l - rust * 0.72
      rough = joint ? 0.82 : 0.42 + rust * 0.0018 + (mottle - 0.5) * 0.16 - bolt * 0.12
    } else {
      const joint = edgeDist <= 1
      const chamfer = edgeDist <= 3 ? 1 - edgeDist / 3 : 0
      const grain = finishNoise(x, y, 16, 81) * 0.5 + finishNoise(x, y, 64, 83) * 0.3 + finishNoise(x, y, 128, 87) * 0.2
      const streak = finishNoise(x * 0.12, y * 0.45, 24, 89)
      const pore = finishHash(x >> 1, y >> 1, 97) > 0.992 ? 1 : 0
      const corner = Math.hypot(Math.min(u, cell - 1 - u) - 12, Math.min(v, cell - 1 - v) - 12)
      const tie = corner < 5.5 ? Math.cos(corner / 5.5 * Math.PI / 2) : 0
      const panelTone = (finishHash(panelX, panelY, 101) - 0.5) * 18
      h = joint ? 0.12 : 0.55 + chamfer * 0.06 + (grain - 0.5) * 0.055 - tie * 0.22 - pore * 0.08
      let l = joint ? 112 : 204 + panelTone + (grain - 0.5) * 48 + (streak - 0.5) * 26
      l -= tie * 34 + pore * 26
      // Faint warm water stains collect in the formwork noise valleys.
      const stain = Math.max(0, finishNoise(x, y, 7, 107) - 0.55) * 65
      r = l + stain * 0.42
      g = l + stain * 0.16
      b = l - stain * 0.35
      rough = joint ? 0.92 : 0.78 + (grain - 0.5) * 0.18 + (streak - 0.5) * 0.1 + stain * 0.004
    }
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
  const strength = kind === 'pool' ? 6.5 : kind === 'steel' ? 4.6 : 3.6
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
  finishCache.set(kind, result)
  return result
}

function finishMaps(kind: FinishKind) {
  return finishTextures(kind)
}

/** Single surface with two crossing wave directions. Dry tiled islands occlude it. */
function shallowWater() {
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { seconds: { value: 0 } },
    vertexShader: `
      varying vec2 p;
      void main() {
        vec4 world = modelMatrix * vec4(position,1.);
        p = world.xz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float seconds;
      void main() {
        float a = sin(p.x*7. + seconds + sin(p.y*4. - seconds*0.49));
        float b = cos(p.y*9. - seconds*1.25 + a*1.8);
        float glint = pow(max(0., a*b), 6.);
        vec3 blue = mix(vec3(0.004,0.09,0.13),vec3(0.03,0.31,0.39),0.5 + 0.21*(a+b));
        gl_FragColor = vec4(blue + vec3(0.2*glint),0.58 + 0.16*glint);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(3 * CELL, 3 * CELL), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(CELL, 0.095, CELL)
  return mesh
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

/** Load Freight Depot drains, drip pipes and pallet stacks without blocking level tests. */
function loadWarehouseProps(scene: T.Scene, pallets: ReadonlyArray<readonly [number, number]>) {
  if (typeof window === 'undefined') return Promise.resolve()
  const loader = createGltfLoader()
  return Promise.all([
    loader.loadAsync('/artwork/level1/drain.glb'),
    loader.loadAsync('/artwork/level1/leak_pipe.glb'),
    loader.loadAsync('/artwork/level1/pallet_stack.glb'),
  ]).then(([drain, pipe, pallet]) => {
    const add = (source: T.Group, x: number, z: number, rotation: number) => {
      const model = source.clone(true)
      model.position.set(x, 0, z)
      model.rotation.y = rotation
      model.traverse(object => {
        if (object instanceof T.Mesh) {
          object.castShadow = false
          object.receiveShadow = true
        }
      })
      scene.add(model)
    }
    for (const [x, z, rotation] of WAREHOUSE_DRAINS) {
      add(drain.scene, x, z, rotation)
      add(pipe.scene, x, z, rotation)
    }
    for (const [x, z] of pallets) add(pallet.scene, x, z, 0)
  }).catch(error => {
    console.warn('Warehouse props unavailable', error)
  })
}

type StagedWallProp = { kind: string; x: number; y: number; z: number; ry: number }

/** Blender-authored wall and floor props replace placeholder shapes on campaign stages. */
function loadStagedModels(scene: T.Scene, spots: readonly StagedWallProp[]) {
  if (typeof window === 'undefined' || !spots.length) return Promise.resolve()
  const loader = createGltfLoader()
  const kinds = [...new Set(spots.map(spot => spot.kind))]
  return Promise.all(kinds.map(kind => loader.loadAsync(`/artwork/level1/${kind}.glb`)))
    .then(models => {
      const sources = new Map(kinds.map((kind, index) => [kind, models[index].scene]))
      for (const spot of spots) {
        const source = sources.get(spot.kind)
        if (!source) continue
        const model = source.clone(true)
        model.position.set(spot.x, spot.y, spot.z)
        model.rotation.y = spot.ry
        model.traverse(object => {
          if (object instanceof T.Mesh) {
            object.castShadow = false
            object.receiveShadow = true
          }
        })
        scene.add(model)
      }
    })
    .catch(error => {
      console.warn('Stage props unavailable', error)
    })
}

/** Replace Level 4 procedural desks and crates with textured office props. */
function loadOfficeProps(
  scene: T.Scene,
  props: ReadonlyArray<{ type: string; solid: readonly [number, number, number, number, number, number, string] }>,
) {
  if (typeof window === 'undefined') return Promise.resolve()
  const jobs: Promise<unknown>[] = []
  const add = (name: string, placement: Parameters<typeof placeProp>[2]) => {
    jobs.push(placeProp(scene, `/artwork/level0/props/${name}.glb`, placement))
  }
  for (const { type, solid: [x, _y, z, w, h, d] } of props) {
    const seed = Math.floor(hashInt(Math.floor(x * 131 + z * 17)) * 0x7fffffff)
    if (type === 'desk') {
      if (seed % 5 === 0) {
        // Filing row and water cooler share the same footprint as a desk.
        add('filing_cabinet', { x: x - 0.42, y: 0, z, ry: 0, scale: 1 })
        add('filing_cabinet', { x: x - 0.02, y: 0, z, ry: 0, scale: 1 })
        add('water_cooler', { x: x + 0.42, y: 0, z, ry: 0, scale: 1 })
        continue
      }
      add('office_table', { x, y: 0, z, sx: w / 2.19, sy: h / 0.9, sz: d / 1.17 })
      add(seed % 3 === 0 ? 'broken_crt_monitor' : 'on_crt_monitor', {
        x: x - 0.3, y: h, z: z - 0.1, ry: 0, scale: 1.1,
      })
      add('keyboard', { x: x - 0.3, y: h, z: z + 0.16, ry: 0, scale: 0.62 })
      add('computer_mouse', { x: x + 0.05, y: h, z: z + 0.18, ry: 0, scale: 1.1 })
      add('stack_of_paper', { x: x + 0.46, y: h, z: z + 0.12, ry: -0.25, scale: 0.85 })
      add('telephone', { x: x + 0.53, y: h, z: z - 0.12, ry: -0.28, scale: 1.05 })
      if (seed % 2 === 0) add('computer_case', { x: x + 0.62, y: 0, z: z - 0.04, ry: 0, scale: 1 })
      add('trash_can', { x: x - 0.58, y: 0, z: z + 0.12, ry: seed % 7 * 0.4, scale: 0.72 })
      // The chair back can protrude 0.24 m into the player capsule margin without clipping.
      add(seed % 4 === 0 ? 'broken_office_chair_1' : 'office_chair', {
        x: x + 0.08, y: 0, z: z + 0.37, ry: Math.PI + (seed % 4 === 0 ? 0.32 : (seed % 2 ? 0.12 : -0.08)), scale: 0.9,
      })
    } else if (type === 'boxes') {
      const s = 1.18
      const step = 0.354
      const stack: Array<[number, number, number, string, number]> = [
        [-0.4, 0, 0.02, 'boxes', 0.05],
        [0, 0, 0, 'damaged_boxes', -0.07],
        [0.4, 0, 0.02, 'boxes', 0.03],
        [-0.2, step, 0.01, 'boxes', -0.04],
        [0.2, step, 0.01, 'damaged_boxes', 0.08],
        [0.02, step * 2, 0.03, 'boxes', 0.11],
      ]
      for (const [ox, oy, oz, name, ry] of stack) {
        add(name, { x: x + ox, y: oy, z: z + oz, ry, scale: s })
      }
    }
  }
  return Promise.all(jobs).then(() => undefined)
}

export function buildStage(scene: T.Scene, sim: Motion, metrics?: Level0Metrics) {
  const stage = activeWorld().stage
  if (!stage) throw new Error('Expected a campaign stage')
  const pool = stage.id === 'poolrooms'
  const warehouse = stage.id === 'level1'
  const pipes = stage.id === 'level2'
  const steel = stage.id === 'level3'
  const office = stage.id === 'level4'
  const ambient = new T.HemisphereLight(
    pool ? 0x8fdfe8 : warehouse ? 0xc8ecff : pipes ? 0x9fe3d8 : office ? 0xd9e6da : 0xffd0a0,
    pool ? 0x12343c : pipes ? 0x1f3438 : office ? 0x55594c : 0x8e8073,
    pool ? 0.62 : warehouse ? 0.85 : pipes ? 0.68 : office ? 0.6 : 0.72,
  )
  scene.add(ambient)
  scene.background = new T.Color(pool ? 0x061318 : warehouse ? 0x1b2628 : pipes ? 0x081013 : office ? 0x101410 : 0x100b0a)
  scene.fog = new T.FogExp2(scene.background,
    pool ? 0.082 : warehouse ? 0.072 : pipes ? 0.078 : steel ? 0.085 : office ? 0.068 : 0.064)
  const finishKind: FinishKind = pool ? 'pool' : steel || pipes || office ? 'steel' : 'concrete'
  const finish = finishMaps(finishKind)
  const map = finish.map
  const normalMap = finish.normal
  const roughnessMap = finish.roughness
  const paint = (color: number, metalness = 0, roughness = 0.68) => new T.MeshStandardMaterial({ color, metalness, roughness })
  const wall = paint(pool ? 0xa8c6c4 : warehouse ? 0x9ba7ad : pipes ? 0x687c78 : office ? 0x8f9a92 : 0x4d4a4a)
  const floor = paint(pool ? 0x6f979a : warehouse ? 0x858681 : pipes ? 0x3d4b4b : office ? 0x3c423d : 0x303235)
  wall.map = floor.map = map
  wall.normalMap = floor.normalMap = normalMap
  wall.roughnessMap = floor.roughnessMap = roughnessMap
  wall.normalScale.set(0.45, 0.45)
  floor.normalScale.set(0.35, 0.35)
  wall.roughness = pool ? 0.72 : office ? 0.95 : 1
  floor.roughness = pool ? 0.9 : office ? 0.98 : 1
  const metal = paint(0x6f787a, 0.28)
  const edge = paint(pool ? 0x0c5c66 : warehouse ? 0xf38b31 : pipes ? 0xc76a2e : office ? 0x9c7a3a : 0x9c3f20, 0.16)
  const dark = paint(0x212529)
  const wood = paint(0xb8936e)
  const enamel = paint(pool ? 0x6fb6bb : pipes ? 0x8ac9bb : office ? 0xd9d6c4 : 0xffdaad, 0.06)
  const safety = new T.MeshBasicMaterial({ color: pool ? 0x1f6f78 : warehouse ? 0xf6a34d : pipes ? 0x64d6c8 : office ? 0xc9b155 : 0xe58c51 })
  const shadow = new T.MeshBasicMaterial({ color: 0x17140e, opacity: 0.42, transparent: true, depthWrite: false })
  const emission = new T.MeshBasicMaterial({ color: pool ? 0xbfe8e6 : warehouse ? 0x87ffcc : pipes ? 0xa8f0df : office ? 0xdff2e0 : 0xffc073 })
  const exitGlow = new T.MeshBasicMaterial({ color: pool ? 0xbfe8e6 : warehouse ? 0x87ffcc : pipes ? 0xa8f0df : office ? 0xbfe9cc : 0xffc073 })
  const steamMaterial = new T.MeshBasicMaterial({ color: 0xd9f6ef, transparent: true, opacity: 0.16, depthWrite: false })
  const liftBeacon = new T.MeshBasicMaterial({ color: 0x2dffb1 })
  const batches = new Map<T.Material, T.BufferGeometry[]>()
  const palletSpots: Array<[number, number]> = []
  const stagedModelSpots: StagedWallProp[] = stage.decor.map(item => ({
    kind: item.kind,
    x: item.x,
    y: 0,
    z: item.z,
    ry: item.ry,
  }))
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
    opacity: pool ? 0.07 : 0.14,
    transparent: true,
    depthWrite: false,
  })
  const puddleMat = new T.MeshBasicMaterial({
    color: 0x071c20,
    opacity: 0.52,
    transparent: true,
    depthWrite: false,
  })
  const laneMat = new T.MeshBasicMaterial({ color: 0x0a3b45 })
  const hazardMat = new T.MeshBasicMaterial({ color: 0xc9862a })
  const paperMat = paint(0xdfd9c2, 0, 0.88)
  const dangerMat = paint(0xa33a2c, 0.2, 0.36)
  const ringMat = paint(0xd8d3c2, 0.04, 0.58)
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

  function pressureGauge(face: WallFace, x: number, y: number, tilt: number) {
    faceBox(metal, face, x, y, 0.028, 0.24, 0.24, 0.055)
    facePart(dark, new T.TorusGeometry(0.082, 0.014, 6, 18), face, x, y, 0.065)
    facePart(enamel, new T.CircleGeometry(0.07, 16), face, x, y, 0.067)
    faceBox(dark, face, x - Math.sin(tilt) * 0.03, y + Math.cos(tilt) * 0.03, 0.074,
      0.012, 0.105, 0.008, 0, 0, tilt)
    facePart(metal, new T.SphereGeometry(0.02, 8, 6), face, x, y, 0.08)
    facePart(metal, new T.CylinderGeometry(0.02, 0.02, 0.17, 8), face, x, y - 0.17, 0.058)
  }

  function noticeBoard(face: WallFace, x: number, y: number) {
    faceBox(dark, face, x, y, 0.03, 1.06, 0.72, 0.06)
    faceBox(wood, face, x, y, 0.063, 0.94, 0.6, 0.03)
    const sheets: ReadonlyArray<readonly [number, number, number, number, number]> = [
      [-0.29, 0.14, 0.24, 0.29, -0.05],
      [0.02, 0.17, 0.27, 0.24, 0.035],
      [0.31, 0.1, 0.22, 0.3, -0.025],
      [-0.21, -0.15, 0.3, 0.22, 0.02],
      [0.18, -0.14, 0.26, 0.28, -0.04],
    ]
    for (const [dx, dy, w, h, rz] of sheets) {
      faceBox(paperMat, face, x + dx, y + dy, 0.084, w, h, 0.01, 0, 0, rz)
      facePart(dangerMat, new T.SphereGeometry(0.018, 6, 4), face, x + dx, y + dy + h / 2 - 0.025, 0.094)
      faceBox(dark, face, x + dx, y + dy + 0.01, 0.09, w * 0.6, 0.012, 0.006, 0, 0, rz)
      faceBox(dark, face, x + dx, y + dy - 0.025, 0.09, w * 0.45, 0.01, 0.006, 0, 0, rz)
    }
  }

  function poolRing(face: WallFace, x: number, y: number) {
    faceBox(metal, face, x, y, 0.03, 0.64, 0.64, 0.06)
    facePart(ringMat, new T.TorusGeometry(0.24, 0.06, 10, 24), face, x, y, 0.09)
    for (let i = 0; i < 4; i++) {
      const arc = new T.TorusGeometry(0.24, 0.061, 10, 5, Math.PI / 4).rotateZ(i * Math.PI / 2 + Math.PI / 8)
      facePart(dangerMat, arc, face, x, y, 0.091)
    }
  }

  function wallClock(face: WallFace, x: number, y: number, tilt: number) {
    facePart(dark, new T.TorusGeometry(0.22, 0.032, 8, 22), face, x, y, 0.036)
    facePart(enamel, new T.CircleGeometry(0.195, 22), face, x, y, 0.044)
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2
      faceBox(dark, face, x + Math.sin(angle) * 0.17, y + Math.cos(angle) * 0.17, 0.05,
        0.014, 0.055, 0.01, 0, 0, -angle)
    }
    faceBox(dark, face, x + Math.sin(tilt) * 0.055, y + Math.cos(tilt) * 0.055, 0.052,
      0.018, 0.15, 0.012, 0, 0, -tilt)
    faceBox(dark, face, x + Math.sin(-1.2) * 0.04, y + Math.cos(-1.2) * 0.04, 0.053,
      0.014, 0.11, 0.012, 0, 0, 1.2)
    facePart(dangerMat, new T.CylinderGeometry(0.02, 0.02, 0.014, 10).rotateX(Math.PI / 2), face, x, y, 0.06)
  }

  function poolPilaster(face: WallFace, x: number) {
    faceBox(enamel, face, x, CEILING / 2, 0.035, 0.26, CEILING, 0.07)
    faceBox(metal, face, x, CEILING - 0.04, 0.045, 0.34, 0.08, 0.09)
    faceBox(metal, face, x, 0.06, 0.045, 0.34, 0.12, 0.09)
    faceBox(metal, face, x, 1.02, 0.075, 0.28, 0.08, 0.02)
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
        faceBox(pool ? enamel : dark, face, 0, 2.86, 0.03, CELL - 0.18, 0.07, 0.06)
        if (pool) faceBox(metal, face, 0, 2.79, 0.025, CELL - 0.18, 0.026, 0.05)
        if (roll < 0.16) {
          wallVent(face, detailX, pool ? 1.98 : 2.05, pool ? 0.52 : 0.68, pool ? 0.44 : 0.48, pool ? enamel : metal)
        } else if (roll < 0.3) {
          breakerBox(face, detailX, 1.65)
        } else if (roll < 0.44) {
          conduitRun(face, detailX, 0.24, 2.76, pool ? 0.022 : 0.028, pool ? metal : steel ? edge : metal)
        } else if (roll < 0.56 && !pool) {
          fireExtinguisher(face, detailX)
        } else if (roll < 0.66 && (pipes || steel)) {
          pressureGauge(face, detailX, 1.54, (roll2 - 0.5) * 2.4)
        } else if (roll < 0.78 && office) {
          noticeBoard(face, detailX * 0.5, 1.68)
        } else if (roll < 0.89 && pool) {
          poolRing(face, detailX * 0.5, 1.64)
        } else if (roll < 0.94 && office) {
          wallClock(face, detailX, 1.95, (roll2 - 0.5) * 1.5)
        }
        if (roll >= 0.44 && roll2 > 0.66) {
          conduitRun(face, -detailX, 0.48, 2.58, 0.018, steel ? edge : metal)
        }
        if (pool && roll > 0.86) poolPilaster(face, (roll2 > 0.5 ? 1 : -1) * (CELL / 2 - 0.38))
      }
      for (let k = 0; k < 2; k++) {
        const seed = Math.floor(ix * 257 + iz * 71 + k * 193 + activeWorld().seed * 5)
        const sx = hashInt(seed) > 0.5 ? 1 : -1
        const sz = hashInt(seed + 31) > 0.5 ? 1 : -1
        const px = ix * CELL + sx * (CELL / 2 - 0.45 - hashInt(seed + 47) * 0.35)
        const pz = iz * CELL + sz * (CELL / 2 - 0.45 - hashInt(seed + 59) * 0.35)
        const radius = 0.16 + hashInt(seed + 73) * 0.24
        part(dirtMat, new T.CircleGeometry(radius, 12).rotateX(-Math.PI / 2), px, 0.018, pz)
        if (pipes && k === 0) {
          const rx = 0.34 + hashInt(seed + 79) * 0.3
          part(puddleMat, new T.CircleGeometry(rx, 14).rotateX(-Math.PI / 2),
            px + sx * 0.12, 0.021, pz - sz * 0.15)
          part(puddleMat, new T.CircleGeometry(rx * 0.55, 10).rotateX(-Math.PI / 2),
            px - sx * 0.28, 0.022, pz + sz * 0.24)
        } else if (office) {
          for (const side of [-1, 1]) {
            const sheet = new T.PlaneGeometry(0.21, 0.29)
              .rotateX(-Math.PI / 2)
              .rotateY(hashInt(seed + side * 19) * Math.PI)
            part(paperMat, sheet, px + side * 0.34, 0.013 + k * 0.001, pz + side * 0.22)
          }
        }
      }
      if (pool) {
        for (const side of [-1, 1]) {
          part(laneMat, new T.PlaneGeometry(0.12, CELL - 0.55).rotateX(-Math.PI / 2),
            ix * CELL + side * 1.05, 0.021, iz * CELL)
        }
      }
      if (warehouse) {
        for (const side of [-1, 1]) {
          part(hazardMat, new T.PlaneGeometry(0.08, 0.9).rotateX(-Math.PI / 2),
            ix * CELL + side * 2.18, 0.02, iz * CELL + side * 2.18)
        }
      }
    }
  }
  const shiftMeshes: T.Mesh[] = []
  const steamClouds: Array<{
    mesh: T.Mesh; baseX: number; baseY: number; baseZ: number; phase: number; speed: number; drift: number
  }> = []
  const spinners: Array<{ group: T.Group; speed: number; onlyWhen?: string }> = []
  const doorClosedY: number[] = []

  function overheadFan(
    x: number, y: number, z: number,
    radius: number, blades: number, speed: number, onlyWhen?: string,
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
    spinners.push({ group, speed, onlyWhen })
  }

  function steamPuff(x: number, y: number, z: number, size: number, speed: number, drift: number, seed: number) {
    const material = steamMaterial.clone()
    const puff = new T.Mesh(new T.SphereGeometry(size, 10, 8), material)
    puff.position.set(x, y, z)
    puff.scale.set(1.1, 0.72, 1.05)
    scene.add(puff)
    steamClouds.push({ mesh: puff, baseX: x, baseY: y, baseZ: z, phase: seed, speed, drift })
  }
  for (const [x, y, z, w, h, d, finish] of stage.solids) {
    if (finish === 'prop') continue
    if (finish === 'gate') {
      const door = new T.Mesh(new T.BoxGeometry(w, h, d), metal)
      door.position.set(x, y, z)
      for (const offset of [-0.86, 0, 0.86]) {
        const bar = new T.Mesh(new T.BoxGeometry(w + 0.012, 0.085, d + 0.012), edge)
        bar.position.y = offset
        door.add(bar)
      }
      shiftMeshes.push(door)
      doorClosedY.push(y)
      scene.add(door)
    } else {
      box(finish === 'floor' ? floor : wall, x, y, z, w, h, d)
      if (finish === 'wall' && y - h / 2 < 0.01) {
        box(edge, x, pool ? 0.34 : 1.03, z, w + 0.01, pool ? 0.15 : 0.074, d + 0.01)
        box(dark, x, 0.06, z, w + 0.018, 0.12, d + 0.018)
      }
    }
  }

  const lamps: LampPlacement[] = []
  const lights: T.PointLight[] = []
  for (const [ax, az, bx, bz] of stage.wing.links) {
    const side = ax !== bx
    const x = (ax + bx) * CELL / 2 - (side ? WALL / 2 : 0)
    const z = (az + bz) * CELL / 2 - (side ? 0 : WALL / 2)
    const lintel = CEILING - 0.56
    const span = stage.doorWidth
    function jamb(material: T.Material, shift: number, y: number, width: number, height: number, depth: number) {
      if (side) box(material, x, y, z + shift, depth, height, width)
      else box(material, x + shift, y, z, width, height, depth)
    }
    if (pool) {
      // A slotted gutter runs across the bottom of each bay.
      jamb(metal, 0, 0.003, span, 0.006, WALL)
      for (let u = -span / 2 + 0.05; u < span / 2; u += 0.1) jamb(dark, u, 0.008, 0.04, 0.005, 0.12)
      continue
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
    box(metal, x, CEILING - 0.11, z, 1.92, 0.09, pool ? 1.92 : 0.39)
    box(emission, x, CEILING - 0.165, z, 1.82, 0.03, pool ? 1.82 : 0.28)
    lamps.push({ x, z, y: CEILING - 0.2, state: 'lit' })
    if ((ix + iz) % 2 === 0) {
      const light = new T.PointLight(pool ? 0x8fe4ec : warehouse ? 0xbfffea : pipes ? 0xa9f2e2 : 0xffc28d, 6, 9.5, 1.54)
      light.position.set(x, CEILING - 0.32, z)
      lights.push(light)
      scene.add(light)
    }
    if (warehouse) {
      for (const side of [-1, 1]) {
        box(edge, x + side * 0.91, 0.005, z, 0.065, 0.01, CELL - 0.34)
        box(metal, x, 2.87, z + side * 1.75, CELL, 0.24, 0.12)
        box(dark, x, 2.75, z + side * 1.75, CELL, 0.045, 0.21)
      }
      for (let i = -4; i <= 4; i++) box(metal, x + i * 0.2, CEILING - 0.19, z, 0.018, 0.02, 0.3)
    } else if (pipes) {
      // Pipe Dreams: fat overhead mains, wall runs and handwheel valves.
      for (const side of [-1, 1]) {
        const main = new T.CylinderGeometry(0.19, 0.19, CELL, 14).rotateX(Math.PI / 2)
        part(side > 0 ? edge : metal, main, x + side * 0.72, 2.74, z)
        for (const dz of [-1.3, 1.3]) {
          part(dark, new T.CylinderGeometry(0.23, 0.23, 0.1, 14).rotateX(Math.PI / 2), x + side * 0.72, 2.74, z + dz)
          box(metal, x + side * 0.72, 2.96, z + dz, 0.08, 0.3, 0.08)
        }
        const thin = new T.CylinderGeometry(0.075, 0.075, CELL, 10).rotateZ(Math.PI / 2)
        part(metal, thin, x, 2.52, z + side * 0.86)
        const wallPipe = new T.CylinderGeometry(0.06, 0.06, CELL, 10).rotateX(Math.PI / 2)
        part(edge, wallPipe, x + side * (CELL / 2 - WALL - 0.12), 1.92, z)
      }
      for (let i = -3; i <= 3; i++) {
        box(dark, x + i * 0.24, CEILING - 0.2, z, 0.03, 0.045, 1.7)
      }
      for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
        const gx = x + dx * (CELL / 2 - WALL - 0.06)
        const gz = z + dz * (CELL / 2 - WALL - 0.06)
        box(dark, gx, 0.55, gz, dx ? 0.09 : 0.72, 0.3, dz ? 0.09 : 0.72)
        for (let k = -2; k <= 2; k++) {
          if (dx) box(metal, gx + dx * 0.05, 0.55 + k * 0.055, gz, 0.025, 0.03, 0.63)
          else box(metal, gx, 0.55 + k * 0.055, gz + dz * 0.05, 0.63, 0.03, 0.025)
        }
      }
      const wheel = x + 0.86, wz = z + 0.8
      part(edge, new T.TorusGeometry(0.16, 0.028, 8, 18).rotateY(Math.PI / 2), wheel, 1.45, wz)
      part(metal, new T.CylinderGeometry(0.03, 0.03, 0.38, 8).rotateX(Math.PI / 2), wheel, 1.45, wz - 0.15)
      box(dark, wheel, 1.45, wz + 0.24, 0.46, 0.46, 0.18)
      part(edge, new T.CylinderGeometry(0.06, 0.06, 0.45, 8), wheel, 1.45, wz + 0.34)
      // A leaking overhead flange adds a moving plume in alternating bays.
      if (((ix + iz) & 1) === 0) {
        const leakX = x - 1.42, leakZ = z + 1.05
        part(edge, new T.CylinderGeometry(0.22, 0.22, 0.12, 14).rotateX(Math.PI / 2), leakX, 2.74, leakZ)
        part(dark, new T.CylinderGeometry(0.075, 0.075, 0.34, 8), leakX, 2.5, leakZ)
        steamPuff(leakX, 2.12, leakZ, 0.24, 0.27, 0.16, 0.35)
      }
    } else if (steel) {
      for (const side of [-1, 1]) {
        const tube = new T.CylinderGeometry(0.135, 0.135, CELL, 12).rotateX(Math.PI / 2)
        part(side > 0 ? edge : metal, tube, x + side * 1.5, 2.77, z)
        for (const dz of [-1.4, 1.4]) {
          part(dark, new T.CylinderGeometry(0.17, 0.17, 0.095, 12).rotateX(Math.PI / 2), x + side * 1.5, 2.77, z + dz)
          box(metal, x + side * 1.5, 2.94, z + dz, 0.06, 0.21, 0.06)
        }
      }
      for (const shift of [-1.8, 1.8]) {
        box(dark, x + shift, 0.003, z, 0.35, 0.006, CELL)
        for (let k = -12; k <= 12; k++) box(metal, x + shift, 0.009, z + k * 0.21, 0.35, 0.01, 0.13)
      }
      // Overhead cable trays and lower wall conduits add the Electrical Station density.
      for (let lane = -1; lane <= 1; lane++) {
        part(dark, new T.CylinderGeometry(0.027, 0.027, CELL, 8).rotateZ(Math.PI / 2),
          x, CEILING - 0.32, z + lane * 0.085)
        part(edge, new T.CylinderGeometry(0.017, 0.017, CELL, 8).rotateZ(Math.PI / 2),
          x, CEILING - 0.255, z + lane * 0.085)
      }
      for (const [dx, dz] of [[-1, 0], [1, 0]] as const) {
        const cx = x + dx * (CELL / 2 - WALL - 0.1)
        const pipe = new T.CylinderGeometry(0.05, 0.05, CELL, 8).rotateX(Math.PI / 2)
        part(metal, pipe, cx, 2.12, z)
        part(edge, new T.CylinderGeometry(0.032, 0.032, CELL, 8).rotateX(Math.PI / 2), cx + dx * 0.06, 2.0, z)
      }
      // Ceiling extractor fans on alternating bays.
      if ((ix + iz) % 2 === 0) overheadFan(x + 1.05, CEILING - 0.42, z + 1.05, 0.52, 4, 2.8, 'fan')
    } else if (office) {
      // Suspended ceiling grid and cable trays over an open-plan floor.
      for (let g = -2; g <= 2; g++) {
        box(metal, x + g * 1.08, CEILING - 0.18, z, 0.028, 0.03, CELL)
        box(metal, x, CEILING - 0.18, z + g * 1.08, CELL, 0.03, 0.028)
      }
      for (const side of [-1, 1]) {
        const tray = new T.CylinderGeometry(0.032, 0.032, CELL, 8).rotateX(Math.PI / 2)
        part(dark, tray, x + side * 1.2, CEILING - 0.34, z)
        part(edge, new T.CylinderGeometry(0.02, 0.02, CELL, 8).rotateX(Math.PI / 2), x + side * 1.2, CEILING - 0.29, z)
      }
      box(edge, x, 0.06, z - CELL / 2 + WALL + 0.03, CELL, 0.12, 0.04)
    }
    if (warehouse && (ix + iz) % 2 === 1) {
      overheadFan(x - 1.08, CEILING - 0.52, z + 0.62, 0.6, 4, 1.5)
    }
  }
  for (const { type, solid: [x, y, z, w, h, d] } of stage.props) {
    part(shadow, new T.PlaneGeometry(w + 0.24, d + 0.24).rotateX(-Math.PI / 2), x, 0.016, z)
    if (office && typeof document !== 'undefined' && (type === 'desk' || type === 'boxes')) continue
    if (type === 'boxes' && warehouse) {
      palletSpots.push([x, z])
      continue
    }
    if (type === 'pillar') {
      box(wall, x, y, z, w, h, d)
      box(edge, x, 0.34, z, w + 0.012, 0.15, d + 0.012)
      box(wall, x, 2.84, z, w + 0.36, 0.28, d + 0.36)
      box(wall, x, 2.66, z, w + 0.16, 0.09, d + 0.16)
      if (warehouse) {
        box(safety, x, 1.04, z, w + 0.022, 0.11, d + 0.022)
        box(dark, x, 0.18, z, w + 0.028, 0.2, d + 0.028)
        if (typeof document !== 'undefined') {
          const ix = Math.round(x / CELL), iz = Math.round(z / CELL)
          const bay = textLabel((ix + iz + activeWorld().seed) % 2 === 0 ? 'P1' : 'P2', '#ffc76a')
          const labelGeometry = () => new T.PlaneGeometry(Math.min(0.72, w * 0.74), 0.16)
          part(bay, labelGeometry(), x, 1.58, z + d / 2 + 0.014)
          part(bay, labelGeometry().rotateY(Math.PI), x, 1.58, z - d / 2 - 0.014)
        }
      }
    } else if (type === 'boiler') {
      box(dark, x, 0.22, z, w * 0.92, 0.44, d * 0.9)
      part(metal, new T.CylinderGeometry(0.54, 0.54, 1.55, 20), x - 0.22, 1.05, z)
      part(edge, new T.CylinderGeometry(0.57, 0.57, 0.12, 20), x - 0.22, 0.5, z)
      part(edge, new T.CylinderGeometry(0.57, 0.57, 0.12, 20), x - 0.22, 1.62, z)
      part(dark, new T.SphereGeometry(0.54, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), x - 0.22, 1.8, z)
      part(metal, new T.CylinderGeometry(0.14, 0.14, 0.5, 12), x - 0.22, 2.32, z)
      part(edge, new T.TorusGeometry(0.19, 0.035, 8, 20).rotateY(Math.PI / 2), x + 0.5, 1.35, z + 0.4)
      part(metal, new T.CylinderGeometry(0.035, 0.035, 0.42, 8).rotateX(Math.PI / 2), x + 0.5, 1.35, z + 0.25)
      box(dark, x + 0.5, 1.35, z + 0.56, 0.5, 0.58, 0.16)
      for (let i = 0; i < 4; i++) box(safety, x - 0.2, 0.72 + i * 0.23, z + 0.55, 0.62, 0.035, 0.03)
      for (const side of [-1, 1]) {
        const leg = new T.CylinderGeometry(0.07, 0.07, 1.1, 8)
        part(metal, leg, x + 0.5, 1.02, z + side * 0.42)
        part(edge, new T.CylinderGeometry(0.075, 0.075, 0.18, 8), x + 0.5, 1.32, z + side * 0.42)
      }
      for (let i = 0; i < 3; i++) {
        steamPuff(
          x + 0.48 + (i % 2) * 0.14,
          2.5 + i * 0.28,
          z - 0.1 + i * 0.12,
          0.3 + i * 0.11,
          0.35 + i * 0.06,
          0.04 + i * 0.03,
          i * 0.8 + hashInt(Math.floor(x * 91 + z * 17)) * 5,
        )
      }
    } else if (type === 'machine') {
      box(dark, x, 0.2, z, w, 0.4, d)
      part(metal, new T.CylinderGeometry(0.42, 0.42, 1.3, 18).rotateZ(Math.PI / 2), x, 0.86, z)
      part(edge, new T.CylinderGeometry(0.105, 0.105, 1.75, 12), x - 0.32, 1.86, z)
      for (const offset of [-0.53, -0.41, 0.41, 0.53]) {
        part(edge, new T.CylinderGeometry(0.46, 0.46, 0.06, 18).rotateZ(Math.PI / 2), x + offset, 0.86, z)
      }
      for (const offset of [-0.16, 0, 0.16]) box(dark, x + offset, 0.86, z + 0.42, 0.095, 0.24, 0.03)
      for (const side of [-1, 1]) {
        part(metal, new T.CylinderGeometry(0.17, 0.17, 0.065, 20).rotateX(Math.PI / 2), x - 0.32, 1.76, z + 0.13 * side)
        part(enamel, new T.CircleGeometry(0.134, 20).rotateY(side > 0 ? 0 : Math.PI), x - 0.32, 1.76, z + 0.164 * side)
        part(dark, new T.BoxGeometry(0.014, 0.132, 0.008).rotateZ(-0.77), x - 0.3, 1.78, z + 0.17 * side)
        for (let i = 0; i < 8; i++) {
          const theta = i * Math.PI / 4
          box(metal, x + 0.665 * side, 0.86 + 0.31 * Math.cos(theta), z + 0.31 * Math.sin(theta), 0.05, 0.058, 0.058)
        }
      }
      if (steel) {
        for (const dz of [-0.28, 0, 0.28]) {
          part(edge, new T.TorusGeometry(0.15, 0.026, 8, 18).rotateY(Math.PI / 2), x + 0.76, 1.34, z + dz)
        }
        for (let i = -2; i <= 2; i++) box(metal, x - 0.5 + i * 0.12, 1.55, z - 0.28, 0.045, 0.36, 0.34)
        part(dark, new T.CylinderGeometry(0.04, 0.04, CEILING - 1.6, 8), x + 0.5, 2.45, z)
      }
    } else if (type === 'rack') {
      for (const dx of [-0.61, 0.61]) for (const dz of [-0.34, 0.34]) box(metal, x + dx, y, z + dz, 0.095, h, 0.095)
      for (const shelf of [0.12, 0.84, 1.56, 2.26]) {
        box(edge, x, shelf, z, w, 0.068, d)
        if (shelf < 2) for (const dx of [-0.29, 0.29]) {
          const height = 0.32 + hashInt(Math.floor(100 * (x + dx + shelf))) * 0.23
          const mid = shelf + 0.034 + height / 2
          box(wood, x + dx, mid, z, 0.52, height, 0.57)
          box(enamel, x + dx, mid, z, 0.06, height + 0.004, 0.575)
          box(enamel, x + dx + 0.14, mid + 0.05, z, 0.138, 0.076, 0.58)
        }
      }
    } else if (type === 'desk') {
      box(wood, x, 0.72, z, w, 0.08, d)
      box(edge, x, 0.765, z, w + 0.02, 0.022, d + 0.02)
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        box(metal, x + sx * (w / 2 - 0.12), 0.36, z + sz * (d / 2 - 0.12), 0.07, 0.7, 0.07)
      }
      box(metal, x, 0.48, z - d / 2 + 0.12, w - 0.3, 0.32, 0.04)
      // Dusty monitor, stand, keyboard and a sheet of paper.
      box(dark, x - 0.22, 1.05, z + 0.04, 0.52, 0.34, 0.06)
      box(metal, x - 0.22, 0.84, z + 0.04, 0.1, 0.14, 0.1)
      box(dark, x - 0.22, 0.775, z + 0.04, 0.26, 0.03, 0.18)
      box(metal, x - 0.22, 0.775, z - 0.26, 0.42, 0.02, 0.15)
      box(enamel, x + 0.44, 0.775, z + 0.1, 0.28, 0.012, 0.2)
    } else {
      for (let i = -2; i <= 2; i++) box(wood, x + i * 0.27, 0.085, z, 0.21, 0.17, d)
      for (const dx of [-0.32, 0.32]) {
        box(wood, x + dx, 0.74, z, 0.61, 1.14, 0.82)
        box(metal, x + dx, 0.74, z, 0.05, 1.15, 0.83)
      }
    }
  }
  if (warehouse) {
    const signCells = stage.wing.cells
      .filter(([x, z]) => (x + z) % 2 === 0 && !(x === 0 && z === 0) && !(x === 2 && z === 2))
    const wallSigns: CopyKey[] = ['stageSignExit', 'stageSignParking']
    if (typeof document !== 'undefined') {
      signCells.slice(0, wallSigns.length).forEach(([ix, iz], index) => {
        const side = takeClosedSide(ix, iz, index)
        if (!side) return
        const face = wallPoint(ix, iz, side[0], side[1])
        const material = signLabel(wallSigns[index], '#ffc76a')
        part(material, new T.PlaneGeometry(1.5, 0.34).rotateY(face.yaw), face.x, 2.34, face.z)
      })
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

    const lockerSide = takeClosedSide(2, 0, 2)
    if (lockerSide) {
      const w = wallFeature(2, 0, lockerSide)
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
    const marks: Array<{ cells: Array<readonly [number, number]>; texts: readonly string[]; accent: string }> = [
      {
        cells: [[0, 0], [2, 0], [0, 2]],
        texts: ['FREIGHT ONLY', 'BAY 02', 'NO SMOKING'],
        accent: '#ffc76a',
      },
      {
        cells: [[0, 0], [2, 0], [0, 2]],
        texts: ['STEAM LINE', 'HIGH PRESSURE', 'VALVE 02'],
        accent: '#8debdc',
      },
      {
        cells: [[0, 0], [2, 1], [2, 2]],
        texts: ['DEEP WATER', 'NO DIVING', 'DEPTH 2.4 M'],
        accent: '#7fe9f2',
      },
      {
        cells: [[0, 0], [2, 0], [0, 2]],
        texts: ['DANGER 480V', 'TURBINE 01', 'HIGH VOLTAGE'],
        accent: '#ff9a66',
      },
      {
        cells: [[0, 0], [2, 0], [0, 2]],
        texts: ['LEVEL 4', 'OPEN OFFICE', 'ARCHIVE'],
        accent: '#d9d1a0',
      },
    ]
    const mark = warehouse ? marks[0] : pipes ? marks[1] : pool ? marks[2] : steel ? marks[3] : office ? marks[4] : marks[0]
    const valid = mark.cells.filter(([ix, iz]) => stage!.wing.cells.some(([x, z]) => x === ix && z === iz))
    if (typeof document !== 'undefined') {
      valid.slice(0, mark.texts.length).forEach(([ix, iz], index) => {
        const side = reserveClosedSide(ix, iz, index)
        if (!side) return
        const face = wallPoint(ix, iz, side[0], side[1])
        const material = textLabel(mark.texts[index], mark.accent)
        part(material, new T.PlaneGeometry(1.24, 0.28).rotateY(face.yaw), face.x, 2.5, face.z)
      })
    }
    const wallPropKind = warehouse ? 'breaker_box'
      : pipes ? 'pressure_gauge'
        : pool ? 'lifebuoy'
          : steel ? 'breaker_box'
            : office ? 'fire_extinguisher' : undefined
    const wallPropY = warehouse || steel ? 1.66 : 1.64
    const extra = reserveClosedSide(0, 0, 1)
    if (extra) {
      const face = wallPoint(0, 0, extra[0], extra[1], 0.004)
      if (office) noticeBoard(face, 0, 1.68)
      if (wallPropKind && !office) {
        stagedModelSpots.push({ kind: wallPropKind, x: face.x, y: wallPropY, z: face.z, ry: face.yaw })
      }
    }
    if (wallPropKind) {
      for (const [ix, iz] of stage!.wing.cells) {
        if (ix === 0 && iz === 0) continue
        const seed = Math.floor(ix * 131 + iz * 17 + activeWorld().seed * 3)
        if (hashInt(seed + 71) > 0.4) continue
        const side = reserveClosedSide(ix, iz, 0)
        if (!side) continue
        const face = wallPoint(ix, iz, side[0], side[1], 0.004)
        stagedModelSpots.push({ kind: wallPropKind, x: face.x, y: wallPropY, z: face.z, ry: face.yaw })
      }
    }
  }
  addStageDetails()
  const water = pool ? shallowWater() : undefined
  if (water) {
    scene.add(water)
  } else {
    box(metal, stage.exit.x, 1.25, stage.exit.z + 0.79, 2.24, 2.5, 0.13)
    for (const side of [-1, 1]) box(dark, stage.exit.x + side * 0.53, 1.2, stage.exit.z + 0.71, 1.03, 2.4, 0.05)
  }
  for (const dx of [-1, 1]) box(exitGlow, stage.exit.x + dx, 1.18, stage.exit.z + 0.65, 0.045, 2.36, 0.04)
  box(exitGlow, stage.exit.x, 2.36, stage.exit.z + 0.65, 2.05, 0.045, 0.04)
  if (warehouse) {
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
  const indicators = stage.actions.map(item => {
    const { x, z } = item
    box(metal, x, 0.8, z + 0.14, 0.8, 1.6, 0.4)
    box(edge, x, 0.95, z - 0.072, 0.68, 0.72, 0.022)
    box(dark, x, 0.95, z - 0.1, 0.55, 0.62, 0.04)
    box(safety, x, 1.31, z - 0.082, 0.69, 0.035, 0.042)
    for (const side of [-1, 1]) box(safety, x + 0.36 * side, 0.79, z - 0.083, 0.024, 1.03, 0.042)
    if (typeof document !== 'undefined') {
      const label = signLabel(stageLabels[item.id], pool ? '#59f0ff' : '#ffc76a')
      part(label, new T.PlaneGeometry(0.76, 0.17).rotateY(Math.PI), x, 1.46, z - 0.067)
      const ix = Math.round(x / CELL), iz = Math.round(z / CELL)
      for (const [ax, az, bx, bz] of stage.wing.links) {
        if (ix !== bx || iz !== bz) continue
        const side = ax !== bx
        const sx = (ax + bx) * CELL / 2 - (side ? WALL + 0.01 : 0)
        const sz = (az + bz) * CELL / 2 - (side ? 0 : WALL + 0.01)
        part(label, new T.PlaneGeometry(1.48, 0.335).rotateY(side ? -Math.PI / 2 : Math.PI), sx, 2.77, sz)
      }
    }
    if (pool) {
      part(edge, new T.TorusGeometry(0.21, 0.032, 8, 24), x, 0.92, z - 0.17)
      box(edge, x, 0.92, z - 0.17, 0.42, 0.035, 0.045)
      box(edge, x, 0.92, z - 0.17, 0.035, 0.42, 0.045)
    } else {
      box(metal, x, 0.98, z - 0.17, 0.08, 0.41, 0.09)
      box(wood, x, 1.06, z - 0.23, 0.32, 0.095, 0.1)
    }
    box(dark, x, 1.68, z, 0.28, 0.16, 0.23)
    const indicator = new T.Mesh(new T.SphereGeometry(0.123, 12, 8), new T.MeshBasicMaterial())
    indicator.position.set(x, 1.8, z)
    scene.add(indicator)
    return { item, indicator }
  })
  for (const [material, geometries] of batches) {
    const mesh = new T.Mesh(mergeGeometries(geometries, false), material)
    mesh.receiveShadow = true
    scene.add(mesh)
    geometries.forEach(geo => geo.dispose())
  }
  let shiftCabinet: {
    group: T.Group
    base: T.Vector3
    tangent: T.Vector3
    offsets: readonly [number, number]
    index: 0 | 1
    lastShift: number
  } | undefined
  if (steel) {
    const preferred = [[1, 1], [1, 0], [2, 1], [0, 1], [2, 0], [0, 2]] as const
    let spot: { ix: number; iz: number; side: readonly [number, number] } | undefined
    for (const [ix, iz] of preferred) {
      if (!stage.wing.cells.some(([x, z]) => x === ix && z === iz)) continue
      const side = closedSides(stage.wing.links, ix, iz)[0]
      if (side) { spot = { ix, iz, side }; break }
    }
    if (spot) {
      const [dx, dz] = spot.side
      const face = wallPoint(spot.ix, spot.iz, dx, dz, 0)
      const nx = -dx, nz = -dz
      const depth = 0.22
      const base = new T.Vector3(face.x + nx * (depth / 2 + 0.01), 1.45, face.z + nz * (depth / 2 + 0.01))
      const group = new T.Group()
      group.rotation.y = face.yaw
      const add = (mat: T.Material, x: number, y: number, z: number, w: number, h: number, d: number) => {
        const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
        mesh.position.set(x, y, z)
        group.add(mesh)
        return mesh
      }
      add(metal, 0, 0, 0, 1.25, 1.55, depth)
      add(dark, 0, 0, depth / 2 + 0.008, 1.02, 1.3, 0.03)
      add(safety, 0, 0.62, depth / 2 + 0.012, 1.1, 0.08, 0.03)
      add(safety, 0, -0.62, depth / 2 + 0.012, 1.1, 0.08, 0.03)
      for (let i = 0; i < 3; i++) {
        const coil = new T.Mesh(new T.TorusGeometry(0.145, 0.026, 8, 18), edge)
        coil.position.set(-0.27, 0.26 - i * 0.26, depth / 2 + 0.028)
        group.add(coil)
      }
      add(metal, 0.3, 0.28, depth / 2 + 0.026, 0.3, 0.09, 0.04)
      add(dark, 0.3, -0.05, depth / 2 + 0.024, 0.3, 0.34, 0.03)
      add(safety, 0.3, 0.34, depth / 2 + 0.03, 0.08, 0.08, 0.04)
      const tangent = new T.Vector3(1, 0, 0).applyEuler(group.rotation)
      const offsets: readonly [number, number] = [-1.05, 0.95]
      group.position.copy(base).addScaledVector(tangent, offsets[0])
      scene.add(group)
      shiftCabinet = { group, base, tangent: tangent.clone(), offsets, index: 0, lastShift: -2 }
    }
  }
  const shiftGeometry = (
    eye: { x: number; y: number; z: number },
    look: { x: number; y: number; z: number },
    time: number,
  ) => {
    if (!shiftCabinet || time - shiftCabinet.lastShift < 8) return undefined
    const world = new T.Vector3()
    shiftCabinet.group.getWorldPosition(world)
    const dx = world.x - eye.x, dy = world.y - eye.y, dz = world.z - eye.z
    const distance = Math.hypot(dx, dy, dz)
    if (distance > 7.5 || distance < 2.2) return undefined
    const facing = (dx * look.x + dy * look.y + dz * look.z) / distance
    if (facing > 0.15) return undefined
    shiftCabinet.index = shiftCabinet.index === 0 ? 1 : 0
    shiftCabinet.group.position.copy(shiftCabinet.base)
      .addScaledVector(shiftCabinet.tangent, shiftCabinet.offsets[shiftCabinet.index])
    shiftCabinet.lastShift = time
    return { x: shiftCabinet.group.position.x, y: shiftCabinet.group.position.y, z: shiftCabinet.group.position.z }
  }
  const visitor = buildStageVisitor(scene, stage.id)
  const entity = buildEntity(scene, stage.wing, metrics)
  const modelJobs: Promise<unknown>[] = [loadStagedModels(scene, stagedModelSpots)]
  if (warehouse) modelJobs.push(loadWarehouseProps(scene, palletSpots))
  else if (office) modelJobs.push(loadOfficeProps(scene, stage.props))
  const modelReady = Promise.all(modelJobs).then(() => undefined)

  // Ambient stage creature: shared runtime, routed through stage gates and doors.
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
  let intensity = 1
  let flickerAt = -Infinity
  let lastTime = 0
  let doorsReady = false
  const doorOpen = stage.gates.map(() => 0)
  const pulse = (time: number, urgent = false) => {
    visitor?.update(time)
    const target = (warehouse || office) && !stage.isOn('light') ? 0.2 : 1
    const delta = Math.min(0.1, Math.max(time - lastTime, 0))
    lastTime = time
    intensity += (target - intensity) * (1 - Math.exp(-delta * (reducedFlashes() ? 2 : 7)))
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
    const poolBreath = pool
      ? 0.82 + 0.12 * Math.sin(time * 2.1) + 0.06 * Math.sin(time * 11.7)
      : 1
    const alarm = steel && urgent
      ? reducedFlashes() ? 0.9 : 0.78 + 0.22 * Math.sin(time * 5.6)
      : 1
    for (const light of lights) {
      if (steel) light.color.setHex(urgent ? 0xff6a3d : 0xffc28d)
      light.intensity = intensity * (1 - flicker) * (steel ? 10 : warehouse ? 9 : pipes ? 6.2 : office ? 6.8 : 4.5) * poolBreath * alarm
    }
    if (steel) {
      ambient.intensity = urgent ? 0.55 + 0.17 * alarm : 0.72
      emission.color.setHex(urgent ? 0xff7a4a : 0xffc073)
    }
    if (warehouse) {
      ambient.intensity = (0.34 + 0.51 * intensity) * (1 - flicker * 0.55)
      emission.color.set(0x87ffcc).multiplyScalar(Math.max(0.32, intensity) * (1 - flicker * 0.5))
      edge.emissive.setHex(0x8c3d0d)
      edge.emissiveIntensity = (1 - intensity) * 0.55
      const ready = stage.isOn('gate') && stage.isOn('lift')
      exitGlow.color.set(ready ? 0x2dffb1 : stage.isOn('lift') ? 0xffb347 : 0xff6642)
      liftBeacon.color.copy(exitGlow.color)
    }
    if (office) {
      ambient.intensity = (0.34 + 0.42 * intensity) * (1 - flicker * 0.4)
      emission.color.setHex(stage.isOn('light') ? 0xdff2e0 : 0x56645b)
      const ready = stage.isOn('light') && stage.isOn('fan') && stage.isOn('lift')
      exitGlow.color.set(ready ? 0x2dffb1 : stage.isOn('lift') ? 0xffb347 : 0xff6642)
    }
    if (pipes) {
      ambient.intensity = 0.62 + 0.06 * Math.sin(time * 1.7)
      emission.color.setHex(stage.isOn('exhaust') ? 0xa8f0df : 0x7dc4b6)
      exitGlow.color.set(stage.isOn('valve') && stage.isOn('exhaust') ? 0x9fffe8 : 0xffb066)
      const drift = reducedFlashes() ? 0 : time
      const vented = stage.isOn('exhaust')
      for (const cloud of steamClouds) {
        const rise = ((drift * cloud.speed + cloud.phase) % 1 + 1) % 1
        cloud.mesh.position.y = Math.min(CEILING - 0.18, cloud.baseY + rise * 1.1)
        cloud.mesh.position.x = cloud.baseX + Math.sin(time * 0.72 + cloud.phase * 4.1) * cloud.drift
        cloud.mesh.position.z = cloud.baseZ + Math.cos(time * 0.53 + cloud.phase * 3.3) * cloud.drift * 0.7
        cloud.mesh.scale.setScalar(0.7 + rise * 1.15)
        const opacity = 0.1 + (1 - rise) * 0.12
        ;(cloud.mesh.material as T.MeshBasicMaterial).opacity = vented ? opacity * 0.55 : opacity
      }
    }
    const motionScale = reducedFlashes() ? 0.35 : 1
    for (const spinner of spinners) {
      const active = !spinner.onlyWhen || stage.isOn(spinner.onlyWhen)
      spinner.group.rotation.y = time * spinner.speed * (active ? 1 : 0.12) * motionScale
    }
    if (water) {
      water.material.uniforms.seconds.value = reducedFlashes() ? 0 : time
      water.visible = !stage.isOn('drain')
    }
    for (const { item, indicator } of indicators) {
      indicator.material.color.set(stage.isOn(item.id) ? 0x2dffb1 : 0xff6642)
    }
    for (const [index, door] of shiftMeshes.entries()) {
      const open = stage.isClosed(index) ? 0 : 1
      if (!doorsReady) doorOpen[index] = open
      else doorOpen[index] += (open - doorOpen[index]) * (1 - Math.exp(-delta * 10))
      const height = stage.gates[index]?.[4] ?? 0
      door.position.y = (doorClosedY[index] ?? door.position.y) + doorOpen[index] * (height + 0.05)
      door.visible = doorOpen[index] < 0.985
    }
    doorsReady = true
  }
  pulse(0)
  metrics?.setLoaded({ chunks: 0, furniture: stage.props.length, furnitureFull: stage.props.length,
    furnitureLod: 0, lamps: lamps.length, solids: sim.colliderCounts.retained, standees: 0 })
  const idle = () => {}
  return {
    rooms: stage.wing.cells.length, shiftMeshes, pulse, shiftGeometry,
    triggerFlicker: (time: number) => { flickerAt = time },
    entity, stream: idle, standees: () => [],
    updatePresences: updateStagePresence, resetPresences: resetStagePresence,
    shadows: idle, setShadowSize: idle, setBlackoutDim: idle, modelsReady: entity.dressedReady,
    assetsReady: Promise.all([entity.dressedReady, modelReady]).then(() => undefined),
    setBlackout: idle, dimmedOut: () => false, alterCell: () => false, resetAlterations: idle,
    lampEnvironment: (x: number, z: number, sight: Parameters<typeof sampleLamps>[3]) =>
      sampleLamps(intensity > 0.35 ? lamps : [], x, z, sight),
    setCrtPower: () => false, resetCrtPower: () => false,
  }
}
