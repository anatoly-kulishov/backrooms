import { CELL, DOOR, GATE_WIDTH, cells as mainCells, level0Links } from './level0-plan'
import {
  corridorAxis,
  corridorIsStraight,
  corridorWidth,
  generatedCellKind,
  generatedInteriorObstacles,
  isFullyOpenEdge,
  isLevel0EdgeOpen,
  level0EdgeOpening,
} from './level0-procedural'

import type { Solid } from './layout'

function hitsObstacle(obstacles: readonly Solid[], x: number, z: number, margin: number) {
  for (const solid of obstacles) {
    if (Math.abs(x - solid[0]) < solid[3] / 2 + margin && Math.abs(z - solid[2]) < solid[5] / 2 + margin) {
      return true
    }
  }
  return false
}

function segmentHitsObstacle(
  obstacles: readonly Solid[],
  ax: number,
  az: number,
  bx: number,
  bz: number,
  margin: number,
) {
  if (!obstacles.length) return false
  const dx = bx - ax
  const dz = bz - az
  const length = Math.hypot(dx, dz)
  const steps = Math.max(2, Math.ceil(length / 0.12))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    if (hitsObstacle(obstacles, ax + dx * t, az + dz * t, margin)) return true
  }
  return false
}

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
 * Cell-graph navigation for Level 0: hand-authored rooms plus generated space.
 * Every shared edge has a door center and clear width, so BFS paths walk
 * door to door and detour through cell centers around columns and partitions.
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

  function opening(a: NavCell, b: NavCell) {
    const midX = ((a[0] + b[0]) / 2) * CELL
    const midZ = ((a[1] + b[1]) / 2) * CELL
    const aCore = coreSet.has(cellKey(a[0], a[1]))
    const bCore = coreSet.has(cellKey(b[0], b[1]))
    if (aCore && bCore) return { x: midX, z: midZ, half: DOOR / 2 }
    if (aCore || bCore) {
      return {
        x: midX,
        z: midZ,
        half: isFullyOpenEdge(a[0], a[1], b[0], b[1]) ? CELL / 2 : GATE_WIDTH / 2,
      }
    }
    const { width, offset } = level0EdgeOpening(a[0], a[1], b[0], b[1])
    const alongX = a[0] !== b[0]
    return {
      x: midX + (alongX ? 0 : offset),
      z: midZ + (alongX ? offset : 0),
      half: width / 2,
    }
  }

  function doorMid(a: NavCell, b: NavCell): NavPoint {
    const open = opening(a, b)
    return { x: open.x, z: open.z }
  }

  function openingHalf(a: NavCell, b: NavCell) {
    return opening(a, b).half
  }

  const CORRIDOR_MARGIN = 0.28

  function insideCorridorBounds(x: number, z: number) {
    const cell = cellAt(x, z)
    if (generatedCellKind(cell[0], cell[1]) !== 'corridor') return true
    if (!corridorIsStraight(cell[0], cell[1])) return true
    const limit = corridorWidth(cell[0], cell[1]) / 2 - CORRIDOR_MARGIN
    if (corridorAxis(cell[0], cell[1]) === 'h') {
      return Math.abs(z - cell[1] * CELL) <= limit
    }
    return Math.abs(x - cell[0] * CELL) <= limit
  }

  /** Keep generated points inside narrow corridors and away from interior walls. */
  function clampPoint(point: NavPoint): NavPoint {
    const cell = cellAt(point.x, point.z)
    const cx = cell[0] * CELL
    const cz = cell[1] * CELL
    let x = point.x
    let z = point.z
    if (generatedCellKind(cell[0], cell[1]) === 'corridor' && corridorIsStraight(cell[0], cell[1])) {
      const limit = corridorWidth(cell[0], cell[1]) / 2 - CORRIDOR_MARGIN
      if (corridorAxis(cell[0], cell[1]) === 'h') z = Math.min(cz + limit, Math.max(cz - limit, z))
      else x = Math.min(cx + limit, Math.max(cx - limit, x))
    }
    const obstacles = generatedInteriorObstacles(cell[0], cell[1])
    if (obstacles.length) {
      if (hitsObstacle(obstacles, x, z, 0.24) || segmentHitsObstacle(obstacles, cx, cz, x, z, 0.2)) {
        return { x: cx, z: cz }
      }
    }
    return { x, z }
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
    if (path.length === 1) {
      const cell = path[0]
      if (!coreSet.has(cellKey(cell[0], cell[1])) && generatedInteriorObstacles(cell[0], cell[1]).length) {
        return [{ x: cell[0] * CELL, z: cell[1] * CELL }, to]
      }
      return [to]
    }
    const points: NavPoint[] = []
    for (let i = 1; i < path.length; i++) {
      const cell = path[i]
      points.push(doorMid(path[i - 1], cell))
      if (!coreSet.has(cellKey(cell[0], cell[1]))) {
        points.push({ x: cell[0] * CELL, z: cell[1] * CELL })
      }
    }
    points.push(to)
    return points
  }

  /** Next point to walk to from `from` toward `to`, routing through doorways. */
  function nextWaypoint(from: NavPoint, to: NavPoint, sealed = false): NavPoint | null {
    const route = waypoints(from, to, sealed)
    if (!route) return null
    return route[0] ?? to
  }

  /** True when a straight segment only crosses open doorways and stays out of walls. */
  function clearSegment(a: NavPoint, b: NavPoint, sealed = false) {
    const start = cellAt(a.x, a.z)
    const dx = b.x - a.x
    const dz = b.z - a.z
    const length = Math.hypot(dx, dz)
    if (length < 1e-4) return insideCorridorBounds(a.x, a.z)
    const steps = Math.max(2, Math.ceil(length / 0.12))
    let previous = start
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const px = a.x + dx * t
      const pz = a.z + dz * t
      if (!insideCorridorBounds(px, pz)) return false
      const cell = cellAt(px, pz)
      const obstacles = generatedInteriorObstacles(cell[0], cell[1])
      if (obstacles.length && hitsObstacle(obstacles, px, pz, 0.14)) return false
      if (cell[0] === previous[0] && cell[1] === previous[1]) continue
      if (!linked(previous, cell, sealed)) return false
      // Crossing the shared edge outside the opening passes through the wall.
      const open = opening(previous, cell)
      if (cell[0] !== previous[0]) {
        if (Math.abs(pz - open.z) > open.half - 0.08) return false
      } else if (Math.abs(px - open.x) > open.half - 0.08) {
        return false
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

  return {
    cells,
    cellAt,
    linked,
    findPath,
    waypoints,
    nextWaypoint,
    hasSight,
    isWalkable,
    clampPoint,
    doorMid,
  }
}

export type Level0Nav = ReturnType<typeof createLevel0Nav>
