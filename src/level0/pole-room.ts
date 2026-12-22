import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Solid } from '../shared/types'
import { CELL } from './plan'

/** Leaning utility poles with missing-person flyers in the room after the entry pile. */
const POLES = [
  { x: -1.45, z: 3.85, height: 2.95, radius: 0.16, tiltX: -0.02, tiltZ: 0.06, roll: 0.4 },
  { x: 1.45, z: 4.35, height: 3.05, radius: 0.15, tiltX: 0.03, tiltZ: -0.10, roll: -0.6 },
  { x: 1.55, z: 6.75, height: 3.10, radius: 0.17, tiltX: 0.05, tiltZ: -0.24, roll: 1.1, crossarm: true },
  { x: -1.55, z: 6.65, height: 3.00, radius: 0.15, tiltX: -0.04, tiltZ: 0.12, roll: -0.2 },
] as const

const ROOM_Z = CELL

export function poleRoomSolids(): Solid[] {
  return POLES.map(pole => [pole.x, 1.5, pole.z, 0.46, 3.0, 0.46, 'prop'])
}

function woodTexture() {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  const grad = ctx.createLinearGradient(0, 0, 256, 0)
  grad.addColorStop(0, '#4a3521')
  grad.addColorStop(0.35, '#6a4a2c')
  grad.addColorStop(0.7, '#573d25')
  grad.addColorStop(1, '#3b2a19')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 512)
  let seed = 1977
  for (let i = 0; i < 90; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    const x = seed % 256
    seed = (seed * 1664525 + 1013904223) >>> 0
    const y = seed % 512
    const len = 40 + (seed % 120)
    ctx.strokeStyle = `rgba(24, 17, 10, ${0.12 + ((seed >> 4) % 20) / 100})`
    ctx.lineWidth = 1 + (seed % 2)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.bezierCurveTo(x + 4, y + len * 0.35, x - 5, y + len * 0.7, x + 2, y + len)
    ctx.stroke()
    if (i % 11 === 0) {
      ctx.fillStyle = 'rgba(20, 14, 9, 0.55)'
      ctx.beginPath()
      ctx.ellipse(x, y, 5, 8, 0.3, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

function posterTexture() {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.fillStyle = '#ddd8c7'
  ctx.fillRect(0, 0, 384, 512)
  ctx.fillStyle = 'rgba(120, 108, 86, 0.16)'
  for (let i = 0; i < 26; i++) ctx.fillRect((i * 71) % 384, (i * 97) % 512, 48, 2)
  ctx.strokeStyle = '#2b2822'
  ctx.lineWidth = 4
  ctx.strokeRect(10, 10, 364, 492)
  ctx.fillStyle = '#191713'
  ctx.textAlign = 'center'
  ctx.font = 'bold 62px Arial, sans-serif'
  ctx.fillText('MISSING', 192, 78)
  ctx.fillRect(24, 94, 336, 3)
  const portrait = (cx: number, hair: string, long: boolean) => {
    ctx.save()
    ctx.beginPath()
    ctx.rect(cx - 68, 112, 136, 154)
    ctx.clip()
    ctx.fillStyle = '#c9c5b8'
    ctx.fillRect(cx - 68, 112, 136, 154)
    ctx.fillStyle = '#5d5950'
    ctx.beginPath()
    ctx.ellipse(cx, 242, long ? 58 : 46, 48, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#b9b1a0'
    ctx.beginPath()
    ctx.ellipse(cx, 190, 40, 50, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = hair
    ctx.beginPath()
    if (long) ctx.ellipse(cx, 156, 52, 44, 0, Math.PI, Math.PI * 2)
    else ctx.ellipse(cx, 152, 44, 28, 0, Math.PI, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#322d27'
    ctx.beginPath()
    ctx.ellipse(cx - 15, 184, 4, 3, 0, 0, Math.PI * 2)
    ctx.ellipse(cx + 15, 184, 4, 3, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#4d3d33'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(cx, 198, 13, 0.2, Math.PI - 0.2)
    ctx.stroke()
    ctx.restore()
    ctx.strokeStyle = '#454039'
    ctx.lineWidth = 2
    ctx.strokeRect(cx - 68, 112, 136, 154)
  }
  portrait(105, '#2e2822', true)
  portrait(279, '#4a4035', false)
  ctx.fillStyle = '#211f1b'
  ctx.font = 'bold 18px Arial, sans-serif'
  ctx.fillText('KATHRINE TAYLOR', 105, 294)
  ctx.fillText('ROBERT FRANKLIN', 279, 294)
  ctx.font = '15px Arial, sans-serif'
  ctx.fillText('San Jose, California', 105, 314)
  ctx.fillText('San Jose, California', 279, 314)
  ctx.font = '13px Arial, sans-serif'
  const left = ['AGE: 23', 'HEIGHT: 5\'6"', 'WEIGHT: 115 LBS', 'HAIR: BROWN', 'EYES: BROWN']
  const right = ['AGE: 27', 'HEIGHT: 6\'0"', 'WEIGHT: 185 LBS', 'HAIR: BLONDE', 'EYES: BLUE']
  left.forEach((line, i) => ctx.fillText(line, 105, 338 + i * 19))
  right.forEach((line, i) => ctx.fillText(line, 279, 338 + i * 19))
  ctx.fillRect(24, 438, 336, 2)
  ctx.font = 'bold 16px Arial, sans-serif'
  ctx.fillText('LAST SEEN JULY 3rd, 1990 - EAST SAN JOSE', 192, 462)
  ctx.font = '12px Arial, sans-serif'
  ctx.fillText('IF YOU HAVE ANY INFORMATION, PLEASE CONTACT', 192, 484)
  ctx.fillText('THE SAN JOSE POLICE DEPT.', 192, 500)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Build the pole room set piece: procedural weathered poles, metal tags and curved flyers. */
export function buildPoleRoom(scene: T.Scene) {
  const woodParts: T.BufferGeometry[] = []
  const posterParts: T.BufferGeometry[] = []
  const metalParts: T.BufferGeometry[] = []
  const matrix = new T.Matrix4()
  const position = new T.Vector3()
  const quaternion = new T.Quaternion()
  const euler = new T.Euler()
  const scale = new T.Vector3(1, 1, 1)

  const place = (geo: T.BufferGeometry, localY: number, base: (typeof POLES)[number]) => {
    euler.set(base.tiltX, base.roll, base.tiltZ, 'YXZ')
    quaternion.setFromEuler(euler)
    position.set(base.x, 0, base.z)
    matrix.compose(position, quaternion, scale)
    geo.translate(0, localY, 0)
    geo.applyMatrix4(matrix)
    return geo
  }

  for (const pole of POLES) {
    const shaft = new T.CylinderGeometry(pole.radius * 0.78, pole.radius, pole.height, 10, 3)
    woodParts.push(place(shaft, pole.height / 2, pole))
    for (const bandY of [0.95, 2.15]) {
      const band = new T.CylinderGeometry(pole.radius + 0.012, pole.radius + 0.012, 0.045, 10)
      metalParts.push(place(band, bandY, pole))
    }
    // Curved flyer on the south face, readable from the entry doorway.
    const arc = 1.9
    const poster = new T.CylinderGeometry(
      pole.radius * 1.03,
      pole.radius * 1.03,
      0.68,
      10,
      1,
      true,
      Math.PI - arc / 2,
      arc,
    )
    posterParts.push(place(poster, 1.34, pole))
    // Small metal pole tag just above the flyer.
    const tag = new T.BoxGeometry(0.14, 0.08, 0.018)
    const p = new T.Vector3(0, 1.78, pole.radius + 0.012)
    p.applyEuler(new T.Euler(0, pole.roll, 0))
    tag.translate(p.x, 0, p.z)
    metalParts.push(place(tag, 0, pole))
    if ('crossarm' in pole && pole.crossarm) {
      const arm = new T.BoxGeometry(1.18, 0.085, 0.085)
      woodParts.push(place(arm, pole.height - 0.28, pole))
      for (const offset of [-0.45, 0.45]) {
        const insulator = new T.CylinderGeometry(0.038, 0.05, 0.12, 8)
        const g = place(insulator, 0, pole)
        g.translate(offset, 0, 0)
        metalParts.push(g)
      }
      const box = new T.BoxGeometry(0.3, 0.42, 0.24)
      woodParts.push(place(box, 2.05, pole))
    }
  }

  const woodMap = woodTexture()
  const posterMap = posterTexture()
  const wood = new T.MeshStandardMaterial({
    map: woodMap,
    color: woodMap ? '#ffffff' : '#6b4c2d',
    emissiveMap: woodMap,
    emissive: new T.Color(woodMap ? '#ffffff' : '#4a321d'),
    emissiveIntensity: woodMap ? 0.2 : 0.32,
    roughness: 0.94,
    metalness: 0.02,
  })
  const posterMat = new T.MeshStandardMaterial({
    map: posterMap,
    color: posterMap ? '#ffffff' : '#dad3bf',
    emissiveMap: posterMap,
    emissive: new T.Color(posterMap ? '#ffffff' : '#bdb7a3'),
    emissiveIntensity: posterMap ? 0.24 : 0.18,
    roughness: 0.92,
    metalness: 0,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const metal = new T.MeshStandardMaterial({ color: '#4c4737', roughness: 0.55, metalness: 0.42 })

  const group = new T.Group()
  group.name = 'film-pole-room'
  const add = (parts: T.BufferGeometry[], material: T.Material, name: string) => {
    if (!parts.length) return
    const merged = mergeGeometries(parts, false) ?? new T.BufferGeometry()
    parts.forEach(part => part.dispose())
    const mesh = new T.Mesh(merged, material)
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
  }
  add(woodParts, wood, 'pole-room-wood')
  add(posterParts, posterMat, 'pole-room-flyers')
  add(metalParts, metal, 'pole-room-metal')
  group.position.z = ROOM_Z - CELL
  scene.add(group)
  return group
}
