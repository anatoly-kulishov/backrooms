import { CELL } from './plan'

export type RunStats = {
  elapsed: number
  rooms: number
  events: number
}

export type ObjectiveStep = 'stain' | 'north' | 'loop' | 'power' | 'exit'

export type ObjectiveItem = {
  step: ObjectiveStep
  done: boolean
  current: boolean
}

/** Checklist state for the HUD; the first unfinished step is current. */
export function objectiveChecklist(
  seenStain: boolean,
  visitedNorth: boolean,
  sealed: boolean,
  radioOn: boolean,
  crtOn: boolean,
): ObjectiveItem[] {
  const states: Array<[ObjectiveStep, boolean]> = [
    ['stain', seenStain],
    ['north', visitedNorth],
    ['loop', sealed],
    ['power', radioOn && crtOn],
    ['exit', false],
  ]
  let currentFound = false
  return states.map(([step, done]) => {
    const current = !done && !currentFound
    if (current) currentFound = true
    return { step, done, current }
  })
}

/** Final sequence: seal the loop, power the radio and CRT, then enter the taped door. */
export function canExitLevel(sealed: boolean, radioOn: boolean, crtOn: boolean) {
  return sealed && radioOn && crtOn
}

export type DoorRefusalKey =
  | 'doorNeedSpots'
  | 'doorNeedStain'
  | 'doorNeedNorth'
  | 'turnAway'
  | 'doorNeedPower'
  | 'doorNeedRadio'
  | 'doorNeedCrt'

/** Explain to the player which ending step still blocks the tape door. */
export function doorRefusal(
  seenStain: boolean,
  visitedNorth: boolean,
  sealed: boolean,
  radioOn: boolean,
  crtOn: boolean,
): DoorRefusalKey {
  if (!seenStain && !visitedNorth) return 'doorNeedSpots'
  if (!seenStain) return 'doorNeedStain'
  if (!visitedNorth) return 'doorNeedNorth'
  if (!sealed) return 'turnAway'
  if (!radioOn && !crtOn) return 'doorNeedPower'
  if (!radioOn) return 'doorNeedRadio'
  return 'doorNeedCrt'
}

export function formatRunTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

export class Level0Run {
  private elapsed = 0
  private rooms = new Set<string>()
  private events = 0
  private ready = false
  private announced = false
  private done = false

  reset() {
    this.elapsed = 0
    this.rooms.clear()
    this.events = 0
    this.ready = false
    this.announced = false
    this.done = false
  }

  tick(dt: number) {
    if (!this.done) this.elapsed += Math.max(0, dt)
  }

  visit(x: number, z: number) {
    if (this.done) return
    this.rooms.add(`${Math.round(x / CELL)},${Math.round(z / CELL)}`)
  }

  recordEvent() {
    if (!this.done) this.events++
  }

  /** Returns true once on the transition that makes the taped door an exit. */
  update(sealed: boolean, radioOn: boolean, crtOn: boolean) {
    if (this.done) return false
    const next = canExitLevel(sealed, radioOn, crtOn)
    this.ready = next
    if (!next || this.announced) return false
    this.announced = true
    return true
  }

  get exitReady() {
    return this.ready && !this.done
  }

  finish(): RunStats {
    this.done = true
    return this.snapshot()
  }

  snapshot(): RunStats {
    return { elapsed: this.elapsed, rooms: this.rooms.size, events: this.events }
  }
}
