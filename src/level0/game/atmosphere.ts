import { CELL, coreCell } from '../world/plan'
import { generatedClaustrophobia } from '../world/procedural'

/** Level 0 murk: short visibility and a darker yellow-brown tint. */
export const LEVEL0_FOG_COLOR = 0x12110b
export const LEVEL0_FOG_DENSITY = 0.052
export const INVERTED_FOG_COLOR = 0x334581
export const INVERTED_FOG_DENSITY = 0.115
/** Tight spaces push the fog closer still. */
export const TIGHT_FOG_PUSH = 0.021

/** How tightly the current spot boxes the player in, 0..1. */
export function localTightness(x: number, z: number, crouched: boolean) {
  const ix = Math.round(x / CELL)
  const iz = Math.round(z / CELL)
  const base = coreCell(ix, iz) ? 0.14 : generatedClaustrophobia(ix, iz)
  return Math.min(1, base + (crouched ? 0.4 : 0))
}

export function fogDensity(tightness: number, inverted = false) {
  if (inverted) return INVERTED_FOG_DENSITY
  return LEVEL0_FOG_DENSITY + Math.min(1, Math.max(0, tightness)) * TIGHT_FOG_PUSH
}
