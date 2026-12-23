import type { CampaignLevel } from '../../shared/run-report'

export type BeingEnvironment = {
  stage?: CampaignLevel
  /** Machinery near the freight lift masks footsteps. */
  masking?: boolean
  /** Survival pressure; grows linearly with run time and sharpens the Being's senses. */
  pressure?: number
}

export type BeingHabit = {
  id: string
  visionRange: number
  visionDot: number
  nearSense: number
  alertDelay: number
  loseSight: number
  listenTime: number
  searchTime: number
  searchCells: number
  walkSpeed: number
  searchSpeed: number
  chaseSpeed: number
  lungeSpeed: number
  lungeCooldown: number
  hearingScale: number
}

export const BASE_BEING_HABIT: BeingHabit = {
  id: 'default',
  visionRange: 16,
  visionDot: 0.2,
  nearSense: 4,
  alertDelay: 0.22,
  loseSight: 1.8,
  listenTime: 1.6,
  searchTime: 24,
  searchCells: 8,
  walkSpeed: 1.25,
  searchSpeed: 2.75,
  chaseSpeed: 4.35,
  lungeSpeed: 5.6,
  lungeCooldown: 2.2,
  hearingScale: 1,
}

export function beingHabit(environment: BeingEnvironment = {}): BeingHabit {
  const habit = { ...BASE_BEING_HABIT }
  if (environment.stage === 'level1') {
    habit.id = 'freight'
    if (environment.masking) {
      habit.hearingScale = 0.65
      habit.searchTime += 6
    }
  }
  const pressure = Math.max(0, environment.pressure ?? 0)
  if (pressure > 0) {
    const rise = pressure / (1 + pressure)
    habit.id = 'survival'
    habit.visionRange += 8 * rise
    habit.hearingScale += 0.6 * rise
    habit.chaseSpeed += 1 * rise
    habit.lungeSpeed += 1.2 * rise
  }
  return habit
}
