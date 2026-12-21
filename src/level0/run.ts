import type { CampaignProgress } from '../app/campaign'
import { loreEntries, loreLogEvents, type CampaignLevel, type LoreEntryId, type RunBadge, type RunHUD, type RunLogEntry, type RunLogEvent, type RunPhase, type RunResult, type RunSignal } from '../shared/run-report'
import { CELL } from './plan'
import { generatedCellKind } from './procedural'

export type RunStats = Pick<RunResult, 'elapsed' | 'rooms' | 'events'>
export type RunWorld = { levelId: CampaignLevel; seed: number; version: number }

const signalNotes: Record<RunSignal, RunLogEvent> = {
  stop: 'signalStop',
  voice: 'signalVoice',
  screen: 'signalScreen',
}
const lorePlaces: Record<LoreEntryId, RunLogEntry['place']> = {
  'async-log': 'wing',
  'meg-notice': 'start',
  diary: 'service',
  'vhs-tape': 'service',
  'almond-water': 'start',
}
export const truthLore: readonly LoreEntryId[] = ['async-log', 'meg-notice', 'vhs-tape']

/** Debug position controls and capture scenes must leave the player's campaign intact. */
export function runMode(params: URLSearchParams) {
  const capture = params.has('splashShot') || params.has('shot') || params.has('being')
  return { capture, persist: !capture && !params.has('explore') }
}

export function canExitLevel(sealed: boolean, radioOn: boolean, crtOn: boolean) {
  return sealed && radioOn && crtOn
}

export function doorRefusal(signals: number, sealed: boolean, radioOn: boolean, crtOn: boolean) {
  if (signals < 2) return 'signalNeed'
  if (!sealed) return 'turnAway'
  if (!radioOn && !crtOn) return 'doorNeedPower'
  return !radioOn ? 'doorNeedRadio' : 'doorNeedCrt'
}

export function formatRunTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(total / 60)
  return [minutes, total % 60].map(n => String(n).padStart(2, '0')).join(':')
}

/** Progress lives outside the scene. Chunk lifetime never affects a collected signal. */
export class Level0Run {
  private rooms = new Set<string>()
  private events = 0
  private anomalies = 0
  private ready = false
  private announced = false
  private done = false
  private elapsed = 0
  private distance = 0
  private captures = 0
  private chasing = false
  private chases = 0
  private escapes = 0
  private rest?: { until: number; reason: 'escape' | 'recovery' }
  private progressAt = 0
  private hintIndex = 0
  private away = 0
  readonly signals: RunSignal[] = []
  readonly lore: LoreEntryId[] = []
  readonly log: RunLogEntry[] = []

  constructor(private readonly levelId: CampaignLevel = 'level0', private readonly survival = false) {}

  reset() {
    this.elapsed = this.distance = this.events = this.anomalies = 0
    this.captures = this.chases = this.escapes = this.away = 0
    this.progressAt = this.hintIndex = 0
    this.rest = undefined
    this.ready = this.announced = this.done = this.chasing = false
    this.rooms.clear()
    this.log.length = this.signals.length = this.lore.length = 0
  }

  get seconds() { return this.elapsed }

  get phase(): RunPhase {
    if (this.protected) return 'rest'
    if (this.signals.length >= 2) return 'return'
    if (this.signals.length || this.elapsed >= 120) return 'hunt'
    return this.elapsed < 45 ? 'intro' : 'explore'
  }

  get protection() { return this.rest && this.elapsed < this.rest.until ? this.rest.reason : undefined }
  get protected() { return this.protection !== undefined }

  /** Close contact can interrupt a chase cooldown, but not a respawn or a loaded save. */
  breakChaseRest() {
    if (this.rest?.reason === 'escape') this.rest = undefined
  }

  tick(seconds: number) {
    if (!this.done) this.elapsed += Math.max(0, seconds)
  }

  visit(x: number, z: number, moved = 0) {
    if (this.done) return
    this.distance += moved
    const ix = Math.round(x / CELL)
    const iz = Math.round(z / CELL)
    const key = ix + ',' + iz
    if (!this.rooms.has(key) && (this.levelId !== 'level0' || generatedCellKind(ix, iz) !== 'corridor')) this.rooms.add(key)
  }

  note(event: RunLogEvent, place?: RunLogEntry['place'], direction?: RunLogEntry['direction']) {
    if (this.done || this.log.some(entry => entry.event === event)) return
    this.log.push({ at: this.elapsed, event, place, direction })
  }

  progress() {
    this.progressAt = this.elapsed
    this.hintIndex = 0
  }

  collect(signal: RunSignal) {
    if (this.done || this.signals.includes(signal)) return false
    this.signals.push(signal)
    this.note(signalNotes[signal], signal === 'stop' ? 'north' : 'service')
    this.progress()
    return true
  }

  collectLore(id: LoreEntryId) {
    if (this.done || this.lore.includes(id)) return false
    this.lore.push(id)
    this.note(loreLogEvents[id], lorePlaces[id])
    this.progress()
    return true
  }

  /** Only a continuous interval out of sight counts. Never close on an occupant. */
  canSeal(dt: number, visible: boolean, clear: boolean) {
    if (this.signals.length < 2 || this.done) return false
    this.away = visible ? 0 : this.away + dt
    return this.away > 0.45 && clear
  }

  hint(guide: RunLogEvent) {
    if (this.done || this.chasing || this.hintIndex >= 2) return
    if (this.elapsed - this.progressAt < (this.hintIndex + 1) * 45) return
    if (++this.hintIndex === 2) this.note(guide)
    return guide
  }

  restore(signals: RunSignal[], elapsed: number, captures = 0) {
    this.reset()
    this.elapsed = Math.max(0, elapsed)
    this.captures = captures
    for (const signal of signals) this.collect(signal)
    this.progress()
    this.rest = { until: this.elapsed + 20, reason: 'recovery' }
  }

  recordEvent(anomaly = false) {
    if (this.done) return
    this.events++
    if (anomaly) this.anomalies++
  }

  chase(active: boolean, rest = 20) {
    if (this.done || active === this.chasing) return
    this.chasing = active
    if (active) {
      this.chases++
      this.note('soundAlert')
    } else {
      this.escapes++
      this.rest = { until: this.elapsed + rest, reason: 'escape' }
      this.note('chaseLost')
    }
  }

  capture(firstPlay: boolean) {
    if (this.done) return false
    this.chasing = false
    this.captures++
    if (!firstPlay || this.captures > 1) return false
    this.rest = { until: this.elapsed + 20, reason: 'recovery' }
    this.note('firstCaught')
    return true
  }

  saveStats() {
    return {
      elapsed: this.elapsed, captures: this.captures, chases: this.chases,
      escapes: this.escapes, distance: this.distance, events: this.events, anomalies: this.anomalies,
      rooms: [...this.rooms], log: [...this.log], lore: [...this.lore],
    }
  }

  loadStats(saved: CampaignProgress) {
    this.restore(saved.signals ?? [], saved.elapsed, saved.captures)
    this.chases = saved.chases ?? 0
    this.escapes = saved.escapes ?? 0
    this.events = saved.events ?? 0
    this.anomalies = saved.anomalies ?? 0
    this.distance = saved.distance ?? 0
    this.rooms = new Set(saved.rooms ?? [])
    if (saved.lore) this.lore.splice(0, this.lore.length, ...saved.lore.filter(id => loreEntries.includes(id)))
    if (saved.log) this.log.splice(0, this.log.length, ...saved.log)
  }

  /** Readiness can change repeatedly. The audio cue is played once. */
  update(sealed: boolean, radioOn: boolean, crtOn: boolean) {
    if (this.done) return false
    this.ready = canExitLevel(sealed, radioOn, crtOn)
    if (!this.ready || this.announced) return false
    this.announced = true
    this.note('exitReady', 'start')
    this.progress()
    return true
  }

  updateStage(ready: boolean) {
    if (this.done || this.ready === ready) return false
    this.ready = ready
    if (ready) {
      this.note('stageReady')
      this.progress()
    }
    return ready
  }

  get exitReady() { return this.ready && !this.done }

  finish(): RunStats {
    this.done = true
    return this.snapshot()
  }

  snapshot(): RunStats {
    return { elapsed: this.elapsed, rooms: this.rooms.size, events: this.events }
  }

  hud(world: RunWorld, sealed: boolean, radio: boolean, crt: boolean): RunHUD {
    return {
      seed: world.seed, levelId: world.levelId, sealed, radio, crt,
      phase: this.chasing ? 'hunt' : this.phase === 'hunt' ? 'explore' : this.phase,
      signals: [...this.signals], log: [...this.log], lore: [...this.lore],
      ...(this.survival ? { survival: true } : {}),
    }
  }

  report(world: RunWorld, hud: RunHUD, outcome: RunResult['outcome'], realExit = false): RunResult {
    const badges: RunBadge[] = []
    if (outcome === 'escaped') {
      if (!this.chases && !this.captures) badges.push('unseen')
      if (this.signals.length === 3) badges.push('explorer')
      if (this.anomalies) badges.push('observer')
      if (this.escapes) badges.push('runner')
      if (realExit) badges.push('returned')
    }
    return {
      ...hud, ...this.snapshot(), outcome, badges,
      levelId: world.levelId, version: world.version, difficulty: 'normal',
      chases: this.chases, escapes: this.escapes, captures: this.captures,
      distance: Math.round(this.distance * 10) / 10, anomalies: this.anomalies,
      ...(realExit ? { realExit: true } : {}),
      ...(this.survival ? { survival: true } : {}),
    }
  }
}
