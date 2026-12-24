import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { level0Asset } from '../../app/assets/assets'
import { getLang, type Lang } from '../../app/content/i18n'
import type { Solid } from '../../shared/types'
import { tuneTexture } from '../../engine/render/materials'
import { activeWorld } from '../world/world'

/** Leaning utility poles with missing-person flyers, positioned relative to the poles cell center. */
const POLES = [
  { x: -1.45, z: -1.55, height: 2.95, radius: 0.16, tiltX: -0.02, tiltZ: 0.06, roll: 0.4 },
  { x: 1.45, z: -1.05, height: 3.05, radius: 0.15, tiltX: 0.03, tiltZ: -0.10, roll: -0.6 },
  { x: 1.55, z: 1.35, height: 3.10, radius: 0.17, tiltX: 0.05, tiltZ: -0.24, roll: 1.1, crossarm: true },
  { x: -1.55, z: 1.25, height: 3.00, radius: 0.15, tiltX: -0.04, tiltZ: 0.12, roll: -0.2 },
] as const

export function poleRoomSolids(): Solid[] {
  const site = activeWorld().locations.site('poles')
  return POLES.map(pole => [site.x + pole.x, 1.5, site.z + pole.z, 0.46, 3.0, 0.46, 'prop'])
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

function posterFallbackTexture() {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.fillStyle = '#ddd8c7'
  ctx.fillRect(0, 0, 768, 1024)
  ctx.strokeStyle = '#191713'
  ctx.lineWidth = 4
  ctx.strokeRect(20, 20, 727, 983)
  ctx.fillStyle = '#191713'
  ctx.textAlign = 'center'
  ctx.font = 'bold 132px Arial, sans-serif'
  ctx.fillText('MISSING', 384, 162)
  ctx.fillRect(48, 188, 671, 6)
  ctx.font = 'bold 34px Arial, sans-serif'
  ctx.fillText('KATHRINE TAYLOR', 202, 584)
  ctx.fillText('ROBERT FRANKLIN', 566, 584)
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

  const place = (
    geo: T.BufferGeometry,
    localY: number,
    base: (typeof POLES)[number],
    yaw: number = base.roll,
  ) => {
    euler.set(base.tiltX, yaw, base.tiltZ, 'YXZ')
    quaternion.setFromEuler(euler)
    position.set(base.x, 0, base.z)
    matrix.compose(position, quaternion, scale)
    geo.translate(0, localY, 0)
    geo.applyMatrix4(matrix)
    return geo
  }

  // Wrap every flyer around the pole surface with a small clear gap so its
  // edges never cut through the wood. It ignores the pole's axial roll, so
  // every notice stays readable from the doorway.
  const flyerGeometry = (pole: (typeof POLES)[number]) => {
    const width = 0.46
    const height = 0.6
    const radius = pole.radius + 0.018
    const geo = new T.PlaneGeometry(width, height, 14, 1)
    const pos = geo.getAttribute('position')
    const span = width / radius
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) / width
      const theta = u * span
      pos.setX(i, -radius * Math.sin(theta))
      pos.setZ(i, -radius * Math.cos(theta))
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
    return geo
  }

  for (const [index, pole] of POLES.entries()) {
    const shaft = new T.CylinderGeometry(pole.radius * 0.78, pole.radius, pole.height, 10, 3)
    woodParts.push(place(shaft, pole.height / 2, pole))
    for (const bandY of [0.95, 2.15]) {
      const band = new T.CylinderGeometry(pole.radius + 0.012, pole.radius + 0.012, 0.045, 10)
      metalParts.push(place(band, bandY, pole))
    }
    // Slightly bent flyer on the south face, readable from the entry doorway.
    const yaw = [0.12, -0.1, 0.08, -0.14][index] ?? 0
    posterParts.push(place(flyerGeometry(pole), 1.36, pole, yaw))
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
  const posterMap = posterFallbackTexture()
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
  const posterCache = new Map<Lang, Promise<T.Texture | undefined>>()
  let posterRequested: Lang = getLang()
  const loadPoster = async (lang: Lang) => {
    posterRequested = lang
    let pending = posterCache.get(lang)
    if (!pending) {
      const suffix = lang === 'ru' ? '-ru' : ''
      pending = new T.TextureLoader().loadAsync(level0Asset(`/artwork/level0/decals/missing-poster${suffix}.webp`))
        .then(texture => tuneTexture(texture, { srgb: true, anisotropy: 4 }))
        .catch(() => undefined)
      posterCache.set(lang, pending)
    }
    const texture = await pending
    if (!texture || posterRequested !== lang || getLang() !== lang) return
    const previous = posterMat.map
    posterMat.map = texture
    posterMat.emissiveMap = texture
    posterMat.color.set('#ffffff')
    posterMat.emissive.set('#ffffff')
    posterMat.needsUpdate = true
    if (previous && previous !== texture && previous !== posterMap) previous.dispose()
  }
  let posterReady = Promise.resolve()
  if (typeof document !== 'undefined') {
    const syncPoster = () => { void loadPoster(getLang()) }
    document.addEventListener('backrooms:lang', syncPoster)
    posterMat.addEventListener('dispose', () => document.removeEventListener('backrooms:lang', syncPoster))
    posterReady = loadPoster(posterRequested)
  }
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
  const site = activeWorld().locations.site('poles')
  group.position.set(site.x, 0, site.z)
  scene.add(group)
  return { group, ready: posterReady }
}
