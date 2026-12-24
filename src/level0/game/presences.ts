import { CELL, coreCell } from '../world/plan'
import { farTier } from '../render/far'
import { activeWorld } from '../world/world'
import {
  edgeHash,
  generatedCellKind,
  generatedDarkCell,
  generatedFurnitureLayout,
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

export { buildPresenceMesh } from '../render/presence-models'
