import type { Solid } from '../shared/types'

/** One grid cell, center-to-center. */
export const CELL = 5.4
export const WALL = 0.16
export const CEILING = 3.05
/** Walls run past the ceiling slab so their top faces stay buried (no bright strip). */
export const WALL_H = CEILING + 0.45

/** Eight rooms on a 3×3 grid with the SE corner missing. */
export const cells: readonly [number, number][] = [
  [0, 0],
  [1, 0],
  [2, 0],
  [0, 1],
  [1, 1],
  [2, 1],
  [0, 2],
  [1, 2],
]

/** Openings between adjacent cells: [ax, az, bx, bz]. */
export const level0Links: readonly [number, number, number, number][] = [
  [0, 0, 1, 0],
  [1, 0, 2, 0],
  [0, 0, 0, 1],
  [1, 0, 1, 1],
  [2, 0, 2, 1],
  [0, 1, 1, 1],
  [1, 1, 2, 1],
  [0, 1, 0, 2],
  [1, 1, 1, 2],
  [0, 2, 1, 2],
]

export const DOOR = 1.55
export const GATE_WIDTH = 3.2

/** Hand-authored procedural-wing cells; everything outside CORE_CELLS is streamed. */
export const wingCells: readonly [number, number][] = [
  [3, 1],
  [4, 1],
  [5, 1],
  [4, 0],
  [5, 0],
  [4, 2],
  [5, 2],
]

/** Wide openings from authored core rooms into the infinite generated halls. */
export const level0Gateways: readonly [number, number, number, number][] = [
  [1, 0, 1, -1],
  [2, 0, 2, -1],
  [0, 1, -1, 1],
  [0, 2, -1, 2],
  [0, 2, 0, 3],
  [1, 2, 1, 3],
  [4, 0, 4, -1],
  [5, 0, 5, -1],
  [4, 2, 4, 3],
  [5, 2, 5, 3],
  [5, 0, 6, 0],
  [5, 1, 6, 1],
  [5, 2, 6, 2],
  // Three missing grid slots inside the core become open connector halls.
  [2, 0, 3, 0],
  [4, 0, 3, 0],
  [3, 1, 3, 0],
  [3, 1, 3, 2],
  [4, 2, 3, 2],
  [1, 2, 2, 2],
  [2, 1, 2, 2],
]

export function isLevel0Gateway(ax: number, az: number, bx: number, bz: number) {
  return level0Gateways.some(
    ([x0, z0, x1, z1]) =>
      (x0 === ax && z0 === az && x1 === bx && z1 === bz) ||
      (x0 === bx && z0 === bz && x1 === ax && z1 === az),
  )
}

/** Wide bay opening: two wall returns, with a lintel across the top. */
export function wideOpeningSolids(
  ix: number,
  iz: number,
  dx: number,
  dz: number,
  width = GATE_WIDTH,
  offset = 0,
  clearHeight?: number,
): Solid[] {
  const cx = ix * CELL
  const cz = iz * CELL
  const half = CELL / 2
  const y = WALL_H / 2
  const lintelY = CEILING - 0.28
  const header = clearHeight === undefined
    ? { y: lintelY, h: 0.56 }
    : { y: (WALL_H + clearHeight) / 2, h: WALL_H - clearHeight }
  if (dx !== 0) {
    const x = cx + dx * (half - WALL / 2)
    const center = cz + offset
    const near = half + offset - width / 2
    const far = half - offset - width / 2
    return [
      [x, y, cz - half + near / 2, WALL, WALL_H, near, 'wall'],
      [x, y, cz + half - far / 2, WALL, WALL_H, far, 'wall'],
      [x, header.y, center, WALL, header.h, width, 'wall'],
    ]
  }
  const z = cz + dz * (half - WALL / 2)
  const center = cx + offset
  const near = half + offset - width / 2
  const far = half - offset - width / 2
  return [
    [cx - half + near / 2, y, z, near, WALL_H, WALL, 'wall'],
    [cx + half - far / 2, y, z, far, WALL_H, WALL, 'wall'],
    [center, header.y, z, width, header.h, WALL, 'wall'],
  ]
}

const CORE_BIAS = 131072
const CORE_SPAN = 262144
const coreKeys = new Set(
  [...cells, ...wingCells].map(([x, z]) => (x + CORE_BIAS) * CORE_SPAN + (z + CORE_BIAS)),
)

export function coreCell(ix: number, iz: number) {
  return coreKeys.has((ix + CORE_BIAS) * CORE_SPAN + (iz + CORE_BIAS))
}

function cellKey(x: number, z: number) {
  return `${x},${z}`
}

function hasCell(x: number, z: number) {
  return cells.some(([cx, cz]) => cx === x && cz === z)
}

function linked(ax: number, az: number, bx: number, bz: number) {
  return level0Links.some(
    ([x0, z0, x1, z1]) =>
      (x0 === ax && z0 === az && x1 === bx && z1 === bz) ||
      (x0 === bx && z0 === bz && x1 === ax && z1 === az),
  )
}

function worldCenter(ix: number, iz: number) {
  return { x: ix * CELL, z: iz * CELL }
}

/** Spawn in the middle of the first cell, facing north toward the doorway and STOP. */
export const level0Spawn = { x: 0, y: 0, z: 0, yaw: Math.PI }

/** Carpet stain landmark in the start room. */
export const dampSpot = { x: -1.15, z: 1.4, radius: 0.55 }

const VENT_WALL = 0.06

/** Ceiling-mounted crawl duct from the start-room service ladder into cell (1,1). */
export const level0Vent = {
  floorY: 1.78,
  ceilingY: 2.91,
  wall: VENT_WALL,
  entryX: 1.75,
  entryWidth: 1.1,
  x0: 1.25,
  x1: 2.25,
  entryZ: CELL / 2 - WALL,
  zTurn: CELL / 2 + VENT_WALL,
  exitX: 4.55,
  zBack: CELL / 2 + VENT_WALL + 1,
}

export function level0VentSolids(): Solid[] {
  const v = level0Vent
  const slab = 0.08
  const floorY = v.floorY - slab / 2
  const ceilingY = v.ceilingY + slab / 2
  const wallY = (v.floorY + v.ceilingY) / 2
  const wallH = v.ceilingY - v.floorY
  const box = (
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    y: number,
    h: number,
  ): Solid => [(x0 + x1) / 2, y, (z0 + z1) / 2, x1 - x0, h, z1 - z0, 'vent']
  const xOuter = v.x0 - v.wall
  const xFar = v.x1 + v.wall
  const zNear = v.entryZ
  const zFar = v.zBack + v.wall
  const zSouth = v.zTurn - v.wall
  return [
    box(xOuter, xFar, zNear, zFar, floorY, slab),
    box(xOuter, v.exitX, zSouth, zFar, floorY, slab),
    box(xOuter, xFar, zNear, zFar, ceilingY, slab),
    box(xOuter, v.exitX, zSouth, zFar, ceilingY, slab),
    box(xOuter, v.x0, zNear, zFar, wallY, wallH),
    box(xOuter, v.exitX, v.zBack, zFar, wallY, wallH),
    box(v.x1, v.exitX, zSouth, v.zTurn, wallY, wallH),
    box(v.x1, xFar, zNear, v.zTurn, wallY, wallH),
  ]
}

export function inLevel0Vent(x: number, feetY: number, z: number) {
  const v = level0Vent
  if (feetY < v.floorY - 0.18 || feetY > v.ceilingY) return false
  const inEntry = x >= v.x0 - 0.12 && x <= v.x1 + 0.12 && z >= v.entryZ - 0.1 && z <= v.zBack + 0.12
  const inExit = x >= v.x0 - 0.12 && x <= v.exitX + 0.12 && z >= v.zTurn - 0.12 && z <= v.zBack + 0.12
  return inEntry || inExit
}

/** Northern room containing the mirrored STOP signal. */
export const northCell = worldCenter(0, 2)

/**
 * The doorway between (1,0) and (1,1) seals out of sight after the player
 * collects any two of the three signals and the opening is clear.
 */
export const shiftGate = {
  x: CELL,
  y: 1.35,
  z: CELL / 2 - WALL / 2,
  across: { x: 1, z: 0 },
}

/** South wall under the blue tape door - walk into it for a noclip hop. */
export const NOCLIP_WIDTH = 1.45
export const noclipWall: Solid = [
  0,
  WALL_H / 2,
  -CELL / 2 + WALL / 2,
  NOCLIP_WIDTH,
  WALL_H,
  WALL,
  'noclip',
]
export const noclip = {
  wall: { x: noclipWall[0], y: 1.4, z: noclipWall[2] },
  /** Trigger just in front of the panel (inside the room). */
  trigger: { x: 0, z: -CELL / 2 + WALL / 2 + 0.62, radius: 0.78 },
  /** Land in cell (2,1), facing back into the maze. */
  exit: { x: 2 * CELL, y: 0, z: CELL, yaw: Math.PI },
}

function wallSeg(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  finish: string,
): Solid {
  return [x, y, z, w, h, d, finish]
}

/** Split an axis-aligned wall solid around a rectangular opening. */
function wallWithOpening(
  solid: Solid,
  along: 'x' | 'z',
  from: number,
  to: number,
  bottom: number,
  top: number,
): Solid[] {
  const [x, y, z, w, h, d, finish] = solid
  const low = y - h / 2
  const high = y + h / 2
  const result: Solid[] = []
  if (along === 'x') {
    const start = x - w / 2
    const end = x + w / 2
    if (from > start + 1e-6) result.push([(start + from) / 2, y, z, from - start, h, d, finish])
    if (end > to + 1e-6) result.push([(to + end) / 2, y, z, end - to, h, d, finish])
    const mid = (from + to) / 2
    const width = to - from
    if (bottom > low + 1e-6) result.push([mid, (low + bottom) / 2, z, width, bottom - low, d, finish])
    if (high > top + 1e-6) result.push([mid, (top + high) / 2, z, width, high - top, d, finish])
  } else {
    const start = z - d / 2
    const end = z + d / 2
    if (from > start + 1e-6) result.push([x, y, (start + from) / 2, w, h, from - start, finish])
    if (end > to + 1e-6) result.push([x, y, (to + end) / 2, w, h, end - to, finish])
    const mid = (from + to) / 2
    const depth = to - from
    if (bottom > low + 1e-6) result.push([x, (low + bottom) / 2, mid, w, bottom - low, depth, finish])
    if (high > top + 1e-6) result.push([x, (top + high) / 2, mid, w, high - top, depth, finish])
  }
  return result
}

/**
 * Shared edges are owned by the north (+Z) and east (+X) cell only,
 * so linked rooms get a single doorway wall instead of a double wall.
 */
export function level0Solids(): Solid[] {
  const solids: Solid[] = []
  const half = CELL / 2
  const open = DOOR / 2
  const yWall = WALL_H / 2
  const set = new Set(cells.map(([x, z]) => cellKey(x, z)))

  for (const [ix, iz] of cells) {
    const { x: cx, z: cz } = worldCenter(ix, iz)
    solids.push([cx, -0.08, cz, CELL, 0.16, CELL, 'floor'])
    // Thin slab below wall tops; walls bury their bright box-tops inside it.
    solids.push([cx, CEILING - 0.02, cz, CELL, 0.08, CELL, 'ceiling'])

    // North (+Z)
    if (!hasCell(ix, iz + 1)) {
      if (isLevel0Gateway(ix, iz, ix, iz + 1)) solids.push(...wideOpeningSolids(ix, iz, 0, 1))
      else solids.push(wallSeg(cx, yWall, cz + half - WALL / 2, CELL, WALL_H, WALL, 'wall'))
    } else if (!linked(ix, iz, ix, iz + 1)) {
      solids.push(wallSeg(cx, yWall, cz + half - WALL / 2, CELL, WALL_H, WALL, 'wall'))
    } else {
      const gapZ = cz + half
      solids.push(wallSeg(cx - (half + open) / 2, yWall, gapZ - WALL / 2, half - open, WALL_H, WALL, 'wall'))
      const returnWall = wallSeg(cx + (half + open) / 2, yWall, gapZ - WALL / 2, half - open, WALL_H, WALL, 'wall')
      if (ix === 0 && iz === 0) {
        const v = level0Vent
        solids.push(...wallWithOpening(
          returnWall,
          'x',
          v.entryX - v.entryWidth / 2,
          v.entryX + v.entryWidth / 2,
          v.floorY,
          v.ceilingY,
        ))
      } else {
        solids.push(returnWall)
      }
      // Lintel uses 'wall' finish so it keeps wallpaper, not a pale strip.
      solids.push(wallSeg(cx, CEILING - 0.28, gapZ - WALL / 2, DOOR, 0.56, WALL, 'wall'))
    }

    // South (-Z): outer boundary only
    if (!set.has(cellKey(ix, iz - 1))) {
      if (ix === 0 && iz === 0) {
        const side = (CELL - NOCLIP_WIDTH) / 2
        solids.push(wallSeg(cx - (NOCLIP_WIDTH + side) / 2, yWall, cz - half + WALL / 2, side, WALL_H, WALL, 'wall'))
        solids.push(wallSeg(cx + (NOCLIP_WIDTH + side) / 2, yWall, cz - half + WALL / 2, side, WALL_H, WALL, 'wall'))
        solids.push(noclipWall)
      } else if (isLevel0Gateway(ix, iz, ix, iz - 1)) {
        solids.push(...wideOpeningSolids(ix, iz, 0, -1))
      } else {
        solids.push(wallSeg(cx, yWall, cz - half + WALL / 2, CELL, WALL_H, WALL, 'wall'))
      }
    }

    // East (+X). Cell (2,1) opens into the procedural wing.
    if (ix === 2 && iz === 1) {
      const gapX = cx + half
      solids.push(wallSeg(gapX - WALL / 2, yWall, cz - (half + open) / 2, WALL, WALL_H, half - open, 'wall'))
      solids.push(wallSeg(gapX - WALL / 2, yWall, cz + (half + open) / 2, WALL, WALL_H, half - open, 'wall'))
      solids.push(wallSeg(gapX - WALL / 2, CEILING - 0.28, cz, WALL, 0.56, DOOR, 'wall'))
    } else if (!hasCell(ix + 1, iz)) {
      if (isLevel0Gateway(ix, iz, ix + 1, iz)) solids.push(...wideOpeningSolids(ix, iz, 1, 0))
      else solids.push(wallSeg(cx + half - WALL / 2, yWall, cz, WALL, WALL_H, CELL, 'wall'))
    } else if (!linked(ix, iz, ix + 1, iz)) {
      solids.push(wallSeg(cx + half - WALL / 2, yWall, cz, WALL, WALL_H, CELL, 'wall'))
    } else {
      const gapX = cx + half
      const nearWall = wallSeg(gapX - WALL / 2, yWall, cz - (half + open) / 2, WALL, WALL_H, half - open, 'wall')
      if (ix === 0 && iz === 1) {
        const v = level0Vent
        solids.push(...wallWithOpening(
          nearWall,
          'z',
          v.zTurn,
          v.zBack,
          v.floorY,
          v.ceilingY,
        ))
      } else {
        solids.push(nearWall)
      }
      solids.push(wallSeg(gapX - WALL / 2, yWall, cz + (half + open) / 2, WALL, WALL_H, half - open, 'wall'))
      solids.push(wallSeg(gapX - WALL / 2, CEILING - 0.28, cz, WALL, 0.56, DOOR, 'wall'))
    }

    // West (-X): outer boundary only
    if (!set.has(cellKey(ix - 1, iz))) {
      if (isLevel0Gateway(ix, iz, ix - 1, iz)) solids.push(...wideOpeningSolids(ix, iz, -1, 0))
      else solids.push(wallSeg(cx - half + WALL / 2, yWall, cz, WALL, WALL_H, CELL, 'wall'))
    }
  }

  solids.push(...level0VentSolids())
  return solids
}

/** Solid that seals the shifting doorway. Disabled until the loop fires. */
export const shiftWalls: Solid[] = [
  wallSeg(shiftGate.x, WALL_H / 2, shiftGate.z, DOOR, WALL_H, WALL, 'shift'),
]

export type GateOccupant = { x: number; z: number; radius: number }

/** True when no body overlaps the doorway footprint; sealing waits for this. */
export function gateClear(occupants: readonly GateOccupant[]) {
  const [gx, , gz, w, , d] = shiftWalls[0]
  return occupants.every(
    ({ x, z, radius }) =>
      Math.abs(x - gx) >= w / 2 + radius || Math.abs(z - gz) >= d / 2 + radius,
  )
}

/** Hand-authored Level 0 shell (wing + props are composed in layout.ts). */
export const level0Layout = [...level0Solids(), ...shiftWalls]
