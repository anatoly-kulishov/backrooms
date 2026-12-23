import * as T from 'three'
import { CELL, WALL } from '../world/plan'

export const endlessWindowSpot = {
  x: CELL / 2 - WALL - 0.02,
  y: 1.6,
  z: 7.12,
  yaw: -Math.PI / 2,
  width: 1.48,
  height: 1,
} as const

/**
 * A window in the pole room that looks into a corridor repeating beyond
 * the wall. Drawn at runtime so the impossible view needs no external asset.
 */
function endlessWindowTexture() {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  if (!ctx) return undefined

  ctx.fillStyle = '#090805'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const walls = ['#b7a56a', '#a5935d', '#938256', '#82734a', '#70623f', '#5f5335']
  function corridor(cx: number, cy: number, w: number, h: number, depth: number) {
    if (depth > 8 || w < 18 || h < 14) {
      ctx.fillStyle = '#050403'
      ctx.fillRect(cx - w / 2, cy - h / 2, w, h)
      return
    }
    ctx.fillStyle = walls[Math.min(depth, walls.length - 1)]
    ctx.fillRect(cx - w / 2, cy - h / 2, w, h)

    // Faint chevron wallpaper so the far rooms still read as the same place.
    ctx.save()
    ctx.beginPath()
    ctx.rect(cx - w / 2, cy - h * 0.34, w, h * 0.68)
    ctx.clip()
    ctx.strokeStyle = `rgba(45, 38, 21, ${0.16 - depth * 0.012})`
    ctx.lineWidth = Math.max(1, w * 0.008)
    const step = Math.max(8, w * 0.11)
    for (let x = cx - w / 2 - h; x < cx + w / 2 + h; x += step) {
      ctx.beginPath()
      ctx.moveTo(x, cy - h * 0.34)
      ctx.lineTo(x + step * 0.5, cy)
      ctx.lineTo(x, cy + h * 0.34)
      ctx.stroke()
    }
    ctx.restore()

    const ceilingH = h * 0.17
    const floorH = h * 0.2
    ctx.fillStyle = '#898267'
    ctx.fillRect(cx - w / 2, cy - h / 2, w, ceilingH)
    ctx.strokeStyle = 'rgba(35, 31, 21, .38)'
    ctx.lineWidth = Math.max(1, w * 0.006)
    for (let i = 1; i < 4; i++) {
      const x = cx - w / 2 + (w * i) / 4
      ctx.beginPath()
      ctx.moveTo(x, cy - h / 2)
      ctx.lineTo(x, cy - h / 2 + ceilingH)
      ctx.stroke()
    }
    ctx.fillStyle = '#4d3f25'
    ctx.fillRect(cx - w / 2, cy + h / 2 - floorH, w, floorH)

    const lampW = w * 0.2
    const lampH = Math.max(2, h * 0.032)
    ctx.fillStyle = depth % 2 ? '#fff2c2' : '#fff8da'
    ctx.fillRect(cx - lampW / 2, cy - h / 2 + ceilingH * 0.32, lampW, lampH)

    const nextW = w * 0.68
    const nextH = h * 0.73
    const nextX = cx + w * 0.012
    const nextY = cy + h * 0.025
    const lintel = Math.max(2, w * 0.018)
    ctx.fillStyle = '#17130b'
    ctx.fillRect(nextX - nextW / 2 - lintel, nextY - nextH / 2 - lintel, nextW + lintel * 2, nextH + lintel * 2)
    corridor(nextX, nextY, nextW, nextH, depth + 1)
  }

  corridor(canvas.width * 0.52, canvas.height * 0.5, canvas.width * 0.97, canvas.height * 0.95, 0)

  // Soft dirt and a very light glass tint over the impossible view.
  const dirt = ctx.createRadialGradient(384, 256, 30, 384, 256, 420)
  dirt.addColorStop(0, 'rgba(0,0,0,0)')
  dirt.addColorStop(0.72, 'rgba(10,8,4,.1)')
  dirt.addColorStop(1, 'rgba(5,4,2,.62)')
  ctx.fillStyle = dirt
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = 'rgba(255, 238, 178, .05)'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function silhouetteTexture() {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.filter = 'blur(3px)'
  ctx.fillStyle = '#060504'
  // Head, shoulders, coat and legs: only a dark passing shape, never a face.
  ctx.beginPath()
  ctx.ellipse(64, 46, 19, 23, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.roundRect(37, 72, 54, 98, 18)
  ctx.fill()
  ctx.beginPath()
  ctx.roundRect(42, 154, 18, 92, 8)
  ctx.roundRect(68, 154, 18, 92, 8)
  ctx.roundRect(26, 84, 13, 82, 6)
  ctx.roundRect(89, 84, 13, 82, 6)
  ctx.fill()
  ctx.filter = 'none'
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

type SilhouetteState = {
  nextAt: number
  start: number
  until: number
  direction: number
}

/** A rare shadow crosses the repeating corridor, with no damage or new entity. */
export function updateEndlessWindow(group: T.Object3D, time: number) {
  const state = group.userData.endlessWindow as SilhouetteState | undefined
  const silhouette = group.getObjectByName('film-endless-silhouette') as T.Mesh | undefined
  if (!state || !silhouette) return
  const material = silhouette.material as T.MeshBasicMaterial
  if (state.start < 0) {
    if (time < state.nextAt) {
      silhouette.visible = false
      return
    }
    state.start = time
    state.until = time + 3.4
    state.direction = Math.random() < 0.5 ? 1 : -1
    state.nextAt = time + 22 + Math.random() * 18
  }
  if (time >= state.until) {
    state.start = -1
    silhouette.visible = false
    return
  }
  const k = Math.max(0, Math.min(1, (time - state.start) / (state.until - state.start)))
  const eased = k * k * (3 - 2 * k)
  silhouette.visible = true
  silhouette.position.x = state.direction * (-0.42 + eased * 0.84)
  silhouette.position.y = 1.62
  material.opacity = Math.sin(Math.PI * k) * 0.72
}

export function buildEndlessWindow(scene: T.Scene) {
  const group = new T.Group()
  group.name = 'film-endless-window'
  group.position.set(endlessWindowSpot.x, 0, endlessWindowSpot.z)
  group.rotation.y = endlessWindowSpot.yaw

  const map = endlessWindowTexture()
  const glassMat = map
    ? new T.MeshStandardMaterial({
      map,
      color: '#fff2c8',
      emissive: new T.Color('#6d5d36'),
      emissiveMap: map,
      emissiveIntensity: 0.42,
      roughness: 0.88,
      metalness: 0,
      dithering: true,
    })
    : new T.MeshStandardMaterial({ color: '#1a160f', roughness: 1 })

  const glass = new T.Mesh(new T.PlaneGeometry(endlessWindowSpot.width, endlessWindowSpot.height), glassMat)
  glass.name = 'film-endless-window-glass'
  glass.position.set(0, endlessWindowSpot.y, 0.032)
  glass.castShadow = false
  group.add(glass)

  const silhouetteMap = silhouetteTexture()
  const silhouette = new T.Mesh(
    new T.PlaneGeometry(0.3, 0.68),
    new T.MeshBasicMaterial({
      map: silhouetteMap,
      color: '#050403',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  silhouette.name = 'film-endless-silhouette'
  silhouette.position.set(0, 1.62, 0.042)
  silhouette.visible = false
  group.add(silhouette)
  group.userData.endlessWindow = {
    nextAt: 16 + Math.random() * 10,
    start: -1,
    until: -1,
    direction: 1,
  } satisfies SilhouetteState

  const frameMat = new T.MeshStandardMaterial({ color: '#2d271b', roughness: 0.84, metalness: 0.05 })
  const addBar = (w: number, h: number, d: number, x: number, y: number, z = 0.055) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), frameMat)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  const halfW = endlessWindowSpot.width / 2
  const halfH = endlessWindowSpot.height / 2
  const bar = 0.12
  addBar(bar, endlessWindowSpot.height + bar * 2, 0.13, -halfW - bar / 2, endlessWindowSpot.y)
  addBar(bar, endlessWindowSpot.height + bar * 2, 0.13, halfW + bar / 2, endlessWindowSpot.y)
  addBar(endlessWindowSpot.width + bar * 2, bar, 0.13, 0, endlessWindowSpot.y + halfH + bar / 2)
  addBar(endlessWindowSpot.width + bar * 2, bar, 0.13, 0, endlessWindowSpot.y - halfH - bar / 2)
  // Narrow sill below the frame catches ceiling light.
  addBar(endlessWindowSpot.width + bar * 3.2, 0.09, 0.22, 0, endlessWindowSpot.y - halfH - bar - 0.035, 0.09)

  scene.add(group)
  return group
}
