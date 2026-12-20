import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Mixer } from '../app/audio'
import { reducedFlashes } from '../app/comfort'
import type { CameraSway } from '../app/found-footage'

export type PrologueInput = {
  dt: number
  forward: number
  right: number
  sprint: boolean
  yaw: number
  pitch: number
  time: number
  sway: CameraSway
}

export type PrologueResult = { done: boolean; falling: boolean }

const ROOM = { minX: -3.55, maxX: 3.55, minZ: -11.3, maxZ: 4.45, eye: 1.62, doorHalf: 0.58 }
const FALL_TIME = 1.55
const OBSTACLES: ReadonlyArray<{ x: number; z: number; hw: number; hd: number }> = [
  { x: 2.6, z: 3.0, hw: 0.78, hd: 0.47 },
  { x: 2.55, z: 3.8, hw: 0.32, hd: 0.34 },
  { x: 3.62, z: 0.55, hw: 0.36, hd: 0.88 },
  { x: -3.15, z: -4.25, hw: 0.62, hd: 2.35 },
  { x: 3.15, z: -5.15, hw: 0.62, hd: 1.95 },
  { x: 1.45, z: -7.45, hw: 0.48, hd: 0.45 },
  { x: -1.35, z: -7.75, hw: 0.42, hd: 0.4 },
  { x: 3.0, z: -8.15, hw: 0.34, hd: 0.34 },
]

function canvasTexture(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat?: [number, number],
) {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  paint(ctx, width, height)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  if (repeat) {
    texture.wrapS = T.RepeatWrapping
    texture.wrapT = T.RepeatWrapping
    texture.repeat.set(repeat[0], repeat[1])
  }
  texture.anisotropy = 4
  return texture
}

function seeded(seed: number) {
  let value = seed >>> 0
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
}

function makeExitTexture() {
  return canvasTexture(384, 144, (ctx, w, h) => {
    ctx.fillStyle = '#0b2817'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#91ffc0'
    ctx.lineWidth = 10
    ctx.strokeRect(8, 8, w - 16, h - 16)
    ctx.fillStyle = '#c8ffdf'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 92px "Arial Narrow", Arial, sans-serif'
    ctx.fillText('EXIT', w / 2, h / 2 + 4)
  })
}

function makeConcreteTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const r = seeded(11)
    ctx.fillStyle = '#747978'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 9000; i++) {
      const tone = 86 + Math.floor(r() * 44)
      ctx.fillStyle = `rgba(${tone},${tone + 2},${tone + 1},${0.12 + r() * 0.2})`
      const size = 1 + r() * 3
      ctx.fillRect(r() * w, r() * h, size, size)
    }
    for (let i = 0; i < 34; i++) {
      const x = r() * w, y = r() * h, radius = 14 + r() * 54
      const stain = ctx.createRadialGradient(x, y, 2, x, y, radius)
      stain.addColorStop(0, `rgba(28,30,29,${0.1 + r() * 0.16})`)
      stain.addColorStop(1, 'rgba(28,30,29,0)')
      ctx.fillStyle = stain
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    }
    ctx.strokeStyle = 'rgba(22,24,24,0.55)'
    ctx.lineWidth = 4
    ctx.strokeRect(1, 1, w - 2, h - 2)
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, h / 2)
    ctx.lineTo(w, h / 2)
    ctx.moveTo(w / 2, 0)
    ctx.lineTo(w / 2, h)
    ctx.stroke()
    for (let i = 0; i < 10; i++) {
      ctx.strokeStyle = `rgba(35,37,36,${0.12 + r() * 0.2})`
      ctx.lineWidth = 1 + r() * 2
      ctx.beginPath()
      let x = r() * w, y = r() * h
      ctx.moveTo(x, y)
      for (let j = 0; j < 4; j++) {
        x += (r() - 0.5) * 90
        y += (r() - 0.5) * 90
        ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  }, [3, 5])
}

function makeWallTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const r = seeded(23)
    ctx.fillStyle = '#929997'
    ctx.fillRect(0, 0, w, h)
    const grime = ctx.createLinearGradient(0, 0, 0, h)
    grime.addColorStop(0, 'rgba(225,231,229,0.16)')
    grime.addColorStop(0.72, 'rgba(120,126,124,0)')
    grime.addColorStop(1, 'rgba(38,40,38,0.38)')
    ctx.fillStyle = grime
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 5000; i++) {
      const tone = 110 + Math.floor(r() * 50)
      ctx.fillStyle = `rgba(${tone},${tone + 4},${tone + 2},0.12)`
      ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2)
    }
    ctx.strokeStyle = 'rgba(42,46,45,0.45)'
    ctx.lineWidth = 3
    for (let x = 0; x <= w; x += 128) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(227,232,230,0.16)'
    ctx.lineWidth = 1
    for (let x = 4; x <= w; x += 128) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(48,52,51,0.5)'
    ctx.lineWidth = 2
    for (let y = 0; y <= h; y += 170) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
    for (let i = 0; i < 16; i++) {
      const x = r() * w
      const length = 30 + r() * 120
      ctx.strokeStyle = `rgba(39,42,40,${0.08 + r() * 0.16})`
      ctx.lineWidth = 1 + r() * 2
      ctx.beginPath()
      ctx.moveTo(x, h)
      ctx.lineTo(x + (r() - 0.5) * 16, h - length)
      ctx.stroke()
    }
  }, [2, 2])
}

function makeCeilingTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const r = seeded(31)
    ctx.fillStyle = '#b7b7ad'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 3600; i++) {
      const tone = 150 + Math.floor(r() * 55)
      ctx.fillStyle = `rgba(${tone},${tone},${tone - 4},0.34)`
      ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2)
    }
    ctx.strokeStyle = 'rgba(48,48,42,0.62)'
    ctx.lineWidth = 6
    for (let x = 0; x <= w; x += 256) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    for (let y = 0; y <= h; y += 256) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(230,230,220,0.35)'
    ctx.lineWidth = 2
    for (let x = 256; x <= w; x += 256) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    for (let y = 256; y <= h; y += 256) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = `rgba(90,78,56,${0.025 + r() * 0.03})`
      ctx.beginPath()
      ctx.ellipse(r() * w, r() * h, 22 + r() * 48, 18 + r() * 34, r(), 0, Math.PI * 2)
      ctx.fill()
    }
  }, [3, 5])
}

function makeCardboardTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const r = seeded(47)
    ctx.fillStyle = '#a98b5b'
    ctx.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 5) {
      ctx.fillStyle = `rgba(70,52,28,${0.04 + r() * 0.05})`
      ctx.fillRect(0, y, w, 1)
    }
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = `rgba(92,70,40,${0.03 + r() * 0.06})`
      ctx.fillRect(r() * w, r() * h, 20 + r() * 90, 2 + r() * 8)
    }
    ctx.fillStyle = 'rgba(218,198,150,0.34)'
    ctx.fillRect(w / 2 - 18, 0, 36, h)
    ctx.strokeStyle = 'rgba(62,45,25,0.35)'
    ctx.lineWidth = 3
    ctx.strokeRect(4, 4, w - 8, h - 8)
  })
}

function makeScreenTexture() {
  return canvasTexture(512, 384, (ctx, w, h) => {
    ctx.fillStyle = '#04110a'
    ctx.fillRect(0, 0, w, h)
    const glow = ctx.createRadialGradient(w / 2, h / 2, 30, w / 2, h / 2, w * 0.62)
    glow.addColorStop(0, 'rgba(102,224,156,0.26)')
    glow.addColorStop(1, 'rgba(3,16,9,0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#73e7a2'
    ctx.font = 'bold 26px "IBM Plex Mono", monospace'
    ctx.fillText('NIGHT SHIFT 02:14', 34, 54)
    ctx.fillStyle = 'rgba(115,231,162,0.38)'
    ctx.fillRect(34, 72, w - 68, 2)
    ctx.font = '20px "IBM Plex Mono", monospace'
    const lines = [
      '> STOCKROOM 04',
      '> SERVICE DOOR  LOCKED',
      '> CAM 07  NO SIGNAL',
      '> LAST ENTRY  23:48',
      '> INVENTORY  ...',
    ]
    lines.forEach((line, index) => {
      ctx.fillStyle = index === 2 ? '#ffb86b' : '#8df2b6'
      ctx.fillText(line, 34, 116 + index * 38)
    })
    ctx.fillStyle = '#8df2b6'
    ctx.fillRect(34, 318, 12, 22)
    for (let y = 0; y < h; y += 5) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)'
      ctx.fillRect(0, y, w, 2)
    }
    ctx.strokeStyle = 'rgba(180,255,210,0.25)'
    ctx.lineWidth = 2
    ctx.strokeRect(6, 6, w - 12, h - 12)
  })
}

function makePosterTexture() {
  return canvasTexture(384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#d8d1b8'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#1f3f5a'
    ctx.fillRect(0, 0, w, 118)
    ctx.fillStyle = '#fff6d8'
    ctx.textAlign = 'center'
    ctx.font = 'bold 44px "Arial Narrow", Arial, sans-serif'
    ctx.fillText('SAFETY FIRST', w / 2, 58)
    ctx.font = 'bold 24px "Arial Narrow", Arial, sans-serif'
    ctx.fillText('NIGHT CREW', w / 2, 92)
    ctx.fillStyle = '#e0a12b'
    ctx.beginPath()
    ctx.arc(w / 2, 210, 58, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#1d1b18'
    ctx.beginPath()
    ctx.arc(w / 2, 210, 44, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#e0a12b'
    ctx.beginPath()
    ctx.moveTo(w / 2, 178)
    ctx.lineTo(w / 2 + 14, 218)
    ctx.lineTo(w / 2 - 14, 218)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#27231d'
    ctx.textAlign = 'left'
    ctx.font = '18px "IBM Plex Mono", monospace'
    const text = [
      '1. KEEP AISLES CLEAR',
      '2. LOCK THE SERVICE DOOR',
      '3. REPORT ALL NOISES',
      '4. DO NOT STAY AFTER 00:00',
    ]
    text.forEach((line, i) => ctx.fillText(line, 36, 318 + i * 36))
    ctx.strokeStyle = 'rgba(70,60,40,0.5)'
    ctx.lineWidth = 4
    ctx.strokeRect(8, 8, w - 16, h - 16)
  })
}

function makeClockTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const cx = w / 2
    const cy = h / 2
    ctx.fillStyle = '#dedbcb'
    ctx.beginPath()
    ctx.arc(cx, cy, 118, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#30343a'
    ctx.lineWidth = 12
    ctx.stroke()
    ctx.fillStyle = '#2a2d30'
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(angle)
      ctx.fillRect(-3, -112, i % 3 === 0 ? 8 : 4, i % 3 === 0 ? 22 : 12)
      ctx.restore()
    }
    ctx.strokeStyle = '#1d2024'
    ctx.lineWidth = 9
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx - 42, cy - 42)
    ctx.stroke()
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + 66, cy - 38)
    ctx.stroke()
    ctx.fillStyle = '#b33a2b'
    ctx.beginPath()
    ctx.arc(cx, cy, 9, 0, Math.PI * 2)
    ctx.fill()
  })
}

function makeWindowTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#050c17')
    sky.addColorStop(0.55, '#0c1a2b')
    sky.addColorStop(1, '#162331')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)
    const r = seeded(71)
    for (let i = 0; i < 18; i++) {
      const x = r() * w, y = 36 + r() * 190, radius = 40 + r() * 90
      const cloud = ctx.createRadialGradient(x, y, 2, x, y, radius)
      cloud.addColorStop(0, 'rgba(70,96,126,0.14)')
      cloud.addColorStop(1, 'rgba(70,96,126,0)')
      ctx.fillStyle = cloud
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
    }
    let x = 0
    while (x < w) {
      const bw = 24 + r() * 44
      const bh = 92 + r() * 165
      const top = h - bh
      ctx.fillStyle = `rgb(${8 + Math.floor(r() * 8)},${14 + Math.floor(r() * 10)},${24 + Math.floor(r() * 12)})`
      ctx.fillRect(x, top, bw, bh)
      if (r() < 0.4) ctx.fillRect(x + bw * 0.3, top - 6, 5, 6)
      for (let wy = top + 12; wy < h - 10; wy += 15) {
        for (let wx = x + 7; wx < x + bw - 8; wx += 11) {
          if (r() < 0.26) {
            ctx.fillStyle = r() < 0.72
              ? `rgba(238,196,112,${0.42 + r() * 0.42})`
              : `rgba(176,216,255,${0.34 + r() * 0.32})`
            ctx.fillRect(wx, wy, 4, 6)
          }
        }
      }
      x += bw + 2 + r() * 6
    }
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = `rgba(170,205,235,${0.06 + r() * 0.12})`
      ctx.lineWidth = 1
      const rx = r() * w, ry = r() * h
      ctx.beginPath()
      ctx.moveTo(rx, ry)
      ctx.lineTo(rx - 7, ry + 20 + r() * 28)
      ctx.stroke()
    }
  })
}

function makeWoodTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const r = seeded(37)
    ctx.fillStyle = '#7a6045'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 160; i++) {
      const y = r() * h
      const tone = 72 + Math.floor(r() * 56)
      ctx.strokeStyle = `rgba(${tone + 24},${tone + 10},${tone - 10},${0.12 + r() * 0.18})`
      ctx.lineWidth = 0.8 + r() * 2.6
      ctx.beginPath()
      ctx.moveTo(0, y)
      for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.018 + i * 0.7) * 3 + (r() - 0.5) * 3)
      ctx.stroke()
    }
    for (let i = 0; i < 5; i++) {
      const kx = r() * w, ky = r() * h
      ctx.strokeStyle = 'rgba(48,33,20,0.4)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(kx, ky, 26 + r() * 22, 8 + r() * 8, r() * Math.PI, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.ellipse(kx, ky, 13 + r() * 10, 4 + r() * 4, r() * Math.PI, 0, Math.PI * 2)
      ctx.stroke()
    }
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = `rgba(35,24,14,${0.05 + r() * 0.05})`
      ctx.fillRect(0, r() * h, w, 1 + r() * 3)
    }
  })
}

function makePaperTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d7d1be'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = 'rgba(46,44,38,0.72)'
    ctx.font = 'bold 15px "Arial Narrow", Arial, sans-serif'
    ctx.fillText('STOCKROOM LOG', 22, 34)
    ctx.strokeStyle = 'rgba(50,48,42,0.35)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(22, 44)
    ctx.lineTo(230, 44)
    ctx.stroke()
    for (let i = 0; i < 11; i++) {
      const y = 64 + i * 15
      ctx.fillStyle = 'rgba(52,49,42,0.55)'
      ctx.fillRect(22, y, 40 + ((i * 53) % 90), 3)
      if (i % 3 === 0) ctx.fillRect(150 + ((i * 29) % 50), y, 24, 3)
    }
    ctx.strokeStyle = 'rgba(110,76,42,0.22)'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(205, 208, 24, 0.3, Math.PI * 1.9)
    ctx.stroke()
  })
}

function makeHazardTexture() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#d6a62d'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#1c1b16'
    for (let x = -h; x < w + h; x += 56) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x + 26, 0)
      ctx.lineTo(x + 26 + h, h)
      ctx.lineTo(x + h, h)
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(40,38,30,0.24)'
    for (let i = 0; i < 20; i++) ctx.fillRect((i * 47) % w, (i * 29) % h, 18, 6)
  })
}

function makeServiceSignTexture() {
  return canvasTexture(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1e2528'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#aeb6b4'
    ctx.lineWidth = 6
    ctx.strokeRect(6, 6, w - 12, h - 12)
    ctx.fillStyle = '#e7e6d8'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 64px "Arial Narrow", Arial, sans-serif'
    ctx.fillText('SERVICE', w / 2, h / 2 + 4)
  })
}

/** Short real-world stockroom before the first noclip. Pure meshes, no new assets. */
export function createPrologue(audio: Mixer) {
  const scene = new T.Scene()
  scene.background = new T.Color('#0b0d10')
  scene.fog = new T.FogExp2(0x0b0d10, 0.022)
  scene.add(new T.HemisphereLight(0xd2e0f2, 0x2a2722, 0.82))
  scene.add(new T.AmbientLight(0xdde7ff, 0.28))

  const floorMap = makeConcreteTexture()
  const wallMap = makeWallTexture()
  const ceilingMap = makeCeilingTexture()
  const cardMap = makeCardboardTexture()
  const screenMap = makeScreenTexture()
  const posterMap = makePosterTexture()
  const clockMap = makeClockTexture()
  const windowMap = makeWindowTexture()
  const woodMap = makeWoodTexture()
  const paperMap = makePaperTexture()
  const hazardMap = makeHazardTexture()
  const serviceMap = makeServiceSignTexture()

  const concrete = new T.MeshStandardMaterial({
    color: floorMap ? '#ffffff' : '#747978', roughness: 0.88, metalness: 0.04,
    ...(floorMap ? { map: floorMap } : {}),
  })
  const wallMat = new T.MeshStandardMaterial({
    color: wallMap ? '#ffffff' : '#929997', roughness: 0.9, metalness: 0.02,
    ...(wallMap ? { map: wallMap } : {}),
  })
  const wallDark = new T.MeshStandardMaterial({ color: '#707675', roughness: 0.86, metalness: 0.05 })
  const ceilingMat = new T.MeshStandardMaterial({
    color: ceilingMap ? '#ffffff' : '#b7b7ad', roughness: 0.92, metalness: 0,
    ...(ceilingMap ? { map: ceilingMap } : {}),
  })
  const shelfMat = new T.MeshStandardMaterial({ color: '#3b4244', roughness: 0.54, metalness: 0.5 })
  const shelfEdge = new T.MeshStandardMaterial({ color: '#22282a', roughness: 0.5, metalness: 0.45 })
  const cardA = new T.MeshStandardMaterial({
    color: cardMap ? '#d8be93' : '#8d744d', roughness: 0.94, metalness: 0,
    ...(cardMap ? { map: cardMap } : {}),
  })
  const cardB = new T.MeshStandardMaterial({
    color: cardMap ? '#b99c70' : '#77613f', roughness: 0.96, metalness: 0,
    ...(cardMap ? { map: cardMap } : {}),
  })
  const cardC = new T.MeshStandardMaterial({
    color: cardMap ? '#ecd6ad' : '#a08a62', roughness: 0.94, metalness: 0,
    ...(cardMap ? { map: cardMap } : {}),
  })
  const tapeMat = new T.MeshStandardMaterial({ color: '#c6b086', roughness: 0.58, metalness: 0 })
  const labelMat = new T.MeshStandardMaterial({ color: '#e7e2d2', roughness: 0.88, metalness: 0 })
  const woodMat = new T.MeshStandardMaterial({
    color: woodMap ? '#d6c4a8' : '#8a6f4d', roughness: 0.86, metalness: 0.02,
    ...(woodMap ? { map: woodMap } : {}),
  })
  const deskMat = new T.MeshStandardMaterial({
    color: woodMap ? '#e2ceb2' : '#66503a', roughness: 0.8, metalness: 0.02,
    ...(woodMap ? { map: woodMap } : {}),
  })
  const deskEdge = new T.MeshStandardMaterial({
    color: woodMap ? '#b09678' : '#3f3124', roughness: 0.78, metalness: 0.04,
    ...(woodMap ? { map: woodMap } : {}),
  })
  const plastic = new T.MeshStandardMaterial({ color: '#24282a', roughness: 0.62, metalness: 0.06 })
  const caseMat = new T.MeshStandardMaterial({ color: '#77766c', roughness: 0.68, metalness: 0.12 })
  const keyCaseMat = new T.MeshStandardMaterial({ color: '#484740', roughness: 0.72, metalness: 0.06 })
  const keyMat = new T.MeshStandardMaterial({ color: '#d2ccb8', roughness: 0.82, metalness: 0 })
  const keyMatDark = new T.MeshStandardMaterial({ color: '#aaa592', roughness: 0.84, metalness: 0 })
  const mouseMat = new T.MeshStandardMaterial({ color: '#8f8d80', roughness: 0.76, metalness: 0.02 })
  const fabricMat = new T.MeshStandardMaterial({ color: '#39464d', roughness: 0.96, metalness: 0 })
  const coffeeMat = new T.MeshStandardMaterial({ color: '#2a1a12', roughness: 0.32, metalness: 0.02 })
  const metal = new T.MeshStandardMaterial({ color: '#7b8386', roughness: 0.46, metalness: 0.6 })
  const darkMetal = new T.MeshStandardMaterial({ color: '#363c3f', roughness: 0.5, metalness: 0.55 })
  const rubber = new T.MeshStandardMaterial({ color: '#131516', roughness: 0.9, metalness: 0 })
  const whitePaper = new T.MeshStandardMaterial({ color: '#d9d4c1', roughness: 0.95, metalness: 0 })
  const paperMat = new T.MeshStandardMaterial({
    color: paperMap ? '#ffffff' : '#d9d4c1', roughness: 0.95, metalness: 0,
    ...(paperMap ? { map: paperMap } : {}),
  })
  const greenLed = new T.MeshStandardMaterial({ color: '#163d26', emissive: '#6dff9e', emissiveIntensity: 1.4, roughness: 0.4 })
  const redMat = new T.MeshStandardMaterial({ color: '#8f2b22', roughness: 0.52, metalness: 0.3 })
  const screenMat = new T.MeshStandardMaterial({
    color: screenMap ? '#ffffff' : '#07120c',
    emissive: '#67d998',
    emissiveIntensity: 1.15,
    roughness: 0.28,
    ...(screenMap ? { map: screenMap, emissiveMap: screenMap } : {}),
  })
  const yellowWall = new T.MeshStandardMaterial({ color: '#d8c267', roughness: 0.92, metalness: 0, emissive: '#b9982b', emissiveIntensity: 0.32 })
  const yellowFloor = new T.MeshStandardMaterial({ color: '#8f7e45', roughness: 0.97, metalness: 0, emissive: '#80681c', emissiveIntensity: 0.2 })
  const windowMat = new T.MeshBasicMaterial({
    color: windowMap ? '#b7c6d8' : '#0d1c2d',
    ...(windowMap ? { map: windowMap } : {}),
  })

  const addBox = (
    w: number, h: number, d: number, mat: T.Material, x: number, y: number, z: number,
    parent: T.Object3D = scene,
  ) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  const addRoundedBox = (
    w: number, h: number, d: number, radius: number, mat: T.Material,
    x: number, y: number, z: number, parent: T.Object3D = scene, segments = 2,
  ) => {
    const mesh = new T.Mesh(new RoundedBoxGeometry(w, h, d, segments, radius), mat)
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  const addCylinder = (
    radiusTop: number, radiusBottom: number, height: number, segments: number, mat: T.Material,
    x: number, y: number, z: number, parent: T.Object3D = scene,
  ) => {
    const mesh = new T.Mesh(new T.CylinderGeometry(radiusTop, radiusBottom, height, segments), mat)
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  const addPlane = (
    w: number, h: number, mat: T.Material, x: number, y: number, z: number,
    ry = 0, rx = 0, parent: T.Object3D = scene,
  ) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), mat)
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, 0, 'YXZ')
    parent.add(mesh)
    return mesh
  }

  // Shell. The front wall has a service door hole the player can pass through.
  addBox(8.3, 0.32, 14.4, concrete, 0, -0.16, -2.0)
  addBox(8.3, 0.14, 14.4, ceilingMat, 0, 3.06, -2.0)
  addBox(0.18, 3.2, 14.4, wallMat, -4.1, 1.5, -2.0)
  // Right wall is split around the window opening. UVs stay in full-wall
  // coordinates so the panel grid lines up across all four pieces.
  const addRightWall = (zMin: number, zMax: number, yMin: number, yMax: number) => {
    const geo = new T.BoxGeometry(0.18, yMax - yMin, zMax - zMin)
    const pos = geo.getAttribute('position')
    const uv = geo.getAttribute('uv') as T.BufferAttribute
    const cy = (yMin + yMax) / 2
    const cz = (zMin + zMax) / 2
    for (let i = 0; i < pos.count; i++) {
      const py = pos.getY(i) + cy
      const pz = pos.getZ(i) + cz
      uv.setXY(i, (pz + 9.2) / 14.4, (py + 0.1) / 3.2)
    }
    uv.needsUpdate = true
    const mesh = new T.Mesh(geo, wallMat)
    mesh.position.set(4.1, cy, cz)
    scene.add(mesh)
  }
  addRightWall(-9.2, 5.2, -0.1, 1.24)
  addRightWall(-9.2, 5.2, 2.58, 3.1)
  addRightWall(-9.2, -0.23, 1.24, 2.58)
  addRightWall(1.33, 5.2, 1.24, 2.58)
  addBox(8.3, 3.2, 0.18, wallMat, 0, 1.5, 5.05)
  addBox(3.25, 3.2, 0.18, wallDark, -2.475, 1.5, -8.95)
  addBox(3.25, 3.2, 0.18, wallDark, 2.475, 1.5, -8.95)
  addBox(1.7, 1.05, 0.18, wallDark, 0, 2.675, -8.95)

  // Dark baseboards and a worn hazard strip in front of the service door.
  addBox(0.05, 0.16, 14.2, rubber, -4.0, 0.08, -2.0)
  addBox(0.05, 0.16, 14.2, rubber, 4.0, 0.08, -2.0)
  addBox(8.0, 0.16, 0.05, rubber, 0, 0.08, 4.94)
  addBox(3.1, 0.16, 0.05, rubber, -2.42, 0.08, -8.84)
  addBox(3.1, 0.16, 0.05, rubber, 2.42, 0.08, -8.84)
  if (hazardMap) {
    const hazardMat = new T.MeshStandardMaterial({ map: hazardMap, roughness: 0.84, metalness: 0.02, transparent: true, opacity: 0.76 })
    addPlane(2.0, 0.34, hazardMat, 0, 0.012, -8.25, 0, -Math.PI / 2)
  }

  // The yellow room beyond the door hints at where the fall leads.
  addBox(8.3, 0.2, 7.5, yellowFloor, 0, -0.35, -12.6)
  addBox(8.3, 0.14, 7.5, ceilingMat, 0, 3.02, -12.6)
  addBox(8.3, 3.4, 0.18, yellowWall, 0, 1.35, -16.2)
  addBox(0.18, 3.4, 7.5, yellowWall, -4.1, 1.35, -12.6)
  addBox(0.18, 3.4, 7.5, yellowWall, 4.1, 1.35, -12.6)
  const yellowLight = new T.PointLight(0xffe083, 2.6, 12, 1.5)
  yellowLight.position.set(0, 2.2, -11.8)
  scene.add(yellowLight)

  // Service door: frame, two leaves, kick plates, push bars, hinges and signs.
  const doorMat = new T.MeshStandardMaterial({ color: '#4f5a5f', roughness: 0.52, metalness: 0.42 })
  addBox(0.14, 2.24, 0.2, darkMetal, -0.89, 1.1, -8.88)
  addBox(0.14, 2.24, 0.2, darkMetal, 0.89, 1.1, -8.88)
  addBox(1.92, 0.14, 0.2, darkMetal, 0, 2.2, -8.88)
  addBox(0.82, 2.12, 0.08, doorMat, -0.43, 1.06, -9.0)
  addBox(0.82, 2.12, 0.08, doorMat, 0.43, 1.06, -9.0)
  addBox(0.04, 2.12, 0.11, darkMetal, 0, 1.06, -8.97)
  addBox(0.74, 0.28, 0.025, metal, -0.43, 0.2, -8.95)
  addBox(0.74, 0.28, 0.025, metal, 0.43, 0.2, -8.95)
  addCylinder(0.022, 0.022, 0.7, 10, metal, -0.43, 1.05, -8.91).rotation.z = Math.PI / 2
  addCylinder(0.022, 0.022, 0.7, 10, metal, 0.43, 1.05, -8.91).rotation.z = Math.PI / 2
  addCylinder(0.035, 0.035, 0.1, 10, darkMetal, -0.78, 1.72, -8.93)
  addCylinder(0.035, 0.035, 0.1, 10, darkMetal, -0.78, 0.42, -8.93)
  addCylinder(0.035, 0.035, 0.1, 10, darkMetal, 0.78, 1.72, -8.93)
  addCylinder(0.035, 0.035, 0.1, 10, darkMetal, 0.78, 0.42, -8.93)
  addBox(0.54, 0.09, 0.08, darkMetal, -0.52, 2.08, -8.9)
  addBox(0.34, 0.05, 0.06, metal, 0, 2.16, -8.93)
  const exitTexture = makeExitTexture()
  const exitMat = new T.MeshStandardMaterial({
    ...(exitTexture ? { map: exitTexture } : {}),
    color: '#ffffff',
    emissive: '#7bffb2',
    emissiveMap: exitTexture ?? null,
    emissiveIntensity: 1.25,
    roughness: 0.6,
  })
  const exitSign = addPlane(0.74, 0.28, exitMat, 0, 2.38, -8.835, 0)
  addBox(0.84, 0.34, 0.04, darkMetal, 0, 2.38, -8.872)
  if (serviceMap) {
    const serviceMat = new T.MeshStandardMaterial({ map: serviceMap, roughness: 0.7, metalness: 0.1, emissive: '#ffffff', emissiveMap: serviceMap, emissiveIntensity: 0.12 })
    addPlane(0.66, 0.22, serviceMat, 0, 2.68, -8.84, 0)
  }
  const exitLight = new T.PointLight(0x76ffb0, 0.95, 4.5, 1.8)
  exitLight.position.set(0, 2.15, -8.2)
  scene.add(exitLight)

  // A torn panel on the right wall shows yellow wallpaper behind the store.
  addBox(0.08, 1.9, 0.92, darkMetal, 4.0, 1.42, -7.7)
  addBox(0.07, 1.76, 0.8, new T.MeshStandardMaterial({ color: '#151413', roughness: 1 }), 3.99, 1.42, -7.7)
  const peeking = addPlane(0.62, 1.5, yellowWall, 3.94, 1.42, -7.7, -Math.PI / 2)
  peeking.scale.set(0.94, 1, 1)
  addBox(0.05, 1.78, 0.05, woodMat, 3.9, 1.42, -8.15)
  addBox(0.05, 1.78, 0.05, woodMat, 3.9, 1.42, -7.25)

  // Overhead fixtures with metal housings.
  const fixtures: Array<{ light: T.PointLight; panel: T.Mesh; base: number }> = []
  for (const z of [2.4, -2.2, -6.6]) {
    const housing = addBox(2.35, 0.09, 0.48, darkMetal, 0, 2.96, z)
    housing.position.y = 2.95
    const fixtureMat = new T.MeshStandardMaterial({ color: '#e4ebf2', emissive: '#cfdcff', emissiveIntensity: 1.85, roughness: 0.36 })
    const panelMesh = addBox(2.12, 0.035, 0.32, fixtureMat, 0, 2.89, z)
    addBox(0.06, 0.12, 0.06, metal, -0.92, 3.02, z)
    addBox(0.06, 0.12, 0.06, metal, 0.92, 3.02, z)
    const light = new T.PointLight(0xdde7ff, z === -6.6 ? 1.7 : 2.05, 10.5, 1.55)
    light.position.set(0, 2.58, z)
    scene.add(light)
    fixtures.push({ light, panel: panelMesh, base: light.intensity })
  }

  // Exposed ceiling conduit, brackets and sprinkler heads.
  for (const x of [-3.76, 3.76]) {
    const pipe = addCylinder(0.035, 0.035, 13.8, 8, metal, x, 2.78, -2.0)
    pipe.rotation.x = Math.PI / 2
    for (let z = -8; z <= 4; z += 2.4) addBox(0.18, 0.1, 0.05, darkMetal, x, 2.86, z)
  }
  for (const z of [0.2, -3.8, -7.7]) {
    addCylinder(0.025, 0.025, 0.09, 8, metal, 1.7, 2.88, z)
    addCylinder(0.06, 0.04, 0.05, 8, redMat, 1.7, 2.82, z)
  }
  for (const x of [-1.8, 1.8]) {
    const vent = addBox(0.9, 0.05, 0.34, darkMetal, x, 2.96, -4.4)
    for (let i = 0; i < 6; i++) addBox(0.78, 0.02, 0.025, metal, x, 2.93, -4.54 + i * 0.055)
    vent.receiveShadow = false
  }

  // Recessed window with night city, glass and half-open blinds on the right wall.
  const windowGroup = new T.Group()
  windowGroup.position.set(4.0, 0, 0.55)
  scene.add(windowGroup)
  const glassMat = new T.MeshBasicMaterial({
    color: '#8fb4e0', transparent: true, opacity: 0.06, depthWrite: false,
  })
  addPlane(1.68, 1.48, windowMat, 0.27, 1.91, 0, -Math.PI / 2, 0, windowGroup)
  addPlane(1.56, 1.34, glassMat, 0.17, 1.91, 0, -Math.PI / 2, 0, windowGroup)
  addBox(0.16, 1.56, 0.075, darkMetal, -0.02, 1.91, -0.79, windowGroup)
  addBox(0.16, 1.56, 0.075, darkMetal, -0.02, 1.91, 0.79, windowGroup)
  addBox(0.16, 0.08, 1.65, darkMetal, -0.02, 2.61, 0, windowGroup)
  addBox(0.26, 0.09, 1.76, woodMat, -0.03, 1.2, 0, windowGroup)
  addBox(0.07, 1.34, 0.055, darkMetal, 0.13, 1.91, 0, windowGroup)
  const blindMat = new T.MeshStandardMaterial({ color: '#cfcbbb', roughness: 0.92, metalness: 0, side: T.DoubleSide })
  const blindDark = new T.MeshStandardMaterial({ color: '#8d8a7d', roughness: 0.75, metalness: 0.1 })
  const blindCord = new T.MeshStandardMaterial({ color: '#dedbcb', roughness: 0.8 })
  addBox(0.08, 0.05, 1.54, blindDark, 0.085, 2.54, 0, windowGroup)
  for (let i = 0; i < 8; i++) {
    const slat = addBox(0.05, 0.02, 1.46, blindMat, 0.085, 1.73 + i * 0.102, 0, windowGroup)
    slat.rotation.z = 0.48
  }
  addBox(0.055, 0.03, 1.46, blindDark, 0.085, 1.69, 0, windowGroup)
  for (const z of [-0.33, 0.33]) addCylinder(0.0035, 0.0035, 0.86, 6, blindCord, 0.1, 2.11, z, windowGroup)
  addCylinder(0.004, 0.004, 1.3, 6, blindCord, 0.055, 1.86, 0.61, windowGroup)
  addCylinder(0.012, 0.012, 0.055, 8, plastic, 0.055, 1.22, 0.61, windowGroup)
  const windowLight = new T.PointLight(0x8fb7ff, 0.38, 4.5, 1.9)
  windowLight.position.set(3.5, 1.9, 0.55)
  scene.add(windowLight)

  // Low stock cabinet under the window.
  const cabinetMat = new T.MeshStandardMaterial({ color: '#4a5356', roughness: 0.68, metalness: 0.28 })
  const cabinetDoor = new T.MeshStandardMaterial({ color: '#566166', roughness: 0.72, metalness: 0.22 })
  addBox(0.6, 0.78, 1.56, cabinetMat, 3.68, 0.39, 0.55)
  addBox(0.64, 0.045, 1.64, woodMat, 3.67, 0.8, 0.55)
  for (const z of [0.16, 0.94]) {
    addBox(0.025, 0.7, 0.72, cabinetDoor, 3.37, 0.4, z)
    addBox(0.02, 0.14, 0.025, metal, 3.35, 0.48, z + (z < 0.5 ? 0.26 : -0.26))
  }
  for (const z of [-0.16, 1.26]) for (const x of [3.44, 3.92]) addCylinder(0.03, 0.03, 0.06, 8, rubber, x, 0.03, z)

  // Wall clock, safety poster, breaker panel and fire extinguisher.
  const clockMat = new T.MeshStandardMaterial({
    ...(clockMap ? { map: clockMap } : {}), color: clockMap ? '#ffffff' : '#dedbcb', roughness: 0.72,
  })
  addBox(0.08, 0.66, 0.66, darkMetal, -4.0, 2.28, 1.95)
  addPlane(0.56, 0.56, clockMat, -3.955, 2.28, 1.95, Math.PI / 2)
  const posterMat = new T.MeshStandardMaterial({
    ...(posterMap ? { map: posterMap } : {}), color: posterMap ? '#ffffff' : '#d8d1b8', roughness: 0.86,
  })
  addBox(0.06, 0.86, 0.66, darkMetal, 4.0, 1.72, -1.65)
  addPlane(0.56, 0.76, posterMat, 3.965, 1.72, -1.65, -Math.PI / 2)
  addBox(0.12, 0.72, 0.54, darkMetal, -4.0, 1.45, -0.7)
  addBox(0.04, 0.64, 0.46, new T.MeshStandardMaterial({ color: '#7f8889', roughness: 0.55, metalness: 0.3 }), -3.94, 1.45, -0.7)
  addBox(0.035, 0.05, 0.16, metal, -3.91, 1.45, -0.7)
  addBox(0.05, 0.18, 0.24, new T.MeshStandardMaterial({ color: '#d6b132', roughness: 0.8 }), -3.92, 1.72, -0.7)
  for (const z of [-0.83, -0.7, -0.57]) addBox(0.025, 0.05, 0.025, greenLed, -3.9, 1.82, z)
  addCylinder(0.075, 0.075, 0.42, 12, redMat, 3.95, 1.25, -8.15)
  addCylinder(0.035, 0.045, 0.09, 8, darkMetal, 3.95, 1.52, -8.15)
  addBox(0.05, 0.08, 0.18, darkMetal, 3.98, 1.34, -8.15)
  addCylinder(0.015, 0.015, 0.25, 6, rubber, 3.88, 1.3, -8.15).rotation.z = 0.5

  // Metal shelving with cross braces, lip edges and stock.
  const addShelf = (x: number, z: number, depth: number, yaw = 0) => {
    const group = new T.Group()
    group.position.set(x, 0, z)
    group.rotation.y = yaw
    scene.add(group)
    for (const y of [0.28, 0.95, 1.62, 2.25]) {
      addBox(0.82, 0.045, depth, shelfMat, 0, y, 0, group)
      addBox(0.04, 0.07, depth + 0.02, shelfEdge, 0.42, y - 0.01, 0, group)
      addBox(0.04, 0.07, depth + 0.02, shelfEdge, -0.42, y - 0.01, 0, group)
    }
    for (const px of [-0.38, 0.38]) {
      for (const pz of [-depth / 2 + 0.05, depth / 2 - 0.05]) {
        addBox(0.06, 2.48, 0.06, shelfMat, px, 1.24, pz, group)
        addBox(0.16, 0.035, 0.16, shelfEdge, px, 0.02, pz, group)
      }
    }
    const braceLen = Math.hypot(2.2, depth - 0.2)
    const angle = Math.atan2(2.2, depth - 0.2)
    for (const px of [-0.39, 0.39]) {
      const brace = addBox(0.03, 0.03, braceLen, shelfEdge, px, 1.25, 0, group)
      brace.rotation.x = -angle
      const cross = addBox(0.03, 0.03, braceLen, shelfEdge, px, 1.25, 0, group)
      cross.rotation.x = angle
    }
    return group
  }
  addShelf(-3.15, -4.25, 4.7)
  addShelf(3.15, -5.15, 3.9)

  // Deterministic box stacks on shelves and floor, with tape and shipping labels.
  const boxMats = [cardA, cardB, cardC]
  let seed = 7
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const addCarton = (x: number, baseY: number, z: number, w: number, h: number, d: number, mat: T.Material) => {
    const carton = addBox(w, h, d, mat, x, baseY + h / 2, z)
    carton.rotation.y = (rand() - 0.5) * 0.22
    addBox(w * 0.17, 0.008, d + 0.008, tapeMat, 0, h / 2 + 0.005, 0, carton)
    const labelW = w * (0.24 + rand() * 0.1)
    const labelD = d * (0.22 + rand() * 0.08)
    addBox(labelW, 0.006, labelD, labelMat, w * 0.2, h / 2 + 0.008, d * 0.14, carton)
    addBox(labelW * 0.5, 0.008, labelD * 0.2, darkMetal, w * 0.2, h / 2 + 0.012, d * 0.1, carton)
    return carton
  }
  const addBoxStack = (x: number, baseY: number, z: number, count: number, spread = 0.22) => {
    let y = baseY
    for (let i = 0; i < count; i++) {
      const w = 0.46 + rand() * 0.22
      const h = 0.3 + rand() * 0.14
      const d = 0.4 + rand() * 0.16
      addCarton(
        x + (rand() - 0.5) * spread,
        y,
        z + (rand() - 0.5) * spread * 1.3,
        w, h, d,
        boxMats[Math.floor(rand() * boxMats.length)],
      )
      y += h + 0.012
    }
  }
  for (const z of [-6.2, -5.1, -4.0, -2.9]) addBoxStack(-3.15, 1.66, z, 1, 0.12)
  for (const z of [-6.5, -5.3, -4.1]) addBoxStack(3.15, 1.66, z, 1, 0.12)
  for (const z of [-6.2, -4.9, -3.6]) addBoxStack(-3.15, 0.31, z, 1, 0.12)
  for (const z of [-6.1, -4.5]) addBoxStack(-3.15, 1.0, z, 1, 0.14)
  for (const z of [-6.4, -5.1, -3.8]) addBoxStack(3.15, 0.31, z, 1, 0.12)
  for (const z of [-6.2, -4.4]) addBoxStack(3.15, 1.0, z, 1, 0.14)
  for (const z of [-7.1, -3.3]) addBoxStack(-3.2, 2.29, z, 1, 0.12)
  for (const z of [-6.6, -4.0]) addBoxStack(3.2, 2.29, z, 1, 0.12)
  addBoxStack(-2.75, 0, 2.45, 2, 0.08)
  addBoxStack(1.05, 0, 4.55, 2, 0.08)
  addBoxStack(-2.9, 0, -1.35, 1, 0.05)
  addCarton(3.7, 0.825, 0.2, 0.5, 0.26, 0.46, cardA)
  addCarton(3.66, 0.825, 0.82, 0.44, 0.3, 0.5, cardC)

  // Pallet helper and shrink-wrapped stock near the service door.
  const addPallet = (x: number, z: number, rot = 0) => {
    const group = new T.Group()
    group.position.set(x, 0, z)
    group.rotation.y = rot
    scene.add(group)
    for (const px of [-0.45, 0, 0.45]) addBox(0.12, 0.09, 0.78, woodMat, px, 0.055, 0, group)
    for (const pz of [-0.32, 0, 0.32]) addBox(1.05, 0.035, 0.12, woodMat, 0, 0.125, pz, group)
    for (const pz of [-0.34, -0.11, 0.11, 0.34]) addBox(1.05, 0.025, 0.14, woodMat, 0, 0.17, pz, group)
    return group
  }
  addPallet(1.45, -7.45)
  addPallet(-1.35, -7.75, 0.16)
  addCarton(1.4, 0.185, -7.42, 0.52, 0.38, 0.44, cardA)
  addCarton(1.48, 0.57, -7.48, 0.48, 0.32, 0.4, cardB)
  addCarton(-1.35, 0.185, -7.75, 0.48, 0.36, 0.42, cardC)
  addCarton(-1.4, 0.55, -7.72, 0.42, 0.3, 0.38, cardA)
  const wrapMat = new T.MeshStandardMaterial({ color: '#bfd1d8', roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.2, depthWrite: false })
  addBox(0.62, 0.84, 0.54, wrapMat, 1.44, 0.58, -7.46)
  addCarton(2.02, 0, -8.0, 0.52, 0.42, 0.42, cardA)
  addCarton(2.0, 0.43, -8.02, 0.5, 0.38, 0.4, cardB)
  addCarton(2.05, 0, -8.45, 0.46, 0.36, 0.38, cardC)

  // Hand truck parked by the exit.
  const truck = new T.Group()
  truck.position.set(3.0, 0, -8.15)
  truck.rotation.y = -0.18
  scene.add(truck)
  for (const px of [-0.18, 0.18]) {
    addCylinder(0.022, 0.022, 1.26, 8, metal, px, 0.7, -0.12, truck)
    addBox(0.035, 0.035, 0.34, metal, px, 0.09, 0.02, truck)
  }
  for (const py of [0.35, 0.75, 1.12]) addBox(0.38, 0.03, 0.03, darkMetal, 0, py, -0.12, truck)
  addBox(0.44, 0.035, 0.3, darkMetal, 0, 0.045, 0.02, truck)
  addBox(0.48, 0.035, 0.04, redMat, 0, 1.31, -0.12, truck)
  for (const px of [-0.26, 0.26]) {
    const wheel = addCylinder(0.13, 0.13, 0.055, 14, rubber, px, 0.14, -0.16, truck)
    wheel.rotation.z = Math.PI / 2
    const hub = addCylinder(0.045, 0.045, 0.065, 10, metal, px, 0.14, -0.16, truck)
    hub.rotation.z = Math.PI / 2
  }

  // Desk with drawers, CRT workstation, keyboard, tower, lamp and stationery.
  const deskX = 2.6
  const deskZ = 3.0
  addRoundedBox(1.72, 0.07, 0.9, 0.015, deskMat, deskX, 0.84, deskZ)
  addBox(1.76, 0.03, 0.94, deskEdge, deskX, 0.8, deskZ)
  addRoundedBox(0.07, 0.77, 0.82, 0.012, deskMat, 1.87, 0.4, deskZ)
  addRoundedBox(0.5, 0.75, 0.84, 0.015, deskEdge, 3.18, 0.4, deskZ)
  for (let i = 0; i < 3; i++) {
    const y = 0.19 + i * 0.24
    addRoundedBox(0.42, 0.21, 0.035, 0.012, deskMat, 3.18, y, 3.44)
    addRoundedBox(0.18, 0.022, 0.024, 0.008, metal, 3.18, y + 0.045, 3.462)
  }
  addBox(1.12, 0.3, 0.05, deskMat, 2.62, 0.62, 2.62)
  for (const [x, z] of [[1.87, 2.65], [1.87, 3.35], [3.0, 2.65], [3.0, 3.35], [3.36, 2.65], [3.36, 3.35]]) addCylinder(0.035, 0.035, 0.03, 8, rubber, x, 0.015, z)
  // Cable grommet on the desk top.
  addCylinder(0.04, 0.04, 0.006, 16, darkMetal, 2.88, 0.878, 2.68)
  addCylinder(0.027, 0.027, 0.007, 16, rubber, 2.88, 0.879, 2.68)

  // Rounded CRT monitor with bezel, vents, stand and cable.
  const monitorX = 2.45
  const monitorZ = 2.93
  const screenZ = monitorZ + 0.173
  addRoundedBox(0.44, 0.035, 0.3, 0.02, caseMat, monitorX, 0.894, monitorZ, scene, 2)
  addRoundedBox(0.16, 0.08, 0.14, 0.02, caseMat, monitorX, 0.945, monitorZ, scene, 2)
  addCylinder(0.095, 0.105, 0.022, 16, darkMetal, monitorX, 0.99, monitorZ)
  addRoundedBox(0.58, 0.44, 0.34, 0.045, caseMat, monitorX, 1.145, monitorZ, scene, 3)
  addRoundedBox(0.44, 0.32, 0.24, 0.035, caseMat, monitorX, 1.145, monitorZ - 0.2, scene, 2)
  for (let i = 0; i < 5; i++) addBox(0.3, 0.008, 0.024, darkMetal, monitorX, 1.367, monitorZ - 0.08 + i * 0.04)
  for (let i = 0; i < 4; i++) addBox(0.22, 0.012, 0.008, darkMetal, monitorX, 1.24 - i * 0.035, monitorZ - 0.325)
  addPlane(0.45, 0.335, new T.MeshStandardMaterial({ color: '#1b1f1d', roughness: 0.7 }), monitorX, 1.145, monitorZ + 0.171, 0)
  addPlane(0.4, 0.285, screenMat, monitorX, 1.145, screenZ, 0)
  addRoundedBox(0.54, 0.06, 0.032, 0.012, caseMat, monitorX, 1.3175, monitorZ + 0.18, scene, 2)
  addRoundedBox(0.54, 0.065, 0.032, 0.012, caseMat, monitorX, 0.97, monitorZ + 0.18, scene, 2)
  addRoundedBox(0.055, 0.285, 0.032, 0.01, caseMat, monitorX - 0.2275, 1.145, monitorZ + 0.18, scene, 2)
  addRoundedBox(0.055, 0.285, 0.032, 0.01, caseMat, monitorX + 0.2275, 1.145, monitorZ + 0.18, scene, 2)
  const bezelZ = monitorZ + 0.197
  addBox(0.13, 0.022, 0.006, labelMat, monitorX - 0.02, 0.968, bezelZ)
  const monitorLed = addBox(0.018, 0.012, 0.008, greenLed, monitorX + 0.225, 0.965, bezelZ)
  addCylinder(0.013, 0.013, 0.008, 10, darkMetal, monitorX + 0.19, 0.965, bezelZ).rotation.x = Math.PI / 2
  const sticky = addPlane(0.06, 0.06, new T.MeshStandardMaterial({ color: '#d8c16a', roughness: 0.92 }), monitorX - 0.185, 0.978, bezelZ + 0.002, 0, 0)
  sticky.rotation.z = 0.09
  monitorLed.receiveShadow = false
  const monitorCable = new T.Mesh(
    new T.TubeGeometry(new T.CatmullRomCurve3([
      new T.Vector3(monitorX, 1.06, monitorZ - 0.32),
      new T.Vector3(monitorX + 0.08, 0.9, monitorZ - 0.36),
      new T.Vector3(2.7, 0.88, 2.62),
      new T.Vector3(2.88, 0.885, 2.68),
      new T.Vector3(2.88, 0.72, 2.68),
      new T.Vector3(2.78, 0.52, 2.78),
    ]), 26, 0.007, 5, false),
    rubber,
  )
  scene.add(monitorCable)
  const screenLight = new T.PointLight(0x77e5a0, 0.65, 2.6, 1.9)
  screenLight.position.set(monitorX, 1.15, monitorZ + 0.38)
  scene.add(screenLight)

  // Keyboard with rounded keycaps and a routed cable.
  const keyboardX = 2.42
  const keyboardZ = 3.26
  addRoundedBox(0.52, 0.026, 0.2, 0.012, keyCaseMat, keyboardX, 0.894, keyboardZ, scene, 2)
  for (const z of [-0.065, 0.065]) for (const x of [-0.22, 0.22]) {
    addCylinder(0.012, 0.012, 0.012, 8, rubber, keyboardX + x, 0.878, keyboardZ + z)
  }
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 11; col++) {
      if (row === 3 && col >= 3 && col <= 7) continue
      const mat = col === 0 || col === 10 ? keyMatDark : keyMat
      addRoundedBox(0.032, 0.014, 0.03, 0.005, mat, 2.19 + col * 0.043, 0.914, 3.197 + row * 0.036, scene, 1)
    }
  }
  addRoundedBox(0.16, 0.014, 0.03, 0.005, keyMat, keyboardX, 0.914, 3.305, scene, 1)
  const keyboardCable = new T.Mesh(
    new T.TubeGeometry(new T.CatmullRomCurve3([
      new T.Vector3(keyboardX + 0.2, 0.905, keyboardZ - 0.09),
      new T.Vector3(2.68, 0.886, 3.06),
      new T.Vector3(2.8, 0.879, 2.84),
      new T.Vector3(2.88, 0.885, 2.68),
      new T.Vector3(2.88, 0.74, 2.68),
    ]), 22, 0.0055, 5, false),
    rubber,
  )
  scene.add(keyboardCable)

  // Mouse, pad, mug, papers, clipboard and pen.
  addRoundedBox(0.34, 0.008, 0.25, 0.01, new T.MeshStandardMaterial({ color: '#2d3236', roughness: 0.9 }), 2.95, 0.879, 3.25)
  const mouseBody = new T.Mesh(new T.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mouseMat)
  mouseBody.scale.set(0.046, 0.032, 0.078)
  mouseBody.position.set(2.95, 0.884, 3.25)
  scene.add(mouseBody)
  addBox(0.0035, 0.003, 0.05, darkMetal, 2.95, 0.9155, 3.232)
  addCylinder(0.009, 0.009, 0.016, 10, darkMetal, 2.95, 0.912, 3.207).rotation.z = Math.PI / 2
  const mouseCable = new T.Mesh(
    new T.TubeGeometry(new T.CatmullRomCurve3([
      new T.Vector3(2.95, 0.892, 3.174),
      new T.Vector3(2.93, 0.881, 3.04),
      new T.Vector3(2.89, 0.88, 2.82),
      new T.Vector3(2.88, 0.885, 2.68),
      new T.Vector3(2.88, 0.76, 2.68),
    ]), 18, 0.0045, 5, false),
    rubber,
  )
  scene.add(mouseCable)
  const mugMat = new T.MeshStandardMaterial({ color: '#34434a', roughness: 0.58, metalness: 0.08 })
  const mugSideMat = new T.MeshStandardMaterial({ color: '#34434a', roughness: 0.58, metalness: 0.08, side: T.DoubleSide })
  const mugX = 3.2
  const mugZ = 2.94
  const mugSide = new T.Mesh(new T.CylinderGeometry(0.045, 0.04, 0.1, 20, 1, true), mugSideMat)
  mugSide.position.set(mugX, 0.925, mugZ)
  scene.add(mugSide)
  addCylinder(0.041, 0.04, 0.01, 20, mugMat, mugX, 0.88, mugZ)
  const mugRim = new T.Mesh(new T.TorusGeometry(0.045, 0.0035, 8, 20), mugMat)
  mugRim.rotation.x = Math.PI / 2
  mugRim.position.set(mugX, 0.975, mugZ)
  scene.add(mugRim)
  const coffee = new T.Mesh(new T.CircleGeometry(0.041, 20), coffeeMat)
  coffee.rotation.x = -Math.PI / 2
  coffee.position.set(mugX, 0.966, mugZ)
  scene.add(coffee)
  const mugHandle = new T.Mesh(new T.TorusGeometry(0.03, 0.007, 8, 16, Math.PI), mugMat)
  mugHandle.position.set(mugX + 0.045, 0.928, mugZ)
  mugHandle.rotation.z = -Math.PI / 2
  scene.add(mugHandle)
  const clipboard = addRoundedBox(0.3, 0.012, 0.22, 0.006, deskEdge, 3.08, 0.881, 2.86, scene, 2)
  clipboard.rotation.y = 0.2
  addPlane(0.25, 0.19, paperMat, 3.08, 0.888, 2.86, 0.2, -Math.PI / 2)
  const clip = addBox(0.09, 0.018, 0.035, metal, 3.075, 0.895, 2.75)
  clip.rotation.y = 0.2
  const pen = addCylinder(0.006, 0.006, 0.16, 8, new T.MeshStandardMaterial({ color: '#2a3a52', roughness: 0.5 }), 3.14, 0.889, 3.0)
  pen.rotation.z = Math.PI / 2
  pen.rotation.y = 0.35
  const sheetA = addBox(0.21, 0.003, 0.3, whitePaper, 2.96, 0.878, 2.78)
  sheetA.rotation.y = -0.12
  const sheetB = addBox(0.21, 0.003, 0.3, whitePaper, 2.97, 0.882, 2.77)
  sheetB.rotation.y = 0.08
  addPlane(0.21, 0.3, paperMat, 2.97, 0.884, 2.77, 0.08, -Math.PI / 2)

  // Tower PC on the floor under the clear side of the desk.
  const towerX = 2.72
  const towerZ = 2.95
  addRoundedBox(0.24, 0.5, 0.46, 0.018, caseMat, towerX, 0.26, towerZ, scene, 2)
  for (const x of [-0.09, 0.09]) for (const z of [-0.18, 0.18]) {
    addCylinder(0.022, 0.022, 0.025, 8, rubber, towerX + x, 0.012, towerZ + z)
  }
  addRoundedBox(0.2, 0.055, 0.02, 0.006, darkMetal, towerX, 0.455, towerZ + 0.232, scene, 1)
  addRoundedBox(0.2, 0.05, 0.02, 0.006, new T.MeshStandardMaterial({ color: '#555b5d', roughness: 0.5, metalness: 0.3 }), towerX, 0.385, towerZ + 0.232, scene, 1)
  addRoundedBox(0.16, 0.035, 0.02, 0.006, metal, towerX, 0.325, towerZ + 0.232, scene, 1)
  addBox(0.04, 0.018, 0.012, greenLed, towerX + 0.075, 0.15, towerZ + 0.234)
  addCylinder(0.012, 0.012, 0.012, 10, rubber, towerX - 0.075, 0.15, towerZ + 0.234).rotation.x = Math.PI / 2
  for (let i = 0; i < 6; i++) addBox(0.14, 0.01, 0.01, darkMetal, towerX, 0.2 + i * 0.025, towerZ + 0.234)

  // Articulated desk lamp with a warm bulb.
  addCylinder(0.11, 0.12, 0.025, 16, darkMetal, 1.98, 0.89, 2.78)
  addCylinder(0.014, 0.014, 0.34, 8, metal, 1.98, 1.06, 2.78).rotation.z = 0.32
  addCylinder(0.014, 0.014, 0.3, 8, metal, 2.14, 1.28, 2.78).rotation.z = -0.72
  const lampShadeMat = darkMetal.clone()
  lampShadeMat.side = T.DoubleSide
  const shade = new T.Mesh(new T.ConeGeometry(0.12, 0.18, 16, 1, true), lampShadeMat)
  shade.position.set(2.27, 1.36, 2.78)
  shade.rotation.z = -0.55
  scene.add(shade)
  const bulb = new T.Mesh(new T.SphereGeometry(0.035, 10, 8), new T.MeshStandardMaterial({ color: '#ffe2a8', emissive: '#ffcb7a', emissiveIntensity: 1.7, roughness: 0.4 }))
  bulb.position.set(2.29, 1.32, 2.78)
  scene.add(bulb)
  const lampLight = new T.PointLight(0xffd08a, 0.75, 2.5, 2.0)
  lampLight.position.set(2.28, 1.24, 2.78)
  scene.add(lampLight)

  // Office chair in front of the desk.
  const chair = new T.Group()
  chair.position.set(2.55, 0, 3.82)
  scene.add(chair)
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5 + 0.3
    const arm = addBox(0.34, 0.04, 0.055, plastic, Math.cos(a) * 0.16, 0.085, Math.sin(a) * 0.16, chair)
    arm.rotation.y = -a
    const caster = addCylinder(0.05, 0.05, 0.04, 10, rubber, Math.cos(a) * 0.31, 0.065, Math.sin(a) * 0.31, chair)
    caster.rotation.z = Math.PI / 2
    addCylinder(0.018, 0.018, 0.07, 6, darkMetal, Math.cos(a) * 0.31, 0.115, Math.sin(a) * 0.31, chair)
  }
  addCylinder(0.045, 0.055, 0.2, 12, plastic, 0, 0.2, 0, chair)
  addCylinder(0.032, 0.032, 0.28, 12, metal, 0, 0.36, 0, chair)
  addRoundedBox(0.42, 0.04, 0.42, 0.02, plastic, 0, 0.45, 0, chair, 2)
  addRoundedBox(0.48, 0.085, 0.46, 0.03, fabricMat, 0, 0.515, 0, chair, 2)
  const backSupport = addBox(0.06, 0.26, 0.04, plastic, 0, 0.66, 0.19, chair)
  backSupport.rotation.x = -0.15
  const backrest = addRoundedBox(0.46, 0.5, 0.075, 0.035, fabricMat, 0, 0.88, 0.22, chair, 2)
  backrest.rotation.x = -0.1
  for (const side of [-1, 1]) {
    addBox(0.035, 0.22, 0.035, plastic, side * 0.27, 0.6, 0.02, chair)
    addRoundedBox(0.07, 0.035, 0.3, 0.015, plastic, side * 0.27, 0.73, 0.02, chair, 2)
  }

  // Extra office clutter: waste bin, coiled cable and a wall calendar.
  addCylinder(0.18, 0.14, 0.42, 12, darkMetal, 1.65, 0.21, 3.35)
  const coil = new T.Mesh(new T.TorusGeometry(0.09, 0.012, 6, 18), rubber)
  coil.position.set(3.27, 0.889, 2.67)
  coil.rotation.x = Math.PI / 2
  scene.add(coil)
  addBox(0.02, 0.56, 0.42, darkMetal, -3.99, 1.62, 3.05)
  addBox(0.025, 0.48, 0.34, whitePaper, -3.97, 1.64, 3.05)
  addBox(0.03, 0.08, 0.34, redMat, -3.965, 1.84, 3.05)

  // Local state.
  let x = 0
  let z = 3.85
  let stride = 0
  let stepIndex = 0
  let falling = 0
  let doorCue = false
  let fallCue = false

  function blocked(nx: number, nz: number) {
    if (nx < ROOM.minX || nx > ROOM.maxX) return true
    if (nz > ROOM.maxZ || nz < ROOM.minZ) return true
    if (nz < -8.45 && nz > -9.55 && Math.abs(nx) > ROOM.doorHalf) return true
    for (const item of OBSTACLES) {
      if (Math.abs(nx - item.x) < item.hw + 0.28 && Math.abs(nz - item.z) < item.hd + 0.28) return true
    }
    return false
  }

  function reset() {
    x = 0
    z = 3.85
    stride = 0
    stepIndex = 0
    falling = 0
    doorCue = false
    fallCue = false
  }

  function update(camera: T.PerspectiveCamera, input: PrologueInput): PrologueResult {
    const { dt, time } = input
    const flicker = !reducedFlashes() && Math.sin(time * 19.3) * Math.sin(time * 7.1) > 0.72
    for (const [index, fixture] of fixtures.entries()) {
      const flickering = index === fixtures.length - 1 && flicker
      fixture.light.intensity = fixture.base * (flickering ? 0.35 : 1)
      ;(fixture.panel.material as T.MeshStandardMaterial).emissiveIntensity = flickering ? 0.5 : 1.85
    }
    exitLight.intensity = 0.9 + Math.sin(time * 2.4) * 0.08
    const screenPulse = reducedFlashes() ? 1.15 : 1.12 + Math.sin(time * 17.3) * 0.05 + Math.sin(time * 4.1) * 0.025
    screenMat.emissiveIntensity = screenPulse
    screenLight.intensity = 0.58 + Math.sin(time * 5.2) * 0.04

    if (falling > 0) {
      falling += dt
      const k = Math.min(1, falling / FALL_TIME)
      const drop = k * k * 5.4
      camera.position.set(x, ROOM.eye - drop, z)
      camera.rotation.set(input.pitch - k * 0.42, input.yaw + k * 0.12, k * 0.38, 'YXZ')
      return { done: falling >= FALL_TIME, falling: true }
    }

    const mx = (-Math.sin(input.yaw) * input.forward + Math.cos(input.yaw) * input.right)
    const mz = (-Math.cos(input.yaw) * input.forward - Math.sin(input.yaw) * input.right)
    const len = Math.hypot(mx, mz)
    const moving = len > 0.01
    if (moving) {
      const speed = input.sprint ? 4.35 : 2.65
      const step = speed * dt / len
      const nx = x + mx * step
      const nz = z + mz * step
      if (!blocked(nx, z)) x = nx
      if (!blocked(x, nz)) z = nz
      stride += Math.hypot(mx, mz) * step
      if (stride >= 1.15) {
        stride %= 1.15
        audio.cue(`stone${stepIndex % 4}` as 'stone0', input.sprint ? 0.18 : 0.12, 0.94)
        stepIndex++
      }
    }

    if (!doorCue && z < -8.75) {
      doorCue = true
      audio.cue('click', 0.16, 0.72)
    }
    if (!fallCue && z < -9.62) {
      fallCue = true
      falling = 0.001
      audio.cue('cross', 0.48, 0.82)
      audio.cue('fold', 0.22, 0.7)
      return update(camera, { ...input, dt: 0 })
    }

    const bob = moving ? Math.sin(stride / 1.15 * Math.PI * 2) * 0.025 : 0
    camera.position.set(x, ROOM.eye + bob, z)
    camera.rotation.set(
      input.pitch + input.sway.pitch,
      input.yaw + input.sway.yaw,
      input.sway.roll,
      'YXZ',
    )
    return { done: false, falling: false }
  }

  return { scene, update, reset }
}





