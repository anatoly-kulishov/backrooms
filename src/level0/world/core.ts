import { CELL, DOOR, WALL, WALL_H, isLevel0Gateway, type CorePlan } from './plan'
import type { Solid } from '../../shared/types'
import { edgeKey, hashInt } from './seed'
import { constrainedLocationEdges, createLocationPlan, type LocationPlan } from './locations'

export { edgeKey, hashInt }

type Link = readonly [number, number, number, number]
const standardDoor = { width: DOOR, offset: 0 }

/** Shared by the room meshes, collision boxes, sight lines and navigation. */
export function createCorePlan(seed: number, locations: LocationPlan = createLocationPlan(seed)): CorePlan {
  const doors = new Map<string, typeof standardDoor>()
  const interiors = new Map<string, Solid[]>()
  const roll = (id: number) => hashInt(seed ^ Math.imul(id, 0x9e3779b1))
  const close = (edge: Link) => doors.set(edgeKey(...edge), { width: 0, offset: 0 })

  // Keep the original capture seed and the walls behind signs, switches and lore.
  if (seed !== 42) {
    // Break at most one edge in either loop. Their common edge must stay open
    // if both loops are broken, even when the shifting doorway is sealed.
    const south = [[2, 0, 2, 1], [1, 1, 2, 1], [0, 1, 1, 1]] as const
    const north = [[1, 1, 1, 2], [0, 2, 1, 2]] as const
    const side = Math.floor(roll(1) * 4)
    if (side < south.length) close(south[side])
    const upper = Math.floor(roll(2) * 3)
    if (side !== 2 && upper < north.length) close(north[upper])

    // In the east wing force a detour around the middle, or close a side loop.
    const wing = [[4, 1, 5, 1], [4, 0, 5, 0], [4, 2, 5, 2]] as const
    const detour = Math.floor(roll(3) * 4)
    if (detour < wing.length) close(wing[detour])

    // Widen the initial sight line while leaving the "it hears" wall intact.
    const entryWidth = 1.65 + roll(4) * 1.35
    doors.set(edgeKey(0, 0, 0, 1), { width: entryWidth, offset: 0.91 - entryWidth / 2 })

    // Some rooms share an entire open side. Others have a narrow, shifted door.
    const variable: readonly Link[] = [
      ...south, ...north, ...wing, [0, 1, 0, 2], [2, 1, 3, 1], [3, 1, 4, 1], [5, 0, 5, 1],
    ]
    for (const [i, edge] of variable.entries()) {
      const key = edgeKey(...edge)
      if (doors.has(key)) continue
      const size = roll(10 + i)
      const hasSwitch = key === edgeKey(0, 1, 1, 1)
      const width = size < 0.23 && !hasSwitch ? CELL : size < 0.6 ? 3.4 : 1.8
      const offset = width === CELL ? 0 : (roll(30 + i) - 0.5) * 0.95
      doors.set(key, { width, offset })
    }

    // Keep doorways that carry wall-mounted set pieces narrow and centered.
    for (const edge of constrainedLocationEdges(locations)) {
      if (isLevel0Gateway(...edge)) continue
      const key = edgeKey(...edge)
      const current = doors.get(key)
      if (!current || current.width <= 0) continue
      if (current.width > DOOR || Math.abs(current.offset) > 0.01) {
        doors.set(key, { width: DOOR, offset: 0 })
      }
    }

    // Leave both centre lines clear for capsule movement. Keep posts outside
    // the ceiling lights and out of furnished rooms and checkpoint cells.
    const reserved = new Set(locations.list.map(entry => `${entry.cell[0]},${entry.cell[1]}`))
    for (const [ix, iz] of [[0, 1], [1, 2], [2, 1], [3, 1], [4, 1], [5, 0], [5, 1], [4, 2]]) {
      if (reserved.has(`${ix},${iz}`)) continue
      const style = roll(60 + ix * 3 + iz)
      if (style < 0.34) continue
      const blocks: Solid[] = []
      for (const sign of [-1, 1]) {
        if (style < 0.65) {
          const x = ix * CELL + sign * 1.48
          for (const side of [-1, 1]) {
            blocks.push([x, WALL_H / 2, iz * CELL + side * 1.48, 0.42, WALL_H, 0.42, 'wall'])
          }
        } else {
          const alongX = style < 0.825
          blocks.push([ix * CELL + sign * (alongX ? 1.65 : 1.85), WALL_H / 2, iz * CELL + sign * 1.65,
            alongX ? 1.4 : WALL, WALL_H, alongX ? WALL : 1.4, 'wall'])
        }
      }
      interiors.set(`${ix},${iz}`, blocks)
    }
  }
  // The entry room spans (0,0) and the fixed generic cell (1,0) as one hall.
  doors.set(edgeKey(0, 0, 1, 0), { width: CELL, offset: 0 })
  return {
    opening: (ax: number, az: number, bx: number, bz: number) =>
      doors.get(edgeKey(ax, az, bx, bz)) ?? standardDoor,
    obstacles: (ix: number, iz: number) => interiors.get(`${ix},${iz}`) ?? [],
  }
}
