import { CELL, coreCell } from '../world/plan'
import { isLevel0EdgeOpen } from '../world/procedural'

export type PresenceCell = readonly [number, number]

const DIRS: readonly PresenceCell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]]

/**
 * Breadth-first route over generated rooms using the same open-edge rules as
 * the geometry. Core cells are left to the authored Being navigation.
 */
export function gridRoute(
  from: PresenceCell,
  to: PresenceCell,
  canStep: (ax: number, az: number, bx: number, bz: number) => boolean,
  limit = 320,
): PresenceCell[] | undefined {
  if (from[0] === to[0] && from[1] === to[1]) return []
  const key = (x: number, z: number) => x + ',' + z
  const parents = new Map<string, string | null>()
  const cells = new Map<string, PresenceCell>()
  const queue: PresenceCell[] = [from]
  parents.set(key(from[0], from[1]), null)
  cells.set(key(from[0], from[1]), from)
  let head = 0
  let visited = 0
  while (head < queue.length && visited < limit) {
    const [x, z] = queue[head++]
    visited++
    for (const [dx, dz] of DIRS) {
      const nx = x + dx
      const nz = z + dz
      const nextKey = key(nx, nz)
      if (parents.has(nextKey)) continue
      if (!canStep(x, z, nx, nz)) continue
      parents.set(nextKey, key(x, z))
      cells.set(nextKey, [nx, nz])
      if (nx === to[0] && nz === to[1]) {
        const path: PresenceCell[] = []
        let cursor: string | null = nextKey
        while (cursor !== null) {
          const cell = cells.get(cursor)
          if (cell && cursor !== key(from[0], from[1])) path.push(cell)
          cursor = parents.get(cursor) ?? null
        }
        return path.reverse()
      }
      queue.push([nx, nz])
      if (visited + queue.length - head >= limit) break
    }
  }
  return undefined
}

/**
 * Breadth-first route over generated rooms using the same open-edge rules as
 * the geometry. Core cells are left to the authored Being navigation.
 */
export function presenceRoute(
  from: PresenceCell,
  to: PresenceCell,
  limit = 320,
): PresenceCell[] | undefined {
  if (from[0] === to[0] && from[1] === to[1]) return []
  if (coreCell(to[0], to[1]) || coreCell(from[0], from[1])) return undefined
  return gridRoute(from, to, (ax, az, bx, bz) =>
    !coreCell(bx, bz) && isLevel0EdgeOpen(ax, az, bx, bz), limit)
}

export function cellCenter(cell: PresenceCell) {
  return { x: cell[0] * CELL, z: cell[1] * CELL }
}
