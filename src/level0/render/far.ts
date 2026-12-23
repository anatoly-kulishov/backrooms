import { CELL, cells, coreCell, wingCells } from '../world/plan'

export type FarTier = 0 | 1 | 2
export type FarLook = { x: number; z: number }
export type FarCandidate = { x: number; z: number; ix: number; iz: number; dist: number; facing: number }

const CORE = [...cells, ...wingCells] as const
export const FAR_TIER_START = 4
export const DEEP_TIER_START = 8
export const FAR_AMBUSH_MIN = 4
export const FAR_AMBUSH_MAX = 6

/** Chebyshev distance in cells to the nearest authored room or wing cell. */
export function coreDistance(ix: number, iz: number) {
  let best = Infinity
  for (const [cx, cz] of CORE) {
    const distance = Math.max(Math.abs(ix - cx), Math.abs(iz - cz))
    if (distance < best) best = distance
  }
  return best
}

/** 0 in/near the core, 1 in the far halls, 2 in the deep generated maze. */
export function farTier(ix: number, iz: number): FarTier {
  const distance = coreDistance(ix, iz)
  if (distance >= DEEP_TIER_START) return 2
  if (distance >= FAR_TIER_START) return 1
  return 0
}

/**
 * Off-screen cells around the player for a far-zone ambush, preferred behind
 * the look direction. Callers still verify that the Being can walk from the
 * chosen cell to the player.
 */
export function farAmbushCandidates(
  px: number,
  pz: number,
  look: FarLook,
  options: {
    hidden: (x: number, z: number) => boolean
    allowed: (ix: number, iz: number) => boolean
    minRadius?: number
    maxRadius?: number
  },
): FarCandidate[] {
  const originX = Math.round(px / CELL)
  const originZ = Math.round(pz / CELL)
  const minRadius = options.minRadius ?? FAR_AMBUSH_MIN
  const maxRadius = options.maxRadius ?? FAR_AMBUSH_MAX
  const lookLength = Math.hypot(look.x, look.z) || 1
  const lx = look.x / lookLength
  const lz = look.z / lookLength
  const candidates: Array<FarCandidate & { score: number }> = []
  for (let dx = -maxRadius; dx <= maxRadius; dx++) {
    for (let dz = -maxRadius; dz <= maxRadius; dz++) {
      const radius = Math.max(Math.abs(dx), Math.abs(dz))
      if (radius < minRadius || radius > maxRadius) continue
      const ix = originX + dx
      const iz = originZ + dz
      if (coreCell(ix, iz) || !options.allowed(ix, iz)) continue
      const x = ix * CELL
      const z = iz * CELL
      if (!options.hidden(x, z)) continue
      const vx = x - px
      const vz = z - pz
      const dist = Math.hypot(vx, vz) || 1
      const facing = (vx * lx + vz * lz) / dist
      candidates.push({
        x,
        z,
        ix,
        iz,
        dist,
        facing,
        score: dist + facing * 4,
      })
    }
  }
  candidates.sort((a, b) => a.score - b.score || a.x - b.x || a.z - b.z)
  return candidates.map(({ score: _score, ...candidate }) => candidate)
}
