import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { getLang, t, type CopyKey, type Lang } from '../../app/content/i18n'
import { level0Asset } from '../../app/assets/assets'
import type { LoreEntryId, RunLogEvent } from '../../shared/run-report'
import { CELL, DOOR, NOCLIP_WIDTH, WALL } from '../world/plan'
import { createLocationPlan, type LocationPlan } from '../world/locations'
import { activeWorld } from '../world/world'
import { tuneTexture } from '../../engine/render/materials'
import { placeProp, swapProp } from './prop-models'
import { applyRoomDarkness } from './room-dark'

export type LoreKind = 'note' | 'tape' | 'almond' | 'recorder'
export type LoreOutcome = 'recording' | 'anomaly' | 'calm'

export type LoreSpot = {
  id: LoreEntryId
  kind: LoreKind
  label: CopyKey
  title: CopyKey
  body: CopyKey
  event: RunLogEvent
  outcome?: LoreOutcome
  place: 'start' | 'north' | 'service' | 'wing'
  /** Interaction point in world space. */
  x: number
  y: number
  z: number
  /** Distance from the start of the level room to this record. */
  radius: number
}

export const LORE_PREFIX = 'lore-'
export const REALITY_EXIT_ID = 'reality-exit'
export const TRUTH_LORE_IDS: readonly LoreEntryId[] = ['async-log', 'meg-notice', 'vhs-tape']

const HALF = CELL / 2
// Room-side faces of the authored core and wing walls.
const SOUTH_WALL_Z = -HALF + WALL
const MEG_X = -(HALF + NOCLIP_WIDTH / 2) / 2
const WING_NORTH_WALL_Z = HALF - WALL
const DIARY_LOCAL = { x: 1.5, z: -1.5 } as const
const ASYNC_LOCAL = { x: -1.74, z: WING_NORTH_WALL_Z } as const
const ASYNC_LOG_LOCAL = { x: -1.74, z: WING_NORTH_WALL_Z - 0.16 } as const
const TRIPOD_LOCAL = { x: -1.48, z: 1.46 } as const
// Return wall next to the doorway toward the north wing room.
const EXIT_LOCAL = { x: (CELL + DOOR) / 4, z: -CELL / 2 + 0.005 } as const

/** World records placed by hand in the core rooms and the far wing. */
function loreFor(plan: LocationPlan): readonly LoreSpot[] {
  const armchair = plan.site('armchair')
  const chute = plan.site('chute')
  const dinner = plan.site('dinner')
  return [
  {
    id: 'meg-notice',
    kind: 'note',
    label: 'readMegNotice',
    title: 'loreMegTitle',
    body: 'loreMegBody',
    event: 'loreMeg',
    place: 'start',
    x: MEG_X,
    y: 1.45,
    z: SOUTH_WALL_Z + 0.36,
    radius: 2.2,
  },
  {
    id: 'almond-water',
    kind: 'almond',
    label: 'takeAlmond',
    title: 'loreAlmondTitle',
    body: 'loreAlmondBody',
    event: 'loreAlmond',
    place: 'start',
    x: CELL * 1.27,
    y: 0.68,
    z: CELL * 0.34,
    radius: 2.2,
  },
  {
    id: 'diary',
    kind: 'note',
    label: 'readDiary',
    title: 'loreDiaryTitle',
    body: 'loreDiaryBody',
    event: 'loreDiary',
    place: 'service',
    x: armchair.x + DIARY_LOCAL.x,
    y: 0.78,
    z: armchair.z + DIARY_LOCAL.z,
    radius: 2.3,
  },
  {
    id: 'vhs-tape',
    kind: 'tape',
    label: 'takeTape',
    title: 'loreTapeTitle',
    body: 'loreTapeBody',
    event: 'loreTape',
    place: 'service',
    x: CELL * 2.35,
    y: 0.62,
    z: CELL * 0.35,
    radius: 2.2,
  },
  {
    id: 'async-log',
    kind: 'note',
    label: 'readAsyncLog',
    title: 'loreAsyncTitle',
    body: 'loreAsyncBody',
    event: 'loreAsync',
    place: 'wing',
    x: chute.x + ASYNC_LOG_LOCAL.x,
    y: 1.18,
    z: chute.z + ASYNC_LOG_LOCAL.z,
    radius: 2.4,
  },
  {
    id: 'voice-log',
    kind: 'recorder',
    outcome: 'recording',
    label: 'playRecorder',
    title: 'loreVoiceLogTitle',
    body: 'loreVoiceLogBody',
    event: 'loreVoiceLog',
    place: 'service',
    x: armchair.x - 1.5,
    y: 0.28,
    z: armchair.z - 1.5,
    radius: 2.0,
  },
  {
    id: 'async-memo',
    kind: 'note',
    outcome: 'anomaly',
    label: 'readAsyncMemo',
    title: 'loreAsyncMemoTitle',
    body: 'loreAsyncMemoBody',
    event: 'loreAsyncMemo',
    place: 'wing',
    x: dinner.x + 1.1 + 0.26,
    y: 0.88,
    z: dinner.z + 1.1 - 0.15,
    radius: 2.2,
  },
  {
    id: 'meg-directive',
    kind: 'note',
    outcome: 'calm',
    label: 'readMegDirective',
    title: 'loreMegDirectiveTitle',
    body: 'loreMegDirectiveBody',
    event: 'loreMegDirective',
    place: 'north',
    x: -CELL * 0.28 + 0.14,
    y: 0.43,
    z: CELL * 2.15 + 0.02,
    radius: 2.1,
  },
  ]
}

export const LEVEL0_LORE: readonly LoreSpot[] = loreFor(createLocationPlan(42))
export function currentLevel0Lore() {
  return loreFor(activeWorld().locations)
}

export function realityExitFor(plan: LocationPlan) {
  const dinner = plan.site('dinner')
  return {
    x: dinner.x + EXIT_LOCAL.x,
    y: 1.2,
    z: dinner.z + EXIT_LOCAL.z + 0.72,
    radius: 2.4,
  }
}

export const REALITY_EXIT = realityExitFor(createLocationPlan(42))
export function currentRealityExit() {
  return realityExitFor(activeWorld().locations)
}

export function loreInteractId(id: LoreEntryId) {
  return LORE_PREFIX + id
}

export function loreByInteractId(id: string) {
  if (!id.startsWith(LORE_PREFIX)) return undefined
  return currentLevel0Lore().find(item => item.id === id.slice(LORE_PREFIX.length))
}

export function loreById(id: LoreEntryId) {
  return currentLevel0Lore().find(item => item.id === id)
}

export function realExitProgress(collected: readonly LoreEntryId[]) {
  return TRUTH_LORE_IDS.filter(id => collected.includes(id)).length
}

export function canUseRealityExit(collected: readonly LoreEntryId[]) {
  return realExitProgress(collected) === TRUTH_LORE_IDS.length
}

function canvasTexture(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  srgb = true,
  reactive = false,
) {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  const draw = () => {
    ctx.clearRect(0, 0, width, height)
    paint(ctx, width, height)
  }
  draw()
  const texture = new T.CanvasTexture(canvas)
  tuneTexture(texture, { srgb, anisotropy: 8 })
  if (reactive) {
    const redraw = () => {
      draw()
      texture.needsUpdate = true
    }
    document.addEventListener('backrooms:lang', redraw)
    texture.addEventListener('dispose', () => document.removeEventListener('backrooms:lang', redraw))
  }
  return texture
}

// Pixel rectangles in scripts/build-lore-print.py. Keep a small inset for mip filtering.
const printTiles = {
  meg: [0, 0, 512, 672],
  log: [512, 0, 512, 672],
  diary: [1024, 0, 512, 672],
  megSign: [0, 672, 768, 224],
  asyncSign: [768, 672, 768, 224],
} as const
type PrintTile = keyof typeof printTiles

function printedGeometry(tile: PrintTile, w: number, h: number) {
  const [left, top, width, height] = printTiles[tile]
  const sign = tile === 'megSign' || tile === 'asyncSign'
  const geo = sign ? new T.PlaneGeometry(w, h) : new T.PlaneGeometry(w, h, 8, 12)
  const { position, uv } = geo.attributes
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i)
    const v = uv.getY(i)
    uv.setXY(i, (left + 3 + u * (width - 6)) / 1536, 1 - (top + 3 + (1 - v) * (height - 6)) / 896)
    if (sign) continue
    const corner = Math.max(0, u - v - 0.78)
    const crease = Math.abs(v - 0.5) * 0.004
    const curl = corner * 0.065 + crease
    if (tile === 'log') {
      // The rear of the sheet rests against the wall, the front hangs over the shelf.
      const y = position.getY(i)
      const rear = Math.max(0, y - 0.05)
      const front = Math.max(0, -y - 0.15)
      position.setY(i, y - 0.83 * rear + 0.25 * front)
      position.setZ(i, curl + 0.98 * rear - 0.66 * front)
    } else {
      position.setZ(i, curl + (tile === 'diary' ? 0.004 * (1 - u) ** 3 : 0))
    }
  }
  geo.computeVertexNormals()
  return geo
}

function fallbackPrint() {
  const titles = [t('loreMegTitle'), t('loreAsyncTitle'), t('loreDiaryTitle'), 'M.E.G.', 'ASYNC']
  return canvasTexture(768, 448, ctx => {
    Object.values(printTiles).forEach(([x, y, w, h], i) => {
      ctx.fillStyle = i === 4 ? '#26323a' : '#e3dcc7'
      ctx.fillRect(x / 2, y / 2, w / 2, h / 2)
      ctx.fillStyle = i === 4 ? '#d7ecf5' : '#242019'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = i < 3 ? 'bold 24px monospace' : 'bold 64px sans-serif'
      ctx.fillText(titles[i], (x + w / 2) / 2, y / 2 + 56, w / 2 - 24)
    })
  })
}

function lorePrint() {
  const paper = new T.MeshStandardMaterial({
    roughness: 0.94, emissive: '#ffffff', emissiveIntensity: 0.12, side: T.DoubleSide, dithering: true,
  })
  const plate = new T.MeshStandardMaterial({
    roughness: 0.72, metalness: 0.05, side: T.DoubleSide, dithering: true,
  })
  const cache = new Map<Lang, Promise<T.Texture | undefined>>()
  let requested: Lang
  async function load(lang: Lang) {
    requested = lang
    if (typeof document === 'undefined') return
    let pending = cache.get(lang)
    if (!pending) {
      const url = level0Asset(`/artwork/level0/decals/lore-${lang}.webp`)
      pending = new T.TextureLoader().loadAsync(url)
        .then(texture => tuneTexture(texture, { srgb: true }))
        .catch(() => undefined)
      cache.set(lang, pending)
    }
    const atlas = await pending
    if (requested !== lang || getLang() !== lang) return
    const map = atlas ?? fallbackPrint()
    if (!map || map === paper.map) return
    if (!atlas) cache.set(lang, Promise.resolve(map))
    paper.map = paper.emissiveMap = plate.map = map
    paper.needsUpdate = plate.needsUpdate = true
  }
  return {
    ready: load(getLang()),
    update() {
      if (requested !== getLang()) void load(getLang())
    },
    sheet(tile: PrintTile, w: number, h: number, x: number, y: number, z: number, ry = 0, rx = 0) {
      const material = tile === 'megSign' || tile === 'asyncSign' ? plate : paper
      const mesh = new T.Mesh(printedGeometry(tile, w, h), material)
      mesh.name = 'lore-print-' + tile
      mesh.position.set(x, y, z)
      mesh.rotation.set(rx, ry, 0, 'YXZ')
      return mesh
    },
  }
}

function paperMaterial(header: string, tint = '#e3dcc7') {
  const map = canvasTexture(384, 512, (ctx, w, h) => {
    ctx.fillStyle = tint
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#242019'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 54px Georgia, serif'
    ctx.fillText(header, w / 2, 78)
    ctx.fillStyle = 'rgba(36, 32, 25, 0.72)'
    for (let y = 150; y < h - 52; y += 30) {
      ctx.fillRect(38, y, w - 76 - ((y * 7) % 70), 7)
    }
    ctx.strokeStyle = 'rgba(90, 72, 48, 0.45)'
    ctx.lineWidth = 5
    ctx.strokeRect(8, 8, w - 16, h - 16)
  })
  return new T.MeshStandardMaterial({
    ...(map ? { map } : {}),
    color: map ? '#ffffff' : tint,
    roughness: 0.94,
    metalness: 0,
    emissive: map ? '#ffffff' : '#bdb49b',
    emissiveMap: map,
    emissiveIntensity: 0.12,
    dithering: true,
    side: T.DoubleSide,
  })
}

function signMaterial(key: CopyKey, background: string, ink: string, glow = false) {
  const map = canvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = ink
    ctx.lineWidth = 12
    ctx.strokeRect(10, 10, w - 20, h - 20)
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 84px "Arial Narrow", Arial, sans-serif'
    ctx.fillText(t(key), w / 2, h / 2 + 4, w - 80)
  }, true, true)
  return new T.MeshStandardMaterial({
    ...(map ? { map } : {}),
    color: map ? '#ffffff' : background,
    roughness: 0.72,
    metalness: 0.05,
    emissive: glow ? '#54ff9a' : '#000000',
    emissiveMap: glow ? map : null,
    emissiveIntensity: glow ? 1.25 : 0,
    dithering: true,
  })
}

function shadow<T extends T.Object3D>(group: T) {
  group.traverse(obj => {
    if (!(obj instanceof T.Mesh)) return
    obj.castShadow = true
    obj.receiveShadow = true
  })
  return group
}

function box(
  parent: T.Object3D,
  w: number,
  h: number,
  d: number,
  material: T.Material,
  x: number,
  y: number,
  z: number,
) {
  const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

/** Visual props and interactable anchors for notes, almond water and the reality door. */
export function buildLevel0Lore(scene: T.Scene) {
  const plan = activeWorld().locations
  const armchair = plan.site('armchair')
  const chute = plan.site('chute')
  const dinner = plan.site('dinner')
  const modelLoads: Promise<unknown>[] = []
  const wood = new T.MeshStandardMaterial({ color: '#5f4a32', roughness: 0.86, metalness: 0.02 })
  const woodDark = new T.MeshStandardMaterial({ color: '#3b2d20', roughness: 0.9, metalness: 0.02 })
  const steel = new T.MeshStandardMaterial({ color: '#76786f', roughness: 0.46, metalness: 0.55 })
  const dark = new T.MeshStandardMaterial({ color: '#1a1915', roughness: 0.78, metalness: 0.15 })
  const print = lorePrint()
  modelLoads.push(print.ready)
  const exitSign = signMaterial('signExit', '#0c2b18', '#8dffc0', true)
  const exitFrame = new T.MeshStandardMaterial({ color: '#252a2c', roughness: 0.55, metalness: 0.35 })
  const doorWhite = new T.MeshStandardMaterial({
    color: '#d9d8cf',
    emissive: '#c8e8db',
    emissiveIntensity: 0.12,
    roughness: 0.62,
    metalness: 0.08,
  })
  const almondGlass = new T.MeshStandardMaterial({
    color: '#c7dce2',
    roughness: 0.32,
    metalness: 0.05,
    transparent: true,
    opacity: 0.78,
  })
  // GLB replacements arrive after the initial scene material pass.
  const shadeProp = (model?: T.Object3D) => model?.traverse(part => {
    if (part instanceof T.Mesh && part.material instanceof T.MeshStandardMaterial) {
      applyRoomDarkness(part.material)
    }
  })

  // The packed carton is 30 cm on each side, with its origin on the floor.
  function crate(parent: T.Group, w: number, h: number, d: number, fallback?: T.Mesh[]) {
    const parts = fallback ?? [box(parent, w, h, d, wood, 0, h / 2, 0)]
    modelLoads.push(swapProp(parent, '/artwork/level0/props/boxes.glb', {
      sx: w / 0.3, sy: h / 0.3, sz: d / 0.3,
    }, parts).then(shadeProp))
  }

  // M.E.G. notice and board on the start-room south wall, left of the tape door.
  const meg = new T.Group()
  meg.position.set(MEG_X, 0, SOUTH_WALL_Z)
  meg.add(print.sheet('meg', 0.34, 0.45, 0, 1.45, 0.012))
  meg.add(print.sheet('megSign', 0.72, 0.23, 0, 2.02, 0.014))
  scene.add(shadow(meg))

  // Diary on a small crate in the armchair room.
  const diary = new T.Group()
  diary.position.set(armchair.x + DIARY_LOCAL.x, 0, armchair.z + DIARY_LOCAL.z)
  crate(diary, 0.54, 0.5875, 0.49, [
    box(diary, 0.5, 0.55, 0.45, wood, 0, 0.275, 0),
    box(diary, 0.54, 0.045, 0.49, woodDark, 0, 0.565, 0),
  ])
  const diaryBook = box(diary, 0.27, 0.035, 0.35, dark, 0, 0.605, 0)
  diaryBook.rotation.y = 0.18
  const diaryPage = print.sheet('diary', 0.21, 0.28, 0.012, 0.625, 0, Math.PI + 0.18, -Math.PI / 2)
  diary.add(diaryPage)
  scene.add(shadow(diary))

  // Voice recorder in the armchair room, opposite the diary.
  const voice = new T.Group()
  voice.position.set(armchair.x - 1.5, 0, armchair.z - 1.5)
  const recorderBody = box(voice, 0.2, 0.05, 0.27, dark, 0, 0.035, 0)
  const recorderButton = box(voice, 0.08, 0.014, 0.05, steel, 0.03, 0.068, -0.07)
  scene.add(shadow(voice))
  modelLoads.push(swapProp(voice, '/artwork/level0/props/recorder.glb', {
    y: 0.005, ry: 0.5, scale: 0.95,
  }, [recorderBody, recorderButton]).then(shadeProp))

  // M.E.G. directive on the north crate.
  const directive = new T.Group()
  directive.position.set(-CELL * 0.28 + 0.14, 0, CELL * 2.15 + 0.02)
  const directivePaper = box(directive, 0.24, 0.012, 0.32, paperMaterial('M.E.G.', '#e3dcc7'), 0, 0.372, 0)
  directivePaper.rotation.y = 0.22
  scene.add(shadow(directive))

  // ASYNC memo on the dinner table.
  const memo = new T.Group()
  memo.position.set(dinner.x + 1.1 + 0.26, 0, dinner.z + 1.1 - 0.15)
  const memoPaper = box(memo, 0.24, 0.01, 0.32, paperMaterial('ASYNC', '#d7d8ce'), 0, 0.788, 0)
  memoPaper.rotation.y = -0.38
  scene.add(shadow(memo))

  // Almond water bottle on a low crate in cell (1,0).
  const almond = new T.Group()
  almond.position.set(CELL * 1.27, 0, CELL * 0.34)
  crate(almond, 0.42, 0.42, 0.36)
  const bottle = new T.Mesh(new T.CylinderGeometry(0.062, 0.066, 0.24, 16), almondGlass)
  bottle.position.set(0, 0.545, 0)
  almond.add(bottle)
  const label = box(almond, 0.132, 0.11, 0.132, paperMaterial('ALMOND', '#ded8c4'), 0, 0.54, 0)
  label.scale.set(1.02, 1, 1.02)
  const cap = new T.Mesh(new T.CylinderGeometry(0.055, 0.058, 0.05, 16), new T.MeshStandardMaterial({ color: '#a83a2a', roughness: 0.55 }))
  cap.position.set(0, 0.69, 0)
  almond.add(cap)
  scene.add(shadow(almond))
  modelLoads.push(swapProp(almond, '/artwork/level0/models/almond.glb', {
    y: 0.42, ry: -2.35,
  }, [bottle, label, cap]).then(shadeProp))

  // VHS tape resting on the box prop in cell (2,0).
  const tapeStand = new T.Group()
  tapeStand.position.set(CELL * 2.35, 0, CELL * 0.35)
  crate(tapeStand, 0.55, 0.44, 0.42)
  const tape = new T.Group()
  tape.position.y = 0.44
  const tapeBox = box(tape, 0.27, 0.045, 0.17, dark, 0, 0.035, 0)
  const tapeLabel = new T.Mesh(new T.PlaneGeometry(0.19, 0.11), paperMaterial('VHS', '#d8d3c2'))
  tapeLabel.position.set(0, 0.059, 0)
  tapeLabel.rotation.set(-Math.PI / 2, Math.PI, 0, 'YXZ')
  tape.add(tapeLabel)
  tape.rotation.y = -0.2
  tapeStand.add(tape)
  scene.add(shadow(tapeStand))
  modelLoads.push(swapProp(tape, '/artwork/level0/devices/vhs.glb', {
    x: 0.01, y: 0.006, z: 0, ry: 0.04,
  }, [tapeBox, tapeLabel]).then(shadeProp))

  // ASYNC field station: a wall shelf with a log, a camera and a small sign.
  const station = new T.Group()
  station.position.set(chute.x + ASYNC_LOCAL.x, 0, chute.z + ASYNC_LOCAL.z)
  box(station, 0.92, 0.045, 0.24, steel, 0, 1.0, -0.12)
  box(station, 0.03, 0.34, 0.03, steel, -0.4, 0.84, -0.21)
  box(station, 0.03, 0.34, 0.03, steel, 0.4, 0.84, -0.21)
  const log = print.sheet('log', 0.3, 0.4, -0.14, 1.03, -0.1, Math.PI, -Math.PI / 2)
  log.rotation.z = 0.08
  station.add(log)
  const camera = new T.Group()
  camera.position.set(0.22, 1.0225, -0.115)
  camera.rotation.y = Math.PI
  const cameraBox = box(camera, 0.24, 0.15, 0.14, dark, 0, 0.075, 0)
  const lens = new T.Mesh(new T.CylinderGeometry(0.05, 0.06, 0.09, 14), steel)
  lens.rotation.x = Math.PI / 2
  lens.position.set(0, 0.075, 0.11)
  camera.add(lens)
  const recLed = new T.Mesh(
    new T.SphereGeometry(0.012, 8, 6),
    new T.MeshStandardMaterial({ color: '#4b100c', emissive: '#ff3b22', emissiveIntensity: 1.4 }),
  )
  recLed.position.set(0.03, 0.13, 0.075)
  camera.add(recLed)
  station.add(camera)
  modelLoads.push(swapProp(camera, '/artwork/level0/props/wall_cctv_camera.glb', {
    x: 0, y: 0, z: -0.015, scale: 0.88,
  }, [cameraBox, lens]).then(model => {
    if (!model) return model
    // Seat the recording LED on the upper front corner of the loaded CCTV housing.
    recLed.position.set(0.034, 0.171, 0.111)
    return model
  }))
  modelLoads.push(placeProp(station, '/artwork/level0/props/recorder.glb', {
    x: -0.35, y: 1.024, z: -0.105, ry: Math.PI / 2, scale: 0.95,
  }))
  station.add(print.sheet('asyncSign', 0.62, 0.19, 0, 1.7, -0.245, Math.PI))
  scene.add(shadow(station))

  // ASYNC observation camera in the armchair room, bolted to its tripod head.
  const tripod = new T.Group()
  tripod.position.set(armchair.x + TRIPOD_LOCAL.x, 0, armchair.z + TRIPOD_LOCAL.z)
  tripod.rotation.y = Math.atan2(-TRIPOD_LOCAL.x, -TRIPOD_LOCAL.z)
  const up = new T.Vector3(0, 1, 0)
  const strut = (from: T.Vector3, to: T.Vector3) => {
    const length = from.distanceTo(to)
    const leg = new T.Mesh(new T.CylinderGeometry(0.017, 0.022, length, 7), dark)
    leg.position.copy(from).lerp(to, 0.5)
    leg.quaternion.setFromUnitVectors(up, to.clone().sub(from).normalize())
    tripod.add(leg)
    const pad = new T.Mesh(new T.SphereGeometry(0.034, 8, 5), dark)
    pad.position.copy(from)
    tripod.add(pad)
  }
  for (const angle of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
    strut(
      new T.Vector3(Math.cos(angle) * 0.37, 0.018, Math.sin(angle) * 0.37),
      new T.Vector3(Math.cos(angle) * 0.05, 1.238, Math.sin(angle) * 0.05),
    )
  }
  const headPlate = new T.Mesh(new T.CylinderGeometry(0.082, 0.094, 0.042, 16), steel)
  headPlate.position.y = 1.247
  tripod.add(headPlate)
  const headPost = new T.Mesh(new T.CylinderGeometry(0.03, 0.038, 0.085, 10), dark)
  headPost.position.y = 1.303
  tripod.add(headPost)
  const cameraBody = new T.Mesh(new RoundedBoxGeometry(0.27, 0.17, 0.34, 3, 0.024), dark)
  cameraBody.position.set(0, 1.375, 0)
  tripod.add(cameraBody)
  box(tripod, 0.12, 0.042, 0.18, steel, 0, 1.482, -0.02)
  const tripodLens = new T.Mesh(new T.CylinderGeometry(0.062, 0.07, 0.11, 16), steel)
  tripodLens.rotation.x = Math.PI / 2
  tripodLens.position.set(0, 1.375, 0.215)
  tripod.add(tripodLens)
  const tripodGlass = new T.Mesh(
    new T.CylinderGeometry(0.052, 0.052, 0.014, 16),
    new T.MeshStandardMaterial({ color: '#0b1114', roughness: 0.18, metalness: 0.58 }),
  )
  tripodGlass.rotation.x = Math.PI / 2
  tripodGlass.position.set(0, 1.375, 0.273)
  tripod.add(tripodGlass)
  const tripodLed = new T.Mesh(
    new T.SphereGeometry(0.014, 8, 6),
    new T.MeshStandardMaterial({ color: '#4b100c', emissive: '#ff3b22', emissiveIntensity: 1.6 }),
  )
  tripodLed.position.set(0.098, 1.432, 0.176)
  tripod.add(tripodLed)
  scene.add(shadow(tripod))

  // The white door back to reality on the dining room wall return.
  const reality = new T.Group()
  reality.position.set(dinner.x + EXIT_LOCAL.x, 0, dinner.z + EXIT_LOCAL.z)
  box(reality, 1.08, 2.22, 0.09, exitFrame, 0, 1.11, 0)
  box(reality, 0.96, 2.12, 0.08, doorWhite, 0, 1.06, 0.04)
  box(reality, 0.06, 0.2, 0.05, steel, 0.36, 1.06, 0.12)
  box(reality, 0.62, 0.12, 0.05, exitFrame, 0, 2.4, 0.05)
  const sign = new T.Mesh(new T.PlaneGeometry(0.58, 0.19), exitSign)
  sign.position.set(0, 2.4, 0.085)
  reality.add(sign)
  const green = new T.PointLight(0x6fffb0, 0.5, 3.8, 1.8)
  green.position.set(0, 2.15, 0.55)
  reality.add(green)
  scene.add(reality)

  return {
    recLed,
    tripodLed,
    exitSign,
    green,
    ready: Promise.all(modelLoads).then(() => undefined),
    pulse(time: number) {
      print.update()
      const blink = Math.sin(time * 4.2) > 0 ? 1.5 : 0.18
      ;(recLed.material as T.MeshStandardMaterial).emissiveIntensity = blink
      ;(tripodLed.material as T.MeshStandardMaterial).emissiveIntensity = Math.sin(time * 2.6) > 0.7 ? 1.6 : 0.22
      exitSign.emissiveIntensity = 1.05 + Math.sin(time * 2.2) * 0.12
    },
  }
}
