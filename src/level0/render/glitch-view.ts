import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { CeilingGlitch, StructuralGlitch } from './glitches'
import { CEILING } from '../world/plan'

export type GlitchMesh = { key: string; geometry: T.BufferGeometry }

const WALL_TILE = { u: 0.82, v: 1.15 }
const FLOOR_TILE = 0.62
const CEIL_TILE = 0.61

function uvWorld(geo: T.BufferGeometry, tileU: number, tileV: number) {
  const position = geo.getAttribute('position')
  const normal = geo.getAttribute('normal')
  if (!normal) return
  const uv = geo.getAttribute('uv') as T.BufferAttribute | undefined
  if (!uv) return
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const y = position.getY(i)
    const z = position.getZ(i)
    const nx = Math.abs(normal.getX(i))
    const ny = Math.abs(normal.getY(i))
    const nz = Math.abs(normal.getZ(i))
    if (ny >= nx && ny >= nz) uv.setXY(i, x / tileU, z / tileV)
    else if (nx >= nz) uv.setXY(i, z / tileU, y / tileV)
    else uv.setXY(i, x / tileU, y / tileV)
  }
  uv.needsUpdate = true
}

function wallBox(w: number, h: number, d: number) {
  const geo = new T.BoxGeometry(w, h, d)
  return geo
}

function colorize(geo: T.BufferGeometry, color: string) {
  const c = new T.Color(color)
  const count = geo.getAttribute('position').count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r
    colors[i * 3 + 1] = c.g
    colors[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  return geo
}

function seeded(seed: number) {
  let value = (seed >>> 0) || 1
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
}

function applyPose(geo: T.BufferGeometry, x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const matrix = new T.Matrix4().compose(
    new T.Vector3(x, y, z),
    new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')),
    new T.Vector3(1, 1, 1),
  )
  geo.applyMatrix4(matrix)
  return geo
}

function riser(feature: Extract<StructuralGlitch, { kind: 'riser' }>, region: string): GlitchMesh[] {
  const parts: T.BufferGeometry[] = []
  const cx = feature.x
  const cz = feature.z
  const low = wallBox(1.44, 0.16, 1.44)
  low.translate(cx + feature.sx * 1.9, 0.08, cz + feature.sz * 1.9)
  const high = wallBox(0.74, 0.16, 0.74)
  high.translate(cx + feature.sx * 2.25, 0.24, cz + feature.sz * 2.25)
  for (const part of [low, high]) {
    uvWorld(part, FLOOR_TILE, FLOOR_TILE)
    parts.push(part)
  }
  const merged = mergeGeometries(parts, false)
  parts.forEach(part => part.dispose())
  return merged ? [{ key: `floor:${region}`, geometry: merged }] : []
}

function tiltWall(feature: Extract<StructuralGlitch, { kind: 'tilt-wall' }>, region: string): GlitchMesh[] {
  const geo = wallBox(feature.w, feature.h, 0.14)
  geo.translate(0, feature.h / 2, 0)
  geo.rotateX(feature.tilt)
  geo.rotateY(feature.yaw)
  geo.translate(feature.x, 0, feature.z)
  uvWorld(geo, WALL_TILE.u, WALL_TILE.v)
  return [{ key: `wall:${region}`, geometry: geo }]
}

function arch(feature: Extract<StructuralGlitch, { kind: 'arch' }>, region: string): GlitchMesh[] {
  const span = 1.38
  const height = 2.3
  const thickness = 0.16
  const parts: T.BufferGeometry[] = []
  const add = (w: number, h: number, d: number, lx: number, ly: number, lz: number) => {
    const geo = wallBox(w, h, d)
    applyPose(geo, lx, ly, lz, 0, 0, 0)
    parts.push(geo)
  }
  add(thickness, height, thickness, -span / 2, height / 2, 0)
  add(thickness, height, thickness, span / 2, height / 2, 0)
  add(span + thickness * 2, thickness * 1.25, thickness, 0, height, 0)
  // A second lintel intersects the first at an angle, like overlapping arches.
  add(span * 0.82, thickness * 0.9, thickness * 0.9, 0.04, height - 0.42, 0.18)
  const merged = mergeGeometries(parts, false)
  parts.forEach(part => part.dispose())
  if (!merged) return []
  applyPose(merged, feature.x, 0, feature.z, feature.tilt * 0.5, feature.yaw, feature.tilt)
  uvWorld(merged, WALL_TILE.u, WALL_TILE.v)
  return [{ key: `wall:${region}`, geometry: merged }]
}

const PILE_COLORS = ['#6f6a55', '#4a2a5a', '#8f7544', '#8a7348', '#2b2a23', '#7d735c']

function fusedPile(feature: Extract<StructuralGlitch, { kind: 'fused-pile' }>): GlitchMesh[] {
  const random = seeded(feature.variant * 7919 + Math.round(feature.x * 31 + feature.z * 17))
  const height = feature.height
  const parts: T.BufferGeometry[] = []
  const color = () => PILE_COLORS[Math.floor(random() * PILE_COLORS.length)]
  // Stacked, intersecting cushions, chair seats, table tops and legs rising to the ceiling.
  const layers = Math.max(4, Math.round(height * 2.6))
  for (let i = 0; i < layers; i++) {
    const t = i / layers
    const y = 0.22 + t * (height - 0.35)
    const size = 0.48 + random() * 0.42
    const kind = Math.floor(random() * 3)
    let geo: T.BufferGeometry
    if (kind === 0) {
      geo = new T.BoxGeometry(size, 0.24 + random() * 0.22, size * (0.75 + random() * 0.4))
    } else if (kind === 1) {
      geo = new T.CylinderGeometry(size * 0.42, size * 0.46, 0.2 + random() * 0.26, 10)
    } else {
      geo = new T.SphereGeometry(size * 0.46, 9, 6)
      geo.scale(1.1, 0.62, 0.95)
    }
    colorize(geo, color())
    const ox = (random() - 0.5) * 0.58 * (1 - t * 0.35)
    const oz = (random() - 0.5) * 0.52 * (1 - t * 0.35)
    applyPose(geo, ox, y, oz, (random() - 0.5) * 0.9, random() * Math.PI, (random() - 0.5) * 0.9)
    parts.push(geo)
  }
  // A few long slab/leg pieces clip through the mound at odd angles.
  for (let i = 0; i < 4; i++) {
    const geo = new T.BoxGeometry(0.16, 0.9 + random() * 1.1, 0.09)
    colorize(geo, color())
    applyPose(
      geo,
      (random() - 0.5) * 0.7,
      height * (0.35 + random() * 0.35),
      (random() - 0.5) * 0.6,
      (random() - 0.5) * 0.7,
      random() * Math.PI,
      (random() - 0.5) * 0.7,
    )
    parts.push(geo)
  }
  const merged = mergeGeometries(parts, false)
  parts.forEach(part => part.dispose())
  if (!merged) return []
  merged.translate(feature.x, 0, feature.z)
  return [{ key: 'glitch-pile', geometry: merged }]
}

function stopSign(feature: Extract<StructuralGlitch, { kind: 'stop-sign' }>): GlitchMesh[] {
  const result: GlitchMesh[] = []
  const pole = new T.CylinderGeometry(0.032, 0.042, 1.92, 8)
  pole.translate(feature.x, 0.96, feature.z)
  result.push({ key: 'glitch-metal', geometry: pole })

  const sign = new T.PlaneGeometry(0.62, 0.62)
  if (feature.reversed) sign.scale(-1, 1, 1)
  sign.rotateY(feature.yaw)
  sign.translate(
    feature.x + Math.sin(feature.yaw) * 0.055,
    1.72,
    feature.z + Math.cos(feature.yaw) * 0.055,
  )
  result.push({ key: 'stop-sign', geometry: sign })
  return result
}

export function structuralGlitchMeshes(feature: StructuralGlitch, region: string): GlitchMesh[] {
  if (feature.kind === 'riser') return riser(feature, region)
  if (feature.kind === 'tilt-wall') return tiltWall(feature, region)
  if (feature.kind === 'arch') return arch(feature, region)
  if (feature.kind === 'fused-pile') return fusedPile(feature)
  return stopSign(feature)
}

export function ceilingGlitchMeshes(feature: CeilingGlitch, region: string): GlitchMesh[] {
  if (feature.kind === 'ceiling-hole') {
    const geo = new T.PlaneGeometry(feature.w, feature.d)
    geo.rotateX(-Math.PI / 2)
    geo.rotateY(feature.yaw)
    geo.translate(feature.x, CEILING - 0.018, feature.z)
    return [{ key: 'glitch-dark', geometry: geo }]
  }
  if (feature.kind === 'hanging-tile') {
    const geo = new T.BoxGeometry(feature.w, 0.026, feature.d)
    applyPose(geo, feature.x, feature.y, feature.z, feature.tilt, feature.yaw, 0.08)
    uvWorld(geo, CEIL_TILE, CEIL_TILE)
    return [{ key: `ceiling:${region}`, geometry: geo }]
  }
  const tube = new T.CylinderGeometry(0.018, 0.018, 1.0, 8)
  tube.rotateZ(Math.PI / 2)
  applyPose(tube, feature.x, CEILING - 0.3, feature.z, feature.tilt, feature.yaw, 0.1)
  return [{ key: 'glitch-emissive', geometry: tube }]
}
