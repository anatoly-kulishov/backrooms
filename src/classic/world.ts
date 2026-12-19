import type { MotionWorld } from '../shared/motion'
import type { Room, Solid } from '../shared/types'
import { level0Layout } from '../level0/layout'
import { gallery, labSolids } from './underground/plan'
import { streetLimits } from './house/exterior/block'
import { chest, flight, treads } from './house/house-plan'
import { solids, spawn } from './house/garage-layout'

export const layouts: Record<Room, Solid[]> = {
  garage: solids,
  lab: labSolids,
  level0: level0Layout,
}

// A thin sloping prism keeps the garage walking surface continuous while
// leaving room to cross beneath it. The last tread is the flat lip.
const garageRamp: number[] = []
{
  const { x, width, start, run, rise, count } = flight
  const top = start - (count - 1) * run
  for (const side of [-1, 1]) {
    const edge = x + (side * width) / 2
    garageRamp.push(
      edge, 0, start + run,
      edge, 0, start,
      edge, rise * (count - 1), top,
      edge, rise * count, top,
    )
  }
}
const lastTread = treads[flight.count - 1]
const [cx, cy, cz, w, h, d] = lastTread

export const garageWorld: MotionWorld = {
  room: 'garage',
  solids,
  start: spawn,
  streetBounds: streetLimits,
  chest,
  ramps: [garageRamp],
  boxes: [{ x: cx, y: cy, z: cz, w, h, d }],
}

// A thin ramp follows the lab stair noses and leaves headroom under the landing.
const labRamp: number[] = []
{
  const { x, width, height, edge, run, count } = gallery
  for (const side of [-1, 1]) {
    const u = x + (side * width) / 2
    for (const offset of [0, -0.16]) {
      labRamp.push(u, height + offset, edge, u, height + offset, edge + run,
        u, offset, edge + (count + 1) * run)
    }
  }
}

export const labWorld: MotionWorld = {
  room: 'lab',
  solids: labSolids,
  start: spawn,
  ramps: [labRamp],
}
