import { CELL, coreCell, dampSpot } from './plan'
import { generatedCellKind, generatedWetCell } from './procedural'

export type SurfaceKind = 'carpet' | 'wet'

/** Footstep character for each floor surface. */
export const SURFACE_PROFILES: Record<SurfaceKind, {
  volume: number
  rate: number
  squelch: number
}> = {
  carpet: { volume: 1, rate: 1, squelch: 0 },
  wet: { volume: 1.12, rate: 0.8, squelch: 0.55 },
}

/** Deterministic floor surface at a world position. */
export function surfaceAt(x: number, z: number): SurfaceKind {
  const ix = Math.round(x / CELL)
  const iz = Math.round(z / CELL)
  if (coreCell(ix, iz)) {
    return Math.hypot(x - dampSpot.x, z - dampSpot.z) < 1.5 ? 'wet' : 'carpet'
  }
  if (generatedCellKind(ix, iz) === 'corridor') return 'carpet'
  return generatedWetCell(ix, iz) ? 'wet' : 'carpet'
}
