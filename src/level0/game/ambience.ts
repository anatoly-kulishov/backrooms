import type { Mixer, Cue, DistantSound } from '../../app/audio/audio'
import { spatial } from '../../shared/audio'
import type { MotionEvents } from '../../engine/physics/character'
import type { Point } from '../../shared/types'
import { SURFACE_PROFILES, surfaceAt, type SurfaceKind } from '../render/surface'

const soft = ['soft0', 'soft1', 'soft2', 'soft3'] as const satisfies readonly Cue[]
const alloy = ['alloy0', 'alloy1', 'alloy2', 'alloy3'] as const satisfies readonly Cue[]
const farCues: readonly DistantSound[] = ['scrape', 'knock', 'door', 'buzz', 'whisper']

export type AmbienceLamp = {
  x: number
  y: number
  z: number
  state: 'lit' | 'dim' | 'dead'
  occluded?: boolean
}
export type AmbienceEnvironment = {
  lamps?: readonly AmbienceLamp[]
  wet?: boolean
  dark?: boolean
  depth?: number
  inverted?: boolean
  /** 0..1 how tightly walls close in around the listener. */
  tightness?: number
}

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
    this.muteUntil = Math.max(this.muteUntil, untilTime)
    this.nextDistant = Math.max(this.nextDistant, untilTime + 2)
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
    if (nearestLure && random() < 0.78) {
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
    this.nextDistant = time + 3.4 + random() * 4.6
  }

  /** Call once per physics step with the actions that actually happened. */
  travel(
    from: Point,
    to: Point,
    grounded: boolean,
    events: Pick<MotionEvents, 'moved' | 'jumped' | 'sprinting'>,
    floor?: SurfaceKind,
    level = 1,
  ) {
    if (!grounded) {
      this.fall += Math.max(0, from.y - to.y)
      if (events.jumped) this.mix.cue('leap', 0.26, 0.94 + Math.random() * 0.08)
      return
    }
    const distance = events.moved
    const surface = floor ?? surfaceAt(to.x, to.z)
    if (this.fall > 0.12) {
      this.mix.cue('land', Math.min(0.55, 0.16 + this.fall * 0.28), 0.92 + Math.random() * 0.08)
      this.footstep(0.28 * level, 0.9, surface)
      this.stride = 0
    } else if (distance > 0.003) {
      const sprint = events.sprinting
      this.stride += distance / (sprint ? 2.02 : 1.68)
      if (this.stride >= 1) {
        this.stride %= 1
        this.footstep((sprint ? 0.22 : 0.15) * level, sprint ? 1.02 : 0.94, surface)
      }
    } else this.stride = 0.72
    this.fall = 0
  }

  private footstep(amount: number, rate: number, surface: SurfaceKind) {
    const profile = SURFACE_PROFILES[surface]
    const bank = profile.bank === 'alloy' ? alloy : soft
    this.variant = (this.variant + 1 + Math.floor(Math.random() * 3)) % bank.length
    this.foot *= -1
    const pan = 0.1 * this.foot
    this.mix.cue(
      bank[this.variant],
      amount * profile.volume,
      rate * profile.rate * (0.96 + Math.random() * 0.08),
      undefined,
      pan,
    )
    if (profile.squelch > 0) {
      this.mix.squelch(amount * profile.squelch, pan)
    }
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
    // Louder base: old 0.035-0.145 vanished under the hum on laptop speakers.
    this.mix.thump(0.14 + this.stress * 0.28)
    this.nextBeat = time + 60 / bpm
  }

  /**
   * Claim ambient loops for this frame, then finishFrame on the mixer.
   * Room tone reacts to darkness and wet carpet; up to four nearest live
   * fixtures add their own spatial buzz.
   */
  hum(listener: Point, yaw: number, time: number, environment: AmbienceEnvironment = {}) {
    this.mix.listen(listener, yaw, 0.14)
    const live = time >= this.muteUntil
    const lamps = (environment.lamps ?? [])
      .filter(lamp => lamp.state !== 'dead')
      .slice(0, 4)
    const dark = environment.dark ?? lamps.length === 0
    const wet = environment.wet ?? false
    const depth = environment.depth ?? 0
    const tight = Math.min(1, Math.max(0, environment.tightness ?? 0))
    const drift = depth * Math.sin(time * 0.73)
    const rate = environment.inverted ? 0.48 : 1 - depth * 0.28 + drift * 0.04
    this.mix.loop(
      'hum',
      'interior',
      live ? (dark ? 0.022 : 0.042) * (wet ? 1.15 : 1) : 0,
      (wet ? 0.86 : 0.91) * rate,
    )
    this.mix.loop('buzz', 'motor', live ? (dark ? 0.006 : 0.011) : 0, 1.82)
    if (live && depth > 0.15) {
      this.mix.loop('undertone', 'motor', (0.018 + (depth - 0.15) * 0.052 + drift * 0.012), rate * 0.65)
    }
    if (live && tight > 0.12) {
      // Low pressure drone rises when corridors and beams close around the player.
      this.mix.loop('pressure', 'motor', tight * (dark ? 0.034 : 0.026) * (wet ? 1.1 : 1), 0.52 * rate)
    }
    if (live) {
      lamps.forEach((lamp, index) => {
        const dim = lamp.state === 'dim'
        const position = { x: lamp.x, y: lamp.y, z: lamp.z }
        const wall = lamp.occluded === true
        this.mix.loop(`lamp-buzz-${index}`, 'motor', dim ? 0.021 : 0.042, (dim ? 1.55 : 1.82) * rate, position, 0, wall)
        this.mix.loop(`lamp-hum-${index}`, 'interior', dim ? 0.01 : 0.026, dim ? 0.72 : 0.9, position, 0, wall)
      })
    }
    this.mix.finishFrame()
  }
}
