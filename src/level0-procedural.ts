import {
  CELL,
  CEILING,
  GATE_WIDTH,
  WALL,
  WALL_H,
  cells,
  coreCell,
  isLevel0Gateway,
  wideOpeningSolids,
  wingCells,
} from './level0-plan'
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

export type GeneratedCellKind = 'room' | 'hall' | 'tunnel'

function cellRandom(ix: number, iz: number, salt: number) {
  return edgeHash(ix, iz, ix, iz, salt)
}

/** Ordinary rooms, larger merged halls and narrow east-west tunnels. */
export function generatedCellKind(ix: number, iz: number): GeneratedCellKind {
  if (coreCell(ix, iz)) return 'room'
  const h = cellRandom(ix, iz, 17)
  if (h < 0.19) return 'tunnel'
  if (h < 0.43) return 'hall'
  return 'room'
}

export function tunnelWidth(ix: number, iz: number) {
  return 1.8 + cellRandom(ix, iz, 21) * 0.5
}

/** Clear width for tunnel edges; other generated edges use the standard bay. */
export function level0EdgeClearWidth(ax: number, az: number, bx: number, bz: number) {
  const at = generatedCellKind(ax, az) === 'tunnel'
  const bt = generatedCellKind(bx, bz) === 'tunnel'
  if (!at && !bt) return undefined
  const widths: number[] = []
  if (at) widths.push(tunnelWidth(ax, az))
  if (bt) widths.push(tunnelWidth(bx, bz))
  return Math.min(...widths)
}

/** Hall-to-hall edges have no wall or lintel: cells merge into a bigger room. */
export function isFullyOpenEdge(ax: number, az: number, bx: number, bz: number) {
  if (coreCell(ax, az) || coreCell(bx, bz)) return false
  return generatedCellKind(ax, az) === 'hall' && generatedCellKind(bx, bz) === 'hall'
}

function isTunnelEdge(ax: number, az: number, bx: number, bz: number) {
  return generatedCellKind(ax, az) === 'tunnel' || generatedCellKind(bx, bz) === 'tunnel'
}

/** Edge state before per-cell exit forcing. Tunnels only run east-west. */
function rawEdgeOpen(ax: number, az: number, bx: number, bz: number) {
  const aCore = coreCell(ax, az)
  const bCore = coreCell(bx, bz)
  if (aCore || bCore) return isLevel0Gateway(ax, az, bx, bz)
  if (isTunnelEdge(ax, az, bx, bz)) return az === bz
  if (isFullyOpenEdge(ax, az, bx, bz)) return true
  return edgeHash(ax, az, bx, bz) < OPEN_RATE
}

const forcedCache = new Map<string, Set<string>>()

/** Cells with fewer than two open exits force-open the lowest-hash walls. */
function forcedEdges(x: number, z: number) {
  const cacheKey = `${x},${z}`
  const cached = forcedCache.get(cacheKey)
  if (cached) return cached
  const edges = DIRS
    .map(([dx, dz]) => ({ ax: x, az: z, bx: x + dx, bz: z + dz }))
  const rawOpen = edges.filter(({ ax, az, bx, bz }) => rawEdgeOpen(ax, az, bx, bz))
  const forced = new Set<string>()
  if (rawOpen.length < 2) {
    const closed = edges
      .filter(edge => !coreCell(edge.bx, edge.bz))
      .filter(edge => !rawEdgeOpen(edge.ax, edge.az, edge.bx, edge.bz))
      .map(edge => ({
        ...edge,
        key: edgeKey(edge.ax, edge.az, edge.bx, edge.bz),
        hash: edgeHash(edge.ax, edge.az, edge.bx, edge.bz),
        tunnel: isTunnelEdge(edge.ax, edge.az, edge.bx, edge.bz) ? 1 : 0,
      }))
      .sort((a, b) => a.tunnel - b.tunnel || a.hash - b.hash)
    for (const edge of closed.slice(0, 2 - rawOpen.length)) forced.add(edge.key)
  }
  forcedCache.set(cacheKey, forced)
  return forced
}

/** Openness for any edge: gateways at core boundary, tunnels, halls, percolation. */
export function isLevel0EdgeOpen(ax: number, az: number, bx: number, bz: number) {
  const aCore = coreCell(ax, az)
  const bCore = coreCell(bx, bz)
  if (aCore || bCore) return isLevel0Gateway(ax, az, bx, bz)
  if (rawEdgeOpen(ax, az, bx, bz)) return true
  const key = edgeKey(ax, az, bx, bz)
  return forcedEdges(ax, az).has(key) || forcedEdges(bx, bz).has(key)
}

/** A tunnel keeps its narrow side walls only when it runs straight east-west. */
export function tunnelIsStraight(ix: number, iz: number) {
  if (generatedCellKind(ix, iz) !== 'tunnel') return false
  return !isLevel0EdgeOpen(ix, iz, ix, iz + 1) && !isLevel0EdgeOpen(ix, iz, ix, iz - 1)
}

const FURN = {
  wood: 'furn-wood',
  fabric: 'furn-fabric',
  velvet: 'furn-velvet',
  cardboard: 'furn-cardboard',
  dark: 'furn-dark',
  screen: 'furn-screen',
} as const

export const furnitureTypes = [
  'chair', 'carton', 'boxes', 'sofa', 'table', 'crt', 'cabinet', 'dresser',
] as const
export type GeneratedFurnitureType = (typeof furnitureTypes)[number]
export type GeneratedFurnitureItem = {
  type: GeneratedFurnitureType
  x: number
  y: number
  z: number
  yaw: number
  tiltX: number
  tiltZ: number
}

type LocalFurnitureBox = [number, number, number, number, number, number, string]

/** Local collision boxes matching the Blender models, in metres. */
const FURNITURE_COLLIDERS: Record<GeneratedFurnitureType, LocalFurnitureBox[]> = {
  chair: [
    [0, 0.45, 0, 0.56, 0.18, 0.56, FURN.fabric],
    [0, 0.9, -0.22, 0.56, 0.95, 0.1, FURN.wood],
  ],
  carton: [[0, 0.28, 0, 0.68, 0.56, 0.54, FURN.cardboard]],
  boxes: [
    [0, 0.26, 0, 0.66, 0.52, 0.56, FURN.cardboard],
    [0.04, 0.715, -0.04, 0.52, 0.41, 0.44, FURN.cardboard],
  ],
  sofa: [
    [0, 0.29, 0, 1.72, 0.58, 0.82, FURN.velvet],
    [0, 0.64, -0.3, 1.72, 0.62, 0.2, FURN.velvet],
    [-0.79, 0.37, 0, 0.14, 0.74, 0.82, FURN.velvet],
    [0.79, 0.37, 0, 0.14, 0.74, 0.82, FURN.velvet],
  ],
  table: [
    [0, 0.74, 0, 1.24, 0.08, 0.74, FURN.wood],
    [-0.53, 0.36, -0.3, 0.07, 0.72, 0.07, FURN.wood],
    [0.53, 0.36, -0.3, 0.07, 0.72, 0.07, FURN.wood],
    [-0.53, 0.36, 0.3, 0.07, 0.72, 0.07, FURN.wood],
    [0.53, 0.36, 0.3, 0.07, 0.72, 0.07, FURN.wood],
  ],
  crt: [
    [0, 0.22, 0, 0.84, 0.44, 0.56, FURN.cardboard],
    [0, 0.69, -0.02, 0.74, 0.54, 0.5, FURN.dark],
    [0, 0.78, 0.207, 0.44, 0.29, 0.02, FURN.screen],
  ],
  cabinet: [[0, 0.68, 0, 0.78, 1.36, 0.54, FURN.dark]],
  dresser: [[0, 0.59, 0, 1.12, 1.18, 0.56, FURN.wood]],
}

/** Local half-footprint used to push corrupted pieces into corner walls. */
const FURNITURE_HALF: Record<GeneratedFurnitureType, [number, number]> = {
  chair: [0.3, 0.3],
  carton: [0.35, 0.28],
  boxes: [0.35, 0.3],
  sofa: [0.86, 0.43],
  table: [0.63, 0.39],
  crt: [0.44, 0.3],
  cabinet: [0.39, 0.29],
  dresser: [0.57, 0.29],
}

const CORE_CELLS = [...cells, ...wingCells]

/** 0 near authored rooms, rising to 1 far from the core: reality decays slowly. */
export function generatedCorruption(ix: number, iz: number) {
  if (coreCell(ix, iz)) return 0
  let nearest = Infinity
  for (const [cx, cz] of CORE_CELLS) {
    nearest = Math.min(nearest, Math.max(Math.abs(ix - cx), Math.abs(iz - cz)))
  }
  return Math.min(1, Math.max(0, (nearest - 1) / 11))
}

function cornerYaw(sx: number, sz: number, random: number) {
  if (random > 0.5) return sx > 0 ? -Math.PI / 2 : Math.PI / 2
  return sz > 0 ? Math.PI : 0
}

/** Turn a local axis-aligned collider by a quarter-turn yaw. */
function placedSolid(
  item: GeneratedFurnitureItem,
  [lx, ly, lz, w, h, d, finish]: LocalFurnitureBox,
): Solid {
  const c = Math.cos(item.yaw)
  const s = Math.sin(item.yaw)
  const swap = Math.abs(s) > 0.5
  return [
    item.x + lx * c + lz * s,
    ly + item.y,
    item.z - lx * s + lz * c,
    swap ? d : w,
    h,
    swap ? w : d,
    finish,
  ]
}

/** Deterministic furniture placement with distance-based texture corruption. */
export function generatedFurnitureLayout(ix: number, iz: number): GeneratedFurnitureItem[] {
  if (coreCell(ix, iz)) return []
  const kind = generatedCellKind(ix, iz)
  if (kind === 'tunnel') return []
  const count = kind === 'hall'
    ? 2 + Math.floor(cellRandom(ix, iz, 32) * 2)
    : 1 + Math.floor(cellRandom(ix, iz, 32) * 2)
  const corners: Array<[number, number]> = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
  const start = Math.floor(cellRandom(ix, iz, 40) * 4)
  const severity = generatedCorruption(ix, iz)
  const items: GeneratedFurnitureItem[] = []
  for (let i = 0; i < count; i++) {
    const [sx, sz] = corners[(start + i) % 4]
    const cx = ix * CELL
    const cz = iz * CELL
    let x = cx + sx * (1.46 + cellRandom(ix, iz, 41 + i) * 0.08)
    let z = cz + sz * (1.46 + cellRandom(ix, iz, 51 + i) * 0.08)
    const type = furnitureTypes[Math.floor(cellRandom(ix, iz, 61 + i) * furnitureTypes.length)]
    const yaw = cornerYaw(sx, sz, cellRandom(ix, iz, 71 + i))
    let y = 0
    let tiltX = 0
    let tiltZ = 0
    if (cellRandom(ix, iz, 141 + i) < 0.025 + 0.975 * severity) {
      const strength = 0.12 + 0.88 * severity
      y = -cellRandom(ix, iz, 151 + i) * 0.3 * strength
      tiltX = (cellRandom(ix, iz, 161 + i) - 0.5) * 0.32 * strength
      tiltZ = (cellRandom(ix, iz, 171 + i) - 0.5) * 0.32 * strength
      const [halfX, halfZ] = FURNITURE_HALF[type]
      const swap = Math.abs(Math.sin(yaw)) > 0.5
      const hx = swap ? halfZ : halfX
      const hz = swap ? halfX : halfZ
      const wallFace = CELL / 2 - WALL / 2
      const penetration = (0.08 + cellRandom(ix, iz, 181 + i) * 0.22) * strength
      if (!isFullyOpenEdge(ix, iz, ix + sx, iz)) {
        const shift = Math.max(0, wallFace - Math.abs(x - cx) - hx + penetration)
        x += sx * shift
      }
      if (!isFullyOpenEdge(ix, iz, ix, iz + sz)) {
        const shift = Math.max(0, wallFace - Math.abs(z - cz) - hz + penetration)
        z += sz * shift
      }
    }
    items.push({ type, x, y, z, yaw, tiltX, tiltZ })
  }
  return items
}

/** Collider solids for every piece placed in a cell. */
export function generatedFurniture(ix: number, iz: number): Solid[] {
  return generatedFurnitureLayout(ix, iz).flatMap(item =>
    FURNITURE_COLLIDERS[item.type].map(local => placedSolid(item, local)),
  )
}

/** Solids for one generated cell: floor, ceiling, edges, tunnel walls and props. */
export function generatedCellSolids(ix: number, iz: number): Solid[] {
  if (coreCell(ix, iz)) return []
  const cx = ix * CELL
  const cz = iz * CELL
  const half = CELL / 2
  const yWall = WALL_H / 2
  const kind = generatedCellKind(ix, iz)
  const solids: Solid[] = [
    [cx, -0.08, cz, CELL, 0.16, CELL, 'floor'],
    [cx, CEILING - 0.02, cz, CELL + 0.2, 0.08, CELL + 0.2, 'ceiling'],
  ]
  if (kind === 'tunnel' && tunnelIsStraight(ix, iz)) {
    const offset = tunnelWidth(ix, iz) / 2 + WALL / 2
    solids.push(
      [cx, yWall, cz - offset, CELL, WALL_H, WALL, 'wall'],
      [cx, yWall, cz + offset, CELL, WALL_H, WALL, 'wall'],
    )
  }
  for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
    const nx = ix + dx
    const nz = iz + dz
    // The authored core owns all boundary edges, including wide gateways.
    if (coreCell(nx, nz)) continue
    if (isFullyOpenEdge(ix, iz, nx, nz)) continue
    if (isLevel0EdgeOpen(ix, iz, nx, nz)) {
      const width = level0EdgeClearWidth(ix, iz, nx, nz) ?? GATE_WIDTH
      solids.push(...wideOpeningSolids(ix, iz, dx, dz, width))
    } else if (dx !== 0) {
      solids.push([cx + half - WALL / 2, yWall, cz, WALL, WALL_H, CELL, 'wall'])
    } else {
      solids.push([cx, yWall, cz + half - WALL / 2, CELL, WALL_H, WALL, 'wall'])
    }
  }
  solids.push(...generatedFurniture(ix, iz))
  return solids
}

export type LampState = 'lit' | 'dim' | 'dead'

export function generatedLampPattern(ix: number, iz: number) {
  const kind = generatedCellKind(ix, iz)
  const dim = kind === 'tunnel' ? cellRandom(ix, iz, 7) < 0.45 : cellRandom(ix, iz, 7) < 0.18
  const dying = (salt: number): LampState => (cellRandom(ix, iz, salt) < 0.32 ? 'dim' : 'dead')
  if (kind === 'tunnel') {
    const first: LampState = dim
      ? (cellRandom(ix, iz, 14) < 0.3 ? 'lit' : 'dim')
      : 'lit'
    const second: LampState = dim
      ? dying(15)
      : (cellRandom(ix, iz, 11) > 0.55 ? 'lit' : dying(16))
    return {
      dim,
      offsets: [
        [-1.25, 0, first],
        [1.25, 0, second],
      ] as Array<[number, number, LampState]>,
    }
  }
  const first: LampState = dim
    ? (cellRandom(ix, iz, 14) < 0.28 ? 'lit' : 'dim')
    : 'lit'
  const second: LampState = dim
    ? dying(15)
    : (cellRandom(ix, iz, 12) < 0.18 ? 'dim' : 'lit')
  const third: LampState = dim
    ? dying(16)
    : (cellRandom(ix, iz, 13) < 0.18 ? 'dim' : 'lit')
  const fourth: LampState = dim
    ? 'dead'
    : (cellRandom(ix, iz, 11) > 0.38
      ? (cellRandom(ix, iz, 17) < 0.2 ? 'dim' : 'lit')
      : dying(18))
  const offsets: Array<[number, number, LampState]> = [
    [-1.05, -0.85, first],
    [1.05, -0.85, second],
    [-1.05, 0.85, third],
    [1.05, 0.85, fourth],
  ]
  return { dim, offsets }
}
