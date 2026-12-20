import { CELL, WALL } from './plan'

/** Hidden white door on the west wall of the (0,1) room on every campaign stage. */
export const STAGE_RETURN_ID = 'stage-return'
export const STAGE_RETURN = {
  x: -(CELL / 2 - WALL / 2 - 0.02),
  y: 1.1,
  z: CELL,
  yaw: Math.PI / 2,
  radius: 2.3,
} as const
