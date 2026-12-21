import type { CampaignLevel } from '../shared/run-report'

/** Per-level conditions reported by the stage machinery and water. */
export type BeingEnvironment = {
  stage?: CampaignLevel
  /** Machines are running and mask footsteps or attention. */
  masking?: boolean
  /** Steam is filling the hall before the exhaust vents it. */
  steam?: boolean
  /** Office lights are on. */
  lit?: boolean
  /** Player currently stands in water. */
  wet?: boolean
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

/**
 * The Being shares one body and state machine, but each stage changes one
 * sense or habit so the player can learn a local weakness or threat.
 */
export function beingHabit(environment: BeingEnvironment = {}): BeingHabit {
  const habit = { ...BASE_BEING_HABIT }
  switch (environment.stage) {
    case 'level1':
      // Warehouse machinery covers footsteps and muddies its search.
      habit.id = 'freight'
      if (environment.masking) {
        habit.hearingScale = 0.65
        habit.searchTime += 6
      }
      break
    case 'level2':
      // Dense steam shortens its sight until the exhaust fan clears the hall.
      habit.id = 'pipes'
      if (environment.steam) {
        habit.visionRange = 9
        habit.visionDot = 0.45
      }
      break
    case 'poolrooms':
      // Water carries footsteps and leaves a longer trail to follow.
      habit.id = 'pool'
      if (environment.wet) {
        habit.loseSight = 2.8
        habit.listenTime = 2.2
        habit.searchTime = 32
        habit.searchCells = 10
      }
      break
    case 'level3':
      // Running engines mask the player's escape once a chase breaks.
      habit.id = 'engine'
      if (environment.masking) {
        habit.loseSight = 1.1
        habit.listenTime = 1.1
        habit.searchTime = 18
      }
      break
    case 'level4':
      // Lit office: sharp eyes. Dark office: it relies on close movement.
      habit.id = 'office'
      if (environment.lit) {
        habit.visionRange = 19
        habit.visionDot = 0.1
        habit.alertDelay = 0.16
      } else {
        habit.visionRange = 11
        habit.visionDot = 0.4
        habit.alertDelay = 0.3
      }
      break
  }
  return habit
}
