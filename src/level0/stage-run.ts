import type { RunLogEvent } from '../shared/run-report'
import type { Solid } from '../shared/types'
import { CELL, type GateOccupant } from './plan'
import type { StageAction, StagePlan } from './stage-plan'

export const stageLabels = {
  light: 'stageLight', gate: 'stageGate', lift: 'stageLift', drain: 'stageDrain',
  pump: 'stagePump', fan: 'stageFan', valve: 'stageValve', exhaust: 'stageExhaust',
} as const

const goals = { level1: 'stageLevel1', level2: 'stageLevel2', poolrooms: 'stagePool', level3: 'stageLevel3', level4: 'stageLevel4' } as const

/** Shared electrical controls, with level-specific rules and no rendering dependencies. */
export class StageRun {
  private deadline?: number
  constructor(readonly plan: StagePlan) {}

  get guide(): RunLogEvent {
    return this.ready ? 'stageReady' : goals[this.plan.id]
  }

  get ready() {
    const { id, isOn, isClosed, gates } = this.plan
    if (gates.some((_, i) => isClosed(i))) return false
    if (id === 'level1') return isOn('gate') && isOn('lift')
    if (id === 'poolrooms') return isOn('drain')
    if (id === 'level2') return isOn('valve') && isOn('exhaust')
    if (id === 'level4') return isOn('light') && isOn('fan') && isOn('lift')
    return isOn('pump') && isOn('fan')
  }

  get masking() {
    return this.plan.id === 'level3' && this.deadline !== undefined
  }

  get started() {
    return this.plan.id === 'level1'
      ? this.plan.isOn('gate')
      : this.plan.actions.some(a => this.plan.isOn(a.id))
  }

  noiseScale(x: number, z: number) {
    if (this.plan.id === 'poolrooms') return this.plan.isWet(x, z) ? 1.65 : 0.3
    return this.masking ? 0.4 : 1
  }

  hud(now: number) {
    return {
      ready: this.ready,
      active: this.plan.actions.filter(a => this.plan.isOn(a.id)).map(a => a.id),
      seconds: this.deadline === undefined ? undefined : Math.max(0, Math.ceil(this.deadline - now)),
    }
  }

  save(now: number) {
    return [...this.plan.actions.map(a => Number(this.plan.isOn(a.id))), Math.max(0, (this.deadline ?? 0) - now)]
  }

  restore(state: number[] | undefined, now: number) {
    const { actions, setPower, id } = this.plan
    const saved = state?.length === actions.length + 1 && state.slice(0, -1).every(n => n === 0 || n === 1)
      && (id !== 'level1' || state.slice(0, -1).filter(Boolean).length <= 2)
    for (const [index, action] of actions.entries()) {
      setPower(action.id, saved ? !!state[index] : id === 'level1' && action.id !== 'gate')
    }
    this.deadline = id === 'level3' && this.started ? now + Math.min(60, Math.max(0, state?.at(-1) ?? 0)) : undefined
  }

  use(action: StageAction, now: number): RunLogEvent {
    const { id, isOn, setPower, actions } = this.plan
    const key = action.id
    if (id === 'level1') {
      if (!isOn(key) && actions.filter(a => isOn(a.id)).length >= 2) return 'stageCapacity'
      setPower(key, !isOn(key))
    } else {
      if (id === 'level3') this.deadline ??= now + 60
      setPower(key, true)
    }
    return stageLabels[key]
  }

  expire(now: number) {
    if (this.deadline === undefined || now < this.deadline) return false
    this.restore(undefined, now)
    return true
  }

  /** Delay closing behind a player in the airlock until the return path is clear. */
  updateGates(
    occupants: GateOccupant[],
    visible: (x: number, z: number, width: number, depth: number) => boolean,
    apply: (index: number, solid: Solid, closed: boolean) => void,
    force = false,
  ) {
    const { id, isOn, gates, isClosed, setGate } = this.plan
    const controls = id === 'level1' ? ['gate'] : id === 'level2' ? ['valve', 'exhaust'] : id === 'poolrooms' ? ['drain'] : id === 'level4' ? ['fan', 'lift'] : ['pump', 'fan']
    for (const [index, gate] of gates.entries()) {
      const closed = !isOn(controls[index])
      if (!force) {
        if (closed === isClosed(index)) continue
        const [gx, , gz, width, , depth] = gate
        if (occupants.some(({ x, z, radius }) =>
          Math.abs(x - gx) < width / 2 + radius && Math.abs(z - gz) < depth / 2 + radius)) continue
        if (id === 'level3') {
          if (closed && occupants.some(({ x, z }) => z > 1.5 * CELL - 0.65 && x > (index + 0.5) * CELL - 0.65)) continue
          if (visible(gx, gz, width, depth)) continue
        }
      }
      setGate(index, closed)
      apply(index, gate, closed)
    }
  }
}
