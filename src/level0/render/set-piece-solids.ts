import type { Solid } from '../../shared/types'
import { CELL, ladderTunnel } from '../world/plan'

/** Central furniture mound in the entry room, TV screen facing the spawn. */
export const PILE_X = 0
export const PILE_Z = 0.55
export const PILE_SCALE = 1.1

export function level0SetPieceSolids(): Solid[] {
  return [
    // Ladder footprint against the south wall of (4,2); the rails lean toward the wall.
    [ladderTunnel.x, 0.95, ladderTunnel.faceZ + 0.4, 0.7, 1.9, 0.75, 'prop'],
    // Pile footprint covers the scaled furniture mound and its CRT top.
    [PILE_X + 0.067, 1.07, PILE_Z - 0.148, 2.4, 2.16, 1.85, 'prop'],
  ]
}
