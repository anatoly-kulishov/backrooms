import * as T from 'three'
import { CELL, WALL } from '../world/plan'
import { activeWorld } from '../world/world'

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
  canvas.width = 1024
  canvas.height = 692
  const ctx = canvas.getContext('2d')!
  if (!ctx) return undefined

  ctx.fillStyle = '#070604'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const shade = (rgb: readonly [number, number, number], factor: number, alpha = 1) =>
    `rgba(${Math.round(rgb[0] * factor)},${Math.round(rgb[1] * factor)},${Math.round(rgb[2] * factor)},${alpha})`
  const wallRgb = [188, 164, 101] as const
  const ceilRgb = [148, 141, 108] as const
  const floorRgb = [88, 70, 40] as const
  const poly = (points: Array<[number, number]>, fill: string) => {
    ctx.beginPath()
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
  }
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  const edge = (ax: number, ay: number, bx: number, by: number, t: number): [number, number] => [
    lerp(ax, bx, t),
    lerp(ay, by, t),
  ]
  function corridor(cx: number, cy: number, w: number, h: number, depth: number) {
    if (depth > 11 || w < 16 || h < 12) {
      ctx.fillStyle = '#050403'
      ctx.fillRect(cx - w / 2, cy - h / 2, w, h)
      return
    }
    const x0 = cx - w / 2, y0 = cy - h / 2, x1 = cx + w / 2, y1 = cy + h / 2
    const scale = depth === 0 ? 0.745 : 0.735
    const nw = w * scale
    const nh = h * scale
    const ncx = cx + Math.sin(depth * 1.73 + 0.4) * w * 0.011
    const ncy = cy + h * 0.018 + Math.sin(depth * 2.21) * h * 0.006
    const nx0 = ncx - nw / 2, ny0 = ncy - nh / 2, nx1 = ncx + nw / 2, ny1 = ncy + nh / 2
    const falloff = Math.max(0.22, 1 - depth * 0.085)

    // Perspective ceiling, floor and side walls between this opening and the next.
    const leftWall: Array<[number, number]> = [[x0, y0], [nx0, ny0], [nx0, ny1], [x0, y1]]
    const rightWall: Array<[number, number]> = [[x1, y0], [nx1, ny0], [nx1, ny1], [x1, y1]]
    poly(leftWall, shade(wallRgb, falloff + 0.04))
    poly(rightWall, shade(wallRgb, falloff - 0.02))
    poly([[x0, y0], [x1, y0], [nx1, ny0], [nx0, ny0]], shade(ceilRgb, falloff + 0.05))
    poly([[x0, y1], [x1, y1], [nx1, ny1], [nx0, ny1]], shade(floorRgb, falloff))

    // Wallpaper chevrons on the side walls, squeezed by perspective.
    for (const side of [leftWall, rightWall]) {
      ctx.save()
      ctx.beginPath()
      side.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
      ctx.closePath()
      ctx.clip()
      const rows = 6
      for (let row = 1; row < rows; row++) {
        const t = row / rows
        const sx = lerp(side === leftWall ? x0 : x1, side === leftWall ? nx0 : nx1, t)
        const midY = (lerp(y0, ny0, t) + lerp(y1, ny1, t)) / 2
        ctx.strokeStyle = `rgba(47,39,21,${0.2 * falloff})`
        ctx.lineWidth = Math.max(1.2, w * 0.007 * (1 - t * 0.5))
        ctx.beginPath()
        ctx.moveTo(sx, midY - h * 0.26 * (1 - t * 0.4))
        ctx.lineTo(sx + (side === leftWall ? 1 : -1) * w * 0.035 * (1 - t * 0.45), midY)
        ctx.lineTo(sx, midY + h * 0.26 * (1 - t * 0.4))
        ctx.stroke()
      }
      ctx.restore()
    }

    // Baseboards and ceiling grid ribs.
    ctx.strokeStyle = `rgba(26,21,12,${0.55 * falloff})`
    ctx.lineWidth = Math.max(2, h * 0.022 * falloff)
    for (const [ax, ay, bx, by] of [[x0, y1, nx0, ny1], [x1, y1, nx1, ny1]] as const) {
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke()
    }
    ctx.lineWidth = Math.max(1, h * 0.011)
    ctx.strokeStyle = `rgba(40,35,24,${0.32 * falloff})`
    for (let i = 1; i < 5; i++) {
      const farX = lerp(nx0, nx1, i / 5)
      const nearX = lerp(x0, x1, i / 5)
      ctx.beginPath(); ctx.moveTo(nearX, y0); ctx.lineTo(farX, ny0); ctx.stroke()
    }
    for (let i = 1; i < 3; i++) {
      const t = i / 3
      const gy = lerp(y0, ny0, t)
      const gx0 = lerp(x0, nx0, t), gx1 = lerp(x1, nx1, t)
      ctx.beginPath(); ctx.moveTo(gx0, gy); ctx.lineTo(gx1, gy); ctx.stroke()
    }

    // Fluorescent ceiling panel and its glow on the far end of this bay.
    const lampW = Math.max(6, nw * 0.2)
    const lampH = Math.max(2.5, (ny0 - y0) * 0.28)
    const lampX = lerp(cx, ncx, 0.72)
    const lampY = lerp(y0, ny0, 0.68) + lampH * 0.35
    const glow = ctx.createRadialGradient(lampX, lampY, 1, lampX, lampY, Math.max(lampW, lampH * 4) * 1.25)
    glow.addColorStop(0, `rgba(255,247,210,${0.42 * falloff})`)
    glow.addColorStop(1, 'rgba(255,240,190,0)')
    ctx.fillStyle = glow
    ctx.fillRect(lampX - nw * 0.35, y0, nw * 0.7, Math.max(18, (ny0 - y0) * 1.8))
    ctx.fillStyle = shade([255, 247, 215], 0.85 + falloff * 0.15)
    ctx.fillRect(lampX - lampW / 2, lampY - lampH / 2, lampW, lampH)
    ctx.fillStyle = 'rgba(255,255,238,.75)'
    ctx.fillRect(lampX - lampW * 0.38, lampY - lampH * 0.28, lampW * 0.76, Math.max(1, lampH * 0.38))

    // Carpet wear runs toward the vanishing point.
    ctx.strokeStyle = `rgba(48,37,19,${0.26 * falloff})`
    ctx.lineWidth = Math.max(1, w * 0.008)
    for (const offset of [-0.2, 0.16]) {
      const fx0 = lerp(x0, nx0, 0.08) + w * (0.5 + offset) * 0.09
      const fx1 = lerp(nx0, nx1, 0.5) + nw * offset
      const fy0 = lerp(y1, ny1, 0.12)
      const fy1 = lerp(y1, ny1, 0.88)
      const sx0 = lerp(x0, nx0, 0.08) + w * (0.5 + offset)
      ctx.beginPath()
      ctx.moveTo(sx0, y1 - h * 0.035)
      ctx.lineTo(fx1 + nw * offset * 0.3, ny1 + nh * 0.03)
      ctx.stroke()
    }

    // Dark skirting around the next opening, then recurse into it.
    const lintel = Math.max(2.2, w * 0.021)
    ctx.fillStyle = '#17130b'
    ctx.fillRect(nx0 - lintel, ny0 - lintel, nw + lintel * 2, nh + lintel * 2)
    corridor(ncx, ncy, nw, nh, depth + 1)

    // Soft haze layer per bay pushes the far corridor back.
    const haze = ctx.createRadialGradient(ncx, ncy, 0, ncx, ncy, Math.max(nw, nh) * 0.72)
    haze.addColorStop(0, `rgba(18,15,9,${0.05 + depth * 0.018})`)
    haze.addColorStop(1, 'rgba(18,15,9,0)')
    ctx.fillStyle = haze
    ctx.fillRect(nx0 - lintel, ny0 - lintel, nw + lintel * 2, nh + lintel * 2)
  }

  corridor(canvas.width * 0.51, canvas.height * 0.515, canvas.width * 0.99, canvas.height * 0.97, 0)

  // Grime, dust and a faint reflection on the old glass.
  const dirt = ctx.createRadialGradient(512, 346, 40, 512, 346, 590)
  dirt.addColorStop(0, 'rgba(0,0,0,0)')
  dirt.addColorStop(0.68, 'rgba(10,8,4,.12)')
  dirt.addColorStop(1, 'rgba(5,4,2,.72)')
  ctx.fillStyle = dirt
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.save()
  ctx.globalAlpha = 0.08
  ctx.strokeStyle = '#fff3cd'
  ctx.lineWidth = 1.4
  for (let i = 0; i < 22; i++) {
    const x = 24 + ((i * 173) % 980)
    const len = 30 + ((i * 71) % 130)
    ctx.beginPath(); ctx.moveTo(x, 40 + ((i * 37) % 90)); ctx.lineTo(x - 16 - (i % 4) * 8, 40 + ((i * 37) % 90) + len); ctx.stroke()
  }
  ctx.fillStyle = 'rgba(255,243,206,.08)'
  ctx.beginPath()
  ctx.moveTo(120, 0); ctx.lineTo(360, 0); ctx.lineTo(120, 420); ctx.lineTo(0, 420); ctx.lineTo(0, 180)
  ctx.closePath(); ctx.fill()
  ctx.restore()
  ctx.fillStyle = 'rgba(255, 238, 178, .045)'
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
  const site = activeWorld().locations.site('poles')
  const group = new T.Group()
  group.name = 'film-endless-window'
  group.position.set(
    site.x + CELL / 2 - WALL - 0.02,
    0,
    site.z + (endlessWindowSpot.z - CELL),
  )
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

  const frameMat = new T.MeshStandardMaterial({ color: '#3b3020', roughness: 0.82, metalness: 0.05 })
  const sashMat = new T.MeshStandardMaterial({ color: '#5a482e', roughness: 0.74, metalness: 0.04 })
  const brassMat = new T.MeshStandardMaterial({ color: '#a58b4f', roughness: 0.42, metalness: 0.62 })
  const revealMat = new T.MeshStandardMaterial({ color: '#211b12', roughness: 0.94, metalness: 0 })
  const addBar = (
    w: number, h: number, d: number, x: number, y: number, z = 0.055,
    material: T.Material = frameMat,
  ) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  const halfW = endlessWindowSpot.width / 2
  const halfH = endlessWindowSpot.height / 2
  const bar = 0.12
  // Recessed reveal, outer casing and a lighter inner sash give the frame depth.
  addBar(endlessWindowSpot.width + 0.04, endlessWindowSpot.height + 0.04, 0.05,
    0, endlessWindowSpot.y, -0.01, revealMat)
  addBar(bar, endlessWindowSpot.height + bar * 2, 0.13, -halfW - bar / 2, endlessWindowSpot.y)
  addBar(bar, endlessWindowSpot.height + bar * 2, 0.13, halfW + bar / 2, endlessWindowSpot.y)
  addBar(endlessWindowSpot.width + bar * 2, bar, 0.13, 0, endlessWindowSpot.y + halfH + bar / 2)
  addBar(endlessWindowSpot.width + bar * 2, bar, 0.13, 0, endlessWindowSpot.y - halfH - bar / 2)
  const sash = 0.045
  addBar(sash, endlessWindowSpot.height, 0.075, -halfW + sash / 2, endlessWindowSpot.y, 0.052, sashMat)
  addBar(sash, endlessWindowSpot.height, 0.075, halfW - sash / 2, endlessWindowSpot.y, 0.052, sashMat)
  addBar(endlessWindowSpot.width, sash, 0.075, 0, endlessWindowSpot.y + halfH - sash / 2, 0.052, sashMat)
  addBar(endlessWindowSpot.width, sash * 1.35, 0.08, 0, endlessWindowSpot.y - halfH + sash * 0.67, 0.052, sashMat)
  addBar(0.09, 0.032, 0.035, 0, endlessWindowSpot.y - halfH + sash * 1.35, 0.092, brassMat)
  // Projecting sill and apron below the casing catch ceiling light.
  addBar(endlessWindowSpot.width + bar * 3.3, 0.085, 0.24, 0, endlessWindowSpot.y - halfH - bar - 0.035, 0.1)
  addBar(endlessWindowSpot.width + bar * 2.2, 0.055, 0.05, 0, endlessWindowSpot.y - halfH - bar - 0.105, 0.06, sashMat)

  scene.add(group)
  return group
}
