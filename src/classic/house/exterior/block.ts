import type { Solid } from '../../../shared/layout'
import type { Workshop } from '../rooms/workshop'

// The street continues past the playable ends. Only the residence opens
// onto the near sidewalk. The rear wall and both adjoining lots stay closed.
export const streetLimits = { west: -23.4, east: 39.6, near: 9.68, far: 17.8, rear: -31 }
const { west, east, near, far, rear } = streetLimits
// The final utility poles mark the join between scenery and painted layers.
export const horizonX = [west - 37, east + 37]
const cx = (west + east) / 2,
  cz = (rear + far) / 2
export const blockFloor: Solid = [cx, -0.12, cz, east - west, 0.24, far - rear, 'floor']
export const blockBounds: Solid[] = [
  ...[far + 0.1, rear - 0.1].map((z): Solid => [cx, 3, z, east - west + 0.4, 6, 0.2, 'boundary']),
  ...[west - 0.1, east + 0.1].map((x): Solid => [x, 3, cz, 0.2, 6, far - rear, 'boundary']),
  ...[
    [west, -5.2],
    [27.2, east],
  ].map(([a, b]): Solid => [(a + b) / 2, 3, (near + rear) / 2, b - a, 6, near - rear, 'neighbors']),
  ...[-5.1, 27.1].map((x): Solid => [x, 1.5, 2, 0.2, 3, 15.2, 'boundary']),
]

// Unbroken curbs, with the two edges of the asphalt tucked under the slabs.
export function streetscape({ box }: Workshop) {
  const span = 200
  box(cx, -0.051, 13.7, span, 0.1, 6, '#656677')
  for (const z of [near + 0.65, 17.1]) {
    box(cx, -0.038, z, span, 0.07, 1.3, '#e4caba')
    for (let i = -42; i <= 50; i++) box(i * 2, -0.001, z, 0.023, 0.002, 1.3, '#ad9991', 0, 0, false)
    box(cx, 0.001, z + (z < 12 ? 0.6 : -0.6), span, 0.015, 0.11, '#fff1cc', 0, 0, false)
  }
}
