import * as T from 'three'
import { CELL, CEILING } from './plan'
import { CRAWL_HEIGHT, corridorLow, generatedFurniture, generatedLampPattern } from './procedural'
import { lampFixtureBox } from './lamps'

export type RoomVisibilityCheck = {
  frustum: T.Frustum
  hasSight: (x: number, z: number) => boolean
  inView: (x: number, y: number, z: number) => boolean
}

/** Conservative room visibility used before changing a visited room. */
export function isGeneratedRoomVisible(
  ix: number,
  iz: number,
  check: RoomVisibilityCheck,
): boolean {
  const cx = ix * CELL
  const cz = iz * CELL
  const inner = CELL / 2 - 0.12
  const room = new T.Box3(
    new T.Vector3(cx - inner, 0.02, cz - inner),
    new T.Vector3(cx + inner, CEILING, cz + inner),
  )
  if (!check.frustum.intersectsBox(room)) return false

  const low = corridorLow(ix, iz)
  const lampY = low ? CRAWL_HEIGHT : CEILING - 0.05
  const scale = low ? 0.72 : 1
  const box = new T.Box3()
  // A low chair can be in frame even when all eye-height probes miss.
  for (const [x, y, z, w, h, d] of generatedFurniture(ix, iz)) {
    box.min.set(x - w / 2, y - h / 2, z - d / 2)
    box.max.set(x + w / 2, y + h / 2, z + d / 2)
    if (!check.frustum.intersectsBox(box)) continue
    for (const px of [box.min.x, x, box.max.x]) {
      for (const pz of [box.min.z, z, box.max.z]) {
        if (check.hasSight(px, pz)) return true
      }
    }
  }
  for (const [ox, oz, state] of generatedLampPattern(ix, iz).offsets) {
    if (state === 'dead') continue
    const lx = cx + ox
    const lz = cz + oz
    lampFixtureBox(lx, lampY, lz, scale, box)
    if (!check.frustum.intersectsBox(box)) continue
    // Characteristic points of the visible fixture shell, not just one abstract lamp point.
    const hx = (box.max.x - box.min.x) / 2
    const hz = (box.max.z - box.min.z) / 2
    const points: Array<[number, number]> = [
      [lx, lz],
      [lx - hx, lz - hz],
      [lx + hx, lz - hz],
      [lx - hx, lz + hz],
      [lx + hx, lz + hz],
      [lx - hx, lz],
      [lx + hx, lz],
      [lx, lz - hz],
      [lx, lz + hz],
    ]
    if (points.some(([px, pz]) => check.hasSight(px, pz))) return true
  }

  for (const y of [1.5, CEILING - 0.18]) {
    for (const ox of [-0.82, 0, 0.82]) {
      for (const oz of [-0.82, 0, 0.82]) {
        const sx = cx + inner * ox
        const sz = cz + inner * oz
        if (check.hasSight(sx, sz) && check.inView(sx, y, sz)) return true
      }
    }
  }
  return false
}
