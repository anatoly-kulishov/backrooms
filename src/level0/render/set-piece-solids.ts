import type { Solid } from '../../shared/types'
import type { Ladder } from '../../engine/physics/character'
import { CEILING, CELL } from '../world/plan'
import { activeWorld } from '../world/world'

/** Central furniture mound in the entry room, TV screen facing the spawn. */
export const PILE_X = 0
export const PILE_Z = 0.55
export const PILE_SCALE = 1.1

export type VentShaft = {
  x0: number
  x1: number
  z0: number
  landingZ: number
  tunnelDepth: number
  topY: number
  crawl: number
  roofThickness: number
  wall: number
  ladderZ: number
  ladderX: number
  ladderWidth: number
}

const VENT_LOCAL = {
  x0: -2.54,
  x1: -1.22,
  tunnelDepth: 1.93,
  topY: 1.15,
  crawl: 1.66,
  roofThickness: 1.15 / 9 + 0.02,
  wall: 0.06,
} as const

/** Climbable ventilation shaft placed relative to a room cell center. */
export function ventShaftForCell(ix: number, iz: number): VentShaft {
  const cx = ix * CELL
  const cz = iz * CELL
  const x1 = cx + VENT_LOCAL.x1
  return {
    ...VENT_LOCAL,
    x0: cx + VENT_LOCAL.x0,
    x1,
    z0: cz - CELL / 2,
    landingZ: cz - CELL / 2 + 0.9,
    ladderZ: cz - CELL / 2 + 0.45,
    ladderX: x1 + VENT_LOCAL.wall + 0.74,
    ladderWidth: 0.72,
  }
}

/** Canonical seed-42 shaft in the south-west authored wing corner. */
export const VENT_SHAFT: VentShaft = ventShaftForCell(4, 2)

export function currentVentShaft() {
  const [ix, iz] = activeWorld().locations.site('vent').cell
  return ventShaftForCell(ix, iz)
}

export function ventRoofEndZ(shaft: VentShaft) {
  return shaft.landingZ + shaft.tunnelDepth
}

export const VENT_ROOF_END_Z = ventRoofEndZ(VENT_SHAFT)

/** Motion ladder for the shaft: climb to the low landing, dismount crouched. */
export function ventLadder(shaft: VentShaft): Ladder {
  return {
    x: shaft.ladderX,
    z: shaft.ladderZ,
    nx: 1,
    nz: 0,
    width: shaft.ladderWidth,
    bottomY: 0.915,
    topY: shaft.topY + 0.915,
    topSpot: {
      x: (shaft.x0 + shaft.x1) / 2,
      y: shaft.topY,
      z: shaft.ladderZ,
      crouch: true,
    },
  }
}

export const LEVEL0_VENT_LADDER: Ladder = ventLadder(VENT_SHAFT)

export function currentVentLadder() {
  return ventLadder(currentVentShaft())
}

/** Raised low passage: floor, flat roof, closed walls and the ladder landing opening. */
export function ventShaftSolids(shaft: VentShaft = currentVentShaft()): Solid[] {
  const s = shaft
  const width = s.x1 - s.x0
  const cx = (s.x0 + s.x1) / 2
  const roofEndZ = ventRoofEndZ(s)
  const depth = roofEndZ - s.z0
  const centerZ = (s.z0 + roofEndZ) / 2
  const roofBottom = s.topY + s.crawl
  const openingDepth = s.landingZ - s.z0
  const openingZ = s.z0 + openingDepth / 2
  const solids: Solid[] = []

  solids.push([cx, s.topY / 2, centerZ, width, s.topY, depth, 'prop'])
  solids.push([
    cx, roofBottom + s.roofThickness / 2, centerZ,
    width + s.wall * 2, s.roofThickness, depth, 'prop',
  ])

  const westX = s.x0 - s.wall / 2
  solids.push([westX, CEILING / 2, centerZ, s.wall, CEILING, depth, 'prop'])
  const eastX = s.x1 + s.wall / 2
  // East face opens only at the ladder landing, between the floor and the low roof.
  solids.push([eastX, s.topY / 2, openingZ, s.wall, s.topY, openingDepth, 'prop'])
  const above = CEILING - roofBottom
  solids.push([eastX, roofBottom + above / 2, openingZ, s.wall, above, openingDepth, 'prop'])
  const southDepth = roofEndZ - s.landingZ
  solids.push([
    eastX, CEILING / 2, s.landingZ + southDepth / 2,
    s.wall, CEILING, southDepth, 'prop',
  ])
  solids.push([
    cx, CEILING / 2, roofEndZ + s.wall / 2,
    width + s.wall * 2, CEILING, s.wall, 'prop',
  ])

  // Ladder rails stand in front of the east face; the mount point stays clear.
  solids.push([
    s.x1 + 0.27, 0.89, s.ladderZ,
    0.42, 1.78, s.ladderWidth, 'prop',
  ])

  return solids
}

export function level0SetPieceSolids(): Solid[] {
  return [
    ...ventShaftSolids(),
    // Pile footprint covers the scaled furniture mound and its CRT top.
    [PILE_X + 0.04, 1.07, PILE_Z - 0.148, 2.62, 2.16, 1.85, 'prop'],
  ]
}
