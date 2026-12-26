import * as T from 'three'
import { getLang, t } from '../../app/content/i18n'
import type { Solid } from '../../shared/types'
import { CELL, coreCell } from '../world/plan'
import { placeProp } from './prop-models'
import { applyRoomDarkness } from './room-dark'
import { activeWorld } from '../world/world'
import {
  edgeHash,
  generatedCellKind,
  generatedCellStyle,
  generatedFurnitureLayout,
  generatedVentCell,
  generatedVentExitCell,
} from '../world/procedural'
import { MODEL_ANISOTROPY, tuneTexture } from '../../engine/render/materials'

export type Greeting = {
  code: string
  text: string
  translation: { en: string; ru: string }
}

/** A shop greeter standee that recites welcomes in every language it remembers. */
export const greetings: readonly Greeting[] = [
  { code: 'en-US', text: 'Hello. Welcome.', translation: { en: 'Hello. Welcome.', ru: 'Здравствуйте. Добро пожаловать.' } },
  { code: 'es-ES', text: 'Hola. Bienvenido.', translation: { en: 'Hello. Welcome.', ru: 'Привет. Добро пожаловать.' } },
  { code: 'fr-FR', text: 'Bonjour. Bienvenue.', translation: { en: 'Hello. Welcome.', ru: 'Здравствуйте. Добро пожаловать.' } },
  { code: 'de-DE', text: 'Hallo. Willkommen.', translation: { en: 'Hello. Welcome.', ru: 'Привет. Добро пожаловать.' } },
  { code: 'ru-RU', text: 'Здравствуйте. Добро пожаловать.', translation: { en: 'Hello. Welcome.', ru: 'Здравствуйте. Добро пожаловать.' } },
  { code: 'pt-BR', text: 'Olá. Bem-vindo.', translation: { en: 'Hello. Welcome.', ru: 'Привет. Добро пожаловать.' } },
  { code: 'it-IT', text: 'Ciao. Benvenuto.', translation: { en: 'Hello. Welcome.', ru: 'Привет. Добро пожаловать.' } },
  { code: 'pl-PL', text: 'Cześć. Witamy.', translation: { en: 'Hello. Welcome.', ru: 'Привет. Добро пожаловать.' } },
  { code: 'tr-TR', text: 'Merhaba. Hoş geldiniz.', translation: { en: 'Hello. Welcome.', ru: 'Привет. Добро пожаловать.' } },
  { code: 'ja-JP', text: 'こんにちは。ようこそ。', translation: { en: 'Hello. Welcome.', ru: 'Здравствуйте. Добро пожаловать.' } },
  { code: 'zh-CN', text: '你好。欢迎。', translation: { en: 'Hello. Welcome.', ru: 'Здравствуйте. Добро пожаловать.' } },
  { code: 'ko-KR', text: '안녕하세요. 환영합니다.', translation: { en: 'Hello. Welcome.', ru: 'Здравствуйте. Добро пожаловать.' } },
  { code: 'hi-IN', text: 'नमस्ते। स्वागत है।', translation: { en: 'Hello. Welcome.', ru: 'Здравствуйте. Добро пожаловать.' } },
  { code: 'ar-SA', text: 'مرحبا. أهلا وسهلا.', translation: { en: 'Hello. Welcome.', ru: 'Здравствуйте. Добро пожаловать.' } },
] as const

export type StandeeSpot = {
  x: number
  z: number
  yaw: number
  language: number
  variant: number
  /** Some units lost their speaker or recording and only stand there. */
  silent?: boolean
}

const STANDEE_HEIGHT = 2.15
const CORNERS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
]

/** Keep duplicate standees at least this many cells apart so they never stand together. */
const STANDEE_CELL_GAP = 4

function standeeCandidate(ix: number, iz: number): StandeeSpot | undefined {
  if (coreCell(ix, iz)) return undefined
  if (generatedVentCell(ix, iz) || generatedVentExitCell(ix, iz)) return undefined
  if (generatedCellKind(ix, iz) === 'corridor') return undefined
  if (generatedCellStyle(ix, iz) !== 'plain') return undefined
  const world = activeWorld()
  const fixed = ix === world.greeter[0] && iz === world.greeter[1]
  if (!fixed && world.storyIndex(ix, iz) !== undefined) return undefined
  if (!fixed && edgeHash(ix, iz, ix, iz, 97) >= 0.085) return undefined
  const cx = ix * CELL
  const cz = iz * CELL
  const furniture = generatedFurnitureLayout(ix, iz)
  const free = CORNERS.filter(([sx, sz]) =>
    !furniture.some(item => Math.sign(item.x - cx) === sx && Math.sign(item.z - cz) === sz),
  )
  if (!free.length) return undefined
  const pick = fixed ? CORNERS[3] : free[Math.floor(edgeHash(ix, iz, ix, iz, 101) * free.length) % free.length]
  const [sx, sz] = pick
  const languageSeed = edgeHash(ix, iz, ix, iz, 103)
  const variantSeed = edgeHash(ix, iz, ix, iz, 107)
  return {
    x: cx + sx * 1.72,
    z: cz + sz * 1.72,
    yaw: Math.atan2(-sx, -sz),
    language: Math.floor(languageSeed * greetings.length) % greetings.length,
    variant: Math.floor(variantSeed * 3) % 3,
    silent: false,
  }
}

/** Deterministic priority: the fixed greeter wins, otherwise stable cell hash order. */
function standeeBeats(ax: number, az: number, bx: number, bz: number) {
  const world = activeWorld()
  const aFixed = ax === world.greeter[0] && az === world.greeter[1]
  const bFixed = bx === world.greeter[0] && bz === world.greeter[1]
  if (aFixed !== bFixed) return aFixed
  const ah = edgeHash(ax, az, ax, az, 113)
  const bh = edgeHash(bx, bz, bx, bz, 113)
  if (ah !== bh) return ah < bh
  return ax < bx || (ax === bx && az < bz)
}

/**
 * Deterministic landmark placement: a guaranteed greeter just north of the
 * core, plus rare plain rooms further out. Candidates near a higher-priority
 * greeter are dropped so duplicates never appear next to each other.
 */
export function standeeInCell(ix: number, iz: number): StandeeSpot | undefined {
  const spot = standeeCandidate(ix, iz)
  if (!spot) return undefined
  const world = activeWorld()
  if (ix === world.greeter[0] && iz === world.greeter[1]) return spot
  for (let dx = -STANDEE_CELL_GAP + 1; dx < STANDEE_CELL_GAP; dx++) {
    for (let dz = -STANDEE_CELL_GAP + 1; dz < STANDEE_CELL_GAP; dz++) {
      if (dx === 0 && dz === 0) continue
      const nx = ix + dx
      const nz = iz + dz
      if (!standeeCandidate(nx, nz)) continue
      if (!standeeBeats(ix, iz, nx, nz)) return undefined
    }
  }
  return spot
}

/** Rotated footprint box for the standee base and cutout body. */
export function standeeSolid(spot: StandeeSpot): Solid {
  const c = Math.abs(Math.cos(spot.yaw))
  const s = Math.abs(Math.sin(spot.yaw))
  const localX = 0.09
  const localZ = -0.08
  const centerX = spot.x + localX * Math.cos(spot.yaw) + localZ * Math.sin(spot.yaw)
  const centerZ = spot.z - localX * Math.sin(spot.yaw) + localZ * Math.cos(spot.yaw)
  const halfWidth = 0.58 * c + 0.3 * s
  const halfDepth = 0.58 * s + 0.3 * c
  return [centerX, STANDEE_HEIGHT / 2, centerZ, halfWidth * 2, STANDEE_HEIGHT, halfDepth * 2, 'prop']
}

const PRINT_W = 1.05
const PRINT_H = 2.15
const PRINT_Y = 1.08

function makePrintTexture() {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1024
  const g = canvas.getContext('2d')
  if (!g) return undefined
  const xAt = (x: number) => canvas.width / 2 + (x / PRINT_W) * canvas.width
  const yAt = (y: number) => canvas.height - ((y - (PRINT_Y - PRINT_H / 2)) / PRINT_H) * canvas.height
  const wAt = (w: number) => (w / PRINT_W) * canvas.width
  const hAt = (h: number) => (h / PRINT_H) * canvas.height
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color
    g.fillRect(xAt(x), yAt(y + h), wAt(w), hAt(h))
  }
  const ellipse = (x: number, y: number, rx: number, ry: number, color: string) => {
    g.fillStyle = color
    g.beginPath()
    g.ellipse(xAt(x), yAt(y), wAt(rx), hAt(ry), 0, 0, Math.PI * 2)
    g.fill()
  }

  g.clearRect(0, 0, canvas.width, canvas.height)

  // Narrow legs and shoes.
  rect(-0.3, 0.12, 0.27, 0.7, '#1e1d1b')
  rect(0.03, 0.12, 0.27, 0.7, '#1e1d1b')
  rect(-0.34, 0.07, 0.3, 0.09, '#0d0c0b')
  rect(0.04, 0.07, 0.3, 0.09, '#0d0c0b')

  // Long dark coat with faded shoulders.
  const coat = g.createLinearGradient(xAt(-0.38), 0, xAt(0.38), 0)
  coat.addColorStop(0, '#222b28')
  coat.addColorStop(0.48, '#3b4a43')
  coat.addColorStop(1, '#1a211e')
  g.fillStyle = coat
  g.fillRect(xAt(-0.38), yAt(1.66), wAt(0.76), hAt(0.88))
  rect(-0.51, 0.78, 0.16, 0.8, '#1b2421')
  rect(0.35, 0.78, 0.16, 0.8, '#151b19')

  // Pale hands hanging too low.
  rect(-0.49, 0.62, 0.12, 0.17, '#b8aa8d')
  rect(0.37, 0.62, 0.12, 0.17, '#a99b80')
  g.strokeStyle = '#5e5442'
  g.lineWidth = 2
  for (const x of [-0.47, -0.44, -0.41, 0.39, 0.42, 0.45]) {
    g.beginPath()
    g.moveTo(xAt(x), yAt(0.64))
    g.lineTo(xAt(x + 0.004), yAt(0.55))
    g.stroke()
  }

  // Shirt, tie and lapels.
  g.fillStyle = '#a9a388'
  g.beginPath()
  g.moveTo(xAt(-0.1), yAt(1.66))
  g.lineTo(xAt(0.1), yAt(1.66))
  g.lineTo(xAt(0.02), yAt(1.28))
  g.lineTo(xAt(-0.02), yAt(1.28))
  g.closePath()
  g.fill()
  g.fillStyle = '#4a1714'
  g.beginPath()
  g.moveTo(xAt(-0.035), yAt(1.64))
  g.lineTo(xAt(0.035), yAt(1.64))
  g.lineTo(xAt(0.05), yAt(1.22))
  g.lineTo(xAt(0), yAt(1.12))
  g.lineTo(xAt(-0.05), yAt(1.22))
  g.closePath()
  g.fill()
  g.strokeStyle = '#0c100f'
  g.lineWidth = 5
  g.beginPath()
  g.moveTo(xAt(-0.37), yAt(1.62))
  g.lineTo(xAt(-0.1), yAt(1.28))
  g.moveTo(xAt(0.37), yAt(1.62))
  g.lineTo(xAt(0.1), yAt(1.28))
  g.moveTo(xAt(-0.3), yAt(1.27))
  g.lineTo(xAt(0.28), yAt(1.25))
  g.stroke()

  // Handwritten-looking name label, slightly crooked.
  g.save()
  g.translate(xAt(0.21), yAt(1.34))
  g.rotate(-0.04)
  g.fillStyle = '#b9ab80'
  g.fillRect(-54, -18, 108, 34)
  g.strokeStyle = '#3c3024'
  g.lineWidth = 2
  g.strokeRect(-54, -18, 108, 34)
  g.fillStyle = '#2c231a'
  g.font = 'bold 22px Georgia, serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('WELCOME', 0, 0)
  g.restore()

  // Gaunt neck and oval face.
  rect(-0.075, 1.58, 0.15, 0.2, '#9b8d73')
  const skin = g.createRadialGradient(xAt(-0.03), yAt(1.92), 8, xAt(0), yAt(1.86), 150)
  skin.addColorStop(0, '#cdbf9f')
  skin.addColorStop(0.62, '#a8997d')
  skin.addColorStop(1, '#6d6452')
  g.fillStyle = skin
  g.beginPath()
  g.ellipse(xAt(0), yAt(1.87), wAt(0.205), hAt(0.265), 0, 0, Math.PI * 2)
  g.fill()
  ellipse(-0.205, 1.87, 0.025, 0.045, '#8b7e68')
  ellipse(0.205, 1.87, 0.025, 0.045, '#786d59')

  // Slick dark hair with a hard widow's peak.
  g.fillStyle = '#16130f'
  g.beginPath()
  g.ellipse(xAt(0), yAt(2.01), wAt(0.215), hAt(0.125), 0, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.moveTo(xAt(-0.19), yAt(1.98))
  g.lineTo(xAt(0), yAt(1.82))
  g.lineTo(xAt(0.19), yAt(1.98))
  g.lineTo(xAt(0.17), yAt(2.08))
  g.lineTo(xAt(-0.17), yAt(2.08))
  g.closePath()
  g.fill()
  g.strokeStyle = '#0c0a08'
  g.lineWidth = 2
  for (let i = -3; i <= 3; i++) {
    g.beginPath()
    g.moveTo(xAt(i * 0.05), yAt(2.09))
    g.lineTo(xAt(i * 0.04), yAt(1.92))
    g.stroke()
  }

  // Deep eye sockets with pinprick pupils.
  for (const side of [-1, 1]) {
    ellipse(side * 0.075, 1.9, 0.056, 0.05, '#1b1510')
    ellipse(side * 0.075, 1.895, 0.04, 0.033, '#070605')
    ellipse(side * 0.075, 1.893, 0.011, 0.011, '#d7c79c')
    ellipse(side * 0.075, 1.893, 0.005, 0.005, '#0a0806')
    g.strokeStyle = '#3f3427'
    g.lineWidth = 5
    g.beginPath()
    g.moveTo(xAt(side * 0.135), yAt(1.965))
    g.lineTo(xAt(side * 0.025), yAt(1.95))
    g.stroke()
    // Cheek hollows.
    g.fillStyle = '#4a403055'
    g.beginPath()
    g.ellipse(xAt(side * 0.135), yAt(1.81), wAt(0.032), hAt(0.065), side * 0.2, 0, Math.PI * 2)
    g.fill()
  }
  // Long nose shadow.
  g.strokeStyle = '#463c2e'
  g.lineWidth = 4
  g.beginPath()
  g.moveTo(xAt(0.01), yAt(1.9))
  g.lineTo(xAt(-0.015), yAt(1.79))
  g.lineTo(xAt(0.03), yAt(1.785))
  g.stroke()

  // Too-wide thin smile.
  g.strokeStyle = '#3a1915'
  g.lineWidth = 6
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(xAt(-0.125), yAt(1.75))
  g.quadraticCurveTo(xAt(0), yAt(1.705), xAt(0.125), yAt(1.75))
  g.stroke()
  g.strokeStyle = '#9c7a66'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(xAt(-0.105), yAt(1.755))
  g.quadraticCurveTo(xAt(0), yAt(1.716), xAt(0.105), yAt(1.755))
  g.stroke()

  // Mold, vertical drips, creases and scuffs, clipped to the printed figure.
  g.globalCompositeOperation = 'source-atop'
  const stain = g.createLinearGradient(0, 0, 0, canvas.height)
  stain.addColorStop(0, '#2c241055')
  stain.addColorStop(0.35, '#2c241022')
  stain.addColorStop(1, '#1c160c66')
  g.fillStyle = stain
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.strokeStyle = '#382f1d44'
  g.lineWidth = 2
  for (const x of [-0.18, 0.08, 0.25]) {
    g.beginPath()
    g.moveTo(xAt(x), yAt(2.1))
    g.lineTo(xAt(x + 0.012), yAt(1.25 + Math.abs(x) * 0.6))
    g.stroke()
  }
  g.strokeStyle = '#d8cba944'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(0, yAt(0.84))
  g.lineTo(canvas.width, yAt(0.86))
  g.moveTo(0, yAt(1.28))
  g.lineTo(canvas.width, yAt(1.25))
  g.moveTo(xAt(-0.02), 0)
  g.lineTo(xAt(0.02), canvas.height)
  g.stroke()
  g.fillStyle = '#1a150d33'
  for (let i = 0; i < 4; i++) {
    g.fillRect(0, yAt(0.35 + i * 0.45), canvas.width, 6 + i * 3)
  }

  const texture = new T.CanvasTexture(canvas)
  return tuneTexture(texture, { srgb: true, anisotropy: MODEL_ANISOTROPY })
}

/** Printed cardboard man with a speaker box at his feet. */
export function buildStandeeMesh(spot: StandeeSpot) {
  const group = new T.Group()
  group.name = 'cardboard-greeter'
  group.position.set(spot.x, 0, spot.z)
  group.rotation.y = spot.yaw
  group.rotation.z = (spot.variant - 1) * 0.014

  const cardboard = new T.MeshStandardMaterial({ color: '#9a8052', roughness: 0.97, metalness: 0 })
  const edge = new T.MeshStandardMaterial({ color: '#5f4b2d', roughness: 0.98, metalness: 0 })
  const dark = new T.MeshStandardMaterial({ color: '#1d1b17', roughness: 0.88, metalness: 0.08 })
  const grille = new T.MeshStandardMaterial({ color: '#11100d', roughness: 0.72, metalness: 0.18 })
  const led = new T.MeshStandardMaterial({
    color: '#4f1b12',
    emissive: '#b32714',
    emissiveIntensity: 0.4,
    roughness: 0.6,
  })
  const printMap = makePrintTexture()
  const print = new T.MeshStandardMaterial({
    ...(printMap ? { map: printMap } : {}),
    color: '#ffffff',
    transparent: Boolean(printMap),
    alphaTest: printMap ? 0.04 : 0,
    roughness: 0.92,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })

  const piece = (
    geometry: T.BufferGeometry,
    material: T.Material,
    x: number,
    y: number,
    z = 0,
    rx = 0,
    rz = 0,
  ) => {
    const mesh = new T.Mesh(geometry, material)
    mesh.userData.ownedMaterial = true
    mesh.position.set(x, y, z)
    mesh.rotation.x = rx
    mesh.rotation.z = rz
    group.add(mesh)
    return mesh
  }

  // Flat floor base and rear strut.
  piece(new T.BoxGeometry(0.98, 0.045, 0.46), edge, 0, 0.022, 0.02)
  piece(new T.BoxGeometry(0.1, 0.045, 0.52), dark, 0, 0.024, -0.02)
  const strut = piece(new T.BoxGeometry(0.06, 1.3, 0.045), cardboard, 0, 0.78, -0.36)
  strut.rotation.x = -0.32

  // Tall gaunt cutout silhouette: legs, long coat, hanging arms, oval head.
  piece(new T.BoxGeometry(0.27, 0.7, 0.045), cardboard, -0.16, 0.46)
  piece(new T.BoxGeometry(0.27, 0.7, 0.045), cardboard, 0.16, 0.46)
  piece(new T.BoxGeometry(0.76, 0.88, 0.045), cardboard, 0, 1.22)
  piece(new T.BoxGeometry(0.16, 0.8, 0.045), cardboard, -0.44, 1.18, 0, 0, 0.05)
  piece(new T.BoxGeometry(0.16, 0.8, 0.045), cardboard, 0.44, 1.18, 0, 0, -0.05)
  const head = piece(new T.CylinderGeometry(0.25, 0.25, 0.045, 26), cardboard, 0, 1.87, 0, Math.PI / 2)
  head.scale.set(0.82, 1, 1.08)

  // Printed artwork on the front face.
  piece(new T.PlaneGeometry(PRINT_W, PRINT_H), print, 0, PRINT_Y, 0.027)

  // Speaker box beside the cutout, wired to the base.
  piece(new T.BoxGeometry(0.22, 0.28, 0.17), dark, 0.58, 0.14, 0.13)
  piece(new T.CylinderGeometry(0.078, 0.078, 0.012, 18), grille, 0.58, 0.16, 0.22, Math.PI / 2)
  piece(new T.SphereGeometry(0.018, 8, 6), led, 0.63, 0.26, 0.22)
  const wire = piece(new T.CylinderGeometry(0.008, 0.008, 0.44, 6), grille, 0.37, 0.025, 0.18)
  wire.rotation.z = Math.PI / 2
  wire.rotation.y = 0.22

  const fallback = group.children.slice()
  void placeProp(group, '/artwork/level0/models/greeter.glb').then(model => {
    if (!model) return
    // The GLB includes the print. Keep fallback resources owned by the chunk.
    for (const part of fallback) part.visible = false
    model.traverse(part => {
      if (!(part instanceof T.Mesh)) return
      part.userData.sharedGeometry = true
      applyRoomDarkness(part.material)
    })
  })

  return group
}

export type StandeeUpdate = { spot?: StandeeSpot; caption: string }
export type StandeeSettings = {
  /** 0..1 overall speech volume derived from the shared volume slider. */
  volume?: number
  /** Wall-aware visibility check for the active greeter. */
  visible?: (spot: StandeeSpot) => boolean
}

const STOP_DISTANCE = 11
const REPEAT_GAP = 6

export type StandeeSpeaker = {
  /** Plays a recorded greeting line; may return its length in seconds. */
  play: (greeting: Greeting, volume: number, spot: StandeeSpot) => number | void
  stop?: () => void
}

/** Proximity trigger and multilingual speech scheduler for all standees. */
export class StandeeVoice {
  private queue: Greeting[] = []
  private nextSpeakAt = 0
  private nextSequenceAt = 0
  private cursor = 0
  private caption = ''
  private captionUntil = 0
  private activeSpot?: StandeeSpot
  private speaking = false

  constructor(private speaker: StandeeSpeaker = { play: () => {} }) {}

  reset() {
    this.queue = []
    this.nextSpeakAt = 0
    this.nextSequenceAt = 0
    this.cursor = 0
    this.caption = ''
    this.captionUntil = 0
    this.activeSpot = undefined
    this.stopSpeech()
  }

  silence() {
    this.queue = []
    this.nextSpeakAt = 0
    this.nextSequenceAt = 0
    this.caption = ''
    this.captionUntil = 0
    this.activeSpot = undefined
    this.stopSpeech()
  }

  private stopSpeech() {
    this.speaking = false
    try {
      this.speaker.stop?.()
    } catch { /* audio output is optional */ }
  }

  private startSequence(spot: StandeeSpot, time: number) {
    this.stopSpeech()
    const total = greetings.length
    const start = (this.cursor + spot.language) % total
    this.queue = Array.from({ length: 4 }, (_, i) => greetings[(start + i) % total])
    this.cursor = (this.cursor + 4) % total
    this.nextSpeakAt = time + 0.75
  }

  private speak(greeting: Greeting, spot: StandeeSpot, audible: boolean, volume: number) {
    if (!audible || volume <= 0) return 0
    try {
      const duration = this.speaker.play(greeting, Math.max(0, Math.min(1, volume)), spot)
      if (typeof duration === 'number' && duration > 0) {
        this.speaking = true
        return duration
      }
    } catch { /* keep captions when audio is unavailable */ }
    return 0
  }

  update(
    listener: { x: number; z: number },
    spots: readonly StandeeSpot[],
    time: number,
    audible: boolean,
    settings: StandeeSettings = {},
  ): StandeeUpdate {
    const volume = Math.max(0, Math.min(1, settings.volume ?? 0.85))
    const audibleNow = audible && volume > 0
    if (!audibleNow && this.speaking) this.stopSpeech()
    if (this.activeSpot) {
      const distance = Math.hypot(this.activeSpot.x - listener.x, this.activeSpot.z - listener.z)
      const hidden = settings.visible ? !settings.visible(this.activeSpot) : false
      if (distance > STOP_DISTANCE || hidden) this.silence()
    }
    let started: StandeeSpot | undefined
    if (!this.activeSpot) {
      let nearest: StandeeSpot | undefined
      let distance = 7.2
      for (const spot of spots) {
        if (spot.silent) continue
        if (settings.visible && !settings.visible(spot)) continue
        const d = Math.hypot(spot.x - listener.x, spot.z - listener.z)
        if (d < distance) {
          distance = d
          nearest = spot
        }
      }
      if (nearest) {
        started = nearest
        this.activeSpot = nearest
        this.startSequence(nearest, time)
      }
    }
    if (this.activeSpot && !this.queue.length && time >= this.nextSequenceAt) {
      started = this.activeSpot
      this.startSequence(this.activeSpot, time)
    }
    if (this.queue.length && time >= this.nextSpeakAt) {
      const greeting = this.queue.shift()!
      const spot = this.activeSpot
      const duration = spot ? this.speak(greeting, spot, audibleNow, volume) : 0
      const lang = getLang()
      const translation = greeting.translation[lang]
      this.caption = translation && translation !== greeting.text
        ? `${t('voiceOriginal')}: ${greeting.text}\n${t('voiceTranslation')}: ${translation}`
        : greeting.text
      this.captionUntil = time + Math.max(2.05, duration)
      this.nextSpeakAt = time + Math.max(2.35, duration + 0.35)
      if (!this.queue.length) this.nextSequenceAt = this.captionUntil + REPEAT_GAP
    }
    if (time > this.captionUntil) this.caption = ''
    return { spot: started, caption: time <= this.captionUntil ? this.caption : '' }
  }
}
