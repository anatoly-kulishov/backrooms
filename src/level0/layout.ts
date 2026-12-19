import type { MotionWorld } from '../shared/motion'
import { level0Solids, level0Spawn, shiftWalls } from './plan'
import { buildWing } from './wing'
import { level0PropSolids } from './props'

/** Procedural wing past the noclip exit - fixed seed for a stable private build. */
export const level0Wing = buildWing(42)
export const level0Layout = [
  ...level0Solids(),
  ...shiftWalls,
  ...level0Wing.solids,
  ...level0PropSolids(),
]

export const level0World: MotionWorld = {
  room: 'level0',
  solids: level0Layout,
  start: level0Spawn,
  localFloors: true,
}
