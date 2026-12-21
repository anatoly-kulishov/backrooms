import { CELL, coreCell } from './plan'
import { generatedCellKind, generatedCellSolids, generatedFurniture, generatedLampPattern } from './procedural'

/** 0 at the start of a survival run, 1 after three minutes of pressure. */
export function survivalPressure(seconds: number) {
  return Math.min(1, Math.max(0, seconds / 180))
}

/** Regroup window after breaking a chase: 18 seconds at the start, 4 at peak pressure. */
export function survivalRest(pressure: number) {
  return 18 - 14 * Math.max(0, Math.min(1, pressure))
}

export type SurvivalSpawn = { x: number; y: number; z: number; yaw: number }

const ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [12, 12], [12, -12], [-12, 12], [-12, -12],
  [12, 0], [-12, 0], [0, 12], [0, -12],
]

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

/**
 * A clear generated room far from the authored core. Story cells, signals,
 * radio, CRT and exits stay out of a survival run's route.
 */
export function survivalSpawn(seed: number): SurvivalSpawn {
  const anchors = ANCHORS.length
  const start = Math.abs(Math.trunc(seed)) % anchors
  for (let offset = 0; offset < anchors; offset++) {
    const [ax, az] = ANCHORS[(start + offset) % anchors]
    for (let radius = 0; radius <= 6; radius++) {
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue
          const ix = ax + dx
          const iz = az + dz
          if (coreCell(ix, iz)) continue
          if (generatedCellKind(ix, iz) !== 'room') continue
          if (!generatedLampPattern(ix, iz).offsets.some(([, , state]) => state !== 'dead')) continue
          const point = survivalClearPoint(ix, iz)
          if (point) {
            return { x: point.x, y: 0, z: point.z, yaw: ((ix * 7 + iz * 13) & 3) * Math.PI / 2 }
          }
        }
      }
    }
  }
  return { x: 12 * CELL, y: 0, z: 12 * CELL, yaw: 0 }
}
