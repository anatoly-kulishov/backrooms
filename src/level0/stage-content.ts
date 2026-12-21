import type { StageAction, StageId } from './stage-plan'

export type StageActionId = StageAction['id']

/**
 * Data description of a stage's power puzzle. Mechanics read these fields
 * instead of branching on the level id; new stages register a row here.
 */
export type StageContent = {
  id: StageId
  /** Actions that must be on and gates open for the exit. */
  required: readonly StageActionId[]
  /** Gate i opens when gateControls[i] is on. */
  gateControls: readonly StageActionId[]
  /** Actions restored to on when there is no saved power state. */
  defaultOn: readonly StageActionId[]
  /** Power line capacity, or undefined when every action can run together. */
  powerCapacity?: number
  /** Actions toggle off when used; other stages only switch them on. */
  toggles?: boolean
  /** Timed stage: countdown starts on the first switch. */
  timerSeconds?: number
  /** Running a timed stage masks footsteps. */
  maskedNoise?: number
  /** Surface noise: water multiplies steps, dry islands muffle them. */
  surfaceNoise?: { wet: number; dry: number }
}

export const STAGE_CONTENT: Record<StageId, StageContent> = {
  level1: {
    id: 'level1',
    required: ['gate', 'lift'],
    gateControls: ['gate'],
    defaultOn: ['light', 'lift'],
    powerCapacity: 2,
    toggles: true,
  },
  level2: {
    id: 'level2',
    required: ['valve', 'exhaust'],
    gateControls: ['valve', 'exhaust'],
    defaultOn: [],
  },
  poolrooms: {
    id: 'poolrooms',
    required: ['drain'],
    gateControls: ['drain'],
    defaultOn: [],
    surfaceNoise: { wet: 1.65, dry: 0.3 },
  },
  level3: {
    id: 'level3',
    required: ['pump', 'fan'],
    gateControls: ['pump', 'fan'],
    defaultOn: [],
    timerSeconds: 60,
    maskedNoise: 0.4,
  },
  level4: {
    id: 'level4',
    required: ['light', 'fan', 'lift'],
    gateControls: ['fan', 'lift'],
    defaultOn: [],
  },
}

export function stageContent(id: StageId): StageContent {
  return STAGE_CONTENT[id]
}
