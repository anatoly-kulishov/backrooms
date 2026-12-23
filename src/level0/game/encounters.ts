import { CELL, coreCell } from '../world/plan'
import { farTier, type FarTier } from '../render/far'
import { survivalGapScale } from './survival'
import {
  corridorLow,
  generatedCellKind,
  generatedFurnitureLayout,
  generatedLampPattern,
  isLevel0EdgeOpen,
  type GeneratedFurnitureItem,
} from '../world/procedural'

export type CellCoord = readonly [number, number]
export type EncounterKind = 'investigate' | 'crt' | 'blackout' | 'changed'

type EncounterBase = {
  id: number
  startsAt: number
  until: number
  cell: CellCoord
}

export type EncounterEvent =
  | (EncounterBase & { kind: 'investigate'; x: number; z: number })
  | (EncounterBase & {
      kind: 'crt'
      x: number
      y: number
      z: number
      yaw: number
      tiltX: number
      tiltZ: number
    })
  | (EncounterBase & { kind: 'blackout'; cells: CellCoord[] })
  | (EncounterBase & { kind: 'changed' })

export type EncounterTick = {
  started?: EncounterEvent
  ended?: EncounterEvent
  active?: EncounterEvent
  quiet: boolean
}

export type EncounterOptions = {
  seed?: number
  random?: () => number
  /** Route check against the Being navigation mesh. */
  reachable?: (x: number, z: number) => boolean
  /** True when a point is currently in the player's view. */
  visible?: (x: number, z: number) => boolean
  /** Conservative frustum/room check used before altering a visited room. */
  roomVisible?: (ix: number, iz: number) => boolean
  reserved?: (ix: number, iz: number) => boolean
  firstDelay?: number
  minGap?: number
  maxGap?: number
  /** Distance-based pressure outside the authored core. Enabled by default. */
  farPressure?: boolean
  /** Quiet gap range in the far ring (4-7 cells from the core). */
  farGap?: [number, number]
  /** Quiet gap range in the deep generated halls (8+ cells from the core). */
  deepGap?: [number, number]
  /** Allow temporary blackouts in the authored core so the player's room can go dark. */
  coreBlackouts?: boolean
}

export function crtInteractId(eventId: number) {
  return `encounter-crt-${eventId}`
}

function mulberry32(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Rare events for generated rooms outside the authored core: distant noises
 * for the Being to investigate, a working CRT and local blackouts.
 * At most one event is active; long quiet gaps separate events.
 */
export class Level0Encounters {
  private readonly rand: () => number
  private readonly reachable: (x: number, z: number) => boolean
  private readonly visible: (x: number, z: number) => boolean
  private readonly roomVisible?: (ix: number, iz: number) => boolean
  private readonly reserved?: EncounterOptions['reserved']
  private readonly firstDelay: number
  private readonly minGap: number
  private readonly maxGap: number
  private readonly farPressure: boolean
  private readonly farGap: [number, number]
  private readonly deepGap: [number, number]
  private readonly coreBlackouts: boolean
  private nextAt: number
  private pressure = 0
  private nextId = 1
  private active?: EncounterEvent
  private lastKind?: EncounterKind
  private lastCrtKey?: string
  private lastTier?: FarTier
  private forceInvestigate = false
  private readonly visited = new Map<string, CellCoord>()
  private readonly changed = new Map<string, [number, number, boolean]>()

  constructor(options: EncounterOptions = {}) {
    this.rand = options.random
      ?? (options.seed !== undefined ? mulberry32(options.seed) : Math.random)
    this.reachable = options.reachable ?? (() => true)
    this.visible = options.visible ?? (() => false)
    this.roomVisible = options.roomVisible
    this.reserved = options.reserved
    this.firstDelay = options.firstDelay ?? 14
    this.minGap = options.minGap ?? 20
    this.maxGap = options.maxGap ?? 42
    this.farPressure = options.farPressure ?? true
    const customGap = options.minGap !== undefined || options.maxGap !== undefined
    this.farGap = options.farGap ?? (customGap ? [this.minGap, this.maxGap] : [10, 15])
    this.deepGap = options.deepGap ?? (customGap ? [this.minGap, this.maxGap] : [8, 12])
    this.coreBlackouts = options.coreBlackouts ?? false
    this.nextAt = this.firstDelay
  }

  private gap(tier: FarTier = 0) {
    const [min, max] = tier >= 2 ? this.deepGap : tier === 1 ? this.farGap : [this.minGap, this.maxGap]
    return (min + this.rand() * Math.max(0, max - min)) * survivalGapScale(this.pressure)
  }

  changes() { return [...this.changed.values()] }

  restoreChanges(changes: [number, number, boolean][]) {
    for (const [x, z, seen] of changes) {
      if (!coreCell(x, z) && !this.reserved?.(x, z)) this.changed.set(x + ',' + z, [x, z, seen])
    }
  }

  /** A permanent change can be spotted long after the scheduler releases its time slot. */
  noticeChange(ix: number, iz: number) {
    const change = this.changed.get(ix + ',' + iz)
    if (!change || change[2]) return false
    change[2] = true
    return true
  }

  private startEvent(time: number, px: number, pz: number, tier: FarTier): EncounterEvent | undefined {
    const kinds: EncounterKind[] = tier > 0
      ? ['investigate', 'blackout', 'changed']
      : ['investigate', 'crt', 'blackout', 'changed']
    const offset = Math.floor(this.rand() * kinds.length) % kinds.length
    let order = kinds
      .map((_, i) => kinds[(offset + i) % kinds.length])
      .filter(kind => kind !== this.lastKind)
      .concat(this.lastKind ? [this.lastKind] : [])
    if (tier > 0 && this.forceInvestigate && order.includes('investigate')) {
      order = ['investigate', ...order.filter(kind => kind !== 'investigate')]
      this.forceInvestigate = false
    }
    if (this.pressure >= 0.3) {
      const anomalies = order.filter(kind => kind === 'blackout' || kind === 'changed')
      if (anomalies.length) order = [...anomalies, ...order.filter(kind => kind !== 'blackout' && kind !== 'changed')]
    }
    // Bound the entire scheduling pass, including fallback kinds. Each query
    // can require its own route through a different part of the level.
    let remaining = 2
    const reachable = (x: number, z: number) => {
      if (!remaining) return false
      remaining--
      return this.reachable(x, z)
    }
    for (const kind of order) {
      if (!remaining && kind !== 'blackout') continue
      const event = kind === 'investigate'
        ? this.findInvestigate(time, px, pz, reachable)
        : kind === 'crt'
          ? this.findCrt(time, px, pz, reachable)
          : kind === 'blackout'
            ? this.findBlackout(time, px, pz)
            : this.findChanged(time, px, pz, reachable)
      if (!event) continue
      this.lastKind = event.kind
      if (event.kind === 'crt') this.lastCrtKey = event.cell.join(',')
      this.nextAt = event.until + this.gap(tier)
      return event
    }
    return undefined
  }

  private findInvestigate(
    time: number,
    px: number,
    pz: number,
    reachable: (x: number, z: number) => boolean,
  ): EncounterEvent | undefined {
    const originX = Math.round(px / CELL)
    const originZ = Math.round(pz / CELL)
    const spots: Array<{ ix: number; iz: number }> = []
    for (let dx = -5; dx <= 5; dx++) {
      for (let dz = -5; dz <= 5; dz++) {
        const radius = Math.max(Math.abs(dx), Math.abs(dz))
        if (radius < 2 || radius > 5) continue
        const ix = originX + dx
        const iz = originZ + dz
        if (coreCell(ix, iz) || corridorLow(ix, iz)) continue
        spots.push({ ix, iz })
      }
    }
    if (!spots.length) return undefined
    const start = Math.floor(this.rand() * spots.length) % spots.length
    for (let i = 0; i < spots.length; i++) {
      const pick = spots[(start + i) % spots.length]
      const x = pick.ix * CELL
      const z = pick.iz * CELL
      if (this.visible(x, z) || !reachable(x, z)) continue
      return {
        id: this.nextId++,
        kind: 'investigate',
        startsAt: time,
        until: time + 10 + this.rand() * 6,
        cell: [pick.ix, pick.iz],
        x,
        z,
      }
    }
    return undefined
  }

  private findCrt(
    time: number,
    px: number,
    pz: number,
    reachable: (x: number, z: number) => boolean,
  ): EncounterEvent | undefined {
    const originX = Math.round(px / CELL)
    const originZ = Math.round(pz / CELL)
    const candidates: Array<{ ix: number; iz: number; item: GeneratedFurnitureItem }> = []
    for (let dx = -7; dx <= 7; dx++) {
      for (let dz = -7; dz <= 7; dz++) {
        const radius = Math.max(Math.abs(dx), Math.abs(dz))
        if (radius < 2 || radius > 7) continue
        const ix = originX + dx
        const iz = originZ + dz
        if (this.reserved?.(ix, iz) || coreCell(ix, iz) || generatedCellKind(ix, iz) === 'corridor') continue
        if (this.lastCrtKey === `${ix},${iz}`) continue
        for (const item of generatedFurnitureLayout(ix, iz)) {
          if (item.type !== 'crt') continue
          candidates.push({ ix, iz, item })
        }
      }
    }
    if (!candidates.length) return undefined
    // Sample without replacement and stop on the first confirmed CRT.
    let pick: (typeof candidates)[number] | undefined
    while (candidates.length) {
      const index = Math.floor(this.rand() * candidates.length) % candidates.length
      const candidate = candidates[index]
      candidates[index] = candidates[candidates.length - 1]
      candidates.pop()
      const { x, z } = candidate.item
      if (this.visible(x, z) || !reachable(x, z)) continue
      pick = candidate
      break
    }
    if (!pick) return undefined
    return {
      id: this.nextId++,
      kind: 'crt',
      startsAt: time,
      until: time + 18 + this.rand() * 10,
      cell: [pick.ix, pick.iz],
      x: pick.item.x,
      y: pick.item.y,
      z: pick.item.z,
      yaw: pick.item.yaw,
      tiltX: pick.item.tiltX,
      tiltZ: pick.item.tiltZ,
    }
  }

  private findBlackout(time: number, px: number, pz: number): EncounterEvent | undefined {
    const originX = Math.round(px / CELL)
    const originZ = Math.round(pz / CELL)
    const cells: CellCoord[] = []
    const candidates: CellCoord[] = []
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const ix = originX + dx
        const iz = originZ + dz
        const core = coreCell(ix, iz)
        if (this.reserved?.(ix, iz) || (core && !this.coreBlackouts)) continue
        const lampsLit = core || generatedLampPattern(ix, iz).offsets.some(([, , state]) => state !== 'dead')
        if (!lampsLit) continue
        candidates.push([ix, iz])
      }
    }
    if (!candidates.length) return undefined
    // Kill the lights where the player stands first, so the event is felt.
    const here = candidates.find(([ix, iz]) => ix === originX && iz === originZ)
    const pool = here ? [here] : candidates
    const first = pool[Math.floor(this.rand() * pool.length) % pool.length]
    cells.push(first)
    const connected = candidates.filter(
      cell =>
        Math.abs(cell[0] - first[0]) + Math.abs(cell[1] - first[1]) === 1 &&
        isLevel0EdgeOpen(first[0], first[1], cell[0], cell[1]),
    )
    const second = connected[Math.floor(this.rand() * connected.length)]
    if (second) cells.push(second)
    return {
      id: this.nextId++,
      kind: 'blackout',
      startsAt: time,
      until: time + 8 + this.rand() * 6,
      cell: first,
      cells,
    }
  }

  /** Advance encounter scheduling. Player position is in world metres. */
  update(time: number, player: { x: number; z: number }, quiet = false, pressure = 0): EncounterTick {
    this.pressure = Math.max(0, pressure)
    let ended: EncounterEvent | undefined
    if (this.active && time >= this.active.until) {
      ended = this.active
      this.active = undefined
    }
    const cellX = Math.round(player.x / CELL)
    const cellZ = Math.round(player.z / CELL)
    if (!coreCell(cellX, cellZ)) {
      const key = `${cellX},${cellZ}`
      if (!this.visited.has(key)) {
        if (this.visited.size >= 512) {
          const oldest = this.visited.keys().next().value
          if (oldest !== undefined) this.visited.delete(oldest)
        }
        this.visited.set(key, [cellX, cellZ])
      }
    }
    const tier = this.farPressure ? farTier(cellX, cellZ) : 0
    if (this.farPressure) {
      if (this.lastTier !== undefined && tier > this.lastTier) {
        const delay = tier >= 2 ? 5 : 8
        const base = this.active ? this.active.until : time
        this.nextAt = Math.min(this.nextAt, base + delay)
        if (tier > 0) this.forceInvestigate = true
      }
      this.lastTier = tier
    }
    if (quiet || this.active || coreCell(cellX, cellZ)) {
      return { ended, active: this.active, quiet: !this.active }
    }
    if (this.pressure > 0) {
      const maxWait = (tier >= 2 ? this.deepGap[1] : tier === 1 ? this.farGap[1] : this.maxGap) *
        survivalGapScale(this.pressure)
      if (this.nextAt > time + maxWait) this.nextAt = time + maxWait
    }
    if (time < this.nextAt) {
      return { ended, active: this.active, quiet: true }
    }
    const event = this.startEvent(time, player.x, player.z, tier)
    if (!event) {
      this.nextAt = time + 5 + this.rand() * 4
      return { ended, active: this.active, quiet: true }
    }
    this.active = event
    return { started: event, ended, active: event, quiet: false }
  }

  private findChanged(
    time: number,
    px: number,
    pz: number,
    reachable: (x: number, z: number) => boolean,
  ): EncounterEvent | undefined {
    const originX = Math.round(px / CELL)
    const originZ = Math.round(pz / CELL)
    const candidates: CellCoord[] = []
    for (const [key, cell] of this.visited) {
      if (this.reserved?.(...cell) || this.changed.has(key)) continue
      const radius = Math.max(Math.abs(cell[0] - originX), Math.abs(cell[1] - originZ))
      if (radius < 1 || radius > 6) continue
      const furniture = generatedFurnitureLayout(...cell)
      if (!furniture.length || furniture.some(item => item.type === 'crt')) continue
      const lamps = generatedLampPattern(cell[0], cell[1]).offsets
      const lit = lamps.some(([, , state]) => state !== 'dead')
      if (!lit) continue
      const x = cell[0] * CELL
      const z = cell[1] * CELL
      if (this.roomVisible?.(cell[0], cell[1])) continue
      if (this.visible(x, z)) continue
      const lampsVisible = lamps.some(
        ([ox, oz, state]) =>
          state !== 'dead' && this.visible(cell[0] * CELL + ox, cell[1] * CELL + oz),
      )
      if (lampsVisible) continue
      if (!reachable(x, z)) continue
      candidates.push(cell)
    }
    if (!candidates.length) return undefined
    const pick = candidates[Math.floor(this.rand() * candidates.length) % candidates.length]
    this.changed.set(pick.join(','), [pick[0], pick[1], false])
    return {
      id: this.nextId++,
      kind: 'changed',
      startsAt: time,
      until: time + 6 + this.rand() * 4,
      cell: pick,
    }
  }

  /** End an active event early, for example when the player switches off its CRT. */
  dismiss(time: number): EncounterEvent | undefined {
    const ended = this.active
    if (!ended) return undefined
    this.active = undefined
    this.nextAt = time + this.gap(this.lastTier ?? 0)
    return ended
  }

  /** Clear the current event and rescheduling state. Returns the event that was active. */
  reset(now = 0, keepChanges = false): EncounterEvent | undefined {
    const active = this.active
    this.active = undefined
    this.lastKind = undefined
    this.lastCrtKey = undefined
    this.lastTier = undefined
    this.forceInvestigate = false
    this.visited.clear()
    if (!keepChanges) this.changed.clear()
    this.nextAt = now + this.firstDelay
    return active
  }
}
