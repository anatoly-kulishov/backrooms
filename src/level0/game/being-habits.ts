export type BeingEnvironment = {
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
  chaseSpeed: 4.8,
  lungeSpeed: 6.4,
  lungeCooldown: 2.2,
  hearingScale: 1,
}

export function beingHabit(environment: BeingEnvironment = {}): BeingHabit {
  const habit = { ...BASE_BEING_HABIT }
  const pressure = Math.max(0, environment.pressure ?? 0)
  if (pressure > 0) {
    // Slow unbounded growth: long Survival runs keep sharpening senses past the old 0.8 plateau.
    const rise = 0.5 * Math.log1p(pressure)
    habit.id = 'survival'
    habit.visionRange += 8 * rise
    habit.hearingScale += 0.6 * rise
    // Survival pursuit must overtake a straight sprint (7.5 m/s) as pressure builds.
    const relentless = 2.6 * Math.min(2.5, pressure)
    habit.chaseSpeed = Math.max(habit.chaseSpeed + 1 * rise, 5.4 + relentless + 0.5 * rise)
    habit.lungeSpeed = Math.max(habit.lungeSpeed + 1.2 * rise, habit.chaseSpeed + 1.2)
  }
  return habit
}
