import * as T from 'three'
import type { CopyKey } from '../app/i18n'
import type { LoreEntryId, RunLogEvent } from '../shared/run-report'
import { CELL, DOOR, NOCLIP_WIDTH, WALL } from './plan'
import { tuneTexture } from './quality'

export type LoreKind = 'note' | 'tape' | 'almond'

export type LoreSpot = {
  id: LoreEntryId
  kind: LoreKind
  label: CopyKey
  title: CopyKey
  body: CopyKey
  event: RunLogEvent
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
export const SURVIVOR_ID = 'survivor-mara'
export const TRUTH_LORE_IDS: readonly LoreEntryId[] = ['async-log', 'meg-notice', 'vhs-tape']
export const SURVIVOR_LINES: readonly CopyKey[] = [
  'survivorLine1', 'survivorLine2', 'survivorLine3', 'survivorLine4', 'survivorLine5',
]

const HALF = CELL / 2
// Room-side faces of the authored core and wing walls.
const SOUTH_WALL_Z = -HALF + WALL
const MEG_X = -(HALF + NOCLIP_WIDTH / 2) / 2
const WING_NORTH_WALL_Z = CELL / 2 - WALL / 2 - WALL / 2
// South return wall of wing cell (5,2), next to the doorway to (5,1).
const EXIT_X = 5 * CELL + (CELL + DOOR) / 4
const EXIT_Z = 2 * CELL - CELL / 2 + 0.005

/** World records placed by hand in the core rooms and the far wing. */
export const LEVEL0_LORE: readonly LoreSpot[] = [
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
    x: CELL + 1.5,
    y: 0.78,
    z: CELL - 1.5,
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
    x: 4 * CELL - 1.74,
    y: 1.18,
    z: WING_NORTH_WALL_Z - 0.16,
    radius: 2.4,
  },
]

export const REALITY_EXIT = {
  x: EXIT_X,
  y: 1.2,
  z: EXIT_Z + 0.72,
  radius: 2.4,
}

export const SURVIVOR = {
  x: CELL * 2.35,
  y: 1.22,
  z: -CELL * 0.17,
  radius: 2.3,
}

export function loreInteractId(id: LoreEntryId) {
  return LORE_PREFIX + id
}

export function loreByInteractId(id: string) {
  if (!id.startsWith(LORE_PREFIX)) return undefined
  return LEVEL0_LORE.find(item => item.id === id.slice(LORE_PREFIX.length))
}

export function loreById(id: LoreEntryId) {
  return LEVEL0_LORE.find(item => item.id === id)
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
) {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.clearRect(0, 0, width, height)
  paint(ctx, width, height)
  const texture = new T.CanvasTexture(canvas)
  return tuneTexture(texture, { srgb, anisotropy: 8 })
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

function signMaterial(text: string, background: string, ink: string, glow = false) {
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
    ctx.fillText(text, w / 2, h / 2 + 4)
  })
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

/** Visual props and interactable anchors for notes, almond water, the reality door and the survivor. */
export function buildLevel0Lore(scene: T.Scene) {
  const wood = new T.MeshStandardMaterial({ color: '#5f4a32', roughness: 0.86, metalness: 0.02 })
  const woodDark = new T.MeshStandardMaterial({ color: '#3b2d20', roughness: 0.9, metalness: 0.02 })
  const steel = new T.MeshStandardMaterial({ color: '#76786f', roughness: 0.46, metalness: 0.55 })
  const dark = new T.MeshStandardMaterial({ color: '#1a1915', roughness: 0.78, metalness: 0.15 })
  const paper = paperMaterial('M.E.G.')
  const asyncPaper = paperMaterial('ASYNC', '#d7dde0')
  const diaryPaper = paperMaterial('DIARY', '#d9cfb5')
  const megSign = signMaterial('M.E.G.', '#d9d1b8', '#2b281f')
  const asyncSign = signMaterial('ASYNC', '#26323a', '#d7ecf5')
  const exitSign = signMaterial('EXIT', '#0c2b18', '#8dffc0', true)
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
  const paperSheet = (material: T.Material, w: number, h: number, x: number, y: number, z: number, ry = 0, rx = 0) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), material)
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, 0, 'YXZ')
    return mesh
  }

  // M.E.G. notice and board on the start-room south wall, left of the tape door.
  const meg = new T.Group()
  meg.position.set(MEG_X, 0, SOUTH_WALL_Z)
  meg.add(paperSheet(paper, 0.34, 0.45, 0, 1.45, 0.012))
  meg.add(paperSheet(megSign, 0.72, 0.23, 0, 2.02, 0.014))
  scene.add(shadow(meg))

  // Diary on a small crate in the armchair room.
  const diary = new T.Group()
  diary.position.set(CELL + 1.5, 0, CELL - 1.5)
  box(diary, 0.5, 0.55, 0.45, wood, 0, 0.275, 0)
  box(diary, 0.54, 0.045, 0.49, woodDark, 0, 0.565, 0)
  const diaryBook = box(diary, 0.27, 0.035, 0.35, dark, 0, 0.605, 0)
  diaryBook.rotation.y = 0.18
  const diaryPage = paperSheet(diaryPaper, 0.21, 0.28, 0.012, 0.625, 0, 0.18, -Math.PI / 2)
  diary.add(diaryPage)
  scene.add(shadow(diary))

  // Almond water bottle on a low crate in cell (1,0).
  const almond = new T.Group()
  almond.position.set(CELL * 1.27, 0, CELL * 0.34)
  box(almond, 0.42, 0.42, 0.36, woodDark, 0, 0.21, 0)
  const bottle = new T.Mesh(new T.CylinderGeometry(0.062, 0.066, 0.24, 16), almondGlass)
  bottle.position.set(0, 0.545, 0)
  almond.add(bottle)
  const label = box(almond, 0.132, 0.11, 0.132, paperMaterial('ALMOND', '#ded8c4'), 0, 0.54, 0)
  label.scale.set(1.02, 1, 1.02)
  const cap = new T.Mesh(new T.CylinderGeometry(0.055, 0.058, 0.05, 16), new T.MeshStandardMaterial({ color: '#a83a2a', roughness: 0.55 }))
  cap.position.set(0, 0.69, 0)
  almond.add(cap)
  scene.add(shadow(almond))

  // VHS tape resting on the box prop in cell (2,0).
  const tape = new T.Group()
  tape.position.set(CELL * 2.35, 0.44, CELL * 0.35)
  tape.add(box(tape, 0.27, 0.045, 0.17, dark, 0, 0.035, 0))
  const tapeLabel = new T.Mesh(new T.PlaneGeometry(0.19, 0.11), paperMaterial('VHS', '#d8d3c2'))
  tapeLabel.position.set(0, 0.06, 0.086)
  tape.add(tapeLabel)
  tape.rotation.y = -0.2
  scene.add(shadow(tape))

  // ASYNC field station: a wall shelf with a log, a camera and a small sign in wing cell (4,0).
  const station = new T.Group()
  station.position.set(4 * CELL - 1.74, 0, WING_NORTH_WALL_Z)
  box(station, 0.92, 0.045, 0.24, steel, 0, 1.0, -0.12)
  box(station, 0.03, 0.34, 0.03, steel, -0.4, 0.84, -0.21)
  box(station, 0.03, 0.34, 0.03, steel, 0.4, 0.84, -0.21)
  const log = paperSheet(asyncPaper, 0.3, 0.4, -0.14, 1.03, -0.1, Math.PI, -Math.PI / 2)
  log.rotation.z = 0.08
  station.add(log)
  const camera = new T.Group()
  camera.position.set(0.22, 1.06, -0.12)
  camera.rotation.y = Math.PI
  box(camera, 0.24, 0.15, 0.14, dark, 0, 0, 0)
  const lens = new T.Mesh(new T.CylinderGeometry(0.05, 0.06, 0.09, 14), steel)
  lens.rotation.x = Math.PI / 2
  lens.position.set(0, 0, 0.11)
  camera.add(lens)
  const recLed = new T.Mesh(
    new T.SphereGeometry(0.015, 8, 6),
    new T.MeshStandardMaterial({ color: '#4b100c', emissive: '#ff3b22', emissiveIntensity: 1.4 }),
  )
  recLed.position.set(0.085, 0.045, 0.073)
  camera.add(recLed)
  station.add(camera)
  station.add(paperSheet(asyncSign, 0.62, 0.19, 0, 1.7, -0.245, Math.PI))
  scene.add(shadow(station))

  // ASYNC observation camera in the armchair room.
  const tripod = new T.Group()
  tripod.position.set(3.92, 0, 6.86)
  tripod.rotation.y = Math.atan2(5.4 - 3.92, 5.4 - 6.86)
  for (const angle of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
    const leg = new T.Mesh(new T.CylinderGeometry(0.018, 0.022, 1.28, 6), dark)
    leg.position.set(Math.cos(angle) * 0.24, 0.6, Math.sin(angle) * 0.24)
    leg.rotation.z = Math.cos(angle) * 0.32
    leg.rotation.x = -Math.sin(angle) * 0.32
    tripod.add(leg)
  }
  box(tripod, 0.26, 0.16, 0.2, dark, 0, 1.34, 0)
  const tripodLens = new T.Mesh(new T.CylinderGeometry(0.055, 0.065, 0.1, 14), steel)
  tripodLens.rotation.x = Math.PI / 2
  tripodLens.position.set(0, 1.34, 0.15)
  tripod.add(tripodLens)
  const tripodLed = new T.Mesh(
    new T.SphereGeometry(0.018, 8, 6),
    new T.MeshStandardMaterial({ color: '#4b100c', emissive: '#ff3b22', emissiveIntensity: 1.6 }),
  )
  tripodLed.position.set(0.09, 1.4, 0.11)
  tripod.add(tripodLed)
  scene.add(shadow(tripod))

  // The white door back to reality on the south return of wing cell (5,2).
  const reality = new T.Group()
  reality.position.set(EXIT_X, 0, EXIT_Z)
  box(reality, 1.08, 2.22, 0.09, exitFrame, 0, 1.11, 0)
  box(reality, 0.96, 2.12, 0.08, doorWhite, 0, 1.06, 0.04)
  box(reality, 0.06, 0.2, 0.05, steel, 0.36, 1.06, 0.12)
  box(reality, 0.62, 0.12, 0.05, exitFrame, 0, 2.4, 0.05)
  const sign = paperSheet(exitSign, 0.58, 0.19, 0, 2.4, 0.085, 0)
  reality.add(sign)
  const green = new T.PointLight(0x6fffb0, 0.5, 3.8, 1.8)
  green.position.set(0, 2.15, 0.55)
  reality.add(green)
  scene.add(reality)

  // A surviving wanderer near the east wall of cell (2,0).
  const survivor = new T.Group()
  survivor.position.set(SURVIVOR.x, 0, SURVIVOR.z)
  survivor.rotation.y = -Math.PI / 2
  const coat = new T.MeshStandardMaterial({ color: '#3d4a3e', roughness: 0.92, metalness: 0 })
  const skin = new T.MeshStandardMaterial({ color: '#b49a7a', roughness: 0.86, metalness: 0 })
  const trousers = new T.MeshStandardMaterial({ color: '#292b2d', roughness: 0.9, metalness: 0 })
  box(survivor, 0.17, 0.8, 0.19, trousers, -0.11, 0.4, 0)
  box(survivor, 0.17, 0.8, 0.19, trousers, 0.11, 0.4, 0)
  box(survivor, 0.42, 0.62, 0.25, coat, 0, 1.11, 0)
  box(survivor, 0.13, 0.58, 0.14, coat, -0.28, 1.08, 0.02)
  box(survivor, 0.13, 0.58, 0.14, coat, 0.28, 1.08, 0.02)
  const head = new T.Mesh(new T.SphereGeometry(0.14, 16, 12), skin)
  head.position.set(0, 1.57, 0)
  head.scale.set(0.9, 1.1, 0.92)
  survivor.add(head)
  const hood = new T.Mesh(new T.SphereGeometry(0.155, 16, 12), coat)
  hood.position.set(0, 1.63, -0.04)
  hood.scale.set(0.96, 0.95, 0.9)
  survivor.add(hood)
  const faceInk = new T.MeshStandardMaterial({ color: '#2a2118', roughness: 0.9, metalness: 0 })
  for (const side of [-1, 1]) {
    const eye = new T.Mesh(new T.SphereGeometry(0.018, 8, 6), faceInk)
    eye.position.set(side * 0.052, 1.6, 0.122)
    eye.scale.set(1.3, 0.7, 0.5)
    survivor.add(eye)
    const brow = box(survivor, 0.055, 0.012, 0.012, faceInk, side * 0.052, 1.632, 0.118)
    brow.rotation.z = side * -0.12
  }
  box(survivor, 0.028, 0.05, 0.03, skin, 0, 1.565, 0.136)
  box(survivor, 0.07, 0.014, 0.012, faceInk, 0, 1.505, 0.122)
  box(survivor, 0.3, 0.38, 0.15, woodDark, 0, 1.18, -0.2)
  scene.add(shadow(survivor))
  const lantern = new T.Group()
  lantern.position.set(SURVIVOR.x - 0.48, 0, SURVIVOR.z - 0.38)
  box(lantern, 0.34, 0.36, 0.32, woodDark, 0, 0.18, 0)
  box(lantern, 0.16, 0.2, 0.16, new T.MeshStandardMaterial({ color: '#ffd68a', emissive: '#ffb347', emissiveIntensity: 1.5, roughness: 0.5 }), 0, 0.48, 0)
  scene.add(shadow(lantern))
  const warm = new T.PointLight(0xffc777, 0.55, 4.6, 1.8)
  warm.position.set(SURVIVOR.x - 0.42, 0.75, SURVIVOR.z - 0.32)
  scene.add(warm)

  return {
    recLed,
    tripodLed,
    exitSign,
    green,
    warm,
    pulse(time: number) {
      const blink = Math.sin(time * 4.2) > 0 ? 1.5 : 0.18
      ;(recLed.material as T.MeshStandardMaterial).emissiveIntensity = blink
      ;(tripodLed.material as T.MeshStandardMaterial).emissiveIntensity = Math.sin(time * 2.6) > 0.7 ? 1.6 : 0.22
      exitSign.emissiveIntensity = 1.05 + Math.sin(time * 2.2) * 0.12
    },
  }
}
