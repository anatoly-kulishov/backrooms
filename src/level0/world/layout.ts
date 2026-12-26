import type { MotionWorld } from '../../engine/physics/character'
import { level0Solids, level0Spawn, shiftWalls } from './plan'
import { buildWing } from './wing'
import { level0PropSolids } from '../render/props'
import { poleRoomSolids } from '../render/pole-room'
import { filmSetSolids } from '../render/film-sets'
import { level0SetPieceSolids } from '../render/set-pieces'
import { carveVentWall, ventShaftForCell } from '../render/set-piece-solids'
import { activeWorld } from './world'

function buildLayout() {
  const world = activeWorld()
  const wing = buildWing(world.seed)
  const [vx, vz] = world.locations.site('vent').cell
  const shaft = ventShaftForCell(vx, vz)
  const shellSolids = carveVentWall([...level0Solids(world.core), ...shiftWalls], shaft)
  const wingSolids = carveVentWall(wing.solids, shaft)
  const solids = [
    ...shellSolids,
    ...wingSolids,
    ...level0PropSolids(),
    ...poleRoomSolids(),
    ...filmSetSolids(),
    ...level0SetPieceSolids(),
  ]
  const motion: MotionWorld = { solids, start: level0Spawn, localFloors: true }
  return { world, wing: { ...wing, solids: wingSolids }, solids, motion }
}

// Physics, lighting and rendering must use the same solids and door plan.
let layout = buildLayout()
export function currentLayout() {
  if (layout.world !== activeWorld()) layout = buildLayout()
  return layout
}

/** Original reference layout for offline tools. */
export const { wing: level0Wing, solids: level0Layout, motion: level0World } = layout
