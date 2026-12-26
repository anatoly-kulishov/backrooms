import {
  CELL,
  CEILING,
  GATE_WIDTH,
  WALL,
  WALL_H,
  coreCell,
  isLevel0Gateway,
  wideOpeningSolids,
} from './plan'
import { depthStage } from './depth'
export { level0Depth as generatedCorruption } from './depth'
import type { Solid } from '../../shared/types'
import { activeWorld, edgeKey, hashInt } from './world'
import { GENERATED_WARNING_COUNT } from '../render/graffiti'
import {
  ceilingGlitches,
  glitchSolids,
  structuralGlitches,
  type CeilingGlitch,
  type StructuralGlitch,
} from '../render/glitches'
import { carveVentWall, ventShaftForCell, ventShaftSolids } from '../render/set-piece-solids'

const OPEN_RATE = 0.62
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

/** Deterministic 0..1 from an undirected edge midpoint. */
export function edgeHash(ax: number, az: number, bx: number, bz: number, salt = 0) {
  const mx = ax + bx
  const mz = az + bz
  return hashInt(
    Math.imul(mx, 73856093) ^ Math.imul(mz, 19349663) ^ Math.imul(salt + 1, 83492791) ^ activeWorld().salt,
  )
}

export type GeneratedCellKind = 'room' | 'hall' | 'corridor'
export type CorridorAxis = 'h' | 'v' | 'j'
export type CorridorProfile = 'hallway' | 'tunnel' | 'duct'
export type GeneratedRoomStyle = 'plain' | 'pillars' | 'partition' | 'frames'
export type GeneratedCeilingProfile = 'flat' | 'beam' | 'soffit'

function cellRandom(ix: number, iz: number, salt: number) {
  return edgeHash(ix, iz, ix, iz, salt)
}

function zoneHash(ix: number, iz: number, salt: number, size = 5) {
  const dx = Math.floor(ix / size)
  const dz = Math.floor(iz / size)
  return hashInt(Math.imul(dx, 73856093) ^ Math.imul(dz, 19349663) ^ Math.imul(salt, 83492791) ^ activeWorld().salt)
}

function mod(value: number, size: number) {
  return ((value % size) + size) % size
}

/** Deterministic sparse placement for a raised vent shaft inside a generated room. */
function ventCandidate(ix: number, iz: number) {
  if (coreCell(ix, iz) || activeWorld().storyIndex(ix, iz) !== undefined) return false
  const kind = generatedCellKind(ix, iz)
  if (kind !== 'room' && kind !== 'hall') return false
  const nx = ix
  const nz = iz - 1
  if (coreCell(nx, nz) || activeWorld().storyIndex(nx, nz) !== undefined) return false
  const northKind = generatedCellKind(nx, nz)
  if (northKind !== 'room' && northKind !== 'hall') return false
  // Hatch wall and west shell wall both need solid walls; no nearby soft walls.
  if (isLevel0EdgeOpen(ix, iz, nx, nz) || isLevel0EdgeOpen(ix - 1, iz, ix, iz)) return false
  return cellRandom(ix, iz, 505) < 0.85
}

/** Generated cell carrying the raised wallpapered passage and its ladder landing. */
export function generatedVentCell(ix: number, iz: number) {
  if (!ventCandidate(ix, iz)) return false
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue
      const nx = ix + dx
      const nz = iz + dz
      if (!ventCandidate(nx, nz)) continue
      if (nx < ix || (nx === ix && nz < iz)) return false
    }
  }
  return true
}

/** Room directly north of a generated vent shaft, holding the exit hatch and ladder. */
export function generatedVentExitCell(ix: number, iz: number) {
  return generatedVentCell(ix, iz + 1)
}

/** Long parallel corridor bands inside dedicated far districts. */
function corridorDistrictAxis(ix: number, iz: number): 'h' | 'v' | undefined {
  if (coreCell(ix, iz)) return undefined
  const nearCore = ix >= -4 && ix <= 8 && iz >= -4 && iz <= 6
  if (nearCore) return undefined
  const zone = zoneHash(ix, iz, 301)
  if (zone < 0.28 || zone >= 0.46) return undefined
  const horizontal = zoneHash(ix, iz, 303) < 0.5
  const row = mod(horizontal ? iz : ix, 5)
  if (row !== 2) return undefined
  return horizontal ? 'h' : 'v'
}

/** Ordinary yellow rooms, long room rows, open hall blocks and corridor networks. */
export function generatedCellKind(ix: number, iz: number): GeneratedCellKind {
  if (coreCell(ix, iz) || activeWorld().storyIndex(ix, iz) !== undefined) return 'room'
  // Keep the authored approach random; large structured districts begin further out.
  const nearCore = ix >= -4 && ix <= 8 && iz >= -4 && iz <= 6
  if (!nearCore) {
    const zone = zoneHash(ix, iz, 301)
    if (zone < 0.16) return 'room'
    if (zone < 0.28) return 'hall'
    if (corridorDistrictAxis(ix, iz)) return 'corridor'
  }
  const h = cellRandom(ix, iz, 17)
  if (h < 0.24) return 'corridor'
  if (h < 0.47) return 'hall'
  return 'room'
}

/** Dropped beams and perimeter soffits break the flat ceiling over long walks. */
export function generatedCeilingProfile(ix: number, iz: number): GeneratedCeilingProfile {
  if (coreCell(ix, iz)) return 'flat'
  const kind = generatedCellKind(ix, iz)
  if (kind === 'corridor') return 'flat'
  const h = cellRandom(ix, iz, 311)
  if (kind === 'hall' && h < 0.44) return 'soffit'
  if (kind === 'room' && h >= 0.30 && h < 0.56) return 'beam'
  return 'flat'
}

/** Interior architecture layered on room/hall cells. */
export function generatedCellStyle(ix: number, iz: number): GeneratedRoomStyle {
  if (coreCell(ix, iz)) return 'plain'
  if (activeWorld().storyIndex(ix, iz) !== undefined) return 'plain'
  if (generatedVentCell(ix, iz) || generatedVentExitCell(ix, iz)) return 'plain'
  const kind = generatedCellKind(ix, iz)
  if (kind === 'corridor') return 'plain'
  const h = cellRandom(ix, iz, 29)
  if (kind === 'hall') {
    if (h < 0.38) return 'pillars'
    if (h < 0.57) return 'frames'
    return 'plain'
  }
  if (h < 0.31) return 'partition'
  if (h < 0.43) return 'frames'
  return 'plain'
}

export function corridorAxis(ix: number, iz: number): CorridorAxis | undefined {
  if (generatedCellKind(ix, iz) !== 'corridor') return undefined
  const districtAxis = corridorDistrictAxis(ix, iz)
  if (districtAxis) return districtAxis
  const h = cellRandom(ix, iz, 33)
  if (h < 0.18) return 'j'
  return h < 0.59 ? 'h' : 'v'
}

export const CRAWL_HEIGHT = 1.32

export function corridorProfile(ix: number, iz: number): CorridorProfile | undefined {
  if (generatedCellKind(ix, iz) !== 'corridor') return undefined
  if (corridorLow(ix, iz)) return 'duct'
  return cellRandom(ix, iz, 47) < 0.58 ? 'tunnel' : 'hallway'
}

export function corridorTunnel(ix: number, iz: number) {
  return corridorProfile(ix, iz) === 'tunnel'
}

export function corridorWidth(ix: number, iz: number) {
  if (corridorLow(ix, iz)) return 1.15 + cellRandom(ix, iz, 22) * 0.32
  if (corridorTunnel(ix, iz)) return 1.42 + cellRandom(ix, iz, 23) * 0.24
  return 1.7 + cellRandom(ix, iz, 21) * 0.72
}

function corridorAccepts(ix: number, iz: number, horizontal: boolean) {
  const axis = corridorAxis(ix, iz)
  if (!axis) return false
  if (axis === 'j') return true
  return axis === 'h' ? horizontal : !horizontal
}

function isCorridorEdge(ax: number, az: number, bx: number, bz: number) {
  return generatedCellKind(ax, az) === 'corridor' || generatedCellKind(bx, bz) === 'corridor'
}

/** Hall-to-hall edges have no wall or lintel: cells merge into a bigger room. */
export function isFullyOpenEdge(ax: number, az: number, bx: number, bz: number) {
  if (coreCell(ax, az) || coreCell(bx, bz)) return false
  return generatedCellKind(ax, az) === 'hall' && generatedCellKind(bx, bz) === 'hall'
}

/** Edge state before per-cell exit forcing. Corridors only open along their axis. */
function rawEdgeOpen(ax: number, az: number, bx: number, bz: number) {
  const aCore = coreCell(ax, az)
  const bCore = coreCell(bx, bz)
  if (aCore || bCore) return isLevel0Gateway(ax, az, bx, bz)
  if (activeWorld().isStoryEdge(ax, az, bx, bz)) return true
  const horizontal = az === bz
  const aCor = generatedCellKind(ax, az) === 'corridor'
  const bCor = generatedCellKind(bx, bz) === 'corridor'
  if (aCor || bCor) {
    if (aCor && bCor) {
      if (!corridorAccepts(ax, az, horizontal) || !corridorAccepts(bx, bz, horizontal)) return false
      return edgeHash(ax, az, bx, bz, 9) < 0.94
    }
    const [cx, cz] = aCor ? [ax, az] : [bx, bz]
    if (!corridorAccepts(cx, cz, horizontal)) return false
    return edgeHash(ax, az, bx, bz, 3) < 0.82
  }
  if (isFullyOpenEdge(ax, az, bx, bz)) return true
  return edgeHash(ax, az, bx, bz) < OPEN_RATE
}

export const FORCED_EDGE_CACHE_LIMIT = 2048
const forcedCache = new Map<string, Set<string>>()
let cachedWorld = activeWorld()

/** Current number of cached per-cell edge overrides (for tests and telemetry). */
export function forcedEdgeCacheSize() {
  return forcedCache.size
}

function syncWorld() {
  if (cachedWorld !== activeWorld()) {
    cachedWorld = activeWorld()
    forcedCache.clear()
    furnitureCache.clear()
  }
}

/** Cells with fewer than two open exits force-open the lowest-hash walls. */
function forcedEdges(x: number, z: number) {
  syncWorld()
  const cacheKey = `${x},${z}`
  const cached = forcedCache.get(cacheKey)
  if (cached) {
    // Touch on read so the oldest untouched cells are evicted first.
    forcedCache.delete(cacheKey)
    forcedCache.set(cacheKey, cached)
    return cached
  }
  const edges = DIRS
    .map(([dx, dz]) => ({ ax: x, az: z, bx: x + dx, bz: z + dz }))
  const rawOpen = edges.filter(({ ax, az, bx, bz }) => rawEdgeOpen(ax, az, bx, bz))
  const forced = new Set<string>()
  // Two exits can still form a closed island. Every cell must also have a
  // neighbour closer to the greeter, or a gateway into the connected core.
  const [gx, gz] = activeWorld().greeter
  const distance = Math.abs(x - gx) + Math.abs(z - gz)
  const inward = ({ bx, bz }: { bx: number; bz: number }) =>
    coreCell(bx, bz) || Math.abs(bx - gx) + Math.abs(bz - gz) < distance
  const needsLink = !rawOpen.some(inward)
  if (rawOpen.length < 2 || needsLink) {
    const closed = edges
      .filter(edge => !coreCell(edge.bx, edge.bz))
      .filter(edge => !rawEdgeOpen(edge.ax, edge.az, edge.bx, edge.bz))
      .map(edge => {
        const horizontal = edge.az === edge.bz
        const bothCor =
          generatedCellKind(edge.ax, edge.az) === 'corridor' &&
          generatedCellKind(edge.bx, edge.bz) === 'corridor'
        const incompatible = bothCor && (
          !corridorAccepts(edge.ax, edge.az, horizontal) ||
          !corridorAccepts(edge.bx, edge.bz, horizontal)
        )
        const axisFit = corridorAccepts(x, z, horizontal) ? 0 : 2
        return {
          ...edge,
          key: edgeKey(edge.ax, edge.az, edge.bx, edge.bz),
          hash: edgeHash(edge.ax, edge.az, edge.bx, edge.bz),
          priority: incompatible ? 4 : axisFit + (isCorridorEdge(edge.ax, edge.az, edge.bx, edge.bz) ? 1 : 0),
        }
      })
      .sort((a, b) => (needsLink ? Number(inward(b)) - Number(inward(a)) : 0) ||
        a.priority - b.priority || a.hash - b.hash)
    for (const edge of closed.slice(0, Math.max(Number(needsLink), 2 - rawOpen.length))) forced.add(edge.key)
  }
  forcedCache.set(cacheKey, forced)
  if (forcedCache.size > FORCED_EDGE_CACHE_LIMIT) {
    const oldest = forcedCache.keys().next().value
    if (oldest !== undefined) forcedCache.delete(oldest)
  }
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

/** A corridor keeps its narrow side walls only when no side exit breaks it. */
export function corridorIsStraight(ix: number, iz: number) {
  if (generatedCellKind(ix, iz) !== 'corridor') return false
  const axis = corridorAxis(ix, iz)
  if (axis === 'h') {
    return !isLevel0EdgeOpen(ix, iz, ix, iz + 1) && !isLevel0EdgeOpen(ix, iz, ix, iz - 1)
  }
  if (axis === 'v') {
    return !isLevel0EdgeOpen(ix, iz, ix + 1, iz) && !isLevel0EdgeOpen(ix, iz, ix - 1, iz)
  }
  return false
}

/** Low maintenance corridors that force the player to crouch. */
export function corridorLow(ix: number, iz: number) {
  if (coreCell(ix, iz)) return false
  if (generatedCellKind(ix, iz) !== 'corridor') return false
  if (!corridorIsStraight(ix, iz)) return false
  for (const [dx, dz] of DIRS) {
    if (coreCell(ix + dx, iz + dz)) return false
  }
  return cellRandom(ix, iz, 45) < 0.52
}

/** How tightly the generated cell boxes the player in, 0 open to 1 crawl. */
export function generatedClaustrophobia(ix: number, iz: number) {
  if (coreCell(ix, iz)) return 0.14
  if (activeWorld().storyIndex(ix, iz) !== undefined) return 0.12
  const kind = generatedCellKind(ix, iz)
  if (kind === 'corridor') {
    if (corridorLow(ix, iz)) return 1
    const narrow = Math.min(1, Math.max(0, (2.42 - corridorWidth(ix, iz)) / 1))
    return Math.min(1, 0.34 + narrow * 0.66 + (corridorTunnel(ix, iz) ? 0.08 : 0))
  }
  const style = generatedCellStyle(ix, iz)
  const ceiling = generatedCeilingProfile(ix, iz)
  let value = kind === 'hall' ? 0.08 : 0.16
  if (style === 'partition') value = 0.46
  else if (style === 'frames') value = 0.38
  else if (style === 'pillars') value = 0.22
  if (ceiling === 'beam') value += 0.08
  else if (ceiling === 'soffit') value += 0.12
  return Math.min(1, value)
}

export type GeneratedRegionId = 'yellow' | 'amber' | 'olive' | 'rose'
export type GeneratedRegion = {
  id: GeneratedRegionId
  wall: string
  floor: string
  ceiling: string
}

/** Coarse wallpaper and carpet variants so distant halls read as different districts. */
export const generatedRegions: readonly GeneratedRegion[] = [
  { id: 'yellow', wall: '#fff6da', floor: '#e8d9a8', ceiling: '#ffffff' },
  { id: 'amber', wall: '#ffe9c4', floor: '#dcbf86', ceiling: '#f5eedf' },
  { id: 'olive', wall: '#e6e8c8', floor: '#cfcfa4', ceiling: '#ece9d4' },
  { id: 'rose', wall: '#f5dfcf', floor: '#e0c4a0', ceiling: '#f3e9df' },
]

export function generatedRegion(ix: number, iz: number): GeneratedRegion {
  if (coreCell(ix, iz)) return generatedRegions[0]
  const index = Math.floor(zoneHash(ix, iz, 211, 6) * generatedRegions.length)
  return generatedRegions[index % generatedRegions.length]
}

/** Rare unlit cells; olive districts are more likely to have lost their fixtures. */
export function generatedDarkCell(ix: number, iz: number) {
  if (coreCell(ix, iz)) return false
  if (generatedVentCell(ix, iz) || generatedVentExitCell(ix, iz)) return false
  const region = generatedRegion(ix, iz)
  const chance = region.id === 'olive' ? 0.24 : 0.06
  return cellRandom(ix, iz, 231) < chance
}

/** Office clusters share a district and favor desks, chairs, CRTs and boxes. */
export function generatedOfficeCell(ix: number, iz: number) {
  if (coreCell(ix, iz)) return false
  if (generatedVentCell(ix, iz) || generatedVentExitCell(ix, iz)) return false
  if (generatedCellKind(ix, iz) === 'corridor') return false
  return zoneHash(ix, iz, 241) < 0.24
}

export type GeneratedLandmarkKind = 'arrow' | 'message' | 'tally'
export const GENERATED_MESSAGE_VARIANTS = GENERATED_WARNING_COUNT
export type GeneratedLandmark = {
  kind: GeneratedLandmarkKind
  variant?: number
  x: number
  y: number
  z: number
  yaw: number
  w: number
  h: number
}

/** Closed wall inside a cell for painted arrows and scrawled warnings. */
function landmarkWall(ix: number, iz: number, pick: number) {
  const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const
  const closed = dirs.filter(([dx, dz]) => {
    const nx = ix + dx
    const nz = iz + dz
    if (coreCell(nx, nz)) return false
    if (isFullyOpenEdge(ix, iz, nx, nz)) return false
    return !isLevel0EdgeOpen(ix, iz, nx, nz)
  })
  if (!closed.length) return undefined
  const [dx, dz] = closed[Math.floor(pick * closed.length) % closed.length]
  const off = 0.014
  // Walls on the north and east belong to this cell; south and west walls
  // sit in the neighbour's band. Anchor the mark to the visible room face.
  const face = dx !== 0
    ? (dx > 0 ? CELL / 2 - WALL : -CELL / 2) - dx * off
    : (dz > 0 ? CELL / 2 - WALL : -CELL / 2) - dz * off
  return {
    x: ix * CELL + (dx !== 0 ? face : 0),
    z: iz * CELL + (dz !== 0 ? face : 0),
    yaw: Math.atan2(-dx, -dz),
    dx,
    dz,
  }
}

/** Canonical sparse marks: painted arrows and "stay still" warnings. */
export function generatedLandmark(ix: number, iz: number): GeneratedLandmark | undefined {
  if (coreCell(ix, iz) || activeWorld().storyIndex(ix, iz) !== undefined) return undefined
  if (generatedVentCell(ix, iz) || generatedVentExitCell(ix, iz)) return undefined
  if (generatedCellKind(ix, iz) === 'corridor') return undefined
  let feature: 'dark' | 'hall' | undefined
  for (const [dx, dz] of DIRS) {
    const nx = ix + dx
    const nz = iz + dz
    if (coreCell(nx, nz)) continue
    if (generatedCellKind(nx, nz) === 'hall') feature = feature ?? 'hall'
    if (generatedDarkCell(nx, nz)) feature = 'dark'
  }
  const h = cellRandom(ix, iz, 271)
  if (h >= (feature ? 0.14 : 0.08)) return undefined
  const message = feature === 'dark' ? h >= 0.03 : h >= 0.064
  const tally = message && cellRandom(ix, iz, 279) < 0.25
  const wall = landmarkWall(ix, iz, cellRandom(ix, iz, 276))
  if (!wall) return undefined
  const along = (cellRandom(ix, iz, 277) - 0.5) * (message ? 1.1 : 1.7)
  return {
    kind: tally ? 'tally' : message ? 'message' : 'arrow',
    variant: tally
      ? Math.floor(cellRandom(ix, iz, 280) * 3) % 3
      : message
        ? Math.floor(cellRandom(ix, iz, 278) * GENERATED_MESSAGE_VARIANTS) % GENERATED_MESSAGE_VARIANTS
        : 0,
    x: wall.x + (wall.dx !== 0 ? 0 : along),
    y: tally ? 1.5 : message ? 1.62 : 1.42,
    z: wall.z + (wall.dx !== 0 ? along : 0),
    yaw: wall.yaw,
    w: tally ? 0.86 : message ? 1.55 : 0.78,
    h: tally ? 0.86 : message ? 0.54 : 0.46,
  }
}

/** Door size and sideways offset for a generated cell edge. */
export function level0EdgeOpening(ax: number, az: number, bx: number, bz: number) {
  if (coreCell(ax, az) || coreCell(bx, bz)) return { width: GATE_WIDTH, offset: 0 }
  if (activeWorld().isStoryEdge(ax, az, bx, bz)) return { width: 1.8, offset: 0 }
  if (isFullyOpenEdge(ax, az, bx, bz)) return { width: CELL, offset: 0 }
  const aCor = generatedCellKind(ax, az) === 'corridor'
  const bCor = generatedCellKind(bx, bz) === 'corridor'
  let width: number
  if (aCor || bCor) {
    if (aCor && bCor) width = Math.min(corridorWidth(ax, az), corridorWidth(bx, bz))
    else width = aCor ? corridorWidth(ax, az) : corridorWidth(bx, bz)
  } else {
    const hallEdge = generatedCellKind(ax, az) === 'hall' || generatedCellKind(bx, bz) === 'hall'
    width = hallEdge
      ? 1.9 + edgeHash(ax, az, bx, bz, 31) * 0.78
      : 1.36 + edgeHash(ax, az, bx, bz, 31) * 0.78
  }
  width = Math.min(width, CELL - 0.9)
  if (aCor || bCor) return { width, offset: 0 }
  const maxOffset = Math.min(0.55, (CELL - width) * 0.24)
  const offset = (edgeHash(ax, az, bx, bz, 37) * 2 - 1) * maxOffset
  return { width, offset }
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
    [0.31, 1.02, -0.08, 0.5, 0.42, 0.36, FURN.dark],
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
export const FURNITURE_HALF: Record<GeneratedFurnitureType, [number, number]> = {
  chair: [0.3, 0.3],
  carton: [0.35, 0.28],
  boxes: [0.35, 0.3],
  sofa: [0.86, 0.43],
  table: [0.63, 0.39],
  crt: [0.44, 0.3],
  cabinet: [0.39, 0.29],
  dresser: [0.57, 0.29],
}


const CORNERS: Array<[number, number]> = [[-1, -1], [1, -1], [-1, 1], [1, 1]]

function partitionQuadrant(ix: number, iz: number): [number, number] | undefined {
  if (generatedCellStyle(ix, iz) !== 'partition') return undefined
  return CORNERS[Math.floor(cellRandom(ix, iz, 201) * 4) % 4]
}

/** Pillars and partition stubs that sit inside a room or hall. */
export function generatedInteriorObstacles(ix: number, iz: number): Solid[] {
  if (coreCell(ix, iz)) return []
  const style = generatedCellStyle(ix, iz)
  const cx = ix * CELL
  const cz = iz * CELL
  const yWall = WALL_H / 2
  if (style === 'pillars' || style === 'frames') {
    const width = style === 'pillars' ? 0.38 : 0.2
    const reach = style === 'pillars' ? 1.35 : 1.45
    return CORNERS.map(([sx, sz]): Solid => [
      cx + sx * reach,
      yWall,
      cz + sz * reach,
      width,
      WALL_H,
      width,
      'wall',
    ])
  }
  if (style === 'partition') {
    const [sx, sz] = partitionQuadrant(ix, iz)!
    return [
      [cx + sx * 1.625, yWall, cz + sz * 1.1, 1.45, WALL_H, WALL, 'wall'],
      [cx + sx * 1.65, yWall, cz + sz * 1.75, WALL, WALL_H, 1.3, 'wall'],
    ]
  }
  return []
}

/** Overhead portal frames layered on special rooms. */
export function generatedStructureSolids(ix: number, iz: number): Solid[] {
  if (coreCell(ix, iz)) return []
  const style = generatedCellStyle(ix, iz)
  const cx = ix * CELL
  const cz = iz * CELL
  if (style === 'frames') {
    const reach = 1.45
    const y = CEILING - 0.24
    return [
      [cx, y, cz - reach, reach * 2 + 0.2, 0.2, 0.2, 'ceiling'],
      [cx, y, cz + reach, reach * 2 + 0.2, 0.2, 0.2, 'ceiling'],
      [cx - reach, y, cz, 0.2, 0.2, reach * 2 + 0.2, 'ceiling'],
      [cx + reach, y, cz, 0.2, 0.2, reach * 2 + 0.2, 'ceiling'],
    ]
  }
  return []
}

/** Architectural glitches stay out of narrow generated corridors. */
export function generatedStructuralGlitches(ix: number, iz: number): StructuralGlitch[] {
  if (coreCell(ix, iz) || generatedCellKind(ix, iz) === 'corridor') return []
  if (generatedVentCell(ix, iz) || generatedVentExitCell(ix, iz)) return []
  const features = structuralGlitches(ix, iz)
  if (!features.length) return []
  // Keep furnished and partitioned cells clean so glitch colliders never trap a prop or block a stub.
  if (generatedFurnitureLayout(ix, iz).length > 0 || generatedInteriorObstacles(ix, iz).length > 0) return []
  return features
}

/** Ceiling damage is visual only and also appears in normal rooms and halls. */
export function generatedCeilingGlitches(ix: number, iz: number): CeilingGlitch[] {
  if (coreCell(ix, iz) || generatedCellKind(ix, iz) === 'corridor') return []
  if (generatedVentCell(ix, iz) || generatedVentExitCell(ix, iz)) return []
  return ceilingGlitches(ix, iz)
}

const SINK = [0, 0.1, 0.3, 0.52, 0.77, 0.94] as const
const HEIGHT: Record<GeneratedFurnitureType, number> = {
  table: 1.23, chair: 1.375, carton: 0.56, boxes: 0.92,
  sofa: 0.95, crt: 0.96, cabinet: 1.36, dresser: 1.18,
}

function cornerYaw(sx: number, sz: number, random: number) {
  if (random > 0.5) return sx > 0 ? -Math.PI / 2 : Math.PI / 2
  return sz > 0 ? Math.PI : 0
}

/** Turn a local collider by yaw and tilt, then bound the rotated box. */
function placedSolid(
  item: GeneratedFurnitureItem,
  [lx, ly, lz, w, h, d, finish]: LocalFurnitureBox,
): Solid {
  const c = Math.cos(item.yaw)
  const s = Math.sin(item.yaw)
  if (item.tiltX === 0 && item.tiltZ === 0) {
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
  // Euler YXZ matches the instanced mesh rotation: R_y * R_x * R_z.
  const ax = item.tiltX
  const ay = item.yaw
  const az = item.tiltZ
  const cz = Math.cos(az), sz = Math.sin(az)
  const cx = Math.cos(ax), sx = Math.sin(ax)
  const cy = Math.cos(ay), sy = Math.sin(ay)
  const hw = w / 2, hh = h / 2, hd = d / 2
  let minX = Infinity, minY = Infinity, minZ = Infinity
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity
  for (const ox of [-hw, hw]) {
    for (const oy of [-hh, hh]) {
      for (const oz of [-hd, hd]) {
        const px = lx + ox
        const py = ly + oy
        const pz = lz + oz
        const x1 = px * cz - py * sz
        const y1 = px * sz + py * cz
        const y2 = y1 * cx - pz * sx
        const z2 = y1 * sx + pz * cx
        const x = item.x + x1 * cy + z2 * sy
        const y = item.y + y2
        const z = item.z - x1 * sy + z2 * cy
        minX = Math.min(minX, x); maxX = Math.max(maxX, x)
        minY = Math.min(minY, y); maxY = Math.max(maxY, y)
        minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z)
      }
    }
  }
  return [
    (minX + maxX) / 2,
    (minY + maxY) / 2,
    (minZ + maxZ) / 2,
    maxX - minX,
    maxY - minY,
    maxZ - minZ,
    finish,
  ]
}

/** Deterministic furniture placement with distance-based texture corruption. */
const OFFICE_TYPES: readonly GeneratedFurnitureType[] = ['table', 'chair', 'crt', 'cabinet', 'boxes', 'carton']

export function storyCrtItem(): GeneratedFurnitureItem {
  const [ix, iz] = activeWorld().storyCrt
  return { type: 'crt', x: ix * CELL + 1.35, y: 0, z: iz * CELL - 1.45, yaw: 0, tiltX: 0, tiltZ: 0 }
}

function furnishCell(ix: number, iz: number): GeneratedFurnitureItem[] {
  if (coreCell(ix, iz)) return []
  if (generatedVentCell(ix, iz) || generatedVentExitCell(ix, iz)) return []
  const story = activeWorld().storyIndex(ix, iz)
  const stage = depthStage(ix, iz)
  if (story !== undefined) {
    if (story === activeWorld().route.length - 1) return [storyCrtItem()]
    // One workstation per depth band, even when the route turns sideways.
    if (iz !== -[2, 3, 5, 7, 8, 10][stage] || activeWorld().route[story - 1]?.[1] === iz) return []
    const base = { z: iz * CELL - 1.45, tiltX: 0, tiltZ: 0 }
    return [
      { ...base, type: 'table', x: ix * CELL + 1.94, y: stage ? -HEIGHT.table * SINK[stage] : 0, yaw: -Math.PI / 2 },
      { ...base, type: 'chair', x: ix * CELL + 1.18, y: stage ? -HEIGHT.chair * SINK[stage] : 0, yaw: Math.PI / 2 },
    ]
  }
  const kind = generatedCellKind(ix, iz)
  if (kind === 'corridor') return []
  const style = generatedCellStyle(ix, iz)
  if (style === 'frames') return []
  const office = generatedOfficeCell(ix, iz)
  const density = cellRandom(ix, iz, 32)
  let rawCount: number
  if (kind === 'hall') {
    rawCount = density < 0.62 ? 0 : density < 0.86 ? 1 : density < 0.97 ? 2 : 3
  } else if (density < 0.65) rawCount = 0
  else if (density < 0.88) rawCount = 1
  else if (density < 0.97) rawCount = 2
  else rawCount = 1
  const grouped = kind !== 'hall' && density >= 0.88 && density < 0.97
  const anomaly = kind !== 'hall' && density >= 0.97
  const blocked = partitionQuadrant(ix, iz)
  const corners = CORNERS.filter(([sx, sz]) => !(blocked && sx === blocked[0] && sz === blocked[1]))
  const count = Math.min(rawCount, corners.length)
  const start = Math.floor(cellRandom(ix, iz, 40) * corners.length)
  const severity = SINK[stage]
  const items: GeneratedFurnitureItem[] = []
  let groupType: GeneratedFurnitureType | undefined
  for (let i = 0; i < count; i++) {
    const [sx, sz] = corners[(start + i) % corners.length]
    const cx = ix * CELL
    const cz = iz * CELL
    const pool = office ? OFFICE_TYPES : furnitureTypes
    const picked = pool[Math.floor(cellRandom(ix, iz, 61 + i) * pool.length)]
    const type = grouped && groupType ? groupType : picked
    if (grouped && !groupType) groupType = type
    const yaw = cornerYaw(sx, sz, cellRandom(ix, iz, 71 + i))
    const [halfX, halfZ] = FURNITURE_HALF[type]
    const swap = Math.abs(Math.sin(yaw)) > 0.5
    const hx = swap ? halfZ : halfX
    const hz = swap ? halfX : halfZ
    let x: number
    let z: number
    if (style === 'pillars') {
      const face = CELL / 2 - WALL - 0.03
      x = cx + sx * Math.max(0.8, face - hx)
      z = cz + sz * Math.max(0.8, face - hz)
    } else {
      x = cx + sx * (1.46 + cellRandom(ix, iz, 41 + i) * 0.08)
      z = cz + sz * (1.46 + cellRandom(ix, iz, 51 + i) * 0.08)
    }
    const strength = severity + (stage ? (cellRandom(ix, iz, 151 + i) - 0.5) * 0.06 : 0)
    let y = strength ? -HEIGHT[type] * strength : 0
    let tiltX = 0
    let tiltZ = 0
    if (stage && (anomaly || cellRandom(ix, iz, 141 + i) < severity)) {
      tiltX = (cellRandom(ix, iz, 161 + i) - 0.5) * 0.32 * strength
      tiltZ = (cellRandom(ix, iz, 171 + i) - 0.5) * 0.32 * strength
      // A few inverted pieces emerge from the ceiling instead of the carpet.
      if (anomaly && stage >= 3 && type !== 'crt') {
        tiltX += Math.PI
        y = CEILING + HEIGHT[type] * strength
      }
      const wallFace = CELL / 2 - WALL / 2
      const penetration = (0.08 + cellRandom(ix, iz, 181 + i) * 0.22) * strength
      const tiltPad = HEIGHT[type] * (Math.abs(Math.sin(tiltX)) + Math.abs(Math.sin(tiltZ))) * 0.5
      const limitX = Math.max(0, CELL / 2 - 0.02 - hx - tiltPad)
      const limitZ = Math.max(0, CELL / 2 - 0.02 - hz - tiltPad)
      if (!isFullyOpenEdge(ix, iz, ix + sx, iz)) {
        const shift = Math.max(0, wallFace - Math.abs(x - cx) - hx + penetration)
        x = cx + sx * Math.min(limitX, Math.abs(x - cx) + shift)
      }
      if (!isFullyOpenEdge(ix, iz, ix, iz + sz)) {
        const shift = Math.max(0, wallFace - Math.abs(z - cz) - hz + penetration)
        z = cz + sz * Math.min(limitZ, Math.abs(z - cz) + shift)
      }
    }
    items.push({ type, x, y, z, yaw, tiltX, tiltZ })
  }
  return items
}

export const CHUNK_SIZE = 2
export const FURNITURE_CACHE_LIMIT = 256
const furnitureCache = new Map<string, GeneratedFurnitureItem[][]>()

/** Cap the densest retained 6x6 chunk window at 60 items (12x1 + 24x2).
 * A chunk's allocation never depends on which side the player approaches from.
 */
export function generatedFurnitureLayout(ix: number, iz: number): GeneratedFurnitureItem[] {
  syncWorld()
  if (cachedWorld.alteredCells.has(`${ix},${iz}`)) return []
  const cx = Math.floor(ix / CHUNK_SIZE)
  const cz = Math.floor(iz / CHUNK_SIZE)
  const key = `${cx},${cz}`
  let chunk = furnitureCache.get(key)
  if (!chunk) {
    const x = cx * CHUNK_SIZE, z = cz * CHUNK_SIZE
    chunk = [furnishCell(x, z), furnishCell(x, z + 1), furnishCell(x + 1, z), furnishCell(x + 1, z + 1)]
    let remaining = mod(cx + cz, 3) === 0 ? 1 : 2
    const [tx, tz] = activeWorld().storyCrt
    const containsStory = Math.floor(tx / 2) === cx && Math.floor(tz / 2) === cz
    // The route occupies one chunk per row here. In a six-chunk row
    // containing that chunk, at least three neighbours take just one
    // slot each, so even a double workstation fits the ten-slot budget.
    if (cz >= -5 && cz <= -1) {
      const anchor = cachedWorld.route.find(([, rz]) => rz === (cz === -1 ? -2 : z + 1))!
      const offset = Math.abs(cx - Math.floor(anchor[0] / CHUNK_SIZE))
      if (offset > 0 && offset <= 3) remaining = 1
      if (offset === 0) {
        for (let i = 0; i < chunk.length; i++) {
          if (cachedWorld.storyIndex(x + (i >> 1), z + (i % 2)) === undefined) chunk[i] = []
        }
        remaining = 4
      }
    }
    const first = containsStory ? (tx - x) * 2 + tz - z : Math.floor(cellRandom(cx, cz, 462) * 4)
    for (let i = 0; i < 4; i++) {
      const items = chunk[(first + i) % 4]
      if (items.length > remaining) items.length = remaining
      remaining -= items.length
    }
    if (furnitureCache.size >= FURNITURE_CACHE_LIMIT) furnitureCache.delete(furnitureCache.keys().next().value!)
    furnitureCache.set(key, chunk)
  }
  return chunk[mod(ix, 2) * 2 + mod(iz, 2)]
}

export function furnitureCacheSize() {
  return furnitureCache.size
}

/** Collider solids for every piece placed in a cell. */
export function generatedFurniture(ix: number, iz: number): Solid[] {
  return generatedFurnitureLayout(ix, iz).flatMap(item =>
    FURNITURE_COLLIDERS[item.type].map(local => placedSolid(item, local))
      .filter(([, y, , , h]) => y + h / 2 > 0 && y - h / 2 < CEILING),
  )
}

/** Shaft props carried by generated cells, shared by physics and Being navigation. */
export function generatedVentObstacles(ix: number, iz: number): Solid[] {
  const out: Solid[] = []
  if (generatedVentCell(ix, iz)) {
    out.push(...ventShaftSolids(ventShaftForCell(ix, iz)))
  }
  if (generatedVentExitCell(ix, iz)) {
    const shaft = ventShaftForCell(ix, iz + 1)
    const cx = ix * CELL
    const cz = iz * CELL
    for (const solid of ventShaftSolids(shaft)) {
      if (
        Math.abs(solid[0] - cx) <= CELL / 2 + 0.4 &&
        Math.abs(solid[2] - cz) <= CELL / 2 + 0.4
      ) out.push(solid)
    }
  }
  return out
}

/** Solids for one generated cell: floor, ceiling, walls, corridors, columns and props. */
export function generatedCellSolids(ix: number, iz: number): Solid[] {
  if (coreCell(ix, iz)) return []
  const cx = ix * CELL
  const cz = iz * CELL
  const half = CELL / 2
  const yWall = WALL_H / 2
  const kind = generatedCellKind(ix, iz)
  const solids: Solid[] = [
    [cx, -0.08, cz, CELL, 0.16, CELL, 'floor'],
    [cx, CEILING - 0.02, cz, CELL, 0.08, CELL, 'ceiling'],
  ]
  if (corridorLow(ix, iz)) {
    solids.push([cx, CRAWL_HEIGHT + 0.06, cz, CELL, 0.12, CELL, 'low-ceiling'])
  }
  const ceiling = generatedCeilingProfile(ix, iz)
  if (ceiling === 'beam') {
    const span = (cellRandom(ix, iz, 312) - 0.5) * 0.8
    solids.push([cx, CEILING - 0.09, cz + span, CELL, 0.18, 0.34, 'ceiling'])
  } else if (ceiling === 'soffit') {
    const depth = 0.95
    solids.push(
      [cx, CEILING - 0.1, cz - half + depth / 2, CELL, 0.2, depth, 'ceiling'],
      [cx, CEILING - 0.1, cz + half - depth / 2, CELL, 0.2, depth, 'ceiling'],
    )
  }
  if (corridorTunnel(ix, iz) && corridorIsStraight(ix, iz)) {
    const axis = corridorAxis(ix, iz)
    const span = corridorWidth(ix, iz) + 0.24
    for (const offset of [-1.35, 0, 1.35]) {
      if (axis === 'v') {
        solids.push([cx, CEILING - 0.13, cz + offset, span, 0.26, 0.22, 'ceiling'])
      } else {
        solids.push([cx + offset, CEILING - 0.13, cz, 0.22, 0.26, span, 'ceiling'])
      }
    }
  }
  if (kind === 'corridor' && corridorIsStraight(ix, iz)) {
    const axis = corridorAxis(ix, iz)
    const width = corridorWidth(ix, iz)
    const offset = width / 2 + WALL / 2
    if (axis === 'h') {
      solids.push(
        [cx, yWall, cz - offset, CELL, WALL_H, WALL, 'wall'],
        [cx, yWall, cz + offset, CELL, WALL_H, WALL, 'wall'],
      )
    } else if (axis === 'v') {
      solids.push(
        [cx - offset, yWall, cz, WALL, WALL_H, CELL, 'wall'],
        [cx + offset, yWall, cz, WALL, WALL_H, CELL, 'wall'],
      )
    }
  }
  for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
    const nx = ix + dx
    const nz = iz + dz
    // The authored core owns all boundary edges, including wide gateways.
    if (coreCell(nx, nz)) continue
    if (isFullyOpenEdge(ix, iz, nx, nz)) continue
    if (isLevel0EdgeOpen(ix, iz, nx, nz)) {
      const opening = level0EdgeOpening(ix, iz, nx, nz)
      const lowEdge = corridorLow(ix, iz) !== corridorLow(nx, nz)
      solids.push(...wideOpeningSolids(
        ix,
        iz,
        dx,
        dz,
        opening.width,
        opening.offset,
        lowEdge ? CRAWL_HEIGHT : undefined,
      ))
    } else {
      const neighborKind = generatedCellKind(nx, nz)
      const gap = kind !== 'corridor' && neighborKind !== 'corridor' &&
        edgeHash(ix, iz, nx, nz, 401) < 0.11
      const wallH = gap ? CEILING - 0.14 : WALL_H
      const wallY = wallH / 2
      if (dx !== 0) {
        solids.push([cx + half - WALL / 2, wallY, cz, WALL, wallH, CELL, 'wall'])
      } else {
        solids.push([cx, wallY, cz + half - WALL / 2, CELL, wallH, WALL, 'wall'])
      }
    }
  }
  solids.push(...generatedInteriorObstacles(ix, iz))
  solids.push(...generatedStructureSolids(ix, iz))
  solids.push(...generatedFurniture(ix, iz))
  for (const glitch of generatedStructuralGlitches(ix, iz)) solids.push(...glitchSolids(glitch))
  if (generatedVentCell(ix, iz)) solids.push(...ventShaftSolids(ventShaftForCell(ix, iz)))
  if (generatedVentExitCell(ix, iz)) {
    // The wall between a vent cell and its north room exists in the north room.
    const carved = carveVentWall(solids, ventShaftForCell(ix, iz + 1))
    solids.length = 0
    solids.push(...carved)
  }
  return solids
}

export type LampState = 'lit' | 'dim' | 'dead'

export function generatedLampPattern(ix: number, iz: number) {
  const kind = generatedCellKind(ix, iz)
  const low = corridorLow(ix, iz)
  if (generatedDarkCell(ix, iz) && kind !== 'corridor') {
    return {
      dim: true,
      offsets: [
        [-1.05, -0.85, 'dim'],
        [1.05, -0.85, 'dead'],
        [-1.05, 0.85, 'dead'],
        [1.05, 0.85, 'dead'],
      ] as Array<[number, number, LampState]>,
    }
  }
  const dim = kind === 'corridor'
    ? (low ? cellRandom(ix, iz, 7) < 0.5 : cellRandom(ix, iz, 7) < 0.42)
    : cellRandom(ix, iz, 7) < 0.24
  const dying = (salt: number): LampState => (cellRandom(ix, iz, salt) < 0.32 ? 'dim' : 'dead')
  if (kind === 'corridor') {
    if (low) {
      // Low maintenance passages stay unlit: only distant room spill reaches them.
      return { dim: true, offsets: [] as Array<[number, number, LampState]> }
    }
    const first: LampState = dim
      ? (cellRandom(ix, iz, 14) < 0.26 ? 'lit' : 'dim')
      : 'lit'
    const second: LampState = dim
      ? dying(15)
      : (cellRandom(ix, iz, 11) > 0.62 ? 'lit' : dying(16))
    const axis = corridorAxis(ix, iz)
    const offsets: Array<[number, number, LampState]> = axis === 'v'
      ? [[0, -1.25, first], [0, 1.25, second]]
      : [[-1.25, 0, first], [1.25, 0, second]]
    return { dim, offsets }
  }
  const first: LampState = dim
    ? (cellRandom(ix, iz, 14) < 0.22 ? 'lit' : 'dim')
    : 'lit'
  const second: LampState = dim
    ? dying(15)
    : (cellRandom(ix, iz, 12) < 0.24 ? 'dim' : 'lit')
  const third: LampState = dim
    ? dying(16)
    : (cellRandom(ix, iz, 13) < 0.24 ? 'dim' : 'lit')
  const fourth: LampState = dim
    ? 'dead'
    : (cellRandom(ix, iz, 11) > 0.33
      ? (cellRandom(ix, iz, 17) < 0.24 ? 'dim' : 'lit')
      : dying(18))
  const offsets: Array<[number, number, LampState]> = [
    [-1.05, -0.85, first],
    [1.05, -0.85, second],
    [-1.05, 0.85, third],
    [1.05, 0.85, fourth],
  ]
  return { dim, offsets }
}
