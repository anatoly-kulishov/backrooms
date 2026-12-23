import type { CampaignLevel } from '../../shared/run-report'
import type { Solid } from '../../shared/types'
import { CELL, CEILING, WALL, WALL_H, wideOpeningSolids } from './plan'

export type StageId = Exclude<CampaignLevel, 'level0'>
type Cell = [number, number]
type Link = [number, number, number, number]
type Prop = { type: 'rack' | 'boxes' | 'pillar'; solid: Solid }
type StageDecor = { kind: 'barrel' | 'pallet_jack'; x: number; z: number; ry: number; solid: Solid }

function sameLink([ax, az, bx, bz]: Link, x: number, z: number, nx: number, nz: number) {
  return (ax === x && az === z && bx === nx && bz === nz) ||
    (ax === nx && az === nz && bx === x && bz === z)
}

const warehouseCells: Cell[] = [[0, 0], [0, 1], [1, 1], [2, 1], [3, 1],
  [0, 2], [1, 2], [2, 0], [3, 0], [3, 2]]
const warehouseLinks: Link[] = [[0, 0, 0, 1], [0, 1, 1, 1], [1, 1, 2, 1],
  [2, 1, 3, 1], [3, 1, 3, 2], [0, 1, 0, 2], [0, 2, 1, 2], [1, 1, 1, 2],
  [2, 0, 2, 1], [2, 0, 3, 0], [3, 0, 3, 1]]
const warehouseOpenBays: Link[] = [[0, 1, 1, 1], [1, 1, 2, 1], [2, 1, 3, 1],
  [0, 2, 1, 2], [2, 0, 3, 0]]

// Coordinates follow the same center lines for the pedestrian markings and the standing route.
export const warehouseWalkway: Cell[] = [[0, -0.85], [0, CELL], [3 * CELL, CELL], [3 * CELL, 2 * CELL + 1.6]]

export function createStagePlan(id: StageId, seed: number) {
  const doorWidth = 3.34
  const cells = warehouseCells
  const links = warehouseLinks
  const start = { x: 0, y: 0, z: 0, yaw: Math.PI }
  const exit = { x: 3 * CELL, y: 0, z: 2 * CELL + 1.6 }
  const solids: Solid[] = []
  const props: Prop[] = []
  const decor: StageDecor[] = [
    { kind: 'pallet_jack', x: 3.86, z: 11.95, ry: 0, solid: [3.86, 0.36, 11.95, 1.55, 0.72, 0.6, 'prop'] },
    { kind: 'barrel', x: 12.52, z: 1.59, ry: 0, solid: [12.52, 0.45, 1.59, 0.6, 0.9, 0.6, 'prop'] },
  ]
  const linked = (x: number, z: number, nx: number, nz: number) =>
    links.some(link => sameLink(link, x, z, nx, nz))
  for (const [x, z] of cells) {
    const cx = x * CELL
    const cz = z * CELL
    solids.push([cx, -0.08, cz, CELL, 0.16, CELL, 'floor'], [cx, CEILING, cz, CELL, 0.12, CELL, 'ceiling'])
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const nx = x + dx
      const nz = z + dz
      if ((dx < 0 || dz < 0) && cells.some(([ix, iz]) => ix === nx && iz === nz)) continue
      if (linked(x, z, nx, nz)) {
        if (!isWarehouseOpenBay(x, z, nx, nz)) {
          solids.push(...wideOpeningSolids(x, z, dx, dz, doorWidth))
        }
      } else {
        const half = CELL / 2 - WALL / 2
        solids.push([cx + dx * half, WALL_H / 2, cz + dz * half,
          dx ? WALL : CELL, WALL_H, dz ? WALL : CELL, 'wall'])
      }
    }
  }

  function store(type: Prop['type'], x: number, z: number, w: number, h: number, d: number) {
    const solid: Solid = [x, h / 2, z, w, h, d, 'prop']
    props.push({ type, solid })
    solids.push(solid)
  }
  for (const x of [2.7, 8.1, 13.5]) {
    store('pillar', x, 3.47, 0.72, CEILING, 0.72)
    store('pillar', x, 7.33, 0.72, CEILING, 0.72)
  }
  for (const x of [3.5, 6.7, 8.5, 11.7, 15.05]) store('rack', x, 3.67, 1.6, 2.45, 0.82)
  for (const x of [3.5, 7.4, 9.2, 12.6, 14.5]) store('boxes', x, 7.26, 1.32, 1.3, 0.86)
  store('rack', 12.8, -1.85, 2.42, 2.45, 0.82)
  store('rack', 15.9, -1.85, 2.48, 2.45, 0.82)
  store('rack', 2.65, 12.53, 2.18, 2.45, 0.82)
  for (const item of decor) solids.push(item.solid)

  const homeX = (seed & 1 ? 2 : 3) * CELL
  const homeZ = 0
  return {
    id, start, exit, solids, props, decor,
    doorWidth, localFloors: true,
    wing: { cells, links, solids, seed, entity: { x: homeX, z: homeZ, homeX, homeZ } },
    linked,
  }
}

export function isWarehouseOpenBay(x: number, z: number, nx: number, nz: number) {
  return warehouseOpenBays.some(link => sameLink(link, x, z, nx, nz))
}

export type StagePlan = ReturnType<typeof createStagePlan>
