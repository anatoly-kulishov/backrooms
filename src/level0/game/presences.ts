import { CELL, coreCell } from '../world/plan'
import { farTier } from '../render/far'
import { activeWorld } from '../world/world'
import {
  edgeHash,
  generatedCellKind,
  generatedDarkCell,
  generatedFurnitureLayout,
  generatedVentCell,
  generatedVentExitCell,
} from '../world/procedural'

import type { PresenceCue, PresenceKind, PresenceSpot } from './presence-types'
export type { PresenceCue, PresenceKind, PresenceSpot } from './presence-types'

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
function presenceKind(ix: number, iz: number): PresenceKind | undefined {
  if (coreCell(ix, iz)) return undefined
  if (activeWorld().storyIndex(ix, iz) !== undefined) return undefined
  if (generatedVentCell(ix, iz) || generatedVentExitCell(ix, iz)) return undefined
  if (generatedCellKind(ix, iz) === 'corridor') return undefined
  const roll = edgeHash(ix, iz, ix, iz, 213)
  if (generatedDarkCell(ix, iz) && roll < 0.05) return 'smiler'
  if (roll >= 0.05 && roll < 0.07) return 'faceling'
  if (farTier(ix, iz) >= 1 && roll >= 0.07 && roll < 0.085) return 'hound'
  return undefined
}

/** Keep one watcher per neighbouring cluster so far rooms stay sparse. */
function hasEarlierNeighbour(ix: number, iz: number) {
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue
      const nx = ix + dx
      const nz = iz + dz
      if (!presenceKind(nx, nz)) continue
      if (nx < ix || (nx === ix && nz < iz)) return true
    }
  }
  return false
}

/**
 * Sparse ambient inhabitants of the generated halls. They never spawn in the
 * authored core, story route or narrow corridors, and stay apart from neighbours.
 */
export function presenceInCell(ix: number, iz: number): PresenceSpot | undefined {
  const kind = presenceKind(ix, iz)
  if (!kind || hasEarlierNeighbour(ix, iz)) return undefined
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

export { buildPresenceMesh, poseHoundGait } from '../render/presence-models'
