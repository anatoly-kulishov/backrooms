import type { Solid } from '../shared/types'
import { CELL, ladderTunnel } from './plan'

/** Furniture pile in the open wing room (5,0), TV face toward the west doorway. */
export const PILE_X = 5 * CELL
export const PILE_Z = 0

export function level0SetPieceSolids(): Solid[] {
  return [
    // Ladder footprint against the south wall of (4,2); the rails lean toward the wall.
    [ladderTunnel.x, 0.95, ladderTunnel.faceZ + 0.4, 0.7, 1.9, 0.75, 'prop'],
    // Pile footprint covers the rotated furniture mound.
    [PILE_X - 0.13, 0.98, PILE_Z - 0.06, 1.7, 1.96, 2.2, 'prop'],
  ]
}
