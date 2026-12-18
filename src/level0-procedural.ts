import { CELL, CEILING, WALL, WALL_H, coreCell, isLevel0Gateway, wideOpeningSolids } from './level0-plan'
import type { Solid } from './layout'

const OPEN_RATE = 0.68
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

function hashInt(n: number) {
  let x = n | 0
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}

function edgeKey(ax: number, az: number, bx: number, bz: number) {
  return ax < bx || (ax === bx && az < bz)
    ? `${ax},${az}-${bx},${bz}`
    : `${bx},${bz}-${ax},${az}`
}

/** Deterministic 0..1 from an undirected edge midpoint. */
export function edgeHash(ax: number, az: number, bx: number, bz: number, salt = 0) {
  const mx = ax + bx
  const mz = az + bz
  return hashInt(
    Math.imul(mx, 73856093) ^ Math.imul(mz, 19349663) ^ Math.imul(salt + 1, 83492791),
  )
}

const forcedCache = new Map<string, Set<string>>()

/** Cells with fewer than two candidate exits force-open the lowest-hash walls. */
function forcedEdges(x: number, z: number) {
  const cacheKey = `${x},${z}`
  const cached = forcedCache.get(cacheKey)
  if (cached) return cached
  const edges = DIRS
    .map(([dx, dz]) => ({ ax: x, az: z, bx: x + dx, bz: z + dz }))
    .filter(({ bx, bz }) => !coreCell(bx, bz))
    .map(edge => ({ ...edge, key: edgeKey(edge.ax, edge.az, edge.bx, edge.bz), hash: edgeHash(edge.ax, edge.az, edge.bx, edge.bz) }))
  const open = edges.filter(edge => edge.hash < OPEN_RATE)
  const forced = new Set<string>()
  if (open.length < 2) {
    const closed = edges.filter(edge => edge.hash >= OPEN_RATE).sort((a, b) => a.hash - b.hash)
    for (const edge of closed.slice(0, 2 - open.length)) forced.add(edge.key)
  }
  forcedCache.set(cacheKey, forced)
  return forced
}

/** Openness for any edge: gateways at core boundary, deterministic halls outside. */
export function isLevel0EdgeOpen(ax: number, az: number, bx: number, bz: number) {
  const aCore = coreCell(ax, az)
  const bCore = coreCell(bx, bz)
  if (aCore || bCore) return isLevel0Gateway(ax, az, bx, bz)
  const key = edgeKey(ax, az, bx, bz)
  if (edgeHash(ax, az, bx, bz) < OPEN_RATE) return true
  return forcedEdges(ax, az).has(key) || forcedEdges(bx, bz).has(key)
}

/** Solids for one generated cell: floor, ceiling and its owned north/east edges. */
export function generatedCellSolids(ix: number, iz: number): Solid[] {
  if (coreCell(ix, iz)) return []
  const cx = ix * CELL
  const cz = iz * CELL
  const half = CELL / 2
  const yWall = WALL_H / 2
  const solids: Solid[] = [
    [cx, -0.08, cz, CELL, 0.16, CELL, 'floor'],
    [cx, CEILING - 0.02, cz, CELL + 0.2, 0.08, CELL + 0.2, 'ceiling'],
  ]
  for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
    const nx = ix + dx
    const nz = iz + dz
    // The authored core owns all boundary edges, including wide gateways.
    if (coreCell(nx, nz)) continue
    if (isLevel0EdgeOpen(ix, iz, nx, nz)) {
      solids.push(...wideOpeningSolids(ix, iz, dx, dz))
    } else if (dx !== 0) {
      solids.push([cx + half - WALL / 2, yWall, cz, WALL, WALL_H, CELL, 'wall'])
    } else {
      solids.push([cx, yWall, cz + half - WALL / 2, CELL, WALL_H, WALL, 'wall'])
    }
  }
  return solids
}

export function generatedLampPattern(ix: number, iz: number) {
  const dim = edgeHash(ix, iz, ix, iz, 7) < 0.18
  const offsets: Array<[number, number, boolean]> = [
    [-1.05, -0.85, true],
    [1.05, -0.85, !dim],
    [-1.05, 0.85, !dim],
    [1.05, 0.85, !dim && edgeHash(ix, iz, ix, iz, 11) > 0.35],
  ]
  return { dim, offsets }
}
