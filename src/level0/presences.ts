import * as T from 'three'
import { CELL, coreCell } from './plan'
import { farTier } from './far'
import { activeWorld } from './world'
import {
  edgeHash,
  generatedCellKind,
  generatedDarkCell,
  generatedFurnitureLayout,
} from './procedural'

export type PresenceKind = 'faceling' | 'smiler' | 'hound' | 'skin-stealer'

export type PresenceCue = {
  kind: 'hound' | 'skin-stealer'
  cue: 'hunt' | 'mimic' | 'lunge'
  x: number
  z: number
}

export type PresenceSpot = {
  kind: PresenceKind
  x: number
  z: number
  yaw: number
  key: string
}

const CORNERS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
]

/**
 * Sparse ambient inhabitants of the generated halls. They never spawn in the
 * authored core, story route or narrow corridors.
 */
export function presenceInCell(ix: number, iz: number): PresenceSpot | undefined {
  if (coreCell(ix, iz)) return undefined
  if (activeWorld().storyIndex(ix, iz) !== undefined) return undefined
  if (generatedCellKind(ix, iz) === 'corridor') return undefined
  const roll = edgeHash(ix, iz, ix, iz, 213)
  let kind: PresenceKind | undefined
  if (generatedDarkCell(ix, iz) && roll < 0.12) kind = 'smiler'
  else if (roll >= 0.12 && roll < 0.17) kind = 'faceling'
  else if (farTier(ix, iz) >= 1 && roll >= 0.17 && roll < 0.195) kind = 'hound'
  else if (farTier(ix, iz) >= 1 && roll >= 0.195 && roll < 0.215) kind = 'skin-stealer'
  if (!kind) return undefined
  const cx = ix * CELL
  const cz = iz * CELL
  const furniture = generatedFurnitureLayout(ix, iz)
  const free = CORNERS.filter(([sx, sz]) =>
    !furniture.some(item => Math.sign(item.x - cx) === sx && Math.sign(item.z - cz) === sz),
  )
  if (!free.length) return undefined
  const pick = free[Math.floor(edgeHash(ix, iz, ix, iz, 217) * free.length) % free.length]
  const [sx, sz] = pick
  const near = kind === 'faceling' || kind === 'hound' ? 1.72 : 2.05
  return {
    kind,
    x: cx + sx * near,
    z: cz + sz * near,
    yaw: Math.atan2(-sx, -sz),
    key: `${ix},${iz},${kind}`,
  }
}

/** Build one procedural watcher. Pale figures stand; Smilers are eyes and teeth in the dark. */
export function buildPresenceMesh(spot: PresenceSpot) {
  const group = new T.Group()
  group.name = 'presence-' + spot.kind
  group.position.set(spot.x, 0, spot.z)
  group.rotation.y = spot.yaw
  const owned = (mesh: T.Mesh) => {
    mesh.userData.ownedMaterial = true
    mesh.castShadow = spot.kind === 'faceling'
    mesh.receiveShadow = spot.kind === 'faceling'
    return mesh
  }
  const add = (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) => {
    const mesh = owned(new T.Mesh(geometry, material))
    mesh.position.set(x, y, z)
    group.add(mesh)
    return mesh
  }
  if (spot.kind === 'hound') {
    const hide = new T.MeshStandardMaterial({ color: '#1a1714', roughness: 0.92, metalness: 0.02 })
    const bone = new T.MeshStandardMaterial({ color: '#4a4235', roughness: 0.9 })
    const ember = new T.MeshBasicMaterial({ color: '#ff6a3d' })
    for (const side of [-1, 1]) {
      for (const front of [-1, 1]) {
        const leg = add(new T.BoxGeometry(0.12, 0.56, 0.14), hide, side * 0.18, 0.28, front * 0.38)
        leg.rotation.x = front * 0.08
        add(new T.BoxGeometry(0.14, 0.09, 0.19), bone, side * 0.18, 0.045, front * 0.42)
      }
      const ear = add(new T.BoxGeometry(0.08, 0.18, 0.06), hide, side * 0.1, 1.02, 0.55)
      ear.rotation.z = side * -0.16
      add(new T.SphereGeometry(0.032, 8, 6), ember, side * 0.082, 0.93, 0.765)
    }
    add(new T.BoxGeometry(0.4, 0.36, 0.96), hide, 0, 0.72, 0.02)
    add(new T.BoxGeometry(0.32, 0.3, 0.4), hide, 0, 0.84, 0.48)
    add(new T.BoxGeometry(0.25, 0.23, 0.32), hide, 0, 0.88, 0.64)
    add(new T.BoxGeometry(0.16, 0.14, 0.24), bone, 0, 0.83, 0.87)
    add(new T.BoxGeometry(0.05, 0.16, 0.08), hide, 0, 0.95, -0.54).rotation.x = -0.5
    return group
  }
  if (spot.kind === 'skin-stealer') {
    const suit = new T.MeshStandardMaterial({ color: '#23272b', roughness: 0.9, metalness: 0.02 })
    const pale = new T.MeshStandardMaterial({ color: '#cfc7b4', roughness: 0.88 })
    const ink = new T.MeshStandardMaterial({ color: '#141210', roughness: 0.95 })
    add(new T.BoxGeometry(0.17, 0.92, 0.19), suit, -0.1, 0.46, 0)
    add(new T.BoxGeometry(0.17, 0.92, 0.19), suit, 0.1, 0.46, 0)
    add(new T.BoxGeometry(0.48, 0.7, 0.26), suit, 0, 1.24, 0)
    add(new T.BoxGeometry(0.13, 0.82, 0.14), suit, -0.32, 1.16, 0.03)
    add(new T.BoxGeometry(0.13, 0.82, 0.14), suit, 0.32, 1.16, 0.03)
    add(new T.CylinderGeometry(0.055, 0.06, 0.14, 8), pale, 0, 1.65, 0)
    const head = add(new T.SphereGeometry(0.145, 14, 10), pale, 0, 1.82, 0.02)
    head.scale.set(0.88, 1.16, 0.9)
    for (const side of [-1, 1]) {
      const eye = add(new T.SphereGeometry(0.036, 8, 6), ink, side * 0.052, 1.85, 0.135)
      eye.scale.set(1, 1.35, 0.45)
    }
    add(new T.BoxGeometry(0.18, 0.036, 0.022), ink, 0, 1.74, 0.14)
    for (let i = -2; i <= 2; i++) {
      const tooth = add(new T.BoxGeometry(0.022, 0.028, 0.018), pale, i * 0.036, 1.744, 0.152)
      tooth.rotation.z = i * -0.08
    }
    return group
  }
  if (spot.kind === 'faceling') {
    const pale = new T.MeshStandardMaterial({ color: '#b8b19f', roughness: 0.95, metalness: 0 })
    const shade = new T.MeshStandardMaterial({ color: '#7b7466', roughness: 0.96, metalness: 0 })
    add(new T.BoxGeometry(0.14, 0.78, 0.16), shade, -0.1, 0.39, 0)
    add(new T.BoxGeometry(0.14, 0.78, 0.16), shade, 0.1, 0.39, 0)
    add(new T.BoxGeometry(0.4, 0.62, 0.22), pale, 0, 1.09, 0)
    add(new T.BoxGeometry(0.12, 0.64, 0.12), pale, -0.27, 1.08, 0.03)
    add(new T.BoxGeometry(0.12, 0.64, 0.12), pale, 0.27, 1.08, 0.03)
    const neck = add(new T.CylinderGeometry(0.055, 0.06, 0.12, 8), pale, 0, 1.45, 0)
    neck.castShadow = true
    const head = add(new T.SphereGeometry(0.135, 14, 10), pale, 0, 1.62, 0)
    head.scale.set(0.86, 1.08, 0.9)
    // A blank, slightly wrong face: shallow dark sockets without pupils.
    const socket = new T.MeshStandardMaterial({ color: '#2a2620', roughness: 0.9 })
    for (const side of [-1, 1]) {
      const eye = add(new T.SphereGeometry(0.03, 8, 6), socket, side * 0.05, 1.64, 0.115)
      eye.scale.set(1, 1.2, 0.4)
    }
    return group
  }
  const glow = new T.MeshBasicMaterial({ color: '#f8f1cd' })
  const mouth = new T.MeshBasicMaterial({ color: '#e6dfbd' })
  for (const side of [-1, 1]) {
    const eye = add(new T.SphereGeometry(0.055, 10, 8), glow, side * 0.115, 1.82, 0.02)
    eye.scale.set(1.1, 0.72, 0.25)
  }
  for (let i = -3; i <= 3; i++) {
    const k = Math.abs(i)
    const tooth = add(
      new T.BoxGeometry(0.035, 0.07 + (3 - k) * 0.012, 0.02),
      mouth,
      i * 0.046,
      1.63 - (3 - k) * 0.012,
      0.02,
    )
    tooth.rotation.z = i * -0.07
  }
  return group
}
