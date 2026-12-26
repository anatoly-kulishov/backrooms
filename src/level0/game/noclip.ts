import { CELL, WALL, coreCell } from '../world/plan'
import { edgeHash, generatedCellKind, generatedVentCell, generatedVentExitCell, isLevel0EdgeOpen, storyCrtItem } from '../world/procedural'
import { activeWorld } from '../world/world'

export type GeneratedNoclip = {
  cell: readonly [number, number]
  next: readonly [number, number]
  dx: number
  dz: number
  /** Point inside the cell just in front of the soft wall. */
  trigger: { x: number; z: number; radius: number }
  /** Safe landing just inside the neighbouring cell. */
  exit: { x: number; z: number }
  /** Dark peel decal on the inside face of the wall. */
  decal: { x: number; z: number; yaw: number }
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
const NEAR_CORE = { minX: -4, maxX: 8, minZ: -4, maxZ: 6 }

function nearCore(ix: number, iz: number) {
  return ix >= NEAR_CORE.minX && ix <= NEAR_CORE.maxX && iz >= NEAR_CORE.minZ && iz <= NEAR_CORE.maxZ
}

function wallKind(ix: number, iz: number) {
  if (coreCell(ix, iz) || activeWorld().storyIndex(ix, iz) !== undefined) return false
  if (generatedVentCell(ix, iz) || generatedVentExitCell(ix, iz)) return false
  const kind = generatedCellKind(ix, iz)
  return kind === 'room' || kind === 'hall'
}

/**
 * Deterministic soft wall in generated halls far from the authored core.
 * Walking into its marked face slips the player through to the other side.
 */
export function generatedNoclipInCell(ix: number, iz: number): GeneratedNoclip | undefined {
  if (nearCore(ix, iz) || !wallKind(ix, iz)) return undefined
  if (edgeHash(ix, iz, ix, iz, 501) >= 0.08) return undefined
  const options = DIRS
    .map(([dx, dz]) => ({ dx, dz, nx: ix + dx, nz: iz + dz }))
    .filter(({ dx, dz, nx, nz }) =>
      wallKind(nx, nz) && !isLevel0EdgeOpen(ix, iz, nx, nz),
    )
    .map(option => ({
      ...option,
      rank: edgeHash(ix, iz, option.nx, option.nz, 503),
    }))
    .sort((a, b) => a.rank - b.rank)
  const pick = options[0]
  if (!pick) return undefined
  const { dx, dz, nx, nz } = pick
  const cx = ix * CELL
  const cz = iz * CELL
  const face = CELL / 2 - WALL / 2
  const triggerOffset = face - 0.62
  return {
    cell: [ix, iz],
    next: [nx, nz],
    dx,
    dz,
    trigger: {
      x: cx + dx * triggerOffset,
      z: cz + dz * triggerOffset,
      radius: 0.78,
    },
    exit: {
      x: nx * CELL - dx * (face - 0.9),
      z: nz * CELL - dz * (face - 0.9),
    },
    decal: {
      // Positive-axis walls belong to this cell and sit WALL inside the grid
      // boundary; negative-axis walls belong to the neighbour. Keep the mark
      // on the room face of whichever wall is shared.
      x: cx + dx * (CELL / 2 - (dx > 0 ? WALL : 0) - 0.014),
      z: cz + dz * (CELL / 2 - (dz > 0 ? WALL : 0) - 0.014),
      yaw: dx !== 0 ? (dx > 0 ? -Math.PI / 2 : Math.PI / 2) : dz > 0 ? Math.PI : 0,
    },
  }
}

/** Soft wall the player is touching and facing, if any. */
export function generatedNoclipHit(
  x: number,
  z: number,
  lookX: number,
  lookZ: number,
): GeneratedNoclip | undefined {
  const cx = Math.round(x / CELL)
  const cz = Math.round(z / CELL)
  for (let ox = -1; ox <= 1; ox++) {
    for (let oz = -1; oz <= 1; oz++) {
      const spot = generatedNoclipInCell(cx + ox, cz + oz)
      if (!spot) continue
      if (Math.hypot(x - spot.trigger.x, z - spot.trigger.z) > spot.trigger.radius) continue
      // The wall face is in the cell's dir; the player must look into it.
      if (lookX * spot.dx + lookZ * spot.dz < 0.35) continue
      return spot
    }
  }
  return undefined
}

/** Only the lit front face folds. Land on the reserved path five rooms back. */
export function screenNoclipHit(player: { x: number; z: number }, lookZ: number) {
  const screen = storyCrtItem()
  const dz = player.z - screen.z
  if (lookZ >= -0.65 || Math.abs(player.x - screen.x) >= 0.48 || dz <= 0 || dz >= 0.92) return
  const route = activeWorld().route
  const [x, z] = route[route.length - 6]
  return { exit: { x: x * CELL, z: z * CELL } }
}
