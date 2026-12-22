import type { Solid } from '../shared/types'
import { depthStage } from './depth'
import { CELL, CEILING, coreCell } from './plan'
import { activeWorld, hashInt } from './world'

/** Deterministic per-cell roll, independent of load order. */
function roll(ix: number, iz: number, salt: number) {
  return hashInt(
    Math.imul(ix, 73856093) ^ Math.imul(iz, 19349663) ^ Math.imul(salt + 1, 83492791) ^ activeWorld().salt,
  )
}

export type StructuralGlitch =
  | { kind: 'riser'; x: number; z: number; sx: number; sz: number }
  | { kind: 'tilt-wall'; x: number; z: number; yaw: number; tilt: number; w: number; h: number }
  | { kind: 'arch'; x: number; z: number; yaw: number; tilt: number }
  | { kind: 'fused-pile'; x: number; z: number; height: number; variant: number }
  | { kind: 'stop-sign'; x: number; z: number; yaw: number; reversed: boolean }

export type CeilingGlitch =
  | { kind: 'ceiling-hole'; x: number; z: number; w: number; d: number; yaw: number }
  | { kind: 'hanging-tile'; x: number; z: number; yaw: number; tilt: number; w: number; d: number; y: number }
  | { kind: 'bare-tube'; x: number; z: number; yaw: number; tilt: number }

export type GlitchFeature = StructuralGlitch | CeilingGlitch

const CORNERS: ReadonlyArray<[number, number]> = [[-1, -1], [1, -1], [-1, 1], [1, 1]]
const CEILING_SLOTS: ReadonlyArray<[number, number]> = [[-1.05, -0.85], [1.05, -0.85], [-1.05, 0.85], [1.05, 0.85]]

/** Pillars, leaning partitions, arches, fused furniture and stop signs in generated rooms. */
export function structuralGlitches(ix: number, iz: number): StructuralGlitch[] {
  if (coreCell(ix, iz) || activeWorld().storyIndex(ix, iz) !== undefined) return []
  const stage = depthStage(ix, iz)
  const cx = ix * CELL
  const cz = iz * CELL
  const [sx, sz] = CORNERS[Math.floor(roll(ix, iz, 601) * 4) % 4]
  const pick = roll(ix, iz, 602)

  if (stage >= 2 && pick < 0.10) {
    const variant = Math.floor(roll(ix, iz, 603) * 3) % 3
    const depth = 0.96 + roll(ix, iz, 604) * 0.34
    return [{
      kind: 'fused-pile',
      x: cx + sx * (CELL / 2 - 0.55 - depth * 0.25),
      z: cz + sz * (CELL / 2 - 0.55 - depth * 0.25),
      height: CEILING * (0.66 + roll(ix, iz, 605) * 0.3),
      variant,
    }]
  }
  if (stage >= 2 && pick < 0.18) {
    return [{
      kind: 'arch',
      x: cx + sx * 1.78,
      z: cz + sz * 1.78,
      yaw: Math.atan2(-sx, -sz) + (roll(ix, iz, 606) - 0.5) * 0.5,
      tilt: 0.18 + roll(ix, iz, 607) * 0.24,
    }]
  }
  if (stage >= 1 && pick < 0.30) {
    const w = 1.15 + roll(ix, iz, 608) * 0.45
    const h = 2.15 + roll(ix, iz, 609) * 0.4
    return [{
      kind: 'tilt-wall',
      x: cx + sx * (CELL / 2 - 0.78 - w * 0.2),
      z: cz + sz * (CELL / 2 - 0.78 - w * 0.2),
      yaw: Math.atan2(-sx, -sz) + (roll(ix, iz, 610) - 0.5) * 0.7,
      tilt: 0.2 + roll(ix, iz, 611) * 0.26,
      w,
      h,
    }]
  }
  if (stage >= 1 && pick < 0.42) {
    return [{ kind: 'riser', x: cx, z: cz, sx, sz }]
  }
  if (roll(ix, iz, 612) > 0.93) {
    const angle = Math.floor(roll(ix, iz, 613) * 4) % 4
    const yaw = angle * Math.PI / 2 + (roll(ix, iz, 614) - 0.5) * 0.5
    return [{
      kind: 'stop-sign',
      x: cx + sx * 1.62,
      z: cz + sz * 1.62,
      yaw,
      reversed: roll(ix, iz, 615) < 0.45,
    }]
  }
  return []
}

/** Damaged ceiling tiles, holes and detached bare tubes; visual only. */
export function ceilingGlitches(ix: number, iz: number): CeilingGlitch[] {
  if (coreCell(ix, iz)) return []
  const cx = ix * CELL
  const cz = iz * CELL
  const result: CeilingGlitch[] = []
  const slot = (salt: number) => {
    const [ox, oz] = CEILING_SLOTS[Math.floor(roll(ix, iz, salt) * 4) % 4]
    return {
      x: cx + ox + (roll(ix, iz, salt + 11) - 0.5) * 0.5,
      z: cz + oz + (roll(ix, iz, salt + 12) - 0.5) * 0.5,
    }
  }
  if (roll(ix, iz, 701) < 0.15) {
    const p = slot(710)
    result.push({ kind: 'ceiling-hole', ...p, w: 0.46 + roll(ix, iz, 711) * 0.22, d: 0.46 + roll(ix, iz, 712) * 0.22, yaw: roll(ix, iz, 713) * Math.PI })
  }
  if (roll(ix, iz, 702) < 0.12) {
    const p = slot(720)
    result.push({
      kind: 'hanging-tile',
      ...p,
      yaw: roll(ix, iz, 721) * Math.PI,
      tilt: 0.45 + roll(ix, iz, 722) * 0.65,
      w: 0.52 + roll(ix, iz, 723) * 0.14,
      d: 0.52 + roll(ix, iz, 724) * 0.14,
      y: CEILING - 0.14 - roll(ix, iz, 725) * 0.22,
    })
  }
  if (roll(ix, iz, 703) < 0.09) {
    const p = slot(730)
    result.push({ kind: 'bare-tube', ...p, yaw: roll(ix, iz, 731) * Math.PI, tilt: 0.25 + roll(ix, iz, 732) * 0.55 })
  }
  return result
}

/** Collision boxes matching the structural glitch shapes. */
export function glitchSolids(feature: StructuralGlitch): Solid[] {
  if (feature.kind === 'riser') {
    return [
      [feature.x + feature.sx * 1.9, 0.08, feature.z + feature.sz * 1.9, 1.44, 0.16, 1.44, 'glitch-prop'],
      [feature.x + feature.sx * 2.25, 0.24, feature.z + feature.sz * 2.25, 0.74, 0.16, 0.74, 'glitch-prop'],
    ]
  }
  if (feature.kind === 'tilt-wall') {
    const c = Math.abs(Math.cos(feature.yaw))
    const s = Math.abs(Math.sin(feature.yaw))
    const w = feature.w * 0.85
    const d = 0.55
    return [[feature.x, feature.h * 0.45, feature.z, w * c + d * s, feature.h * 0.9, w * s + d * c, 'glitch-prop']]
  }
  if (feature.kind === 'arch') {
    const c = Math.abs(Math.cos(feature.yaw))
    const s = Math.abs(Math.sin(feature.yaw))
    const w = 1.55
    const d = 0.5
    return [[feature.x, 1.05, feature.z, w * c + d * s, 2.1, w * s + d * c, 'glitch-prop']]
  }
  if (feature.kind === 'fused-pile') {
    const size = 1.05 + feature.variant * 0.08
    return [[feature.x, feature.height / 2, feature.z, size, feature.height, size, 'glitch-prop']]
  }
  return [[feature.x, 0.9, feature.z, 0.2, 1.8, 0.2, 'glitch-prop']]
}

/** True for collision features that should stay out of narrow corridors. */
export function isStructuralGlitch(feature: GlitchFeature): feature is StructuralGlitch {
  return feature.kind !== 'ceiling-hole' && feature.kind !== 'hanging-tile' && feature.kind !== 'bare-tube'
}
