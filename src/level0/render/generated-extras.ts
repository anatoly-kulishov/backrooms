import * as T from 'three'
import type { Solid } from '../../shared/types'
import { CELL, coreCell } from '../world/plan'
import { activeWorld } from '../world/world'
import {
  corridorLow,
  edgeHash,
  generatedCellKind,
  generatedCellStyle,
  generatedFurnitureLayout,
  generatedStructuralGlitches,
  generatedVentCell,
  generatedVentExitCell,
} from '../world/procedural'
import { standeeInCell } from './standee'
import { generatedNoclipInCell } from '../game/noclip'

const CORNERS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
]

export type GeneratedExtraKind = 'armchair' | 'radio' | 'crt' | 'almond'

export type GeneratedExtra = {
  kind: GeneratedExtraKind
  x: number
  z: number
  yaw: number
  sx: number
  sz: number
}

const ARMCHAIR_HALF_X = 0.732
const ARMCHAIR_HALF_Z = 0.693
const ARMCHAIR_HEIGHT = 1.49

/**
 * Familiar core objects scattered through ordinary generated rooms:
 * the movie armchair, the interactive radio and CRT, and almond water bottles.
 * Deterministic per seed and kept clear of furniture, standees and tape doors.
 */
export function generatedExtrasInCell(ix: number, iz: number): GeneratedExtra[] {
  if (coreCell(ix, iz)) return []
  if (activeWorld().storyIndex(ix, iz) !== undefined) return []
  if (generatedVentCell(ix, iz) || generatedVentExitCell(ix, iz)) return []
  if (corridorLow(ix, iz)) return []
  const kind = generatedCellKind(ix, iz)
  if (kind !== 'room' && kind !== 'hall') return []
  if (generatedCellStyle(ix, iz) !== 'plain') return []
  if (generatedStructuralGlitches(ix, iz).length) return []

  const cx = ix * CELL
  const cz = iz * CELL
  const occupied = new Set<string>()
  const standee = standeeInCell(ix, iz)
  if (standee) occupied.add(`${Math.sign(standee.x - cx)},${Math.sign(standee.z - cz)}`)
  for (const item of generatedFurnitureLayout(ix, iz)) {
    occupied.add(`${Math.sign(item.x - cx)},${Math.sign(item.z - cz)}`)
  }
  const decal = generatedNoclipInCell(ix, iz)

  const wanted: Array<{ kind: GeneratedExtraKind; salt: number }> = []
  if (edgeHash(ix, iz, ix, iz, 611) < 0.16) wanted.push({ kind: 'armchair', salt: 621 })
  if (edgeHash(ix, iz, ix, iz, 613) < 0.11) wanted.push({ kind: 'radio', salt: 623 })
  if (edgeHash(ix, iz, ix, iz, 615) < 0.11) wanted.push({ kind: 'crt', salt: 625 })
  if (edgeHash(ix, iz, ix, iz, 617) < 0.09) wanted.push({ kind: 'almond', salt: 627 })

  const extras: GeneratedExtra[] = []
  for (const want of wanted) {
    const start = Math.floor(edgeHash(ix, iz, ix, iz, want.salt) * CORNERS.length) % CORNERS.length
    for (let step = 0; step < CORNERS.length; step++) {
      const [sx, sz] = CORNERS[(start + step) % CORNERS.length]
      const key = `${sx},${sz}`
      if (occupied.has(key)) continue
      if (decal && (sx === decal.dx || sz === decal.dz)) continue
      occupied.add(key)
      const radius = want.kind === 'armchair' ? 1.45 : 1.72
      const jitter = want.kind === 'armchair'
        ? (edgeHash(ix, iz, ix, iz, want.salt + 7) - 0.5) * 0.44
        : 0
      extras.push({
        kind: want.kind,
        x: cx + sx * radius,
        z: cz + sz * radius,
        yaw: Math.atan2(-sx, -sz) + jitter,
        sx,
        sz,
      })
      break
    }
  }
  return extras
}

export function generatedArmchairInCell(ix: number, iz: number): GeneratedExtra | undefined {
  return generatedExtrasInCell(ix, iz).find(extra => extra.kind === 'armchair')
}

/** AABB around the rotated movie armchair, matching the core parlor collider. */
export function generatedArmchairSolid(extra: GeneratedExtra): Solid {
  const c = Math.abs(Math.cos(extra.yaw))
  const s = Math.abs(Math.sin(extra.yaw))
  const width = ARMCHAIR_HALF_X * 2 * c + ARMCHAIR_HALF_Z * 2 * s
  const depth = ARMCHAIR_HALF_X * 2 * s + ARMCHAIR_HALF_Z * 2 * c
  return [extra.x, ARMCHAIR_HEIGHT / 2, extra.z, width, ARMCHAIR_HEIGHT, depth, 'prop']
}

const wood = new T.MeshStandardMaterial({ color: '#c4a86a', roughness: 0.55, metalness: 0.08 })
const velvet = new T.MeshStandardMaterial({ color: '#4a2a5a', roughness: 0.85, metalness: 0 })

/** Box silhouette shown until the textured armchair GLB arrives for the chunk. */
export function buildGeneratedArmchairFallback() {
  const group = new T.Group()
  const seat = new T.Mesh(new T.BoxGeometry(0.98, 0.2, 0.96), velvet)
  seat.position.y = 0.44
  const back = new T.Mesh(new T.BoxGeometry(0.98, 0.98, 0.18), velvet)
  back.position.set(0, 0.93, 0.39)
  const armL = new T.Mesh(new T.BoxGeometry(0.18, 0.52, 0.9), velvet)
  armL.position.set(-0.54, 0.62, 0)
  const armR = armL.clone()
  armR.position.x = 0.54
  group.add(seat, back, armL, armR)
  for (const [x, z] of [[-0.56, -0.4], [0.56, -0.4], [-0.56, 0.44], [0.56, 0.44]] as const) {
    const leg = new T.Mesh(new T.CylinderGeometry(0.055, 0.06, 0.36, 6), wood)
    leg.position.set(x, 0.18, z)
    group.add(leg)
  }
  return group
}
