import type { Mixer, Cue, DistantSound } from '../app/audio'
import { spatial } from '../shared/audio'
import type { Point } from '../shared/types'

const soft = ['soft0', 'soft1', 'soft2', 'soft3'] as const satisfies readonly Cue[]
const farCues: readonly DistantSound[] = ['scrape', 'knock', 'door', 'buzz', 'whisper']

/** Carpet footsteps and fluorescent room tone for Level 0. */
export class Level0Ambience {
  private stride = 0.72
  private foot = 1
  private variant = 0
  private fall = 0
  private muteUntil = 0
  private stress = 0
  private nextBeat = 0
  private nextDistant = 5

  constructor(private mix: Mixer) {}

  /** Brief silence on noclip - the hum drops out, then returns. */
  cut(untilTime: number) {
    this.muteUntil = untilTime
  }

  /** Clear pacing after restart so sounds and heartbeat start from zero. */
  reset() {
    this.stride = 0.72
    this.fall = 0
    this.muteUntil = 0
    this.stress = 0
    this.nextBeat = 0
    this.nextDistant = 5
  }

  /**
   * Occasional distant sounds: random room settling, plus a chime or whisper
   * from nearby landmarks (the cardboard greeters) to pull the player onward.
   */
  distant(
    listener: Point,
    yaw: number,
    time: number,
    lures: readonly { x: number; z: number }[] = [],
    random = Math.random,
  ) {
    if (time < this.muteUntil || time < this.nextDistant) return
    let target: { x: number; z: number } = { x: listener.x, z: listener.z }
    let kind: DistantSound
    const nearestLure = lures
      .map(lure => ({ lure, distance: Math.hypot(lure.x - listener.x, lure.z - listener.z) }))
      .filter(item => item.distance > 4.5 && item.distance < 15)
      .sort((a, b) => a.distance - b.distance)[0]
    if (nearestLure && random() < 0.55) {
      target = nearestLure.lure
      kind = random() < 0.62 ? 'chime' : 'whisper'
    } else {
      const angle = random() * Math.PI * 2
      const distance = 7 + random() * 5
      target = {
        x: listener.x + Math.cos(angle) * distance,
        z: listener.z + Math.sin(angle) * distance,
      }
      kind = farCues[Math.floor(random() * farCues.length) % farCues.length]
    }
    const { gain, pan } = spatial(listener, yaw, { x: target.x, z: target.z, y: 1.5 })
    if (gain > 0.01) {
      const level = (kind === 'chime' ? 1.65 : 1.25) * gain * (0.85 + random() * 0.3)
      this.mix.distant(kind, level, pan)
    }
    this.nextDistant = time + 6 + random() * 7
  }

  /** Call once per physics step with previous and current feet positions. */
  travel(from: Point, to: Point, grounded: boolean, jumped: boolean) {
    if (!grounded) {
      this.fall += Math.max(0, from.y - to.y)
      if (jumped) this.mix.cue('leap', 0.26, 0.94 + Math.random() * 0.08)
      return
    }
    const distance = Math.hypot(to.x - from.x, to.z - from.z)
    if (this.fall > 0.12) {
      this.mix.cue('land', Math.min(0.55, 0.16 + this.fall * 0.28), 0.92 + Math.random() * 0.08)
      this.footstep(0.28, 0.9)
      this.stride = 0
    } else if (distance > 0.003) {
      const sprint = distance > 0.09
      this.stride += distance / (sprint ? 2.02 : 1.68)
      if (this.stride >= 1) {
        this.stride %= 1
        this.footstep(sprint ? 0.22 : 0.15, sprint ? 1.02 : 0.94)
      }
    } else this.stride = 0.72
    this.fall = 0
  }

  private footstep(amount: number, rate: number) {
    this.variant = (this.variant + 1 + Math.floor(Math.random() * 3)) % soft.length
    this.foot *= -1
    this.mix.cue(soft[this.variant], amount, rate * (0.96 + Math.random() * 0.08), undefined, 0.1 * this.foot)
  }

  /**
   * Stress 0..1 drives heartbeat rate. Kept quiet until something is wrong
   * (sealed loop, near noclip, near the wing entity).
   */
  pulse(time: number, stress: number) {
    this.stress += (Math.min(1, Math.max(0, stress)) - this.stress) * 0.12
    if (this.stress < 0.08 || time < this.muteUntil) return
    const bpm = 62 + this.stress * 58
    if (time < this.nextBeat) return
    // Louder base: old 0.035–0.145 vanished under the hum on laptop speakers.
    this.mix.thump(0.14 + this.stress * 0.28)
    this.nextBeat = time + 60 / bpm
  }

  /** Claim ambient loops for this frame, then finishFrame on the mixer. */
  hum(listener: Point, yaw: number, time: number) {
    this.mix.listen('level0', listener, yaw, false)
    const live = time >= this.muteUntil
    this.mix.loop('hum', 'interior', live ? 0.058 : 0, 0.91)
    this.mix.loop('buzz', 'motor', live ? 0.016 : 0, 1.82)
    this.mix.finishFrame()
  }
}
