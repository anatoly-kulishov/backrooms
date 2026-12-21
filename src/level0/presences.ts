import type { CampaignLevel } from '../shared/run-report'
import { CELL, coreCell } from './plan'
import { farTier } from './far'
import { activeWorld } from './world'
import {
  edgeHash,
  generatedCellKind,
  generatedDarkCell,
  generatedFurnitureLayout,
} from './procedural'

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

/** One ambient creature per campaign stage, away from the start room and controls. */
export function stagePresence(levelId: CampaignLevel): PresenceSpot | undefined {
  const table: Partial<Record<CampaignLevel, { kind: PresenceKind; cell: readonly [number, number]; corner: readonly [number, number] }>> = {
    level1: { kind: 'hound', cell: [0, 2], corner: [1.7, -1.7] },
    level2: { kind: 'smiler', cell: [2, 0], corner: [1.7, -1.7] },
    poolrooms: { kind: 'faceling', cell: [2, 1], corner: [1.7, -1.7] },
    level3: { kind: 'skin-stealer', cell: [1, 2], corner: [1.7, -1.7] },
    level4: { kind: 'faceling', cell: [1, 2], corner: [1.7, -1.7] },
  }
  const entry = table[levelId]
  if (!entry) return undefined
  const x = entry.cell[0] * CELL + entry.corner[0]
  const z = entry.cell[1] * CELL + entry.corner[1]
  return {
    kind: entry.kind,
    x,
    z,
    yaw: Math.atan2(-entry.corner[0], -entry.corner[1]),
    key: `stage:${levelId}:${entry.kind}`,
  }
}

export { buildPresenceMesh } from './presence-models'
