import type { RunLogEvent } from '../shared/run-report'
import type { Solid } from '../shared/types'
import { levelMeta } from '../app/level-registry'
import { CELL, type GateOccupant } from './plan'
import type { StageAction, StagePlan } from './stage-plan'
import { stageContent, type StageActionId } from './stage-content'

export const stageLabels = {
  light: 'stageLight', gate: 'stageGate', lift: 'stageLift', drain: 'stageDrain',
  pump: 'stagePump', fan: 'stageFan', valve: 'stageValve', exhaust: 'stageExhaust',
} as const

/** Shared electrical controls driven by the stage content table. */
export class StageRun {
  private deadline?: number
  private readonly rules

  constructor(readonly plan: StagePlan) {
    this.rules = stageContent(plan.id)
  }

  get guide(): RunLogEvent {
    if (this.ready) return 'stageReady'
    const meta = levelMeta(this.plan.id)
    return meta.kind === 'stage' ? meta.goal : 'stageReady'
  }

  get ready() {
    const { isOn, isClosed, gates } = this.plan
    if (gates.some((_, i) => isClosed(i))) return false
    return this.rules.required.every(id => isOn(id))
  }

  get masking() {
    return this.rules.timerSeconds !== undefined && this.deadline !== undefined
  }

  get started() {
    return this.rules.toggles
      ? this.plan.isOn(this.rules.gateControls[0])
      : this.plan.actions.some(a => this.plan.isOn(a.id))
  }

  noiseScale(x: number, z: number) {
    if (this.rules.surfaceNoise) {
      return this.plan.isWet(x, z) ? this.rules.surfaceNoise.wet : this.rules.surfaceNoise.dry
    }
    return this.masking ? (this.rules.maskedNoise ?? 1) : 1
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
    const { actions, setPower } = this.plan
    const capacity = this.rules.powerCapacity
    const saved = state?.length === actions.length + 1 && state.slice(0, -1).every(n => n === 0 || n === 1)
      && (capacity === undefined || state.slice(0, -1).filter(Boolean).length <= capacity)
    const defaultOn = new Set(this.rules.defaultOn)
    for (const [index, action] of actions.entries()) {
      setPower(action.id, saved ? !!state[index] : defaultOn.has(action.id))
    }
    this.deadline = this.rules.timerSeconds !== undefined && this.started
      ? now + Math.min(this.rules.timerSeconds, Math.max(0, state?.at(-1) ?? 0))
      : undefined
  }

  use(action: StageAction, now: number): RunLogEvent {
    const { isOn, setPower, actions } = this.plan
    const key = action.id
    if (this.rules.toggles) {
      const capacity = this.rules.powerCapacity
      if (!isOn(key) && capacity !== undefined && actions.filter(a => isOn(a.id)).length >= capacity) {
        return 'stageCapacity'
      }
      setPower(key, !isOn(key))
    } else {
      if (this.rules.timerSeconds !== undefined) this.deadline ??= now + this.rules.timerSeconds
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
    const controls: readonly StageActionId[] = this.rules.gateControls
    for (const [index, gate] of gates.entries()) {
      const closed = !isOn(controls[index])
      if (!force) {
        if (closed === isClosed(index)) continue
        const [gx, , gz, width, , depth] = gate
        if (occupants.some(({ x, z, radius }) =>
          Math.abs(x - gx) < width / 2 + radius && Math.abs(z - gz) < depth / 2 + radius)) continue
        if (this.rules.timerSeconds !== undefined) {
          if (closed && occupants.some(({ x, z }) => z > 1.5 * CELL - 0.65 && x > (index + 0.5) * CELL - 0.65)) continue
          if (visible(gx, gz, width, depth)) continue
        }
      }
      setGate(index, closed)
      apply(index, gate, closed)
    }
  }
}
