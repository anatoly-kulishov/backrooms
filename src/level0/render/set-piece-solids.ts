import type { Solid } from '../../shared/types'
import type { Ladder } from '../../engine/physics/character'
import { CEILING, CELL, WALL } from '../world/plan'
import { activeWorld } from '../world/world'

/** Central furniture mound in the entry room, TV screen facing the spawn. */
export const PILE_X = 0
export const PILE_Z = 0.55
export const PILE_SCALE = 1.1

export type VentShaft = {
  x0: number
  x1: number
  /** Inner face of the shared north wall. */
  z0: number
  /** Centre of the ladder landing at the far south end of the passage. */
  landingZ: number
  landingDepth: number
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
  x0: -2.52,
  x1: -1.52,
  landingDepth: 0.86,
  tunnelDepth: 1.93,
  // A standard drop ceiling sits near 2.7-3.0 m; the hatch hangs high under it,
  // leaving wall above and enough crouch clearance below the roof.
  topY: 1.58,
  crawl: 1.15,
  roofThickness: 0.08,
  wall: 0.06,
} as const

/** Climbable ventilation shaft placed relative to a room cell center. */
export function ventShaftForCell(ix: number, iz: number): VentShaft {
  const cx = ix * CELL
  const cz = iz * CELL
  const x1 = cx + VENT_LOCAL.x1
  const z0 = cz - CELL / 2
  const roofEnd = z0 + VENT_LOCAL.landingDepth + VENT_LOCAL.tunnelDepth
  const ladderWidth = 0.48
  const landingZ = roofEnd - VENT_LOCAL.landingDepth / 2
  return {
    ...VENT_LOCAL,
    x0: cx + VENT_LOCAL.x0,
    x1,
    z0,
    landingZ,
    ladderZ: landingZ,
    ladderX: x1 + VENT_LOCAL.wall + 0.74,
    ladderWidth,
  }
}

function ventLandingStartZFor(roofEnd: number, landingDepth: number) {
  return roofEnd - landingDepth
}

/** Canonical seed-42 shaft in the south-west authored wing corner. */
export const VENT_SHAFT: VentShaft = ventShaftForCell(4, 2)

export function currentVentShaft() {
  const [ix, iz] = activeWorld().locations.site('vent').cell
  return ventShaftForCell(ix, iz)
}

export function ventRoofEndZ(shaft: VentShaft) {
  return shaft.z0 + shaft.landingDepth + shaft.tunnelDepth
}

export const VENT_ROOF_END_Z = ventRoofEndZ(VENT_SHAFT)

/** South edge of the long crawl passage, where the ladder landing begins. */
export function ventLandingStartZ(shaft: VentShaft) {
  return ventRoofEndZ(shaft) - shaft.landingDepth
}

const VENT_LADDER_OFFSET = 0.74

/** North face of the shared wall; the raised passage opens into the next room here. */
export function ventExitWallZ(shaft: VentShaft) {
  return shaft.z0 - WALL
}

/** Cladding starts flush with the exit room wall. */
export function ventShellStartZ(shaft: VentShaft) {
  return ventExitWallZ(shaft)
}

export function ventRoofTop(shaft: VentShaft) {
  return shaft.topY + shaft.crawl + shaft.roofThickness
}

export function ventExitLadderZ(shaft: VentShaft) {
  return ventExitWallZ(shaft) - VENT_LADDER_OFFSET
}

/** The exit ladder is centered under its hatch and ends at the sill. */
export function ventExitLadderX(shaft: VentShaft) {
  return (shaft.x0 + shaft.x1) / 2
}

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
      z: shaft.landingZ,
      crouch: true,
    },
  }
}

export const LEVEL0_VENT_LADDER: Ladder = ventLadder(VENT_SHAFT)

export function currentVentLadder() {
  return ventLadder(currentVentShaft())
}

/** Second ladder on the wall of the room north of the shaft: the passage exits here. */
export function ventExitLadder(shaft: VentShaft): Ladder {
  return {
    x: ventExitLadderX(shaft),
    z: ventExitLadderZ(shaft),
    nx: 0,
    nz: -1,
    width: shaft.ladderWidth,
    bottomY: 0.915,
    topY: shaft.topY + 0.915,
    topSpot: {
      x: (shaft.x0 + shaft.x1) / 2,
      y: shaft.topY,
      z: shaft.z0 + 0.3,
      crouch: true,
    },
  }
}

export const LEVEL0_VENT_EXIT_LADDER: Ladder = ventExitLadder(VENT_SHAFT)

export function currentVentLadders() {
  const shaft = currentVentShaft()
  return [ventLadder(shaft), ventExitLadder(shaft)]
}

/** Wall aperture carved for the raised passage through the shared north wall. */
export function ventWallAperture(shaft: VentShaft) {
  return {
    x0: shaft.x0 - shaft.wall,
    x1: shaft.x1 + shaft.wall,
    y0: 0,
    y1: ventRoofTop(shaft),
    z0: ventExitWallZ(shaft),
    z1: shaft.z0,
  }
}

/** Split wall boxes around the vent aperture so physics and rendering share the opening. */
export function carveVentWall(solids: readonly Solid[], shaft: VentShaft): Solid[] {
  const a = ventWallAperture(shaft)
  const out: Solid[] = []
  for (const solid of solids) {
    const [x, y, z, w, h, d, finish] = solid
    const bx0 = x - w / 2, bx1 = x + w / 2
    const by0 = y - h / 2, by1 = y + h / 2
    const bz0 = z - d / 2, bz1 = z + d / 2
    const overlaps = finish === 'wall' &&
      bx0 < a.x1 - 0.001 && bx1 > a.x0 + 0.001 &&
      by0 < a.y1 - 0.001 && by1 > a.y0 + 0.001 &&
      bz0 < a.z1 - 0.001 && bz1 > a.z0 + 0.001
    if (!overlaps) {
      out.push(solid)
      continue
    }
    const iy0 = Math.max(by0, a.y0)
    const iy1 = Math.min(by1, a.y1)
    const push = (sx0: number, sx1: number, sy0: number, sy1: number) => {
      if (sx1 - sx0 < 0.001 || sy1 - sy0 < 0.001) return
      out.push([(sx0 + sx1) / 2, (sy0 + sy1) / 2, z, sx1 - sx0, sy1 - sy0, d, finish])
    }
    push(bx0, Math.max(bx0, a.x0), by0, by1)
    push(Math.min(bx1, a.x1), bx1, by0, by1)
    const ix0 = Math.max(bx0, a.x0)
    const ix1 = Math.min(bx1, a.x1)
    push(ix0, ix1, by0, iy0)
    push(ix0, ix1, iy1, by1)
  }
  return out
}

/** Raised low passage: floor, flat roof, closed walls and the ladder landing opening. */
export function ventShaftSolids(shaft: VentShaft = currentVentShaft()): Solid[] {
  const s = shaft
  const width = s.x1 - s.x0
  const cx = (s.x0 + s.x1) / 2
  const roofEndZ = ventRoofEndZ(s)
  const startZ = ventShellStartZ(s)
  const landingStartZ = ventLandingStartZ(s)
  const depth = roofEndZ - startZ
  const centerZ = (startZ + roofEndZ) / 2
  const roofBottom = s.topY + s.crawl
  const solids: Solid[] = []

  solids.push([cx, s.topY / 2, centerZ, width, s.topY, depth, 'prop'])
  solids.push([
    cx, roofBottom + s.roofThickness / 2, centerZ,
    width + s.wall * 2, s.roofThickness, depth, 'prop',
  ])

  const westX = s.x0 - s.wall / 2
  solids.push([westX, CEILING / 2, centerZ, s.wall, CEILING, depth, 'prop'])
  const eastX = s.x1 + s.wall / 2
  // East face is closed along the long passage and opens at the south landing.
  const closedDepth = landingStartZ - startZ
  solids.push([
    eastX, CEILING / 2, startZ + closedDepth / 2,
    s.wall, CEILING, closedDepth, 'prop',
  ])
  solids.push([eastX, s.topY / 2, s.landingZ, s.wall, s.topY, s.landingDepth, 'prop'])
  const above = CEILING - roofBottom
  solids.push([
    eastX, roofBottom + above / 2, s.landingZ,
    s.wall, above, s.landingDepth, 'prop',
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
  // Exit ladder rails on the north neighbour wall, clear of its mount point.
  solids.push([
    ventExitLadderX(s), 0.89, startZ - 0.27,
    s.ladderWidth, 1.78, 0.42, 'prop',
  ])

  return solids
}

export function level0SetPieceSolids(): Solid[] {
  return [
    ...ventShaftSolids(),
    // Pile footprint covers the scaled furniture mound and its CRT top.
    [PILE_X + 0.025, 1.27, PILE_Z - 0.064, 2.47, 2.54, 1.96, 'prop'],
  ]
}
