import { CELL, coreCell, dampSpot } from '../world/plan'

export type SurfaceKind = 'carpet' | 'wet' | 'metal'

/** Footstep character for each floor surface. */
export const SURFACE_PROFILES: Record<SurfaceKind, {
  volume: number
  rate: number
  squelch: number
  bank: 'soft' | 'alloy'
}> = {
  carpet: { volume: 1, rate: 1, squelch: 0, bank: 'soft' },
  wet: { volume: 1.12, rate: 0.8, squelch: 0.55, bank: 'soft' },
  metal: { volume: 0.85, rate: 1.06, squelch: 0, bank: 'alloy' },
}

/** Deterministic floor surface at a world position. */
export function surfaceAt(x: number, z: number): SurfaceKind {
  const ix = Math.round(x / CELL)
  const iz = Math.round(z / CELL)
  if (coreCell(ix, iz) && Math.hypot(x - dampSpot.x, z - dampSpot.z) < 1.5) return 'wet'
  return 'carpet'
}
