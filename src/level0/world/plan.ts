import type { Solid } from '../../shared/types'

export type CorePlan = {
  opening(ax: number, az: number, bx: number, bz: number): { width: number; offset: number }
  obstacles(ix: number, iz: number): Solid[]
}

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

/** Dark low duct recess behind the climbable ventilation shaft in (4,2). */
export const ladderTunnel = {
  /** West wall segment beside the hub doorway in room (4,2). */
  x: 4 * CELL - (CELL + DOOR) / 4,
  /** Room-side face of the south wall in (4,2). */
  faceZ: 2 * CELL - CELL / 2,
  width: 0.98,
  height: 1.32,
  bottom: 1.15,
  depth: 0.85,
}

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

function worldCenter(ix: number, iz: number) {
  return { x: ix * CELL, z: iz * CELL }
}

/** Spawn behind the furniture pile in the entry room, facing north toward it. */
export const level0Spawn = { x: 0, y: 0, z: -1.55, yaw: Math.PI }

/** Carpet stain landmark in the start room. */
export const dampSpot = { x: -1.75, z: 1.2, radius: 0.55 }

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
  trigger: { x: 0, z: -CELL / 2 + WALL / 2 + 0.38, radius: 0.66 },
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

/** The lower-coordinate room owns each shared wall, including the wing entrance. */
export function roomSolids(
  rooms: readonly [number, number][],
  links: readonly [number, number, number, number][],
  core?: CorePlan,
): Solid[] {
  const solids: Solid[] = []
  const half = CELL / 2
  for (const [ix, iz] of rooms) {
    const cx = ix * CELL, cz = iz * CELL
    solids.push([cx, -0.08, cz, CELL, 0.16, CELL, 'floor'])
    solids.push([cx, CEILING - 0.02, cz, CELL, 0.08, CELL, 'ceiling'])
    if (core) solids.push(...core.obstacles(ix, iz))
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const nx = ix + dx, nz = iz + dz
      if ((dx < 0 || dz < 0) && coreCell(nx, nz)) continue
      if (ix === 0 && iz === 0 && dz === -1) {
        const side = (CELL - NOCLIP_WIDTH) / 2
        for (const sign of [-1, 1]) {
          solids.push([sign * (NOCLIP_WIDTH + side) / 2, WALL_H / 2, noclipWall[2], side, WALL_H, WALL, 'wall'])
        }
        solids.push(noclipWall)
        continue
      }
      if (isLevel0Gateway(ix, iz, nx, nz)) {
        solids.push(...wideOpeningSolids(ix, iz, dx, dz))
        continue
      }
      const linked = links.some(([x, z, a, b]) =>
        (x === ix && z === iz && a === nx && b === nz) || (x === nx && z === nz && a === ix && b === iz))
      const door = linked ? core?.opening(ix, iz, nx, nz) ?? { width: DOOR, offset: 0 } : undefined
      if (!door?.width) {
        solids.push([cx + dx * (half - WALL / 2), WALL_H / 2, cz + dz * (half - WALL / 2),
          dx ? WALL : CELL, WALL_H, dz ? WALL : CELL, 'wall'])
      } else if (door.width < CELL) {
        const parts = wideOpeningSolids(ix, iz, dx, dz, door.width, door.offset)
        if (ix === 4 && iz === 1 && dx === 0 && dz === 1) {
          const t = ladderTunnel
          solids.push(
            ...wallWithOpening(parts[0], 'x', t.x - t.width / 2, t.x + t.width / 2, t.bottom, t.bottom + t.height),
            parts[1],
            parts[2],
          )
        } else {
          solids.push(...parts)
        }
      }
    }
  }
  return solids
}

export const wingEntrance: [number, number, number, number] = [2, 1, 3, 1]

export function level0Solids(core?: CorePlan): Solid[] {
  return roomSolids(cells, [...level0Links, wingEntrance], core)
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
