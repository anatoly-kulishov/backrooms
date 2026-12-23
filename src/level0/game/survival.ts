import { CELL, coreCell, level0Spawn } from '../world/plan'
import { generatedCellKind, generatedCellSolids, generatedFurniture, generatedLampPattern } from '../world/procedural'

/** Pressure grows linearly with time: 1.0 after 90 seconds and keeps climbing. */
export const SURVIVAL_PRESSURE_SECONDS = 90

export function survivalPressure(seconds: number) {
  return Math.max(0, seconds) / SURVIVAL_PRESSURE_SECONDS
}

/** Regroup window after breaking a chase, decaying continuously toward 1.5 seconds. */
export function survivalRest(pressure: number) {
  return 1.5 + 16.5 * Math.exp(-2 * Math.max(0, pressure))
}

/** Event gap multiplier: keeps shrinking as pressure grows, without a hard floor. */
export function survivalGapScale(pressure: number) {
  return 1 / (1 + 1.6 * Math.max(0, pressure))
}

/** Far-hunt delay multiplier: keeps shrinking as pressure grows, without a hard floor. */
export function survivalHuntScale(pressure: number) {
  return 1 / (1 + 2 * Math.max(0, pressure))
}

export type SurvivalSpawn = { x: number; y: number; z: number; yaw: number }

// Candidate feet positions inside a 5.4 m cell, keeping clear of wall faces.
const OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0], [1.1, 1.1], [-1.1, 1.1], [1.1, -1.1], [-1.1, -1.1],
  [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5],
]

function blocked(
  solids: ReadonlyArray<readonly [number, number, number, number, number, number, string]>,
  x: number,
  z: number,
  margin: number,
) {
  for (const solid of solids) {
    const [sx, sy, sz, w, h, d, finish] = solid
    if (finish === 'floor' || finish === 'ceiling' || finish === 'low-ceiling') continue
    if (sy + h / 2 < 0.2) continue
    if (Math.abs(x - sx) < w / 2 + margin && Math.abs(z - sz) < d / 2 + margin) return true
  }
  return false
}

/** Clear point inside a generated cell. Rooms by default; rooms and halls for the Being. */
export function survivalClearPoint(ix: number, iz: number, options: { roomsOnly?: boolean; margin?: number } = {}) {
  if (coreCell(ix, iz)) return undefined
  const kind = generatedCellKind(ix, iz)
  if ((options.roomsOnly ?? true) ? kind !== 'room' : kind === 'corridor') return undefined
  const solids = [...generatedCellSolids(ix, iz), ...generatedFurniture(ix, iz)]
  const margin = options.margin ?? 0.46
  for (const [ox, oz] of OFFSETS) {
    const x = ix * CELL + ox
    const z = iz * CELL + oz
    if (!blocked(solids, x, z, margin)) return { x, z }
  }
  return undefined
}

/** Start in the authored Level 0 entry cell facing the STOP sign. */
export function survivalSpawn(_seed: number): SurvivalSpawn {
  return { ...level0Spawn }
}

const DOOR_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [12, 12], [12, -12], [-12, 12], [-12, -12],
  [12, 0], [-12, 0], [0, 12], [0, -12],
]

/**
 * Where a survival door drops the player: a clear generated room away from the
 * authored core and away from the door they just used.
 */
export function survivalDoorDestination(seed: number, fromX: number, fromZ: number, doorIndex = 0): SurvivalSpawn {
  const anchors = DOOR_ANCHORS.length
  const start = Math.abs(Math.trunc(seed + doorIndex * 17 + 5)) % anchors
  const fromIx = Math.round(fromX / CELL)
  const fromIz = Math.round(fromZ / CELL)
  for (let offset = 0; offset < anchors; offset++) {
    const [ax, az] = DOOR_ANCHORS[(start + offset) % anchors]
    for (let radius = 0; radius <= 6; radius++) {
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue
          const ix = ax + dx
          const iz = az + dz
          if (coreCell(ix, iz)) continue
          if (Math.abs(ix - fromIx) < 3 && Math.abs(iz - fromIz) < 3) continue
          if (generatedCellKind(ix, iz) !== 'room') continue
          if (!generatedLampPattern(ix, iz).offsets.some(([, , state]) => state !== 'dead')) continue
          const point = survivalClearPoint(ix, iz)
          if (point) {
            return {
              x: point.x,
              y: 0,
              z: point.z,
              yaw: ((ix * 7 + iz * 13 + doorIndex) & 3) * Math.PI / 2,
            }
          }
        }
      }
    }
  }
  return { ...level0Spawn }
}
