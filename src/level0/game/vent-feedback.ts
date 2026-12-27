import type { MotionEvents } from '../../engine/physics/character'
import { CELL } from '../world/plan'
import { generatedVentCell } from '../world/procedural'
import { currentVentShaft, ventRoofEndZ, ventShellStartZ, ventShaftForCell } from '../render/set-piece-solids'

export const VENT_RUNG_SPACING = 0.34
export const VENT_LANDING_TRAUMA = 0
export const VENT_LANDING_DIP = 0
export const VENT_LANDING_DUST = 10

export type VentCue =
  | {
    kind: 'rung'
    variant: number
    pan: number
    volume: number
    rate: number
  }
  | {
    kind: 'landing'
    variant: number
    pan: number
    x: number
    y: number
    z: number
    trauma: number
    dip: number
    dust: number
  }

/** Turns real ladder movement into rung ticks and a soft metal landing bundle. */
export class VentFeedback {
  private stride = VENT_RUNG_SPACING / 2
  private foot = 1
  private variant = 0

  reset() {
    this.stride = VENT_RUNG_SPACING / 2
    this.foot = 1
    this.variant = 0
  }

  step(
    events: Pick<MotionEvents, 'climbed' | 'dismountedLadder' | 'ladderDismount'>,
    inVent: boolean,
    x: number,
    y: number,
    z: number,
  ): VentCue[] {
    const cues: VentCue[] = []
    if (events.climbed > 0.0001) {
      this.stride -= events.climbed
      while (this.stride <= 0) {
        this.stride += VENT_RUNG_SPACING
        this.foot = -this.foot
        this.variant = (this.variant + 1) % 4
        cues.push({
          kind: 'rung',
          variant: this.variant,
          pan: 0.12 * this.foot,
          volume: 0.115,
          rate: 0.82 + this.variant * 0.025,
        })
      }
    }
    if (events.dismountedLadder && events.ladderDismount === 'top' && inVent) {
      this.stride = VENT_RUNG_SPACING / 2
      this.variant = (this.variant + 1) % 4
      cues.push({
        kind: 'landing',
        variant: this.variant,
        pan: 0,
        x,
        y,
        z,
        trauma: VENT_LANDING_TRAUMA,
        dip: VENT_LANDING_DIP,
        dust: VENT_LANDING_DUST,
      })
    }
    return cues
  }
}

function insideShaftInterior(shaft: ReturnType<typeof currentVentShaft>, x: number, feetY: number, z: number) {
  return feetY >= shaft.topY - 0.12 &&
    x >= shaft.x0 && x <= shaft.x1 &&
    z >= ventShellStartZ(shaft) && z <= ventRoofEndZ(shaft)
}

/** The raised shaft whose metal floor holds the player, if any. */
export function ventInteriorShaft(x: number, feetY: number, z: number) {
  const shaft = currentVentShaft()
  if (insideShaftInterior(shaft, x, feetY, z)) return shaft
  const ix = Math.round(x / CELL)
  const iz = Math.round(z / CELL)
  if (generatedVentCell(ix, iz)) {
    const generated = ventShaftForCell(ix, iz)
    if (insideShaftInterior(generated, x, feetY, z)) return generated
  }
  return undefined
}

/** True while standing on the raised metal floor inside an authored or generated shaft. */
export function inVentInterior(x: number, feetY: number, z: number) {
  return ventInteriorShaft(x, feetY, z) !== undefined
}
