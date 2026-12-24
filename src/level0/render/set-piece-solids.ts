import type { Solid } from '../../shared/types'
import type { Ladder } from '../../engine/physics/character'
import { CELL } from '../world/plan'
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
  steps: number
  stepRun: number
  rise: number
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
  steps: 8,
  stepRun: 0.21,
  rise: 1.15 / 9,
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

export function ventMouthZ(shaft: VentShaft) {
  return shaft.landingZ + shaft.steps * shaft.stepRun
}

export function ventRoofEndZ(shaft: VentShaft) {
  return ventMouthZ(shaft) + 0.25
}

export const VENT_MOUTH_Z = ventMouthZ(VENT_SHAFT)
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

function stepTop(shaft: VentShaft, index: number) {
  return shaft.topY - (index + 1) * shaft.rise
}

/** Walkable shaft solids: landing base, stairs, low roof, side walls and duct recess. */
export function ventShaftSolids(shaft: VentShaft = currentVentShaft()): Solid[] {
  const s = shaft
  const width = s.x1 - s.x0
  const cx = (s.x0 + s.x1) / 2
  const solids: Solid[] = []

  // Raised landing under the low roof.
  const landingDepth = s.landingZ - s.z0
  solids.push([cx, s.topY / 2, s.z0 + landingDepth / 2, width, s.topY, landingDepth, 'prop'])
  const landingRoofBottom = s.topY + s.crawl
  solids.push([
    cx, landingRoofBottom + s.roofThickness / 2, s.z0 + landingDepth / 2,
    width + s.wall * 2, s.roofThickness, landingDepth, 'prop',
  ])

  // Five descending steps, each a solid column down to the floor.
  for (let i = 0; i < s.steps; i++) {
    const top = stepTop(s, i)
    const z = s.landingZ + s.stepRun * (i + 0.5)
    solids.push([cx, top / 2, z, width, top, s.stepRun, 'prop'])
    const roofBottom = top + s.crawl
    solids.push([
      cx, roofBottom + s.roofThickness / 2, z,
      width + s.wall * 2, s.roofThickness, s.stepRun, 'prop',
    ])
  }

  // Low roof framing the floor-level mouth of the duct.
  const mouthZ = ventMouthZ(s)
  const roofEndZ = ventRoofEndZ(s)
  const mouthDepth = roofEndZ - mouthZ
  solids.push([
    cx, s.crawl + s.roofThickness / 2, mouthZ + mouthDepth / 2,
    width + s.wall * 2, s.roofThickness, mouthDepth, 'prop',
  ])

  // West side is closed for the full height; east side opens at the landing for the ladder.
  const westX = s.x0 - s.wall / 2
  solids.push([
    westX, (landingRoofBottom + s.roofThickness) / 2, s.z0 + landingDepth / 2,
    s.wall, landingRoofBottom + s.roofThickness, landingDepth, 'prop',
  ])
  for (let i = 0; i < s.steps; i++) {
    const top = stepTop(s, i)
    const z = s.landingZ + s.stepRun * (i + 0.5)
    const roofTop = top + s.crawl + s.roofThickness
    solids.push([westX, roofTop / 2, z, s.wall, roofTop, s.stepRun, 'prop'])
    solids.push([s.x1 + s.wall / 2, roofTop / 2, z, s.wall, roofTop, s.stepRun, 'prop'])
  }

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
