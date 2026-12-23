import type { Solid } from '../../shared/types'
import type { Ladder } from '../../engine/physics/character'
import { ladderTunnel } from '../world/plan'

/** Central furniture mound in the entry room, TV screen facing the spawn. */
export const PILE_X = 0
export const PILE_Z = 0.55
export const PILE_SCALE = 1.1

/**
 * Climbable ventilation shaft in the south-west corner of (4,2).
 * The ladder reaches a raised landing that opens into a low duct running
 * down five steps to the room floor. The landing sits under a 1.32 m duct
 * ceiling, so the player crawls on the upper level and walks upright beside it.
 */
export const VENT_SHAFT = {
  x0: 4 * 5.4 - 2.54, // 19.06, inner face of the room west wall
  x1: 4 * 5.4 - 1.22, // 20.38, clear of the south doorway jamb
  z0: 8.1, // flush with the south wall face
  landingZ: 9.0,
  steps: 8,
  stepRun: 0.21,
  rise: 1.15 / 9,
  topY: 1.15,
  crawl: 1.42,
  roofThickness: 1.15 / 9 + 0.02,
  wall: 0.06,
  ladderZ: 8.55,
  ladderX: 20.38 + 0.06 + 0.74,
  ladderWidth: 0.72,
} as const

export const VENT_MOUTH_Z = VENT_SHAFT.landingZ + VENT_SHAFT.steps * VENT_SHAFT.stepRun
export const VENT_ROOF_END_Z = VENT_MOUTH_Z + 0.25

/** Motion ladder for the shaft: climb to the low landing, dismount crouched. */
export const LEVEL0_VENT_LADDER: Ladder = {
  x: VENT_SHAFT.ladderX,
  z: VENT_SHAFT.ladderZ,
  nx: 1,
  nz: 0,
  width: VENT_SHAFT.ladderWidth,
  bottomY: 0.915,
  topY: VENT_SHAFT.topY + 0.915,
  topSpot: {
    x: (VENT_SHAFT.x0 + VENT_SHAFT.x1) / 2,
    y: VENT_SHAFT.topY,
    z: VENT_SHAFT.ladderZ,
    crouch: true,
  },
}

function stepTop(index: number) {
  return VENT_SHAFT.topY - (index + 1) * VENT_SHAFT.rise
}

/** Walkable shaft solids: landing base, stairs, low roof, side walls and duct recess. */
export function ventShaftSolids(): Solid[] {
  const s = VENT_SHAFT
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
    const top = stepTop(i)
    const z = s.landingZ + s.stepRun * (i + 0.5)
    solids.push([cx, top / 2, z, width, top, s.stepRun, 'prop'])
    const roofBottom = top + s.crawl
    solids.push([
      cx, roofBottom + s.roofThickness / 2, z,
      width + s.wall * 2, s.roofThickness, s.stepRun, 'prop',
    ])
  }

  // Low roof framing the floor-level mouth of the duct.
  const mouthDepth = VENT_ROOF_END_Z - VENT_MOUTH_Z
  solids.push([
    cx, s.crawl + s.roofThickness / 2, VENT_MOUTH_Z + mouthDepth / 2,
    width + s.wall * 2, s.roofThickness, mouthDepth, 'prop',
  ])

  // West side is closed for the full height; east side opens at the landing for the ladder.
  const westX = s.x0 - s.wall / 2
  solids.push([
    westX, (landingRoofBottom + s.roofThickness) / 2, s.z0 + landingDepth / 2,
    s.wall, landingRoofBottom + s.roofThickness, landingDepth, 'prop',
  ])
  for (let i = 0; i < s.steps; i++) {
    const top = stepTop(i)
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

  // The wall recess behind the landing is a real dark crawl niche.
  const t = ladderTunnel
  const backing = t.faceZ - t.depth
  const recessDepth = backing - (t.faceZ - 0.16)
  const recessZ = (t.faceZ - 0.16 + backing) / 2
  solids.push([t.x, t.bottom - 0.05, recessZ, t.width, 0.1, Math.abs(recessDepth), 'prop'])
  solids.push([t.x, t.bottom + t.height / 2, backing - 0.03, t.width, t.height, 0.06, 'prop'])
  for (const side of [-1, 1]) {
    solids.push([
      t.x + side * (t.width / 2 + 0.03), t.bottom + t.height / 2, recessZ,
      0.06, t.height, Math.abs(recessDepth), 'prop',
    ])
  }
  return solids
}

export function level0SetPieceSolids(): Solid[] {
  return [
    ...ventShaftSolids(),
    // Pile footprint covers the scaled furniture mound and its CRT top.
    [PILE_X + 0.04, 1.07, PILE_Z - 0.148, 2.62, 2.16, 1.85, 'prop'],
  ]
}
