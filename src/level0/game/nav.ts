import { CELL, WALL, cells as mainCells, level0Links } from '../world/plan'
import {
  corridorAxis,
  corridorIsStraight,
  corridorWidth,
  generatedCellKind,
  generatedFurniture,
  generatedInteriorObstacles,
  generatedVentObstacles,
  isLevel0EdgeOpen,
  level0EdgeOpening,
} from '../world/procedural'
import { coreCell } from '../world/plan'
import { level0PropSolids } from '../render/props'
import { poleRoomSolids } from '../render/pole-room'
import { filmSetSolids } from '../render/film-sets'
import { level0SetPieceSolids } from '../render/set-piece-solids'
import { standeeInCell, standeeSolid } from '../render/standee'
import { activeWorld, edgeKey } from '../world/world'

import type { Solid } from '../../shared/types'

let corePropsWorld = activeWorld()
let corePropsCache = [
  ...level0PropSolids(),
  ...poleRoomSolids(),
  ...filmSetSolids(),
  ...level0SetPieceSolids(),
]

function coreProps() {
  if (corePropsWorld !== activeWorld()) {
    corePropsWorld = activeWorld()
    corePropsCache = [
      ...level0PropSolids(),
      ...poleRoomSolids(),
      ...filmSetSolids(),
      ...level0SetPieceSolids(),
    ]
  }
  return corePropsCache
}
const FURNITURE_MARGIN = 0.22
const AGENT_RADIUS = 0.22
/** Divides CELL exactly, so corridor centerlines and cell interiors stay on grid. */
const GRID_STEP = 0.27
const GRID_PADDING = 1.2
const MAX_GRID_NODES = 20000
export const NAV_CACHE_LIMIT = 512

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

/**
 * Cell-graph navigation for Level 0: hand-authored rooms plus generated space.
 * Every shared edge has a door center and clear width, so BFS paths walk
 * door to door and detour through cell centers around columns and partitions.
 */
export type Level0NavOptions = {
  /** Restricts navigation to cells accepted by the predicate (used by the Being). */
  allowCell?: (x: number, z: number) => boolean
  /** Separate cell filter for sight lines, so patrol bounds never blind the Being. */
  sightCell?: (x: number, z: number) => boolean
  /** Body radius for wall and doorway clearance. Defaults to the slim test walker. */
  radius?: number
  /** Clearance kept around furniture. Defaults to FURNITURE_MARGIN. */
  furnitureMargin?: number
  /** Clearance kept around pillars and partition stubs. Defaults to 0.14. */
  obstacleMargin?: number
}

export function createLevel0Nav(
  wingCells: readonly NavCell[],
  wingLinks: readonly NavLink[],
  options: Level0NavOptions = {},
) {
  const { core } = activeWorld()
  const cells: NavCell[] = [...mainCells, ...wingCells]
  const coreSet = new Set(cells.map(([x, z]) => cellKey(x, z)))
  const linkSet = new Set(
    [...level0Links, ...wingLinks]
      .filter(edge => core.opening(...edge).width > 0)
      .map(edge => edgeKey(...edge)),
  )
  const allowCell = options.allowCell
  const sightCell = options.sightCell
  const radius = options.radius ?? AGENT_RADIUS
  const furnitureMargin = options.furnitureMargin ?? Math.max(FURNITURE_MARGIN, radius)
  const obstacleMargin = options.obstacleMargin ?? 0.14
  const passageClearance = options.radius === undefined ? 0.08 : Math.min(radius * 0.9, 0.6)
  const sideClearance = Math.max(0.16, passageClearance)

  function hasCell(x: number, z: number) {
    return coreSet.has(cellKey(x, z)) && (!allowCell || allowCell(x, z))
  }

  function cellAt(x: number, z: number): NavCell {
    return [Math.round(x / CELL), Math.round(z / CELL)]
  }

  function linked(a: NavCell, b: NavCell, sealed: boolean, respectAllowed = true) {
    if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return false
    if (respectAllowed && allowCell && (!allowCell(a[0], a[1]) || !allowCell(b[0], b[1]))) return false
    const aCore = coreSet.has(cellKey(a[0], a[1]))
    const bCore = coreSet.has(cellKey(b[0], b[1]))
    if (aCore && bCore) {
      const key = edgeKey(a[0], a[1], b[0], b[1])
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
    const { width, offset } = aCore && bCore
      ? core.opening(...a, ...b)
      : level0EdgeOpening(...a, ...b)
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
    const obstacles = obstaclesForCell(cell[0], cell[1])
    if (obstacles.length) {
      const clampObstacle = Math.max(0.24, obstacleMargin)
      const clampSegment = Math.max(0.2, obstacleMargin)
      if (hitsObstacle(obstacles, x, z, clampObstacle) || segmentHitsObstacle(obstacles, cx, cz, x, z, clampSegment)) {
        return { x: cx, z: cz }
      }
    }
    const furniture = furnitureObstacles(cell[0], cell[1])
    if (furniture.length && hitsObstacle(furniture, x, z, furnitureMargin)) {
      return depenetrate({ x, z }, false)
    }
    return { x, z }
  }

  const obstacleCache = new Map<string, Solid[]>()
  const furnitureCache = new Map<string, Solid[]>()
  const empty: Solid[] = []

  function remember(cache: Map<string, Solid[]>, key: string, value: Solid[]) {
    if (cache.size >= NAV_CACHE_LIMIT) cache.delete(cache.keys().next().value!)
    cache.set(key, value)
  }

  function obstaclesForCell(ix: number, iz: number): Solid[] {
    const key = cellKey(ix, iz)
    let list = obstacleCache.get(key)
    if (!list) {
      list = coreCell(ix, iz)
        ? core.obstacles(ix, iz)
        : [...generatedInteriorObstacles(ix, iz), ...generatedVentObstacles(ix, iz)]
      remember(obstacleCache, key, list)
    }
    return list
  }

  function furnitureObstacles(ix: number, iz: number): Solid[] {
    const cell = cellKey(ix, iz)
    const key = activeWorld().alteredCells.has(cell) ? cell + ':empty' : cell
    let list = furnitureCache.get(key)
    if (list) return list
    if (!coreCell(ix, iz)) {
      list = generatedFurniture(ix, iz).filter(([, y, , , h]) => y + h / 2 > 0.24 && y - h / 2 < 1.8)
      const spot = standeeInCell(ix, iz)
      if (spot) list = [...list, standeeSolid(spot)]
    } else {
      const cx = ix * CELL
      const cz = iz * CELL
      list = coreProps().filter(
        solid => Math.abs(solid[0] - cx) <= CELL / 2 + 0.4 && Math.abs(solid[2] - cz) <= CELL / 2 + 0.4,
      )
    }
    remember(furnitureCache, key, list)
    return list
  }

  function pointBlockedCell(x: number, z: number, cell: NavCell, furniture: boolean) {
    const obstacles = obstaclesForCell(cell[0], cell[1])
    if (obstacles.length && hitsObstacle(obstacles, x, z, obstacleMargin)) return true
    if (furniture) {
      const props = furnitureObstacles(cell[0], cell[1])
      if (props.length && hitsObstacle(props, x, z, furnitureMargin)) return true
    }
    return false
  }

  function pointBlocked(x: number, z: number, furniture: boolean) {
    if (!insideCorridorBounds(x, z)) return true
    return pointBlockedCell(x, z, cellAt(x, z), furniture)
  }

  /** Wall and doorway clearance for a Being-sized circle, without furniture. */
  function wallClearance(x: number, z: number, sealed: boolean) {
    if (!insideCorridorBounds(x, z)) return false
    const cell = cellAt(x, z)
    if (allowCell && !allowCell(cell[0], cell[1])) return false
    const cx = cell[0] * CELL
    const cz = cell[1] * CELL
    const clearInterior = CELL / 2 - WALL - radius
    const dx = x - cx
    const dz = z - cz
    const checkSide = (neighbor: NavCell, tangent: number) => {
      if (!linked(cell, neighbor, sealed)) return false
      const open = opening(cell, neighbor)
      const openCenter = neighbor[0] !== cell[0] ? open.z : open.x
      return Math.abs(tangent - openCenter) <= open.half - sideClearance
    }
    if (dx > clearInterior) {
      if (!checkSide([cell[0] + 1, cell[1]], z)) return false
    } else if (dx < -clearInterior) {
      if (!checkSide([cell[0] - 1, cell[1]], z)) return false
    }
    if (dz > clearInterior) {
      if (!checkSide([cell[0], cell[1] + 1], x)) return false
    } else if (dz < -clearInterior) {
      if (!checkSide([cell[0], cell[1] - 1], x)) return false
    }
    return true
  }

  /** Wall-, doorway- and furniture-clearance check for a Being-sized circle. */
  function pointFree(x: number, z: number, sealed: boolean, furniture = true) {
    if (!wallClearance(x, z, sealed)) return false
    const cell = cellAt(x, z)
    return !pointBlockedCell(x, z, cell, furniture)
  }

  function wallSegmentFree(a: NavPoint, b: NavPoint, sealed: boolean) {
    const start = cellAt(a.x, a.z)
    const dx = b.x - a.x
    const dz = b.z - a.z
    const length = Math.hypot(dx, dz)
    if (length < 1e-4) return true
    const steps = Math.max(2, Math.ceil(length / 0.12))
    let previous = start
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const px = a.x + dx * t
      const pz = a.z + dz * t
      if (!insideCorridorBounds(px, pz)) return false
      const cell = cellAt(px, pz)
      if (allowCell && !allowCell(cell[0], cell[1])) return false
      if (cell[0] === previous[0] && cell[1] === previous[1]) continue
      if (!linked(previous, cell, sealed)) return false
      const open = opening(previous, cell)
      if (cell[0] !== previous[0]) {
        if (Math.abs(pz - open.z) > open.half - passageClearance) return false
      } else if (Math.abs(px - open.x) > open.half - passageClearance) {
        return false
      }
      previous = cell
    }
    return true
  }

  /** Push a point out of a sofa, pillar or partition to the nearest free spot. */
  function depenetrate(point: NavPoint, sealed = false): NavPoint {
    if (!pointBlocked(point.x, point.z, true)) {
      // Also check wall clearance; a sofa may overlap the boundary band.
      if (pointFree(point.x, point.z, sealed)) return point
    }
    for (let distance = 0.12; distance <= 2.4; distance += 0.12) {
      const count = Math.max(8, Math.ceil((distance * Math.PI * 2) / 0.28))
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2
        const candidate = {
          x: point.x + Math.cos(angle) * distance,
          z: point.z + Math.sin(angle) * distance,
        }
        if (!pointFree(candidate.x, candidate.z, sealed)) continue
        if (!wallSegmentFree(point, candidate, sealed)) continue
        return candidate
      }
    }
    return point
  }

  function findPath(
    from: NavCell,
    to: NavCell,
    sealed = false,
    respectAllowed = true,
  ): NavCell[] | undefined {
    const start = cellKey(from[0], from[1])
    const goal = cellKey(to[0], to[1])
    if (start === goal) return [from]
    const queue: NavCell[] = [from]
    let head = 0
    const previous = new Map<string, NavCell>()
    const seen = new Set<string>([start])
    while (head < queue.length && seen.size < 4000) {
      const current = queue[head++]
      for (const [dx, dz] of NEIGHBORS) {
        const next: NavCell = [current[0] + dx, current[1] + dz]
        const key = cellKey(next[0], next[1])
        if (seen.has(key) || !linked(current, next, sealed, respectAllowed)) continue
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

  type ReachRegion = { cells: Set<string>; complete: boolean }

  /** Reachability from one start cell, with a flag when the traversal budget was hit. */
  function reachableRegion(
    from: NavCell,
    sealed = false,
    respectAllowed = true,
    maxCells = 4000,
  ): ReachRegion {
    const start = cellKey(from[0], from[1])
    const seen = new Set<string>([start])
    const queue: NavCell[] = [from]
    let head = 0
    while (head < queue.length) {
      if (seen.size >= maxCells) return { cells: seen, complete: false }
      const current = queue[head++]
      for (const [dx, dz] of NEIGHBORS) {
        const next: NavCell = [current[0] + dx, current[1] + dz]
        const key = cellKey(next[0], next[1])
        if (seen.has(key) || !linked(current, next, sealed, respectAllowed)) continue
        seen.add(key)
        queue.push(next)
      }
    }
    return { cells: seen, complete: true }
  }

  /** All cells reachable from one start cell in a single graph traversal. */
  function reachableCells(
    from: NavCell,
    sealed = false,
    respectAllowed = true,
  ): Set<string> {
    return reachableRegion(from, sealed, respectAllowed).cells
  }

  /**
   * Targeted A* check used when the breadth-first component cache is truncated.
   * Returns undefined when its own node budget is exhausted without an answer.
   */
  function routeCells(
    from: NavCell,
    to: NavCell,
    sealed = false,
    respectAllowed = true,
    maxNodes = 16000,
  ): NavCell[] | null | undefined {
    const startKey = cellKey(from[0], from[1])
    const goalKey = cellKey(to[0], to[1])
    if (startKey === goalKey) return [from]
    if (respectAllowed && allowCell && !allowCell(to[0], to[1])) return null
    type Node = { x: number; z: number; key: string; g: number; f: number; parent?: Node }
    const heap: Node[] = []
    const push = (node: Node) => {
      heap.push(node)
      let i = heap.length - 1
      while (i > 0) {
        const parent = (i - 1) >> 1
        if (heap[parent].f <= node.f) break
        heap[i] = heap[parent]
        i = parent
      }
      heap[i] = node
    }
    const pop = () => {
      const top = heap[0]
      const last = heap.pop()!
      if (heap.length) {
        let i = 0
        while (true) {
          let child = i * 2 + 1
          if (child >= heap.length) break
          const right = child + 1
          if (right < heap.length && heap[right].f < heap[child].f) child = right
          if (heap[child].f >= last.f) break
          heap[i] = heap[child]
          i = child
        }
        heap[i] = last
      }
      return top
    }
    // Manhattan cost is admissible on the 4-way unit-cost cell grid.
    const heuristic = (x: number, z: number) => Math.abs(to[0] - x) + Math.abs(to[1] - z)
    if (Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]) > maxNodes) return undefined
    push({ x: from[0], z: from[1], key: startKey, g: 0, f: heuristic(from[0], from[1]) })
    const best = new Map<string, number>([[startKey, 0]])
    const closed = new Set<string>()
    let expanded = 0
    while (heap.length) {
      if (expanded >= maxNodes) return undefined
      const current = pop()
      if (closed.has(current.key)) continue
      if (current.key === goalKey) {
        const path: NavCell[] = []
        for (let node: Node | undefined = current; node; node = node.parent) path.push([node.x, node.z])
        return path.reverse()
      }
      closed.add(current.key)
      expanded++
      for (const [dx, dz] of NEIGHBORS) {
        const next: NavCell = [current.x + dx, current.z + dz]
        const key = cellKey(next[0], next[1])
        if (closed.has(key) || !linked([current.x, current.z], next, sealed, respectAllowed)) continue
        const g = current.g + 1
        if ((best.get(key) ?? Infinity) <= g) continue
        best.set(key, g)
        push({ x: next[0], z: next[1], key, g, f: g + heuristic(next[0], next[1]), parent: current })
      }
    }
    return null
  }

  function routeExists(
    from: NavCell,
    to: NavCell,
    sealed = false,
    respectAllowed = true,
    maxNodes = 16000,
  ): boolean | undefined {
    const path = routeCells(from, to, sealed, respectAllowed, maxNodes)
    return path === undefined ? undefined : path !== null
  }

  function nearestGridFree(point: NavPoint, sealed: boolean) {
    const baseX = Math.round(point.x / GRID_STEP)
    const baseZ = Math.round(point.z / GRID_STEP)
    for (let radius = 0; radius <= 7; radius++) {
      let best: { gx: number; gy: number; dist: number } | undefined
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue
          const gx = baseX + dx
          const gy = baseZ + dz
          const x = gx * GRID_STEP
          const z = gy * GRID_STEP
          if (!pointFree(x, z, sealed)) continue
          if (!wallSegmentFree(point, { x, z }, sealed)) continue
          const dist = Math.hypot(x - point.x, z - point.z)
          if (!best || dist < best.dist) best = { gx, gy, dist }
        }
      }
      if (best) return best
    }
    return undefined
  }

  /** Grid A* around furniture, pillars and partitions with straight-line smoothing. */
  function gridWaypoints(
    from: NavPoint,
    to: NavPoint,
    sealed: boolean,
    padding = GRID_PADDING,
  ): NavPoint[] | null {
    const start = depenetrate(from, sealed)
    const goal = depenetrate(to, sealed)
    const startMoved = Math.hypot(start.x - from.x, start.z - from.z) > 0.01
    const goalMoved = Math.hypot(goal.x - to.x, goal.z - to.z) > 0.01
    const end = goalMoved ? goal : to
    if (Math.hypot(start.x - end.x, start.z - end.z) < 0.01) {
      return startMoved ? [start] : [to]
    }
    if (clearSegment(start, end, sealed, true)) {
      const route = [end]
      if (startMoved) route.unshift(start)
      return route
    }
    const a = nearestGridFree(start, sealed)
    const b = nearestGridFree(end, sealed)
    if (!a || !b) return null
    const pad = Math.ceil(padding / GRID_STEP)
    const minGx = Math.min(a.gx, b.gx) - pad
    const maxGx = Math.max(a.gx, b.gx) + pad
    const minGy = Math.min(a.gy, b.gy) - pad
    const maxGy = Math.max(a.gy, b.gy) + pad
    const width = maxGx - minGx + 1
    const height = maxGy - minGy + 1
    const total = width * height
    if (total > MAX_GRID_NODES) return null
    const idOf = (gx: number, gy: number) => (gy - minGy) * width + (gx - minGx)
    const freeCache = new Map<number, boolean>()
    const isFree = (gx: number, gy: number) => {
      const id = idOf(gx, gy)
      let value = freeCache.get(id)
      if (value === undefined) {
        value = pointFree(gx * GRID_STEP, gy * GRID_STEP, sealed)
        freeCache.set(id, value)
      }
      return value
    }
    const canCross = (gx: number, gy: number, nx: number, nz: number) => {
      const ax = gx * GRID_STEP
      const az = gy * GRID_STEP
      const bx = nx * GRID_STEP
      const bz = nz * GRID_STEP
      const ca = cellAt(ax, az)
      const cb = cellAt(bx, bz)
      if (ca[0] === cb[0] && ca[1] === cb[1]) return true
      if (!linked(ca, cb, sealed)) return false
      const open = opening(ca, cb)
      const clearance = Math.max(0.12, passageClearance)
      if (ca[0] !== cb[0]) return Math.abs(az - open.z) <= open.half - clearance
      return Math.abs(ax - open.x) <= open.half - clearance
    }
    const startId = idOf(a.gx, a.gy)
    const goalId = idOf(b.gx, b.gy)
    const gScore = new Float32Array(total)
    const fScore = new Float32Array(total)
    gScore.fill(Infinity)
    fScore.fill(Infinity)
    const came = new Int32Array(total)
    came.fill(-1)
    const closed = new Uint8Array(total)
    const heap: number[] = []
    const swap = (i: number, j: number) => {
      const tmp = heap[i]
      heap[i] = heap[j]
      heap[j] = tmp
    }
    const push = (id: number) => {
      heap.push(id)
      let i = heap.length - 1
      while (i > 0) {
        const parent = (i - 1) >> 1
        if (fScore[heap[parent]] <= fScore[heap[i]]) break
        swap(parent, i)
        i = parent
      }
    }
    const pop = () => {
      const top = heap[0]
      const last = heap.pop()!
      if (heap.length) {
        heap[0] = last
        let i = 0
        while (true) {
          let child = i * 2 + 1
          if (child >= heap.length) break
          if (child + 1 < heap.length && fScore[heap[child + 1]] < fScore[heap[child]]) child++
          if (fScore[heap[i]] <= fScore[heap[child]]) break
          swap(i, child)
          i = child
        }
      }
      return top
    }
    const heuristic = (gx: number, gy: number) =>
      Math.hypot((gx - b.gx) * GRID_STEP, (gy - b.gy) * GRID_STEP)
    gScore[startId] = 0
    fScore[startId] = heuristic(a.gx, a.gy)
    push(startId)
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
    let found = false
    while (heap.length) {
      const id = pop()
      if (closed[id]) continue
      closed[id] = 1
      if (id === goalId) {
        found = true
        break
      }
      const gy = Math.floor(id / width) + minGy
      const gx = (id % width) + minGx
      for (const [dx, dz] of dirs) {
        const nx = gx + dx
        const nz = gy + dz
        if (nx < minGx || nx > maxGx || nz < minGy || nz > maxGy) continue
        const nid = idOf(nx, nz)
        if (closed[nid] || !isFree(nx, nz) || !canCross(gx, gy, nx, nz)) continue
        const tentative = gScore[id] + GRID_STEP
        if (tentative >= gScore[nid]) continue
        gScore[nid] = tentative
        fScore[nid] = tentative + heuristic(nx, nz)
        came[nid] = id
        push(nid)
      }
    }
    if (!found) return null
    const reversed: NavPoint[] = []
    let cursor = goalId
    while (true) {
      const gy = Math.floor(cursor / width) + minGy
      const gx = (cursor % width) + minGx
      reversed.push({ x: gx * GRID_STEP, z: gy * GRID_STEP })
      if (cursor === startId) break
      cursor = came[cursor]
      if (cursor < 0) return null
    }
    reversed.reverse()
    const raw: NavPoint[] = [start, ...reversed, end]
    // Door centers sit on the cell boundary, so rounding puts them in the next cell.
    // clearSegment already refuses walls and closed doors.
    const canSmooth = (p: NavPoint, q: NavPoint) => clearSegment(p, q, sealed, true)
    const route: NavPoint[] = []
    let i = 0
    while (i < raw.length - 1) {
      let j = raw.length - 1
      while (j > i + 1 && !canSmooth(raw[i], raw[j])) j--
      if (!canSmooth(raw[i], raw[j])) j = i + 1
      route.push(raw[j])
      i = j
    }
    if (startMoved) route.unshift(start)
    return route
  }

  function cellWaypoints(from: NavPoint, to: NavPoint, sealed: boolean): NavPoint[] | null {
    const a = cellAt(from.x, from.z)
    const b = cellAt(to.x, to.z)
    const path = findPath(a, b, sealed)
    if (!path) return null
    if (path.length === 1) {
      const cell = path[0]
      if (!coreSet.has(cellKey(cell[0], cell[1])) && obstaclesForCell(cell[0], cell[1]).length) {
        const center = { x: cell[0] * CELL, z: cell[1] * CELL }
        if (!clearSegment(from, center, sealed, true) || !clearSegment(center, to, sealed, true)) return null
        return [center, to]
      }
      // A same-cell fallback must never hand back a straight line through furniture.
      return clearSegment(from, to, sealed, true) ? [to] : null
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

  /**
   * Approximate walking distance through open doorways. Walls and detours
   * lengthen the route, so noise and pursuit can attenuate across them.
   */
  function routeLength(
    from: NavPoint,
    to: NavPoint,
    sealed = false,
    respectAllowed = true,
  ): number | undefined {
    const path = findPath(cellAt(from.x, from.z), cellAt(to.x, to.z), sealed, respectAllowed)
    if (!path) return undefined
    let total = 0
    let cursor = from
    for (let i = 1; i < path.length; i++) {
      const mid = doorMid(path[i - 1], path[i])
      total += Math.hypot(mid.x - cursor.x, mid.z - cursor.z)
      cursor = mid
    }
    return total + Math.hypot(to.x - cursor.x, to.z - cursor.z)
  }

  /** Obstacle-aware route from `from` to `to`, ending at the target itself. */
  function waypoints(from: NavPoint, to: NavPoint, sealed = false): NavPoint[] | null {
    const grid = gridWaypoints(from, to, sealed)
    if (grid) return grid
    // A local box can miss the detour around a large pile; widen it before
    // falling back to cell waypoints.
    const wide = gridWaypoints(from, to, sealed, CELL)
    if (wide) return wide
    return cellWaypoints(from, to, sealed)
  }

  /** Next point to walk to from `from` toward `to`, routing through doorways. */
  function nextWaypoint(from: NavPoint, to: NavPoint, sealed = false): NavPoint | null {
    const route = waypoints(from, to, sealed)
    if (!route) return null
    return route[0] ?? to
  }

  /** True when a straight segment only crosses open doorways and stays out of walls. */
  function clearSegment(
    a: NavPoint,
    b: NavPoint,
    sealed = false,
    furniture = false,
    escape = false,
    tight = false,
    sight = false,
  ) {
    const start = cellAt(a.x, a.z)
    const dx = b.x - a.x
    const dz = b.z - a.z
    const length = Math.hypot(dx, dz)
    if (length < 1e-4) return insideCorridorBounds(a.x, a.z)
    const steps = Math.max(2, Math.ceil(length / 0.12))
    const bodyMargin = tight ? 0.04 : obstacleMargin
    const edgeMargin = tight ? 0.04 : passageClearance
    let previous = start
    const startObstacles = escape ? obstaclesForCell(start[0], start[1]) : empty
    const startFurniture = escape && furniture ? furnitureObstacles(start[0], start[1]) : empty
    const leavingObstacle = hitsObstacle(startObstacles, a.x, a.z, bodyMargin)
    const leavingFurniture = hitsObstacle(startFurniture, a.x, a.z, furnitureMargin)
    let props = furniture || sight ? furnitureObstacles(start[0], start[1]) : empty
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const px = a.x + dx * t
      const pz = a.z + dz * t
      if (!insideCorridorBounds(px, pz)) return false
      const cell = cellAt(px, pz)
      if (sight) {
        if (sightCell && !sightCell(cell[0], cell[1])) return false
      } else if (allowCell && !allowCell(cell[0], cell[1])) return false
      // Smoothed movement segments must stay inside the same wall clearance
      // as their grid nodes; otherwise a corner cut leaves the route blocked.
      if (furniture && !sight && !tight && !wallClearance(px, pz, sealed)) return false
      if ((furniture || sight) && (cell[0] !== previous[0] || cell[1] !== previous[1])) {
        props = furnitureObstacles(cell[0], cell[1])
      }
      const obstacles = obstaclesForCell(cell[0], cell[1])
      if (obstacles.length && hitsObstacle(obstacles, px, pz, bodyMargin)) {
        if (!(leavingObstacle && hitsObstacle(startObstacles, px, pz, bodyMargin))) return false
      }
      if (sight) {
        for (const [x, y, z, w, h, d] of props) {
          // A tall cabinet blocks the creature, a low seat does not. A ray
          // targeting a standee or console may end inside its own collider.
          if (y + h / 2 < 1.28 || h < 1.15) continue
          if (Math.abs(b.x - x) <= w / 2 && Math.abs(b.z - z) <= d / 2) continue
          if (Math.abs(px - x) < w / 2 && Math.abs(pz - z) < d / 2) return false
        }
      } else if (furniture) {
        if (props.length && hitsObstacle(props, px, pz, furnitureMargin)) {
          if (!(leavingFurniture && hitsObstacle(startFurniture, px, pz, furnitureMargin))) return false
        }
      }
      if (cell[0] === previous[0] && cell[1] === previous[1]) continue
      if (!linked(previous, cell, sealed, !sight)) return false
      // Crossing the shared edge outside the opening passes through the wall.
      const open = opening(previous, cell)
      if (cell[0] !== previous[0]) {
        if (Math.abs(pz - open.z) > open.half - edgeMargin) return false
      } else if (Math.abs(px - open.x) > open.half - edgeMargin) {
        return false
      }
      previous = cell
    }
    return true
  }

  /** Sight line: walls block, only open doorways let the view through. */
  function hasSight(a: NavPoint, b: NavPoint, sealed = false) {
    return clearSegment(a, b, sealed, false, false, true, true)
  }

  /** Movement guard: the Being may not step across a wall, sealed door or furniture. */
  function isWalkable(a: NavPoint, b: NavPoint, sealed = false) {
    return clearSegment(a, b, sealed, true)
  }

  /** Step that can leave a sofa or pillar the Being is already overlapping. */
  function canStep(a: NavPoint, b: NavPoint, sealed = false) {
    if (!pointFree(b.x, b.z, sealed)) return false
    if (isWalkable(a, b, sealed)) return true
    // Already overlapping a sofa or pillar: allow a move that reaches a free point.
    if (!pointBlocked(a.x, a.z, true)) return false
    return clearSegment(a, b, sealed, true, true)
  }

  return {
    cells,
    cacheSizes: () => ({ obstacles: obstacleCache.size, furniture: furnitureCache.size }),
    cellAt,
    linked,
    findPath,
    reachableCells,
    reachableRegion,
    routeExists,
    routeCells,
    routeLength,
    waypoints,
    nextWaypoint,
    hasSight,
    isWalkable,
    pointFree,
    canStep,
    clampPoint,
    depenetrate,
    doorMid,
  }
}

export type Level0Nav = ReturnType<typeof createLevel0Nav>
