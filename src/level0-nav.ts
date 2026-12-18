import { CELL, DOOR, GATE_WIDTH, cells as mainCells, level0Links } from './level0-plan'
import { isLevel0EdgeOpen } from './level0-procedural'

export type NavPoint = { x: number; z: number }
export type NavCell = readonly [number, number]
export type NavLink = readonly [number, number, number, number]

/** Doorway between (1,0) and (1,1); sealed by the shifting loop. */
const SHIFT_EDGE = edgeKey(1, 0, 1, 1)
const NEIGHBORS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

function cellKey(x: number, z: number) {
  return `${x},${z}`
}

function edgeKey(ax: number, az: number, bx: number, bz: number) {
  return ax < bx || (ax === bx && az < bz)
    ? `${ax},${az}-${bx},${bz}`
    : `${bx},${bz}-${ax},${az}`
}

/**
 * Cell-graph navigation for Level 0: hand-authored rooms plus the generated wing.
 * Doors sit at the midpoint of shared cell edges, so BFS paths can be walked
 * as door-to-door waypoints without touching walls.
 */
export function createLevel0Nav(wingCells: readonly NavCell[], wingLinks: readonly NavLink[]) {
  const cells: NavCell[] = [...mainCells, ...wingCells.map(([x, z]) => [x, z] as NavCell)]
  const coreSet = new Set(cells.map(([x, z]) => cellKey(x, z)))
  const linkSet = new Set(
    [...level0Links, ...wingLinks].map(([ax, az, bx, bz]) => edgeKey(ax, az, bx, bz)),
  )

  function hasCell(x: number, z: number) {
    return coreSet.has(cellKey(x, z))
  }

  function cellAt(x: number, z: number): NavCell {
    return [Math.round(x / CELL), Math.round(z / CELL)]
  }

  function linked(a: NavCell, b: NavCell, sealed: boolean) {
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return false
    const key = edgeKey(a[0], a[1], b[0], b[1])
    const aCore = coreSet.has(cellKey(a[0], a[1]))
    const bCore = coreSet.has(cellKey(b[0], b[1]))
    if (aCore && bCore) {
      if (!linkSet.has(key)) return false
      return !(sealed && key === SHIFT_EDGE)
    }
    return isLevel0EdgeOpen(a[0], a[1], b[0], b[1])
  }

  function doorMid(a: NavCell, b: NavCell): NavPoint {
    return {
      x: ((a[0] + b[0]) / 2) * CELL,
      z: ((a[1] + b[1]) / 2) * CELL,
    }
  }

  function openingHalf(a: NavCell, b: NavCell) {
    const aCore = coreSet.has(cellKey(a[0], a[1]))
    const bCore = coreSet.has(cellKey(b[0], b[1]))
    return aCore && bCore ? DOOR / 2 : GATE_WIDTH / 2
  }

  function findPath(from: NavCell, to: NavCell, sealed = false): NavCell[] | undefined {
    const start = cellKey(from[0], from[1])
    const goal = cellKey(to[0], to[1])
    if (start === goal) return [from]
    const queue: NavCell[] = [from]
    const previous = new Map<string, NavCell>()
    const seen = new Set<string>([start])
    while (queue.length && seen.size < 4000) {
      const current = queue.shift()!
      for (const [dx, dz] of NEIGHBORS) {
        const next: NavCell = [current[0] + dx, current[1] + dz]
        const key = cellKey(next[0], next[1])
        if (seen.has(key) || !linked(current, next, sealed)) continue
        seen.add(key)
        previous.set(key, current)
        if (key === goal) {
          const path: NavCell[] = [next]
          let cursor = current
          while (true) {
            path.unshift(cursor)
            const cursorKey = cellKey(cursor[0], cursor[1])
            if (cursorKey === start) break
            cursor = previous.get(cursorKey)!
          }
          return path
        }
        queue.push(next)
      }
    }
    return undefined
  }

  /** Door-to-door route from `from` to `to`, ending at the target itself. */
  function waypoints(from: NavPoint, to: NavPoint, sealed = false): NavPoint[] | null {
    const a = cellAt(from.x, from.z)
    const b = cellAt(to.x, to.z)
    const path = findPath(a, b, sealed)
    if (!path) return null
    if (path.length === 1) return [to]
    const points: NavPoint[] = []
    for (let i = 1; i < path.length; i++) points.push(doorMid(path[i - 1], path[i]))
    points.push(to)
    return points
  }

  /** Next point to walk to from `from` toward `to`, routing through doorways. */
  function nextWaypoint(from: NavPoint, to: NavPoint, sealed = false): NavPoint | null {
    const route = waypoints(from, to, sealed)
    if (!route) return null
    return route[0] ?? to
  }

  /** True when a straight segment between two points only crosses open doorways. */
  function clearSegment(a: NavPoint, b: NavPoint, sealed = false) {
    const start = cellAt(a.x, a.z)
    const end = cellAt(b.x, b.z)
    if (start[0] === end[0] && start[1] === end[1]) return true
    const dx = b.x - a.x
    const dz = b.z - a.z
    const length = Math.hypot(dx, dz)
    if (length < 1e-4) return true
    const steps = Math.max(2, Math.ceil(length / 0.12))
    let previous = start
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const cell = cellAt(a.x + dx * t, a.z + dz * t)
      if (cell[0] === previous[0] && cell[1] === previous[1]) continue
      if (!linked(previous, cell, sealed)) return false
      // Crossing the shared edge outside the opening passes through the wall.
      const half = openingHalf(previous, cell) - 0.08
      if (cell[0] !== previous[0]) {
        const centerZ = ((previous[1] + cell[1]) / 2) * CELL
        if (Math.abs((a.z + dz * t) - centerZ) > half) return false
      } else {
        const centerX = ((previous[0] + cell[0]) / 2) * CELL
        if (Math.abs((a.x + dx * t) - centerX) > half) return false
      }
      previous = cell
    }
    return true
  }

  /** Sight line: walls block, only open doorways let the view through. */
  function hasSight(a: NavPoint, b: NavPoint, sealed = false) {
    return clearSegment(a, b, sealed)
  }

  /** Movement guard: the Being may not step across a wall or sealed door. */
  function isWalkable(a: NavPoint, b: NavPoint, sealed = false) {
    return clearSegment(a, b, sealed)
  }

  return { cells, cellAt, linked, findPath, waypoints, nextWaypoint, hasSight, isWalkable, doorMid }
}

export type Level0Nav = ReturnType<typeof createLevel0Nav>
