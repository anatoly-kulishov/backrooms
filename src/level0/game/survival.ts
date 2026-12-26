import type { RunBadge } from '../../shared/run-report'
import { CELL, coreCell, level0Spawn } from '../world/plan'
import { generatedCellKind, generatedCellSolids, generatedFurniture, generatedLampPattern } from '../world/procedural'

/** Pressure grows linearly with time: 1.0 after 90 seconds and keeps climbing. */
export const SURVIVAL_PRESSURE_SECONDS = 90
/** Late-run floors: the halls get harsher, but never remove the player's window to recover. */
export const SURVIVAL_REST_FLOOR_SECONDS = 4
export const SURVIVAL_GAP_FLOOR = 0.35
export const SURVIVAL_HUNT_FLOOR = 0.25

/** Bottles carried at once in Survival. */
export const SURVIVAL_ALMOND_CAP = 3
export const SURVIVAL_DECOY_SECONDS = 22

/** Breath hold: a silent crouch that runs out into a noise the Being can hear. */
export const SURVIVAL_BREATH_HOLD_SECONDS = 7
export const SURVIVAL_BREATH_RECOVER_SECONDS = 5
export const SURVIVAL_BREATH_GASP_SECONDS = 4
export const SURVIVAL_BREATH_NEAR_SCALE = 0.4
/** Charge fraction where the held breath gets its low-air warning. */
export const SURVIVAL_BREATH_WARN_AT = 0.3

/** Time milestones that thicken the fog and dim the halls. */
export const SURVIVAL_DECAY_SECONDS: readonly number[] = [60, 180, 360, 600]
/** A taken generated bottle regrows in Survival after this many seconds. */
export const SURVIVAL_PICKUP_REGROW_SECONDS = 90
export function survivalPickupRegrows(takenAt: number, now: number) {
  return now - takenAt >= SURVIVAL_PICKUP_REGROW_SECONDS
}
export const SURVIVAL_BADGE_SECONDS: readonly number[] = [120, 300]
export const SURVIVAL_BADGE_ROOMS = 15

export function survivalPressure(seconds: number) {
  return Math.max(0, seconds) / SURVIVAL_PRESSURE_SECONDS
}

export function addAlmondWater(count: number) {
  return Math.min(SURVIVAL_ALMOND_CAP, Math.max(0, Math.trunc(count)) + 1)
}

export function spendAlmondWater(count: number) {
  return Math.max(0, Math.trunc(count) - 1)
}

export type SurvivalBreathState = { charge: number; recover: number; holding: boolean }

export function initialSurvivalBreath(): SurvivalBreathState {
  return { charge: 1, recover: 0, holding: false }
}

/** Advance breath hold. Returns `warn` once at low air and `gasp` when the held air runs out. */
export function stepSurvivalBreath(state: SurvivalBreathState, seconds: number, canHold: boolean) {
  const delta = Math.max(0, seconds)
  if (state.recover > 0) {
    return {
      state: {
        charge: Math.min(1, state.charge + delta / SURVIVAL_BREATH_RECOVER_SECONDS),
        recover: Math.max(0, state.recover - delta),
        holding: false,
      },
      gasp: false,
      warn: false,
    }
  }
  if (canHold && state.charge > 0) {
    const charge = state.charge - delta / SURVIVAL_BREATH_HOLD_SECONDS
    if (charge <= 0) {
      return {
        state: { charge: 0, recover: SURVIVAL_BREATH_GASP_SECONDS, holding: false },
        gasp: true,
        warn: false,
      }
    }
    return {
      state: { charge, recover: 0, holding: true },
      gasp: false,
      warn: state.charge > SURVIVAL_BREATH_WARN_AT && charge <= SURVIVAL_BREATH_WARN_AT,
    }
  }
  return {
    state: {
      charge: Math.min(1, state.charge + delta / SURVIVAL_BREATH_RECOVER_SECONDS),
      recover: 0,
      holding: false,
    },
    gasp: false,
    warn: false,
  }
}

export function survivalDecayStage(seconds: number) {
  let stage = 0
  for (const at of SURVIVAL_DECAY_SECONDS) if (seconds >= at) stage++
  return stage
}

export function survivalDecayFog(stage: number) {
  return Math.min(SURVIVAL_DECAY_SECONDS.length, Math.max(0, Math.trunc(stage))) * 0.007
}

export function survivalDecayDim(stage: number) {
  return Math.min(SURVIVAL_DECAY_SECONDS.length, Math.max(0, Math.trunc(stage))) * 0.055
}

export function survivalBadges(elapsed: number, rooms: number, escapes: number, anomalies: number): RunBadge[] {
  const badges: RunBadge[] = []
  if (elapsed >= SURVIVAL_BADGE_SECONDS[0]) badges.push('survivor')
  if (elapsed >= SURVIVAL_BADGE_SECONDS[1]) badges.push('veteran')
  if (rooms >= SURVIVAL_BADGE_ROOMS) badges.push('wanderer')
  if (escapes > 0) badges.push('runner')
  if (anomalies > 0) badges.push('observer')
  return badges
}

/** Regroup window after breaking a chase, decaying continuously to a 4 second floor. */
export function survivalRest(pressure: number) {
  return SURVIVAL_REST_FLOOR_SECONDS + (18 - SURVIVAL_REST_FLOOR_SECONDS) * Math.exp(-2 * Math.max(0, pressure))
}

/** Event gap multiplier: shrinks with pressure up to a floor so events stay readable. */
export function survivalGapScale(pressure: number) {
  return Math.max(SURVIVAL_GAP_FLOOR, 1 / (1 + 1.6 * Math.max(0, pressure)))
}

/** Far-hunt delay multiplier: shrinks with pressure up to a floor so ambushes stay dodgeable. */
export function survivalHuntScale(pressure: number) {
  return Math.max(SURVIVAL_HUNT_FLOOR, 1 / (1 + 2 * Math.max(0, pressure)))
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

/** Start in the authored Level 0 entry cell. */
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
