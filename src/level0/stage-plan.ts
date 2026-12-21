import type { CampaignLevel } from '../shared/run-report'
import type { Solid } from '../shared/types'
import { CELL, CEILING, WALL, WALL_H, wideOpeningSolids } from './plan'

export type StageId = Exclude<CampaignLevel, 'level0'>
type Cell = [number, number]
type Link = [number, number, number, number]
export type StageAction = {
  id: 'light' | 'lift' | 'gate' | 'drain' | 'pump' | 'fan' | 'valve' | 'exhaust'
  x: number
  y: number
  z: number
  checkpoint: { x: number; y: number; z: number; yaw: number }
}
type Prop = { type: 'rack' | 'boxes' | 'pillar' | 'machine' | 'boiler' | 'desk'; solid: Solid }
export type StageDecorKind = 'barrel' | 'pallet_jack' | 'lockers'
export type StageDecor = { kind: StageDecorKind; x: number; z: number; ry: number; solid: Solid }

function action(id: StageAction['id'], [ix, iz]: Cell): StageAction {
  const x = ix * CELL + 1.65
  const z = iz * CELL + 1.86
  return { id, x, y: 1.18, z, checkpoint: { x, y: 0, z: z - 1.65, yaw: Math.PI } }
}

function sameLink([ax, az, bx, bz]: Link, x: number, z: number, nx: number, nz: number) {
  return (ax === x && az === z && bx === nx && bz === nz) ||
    (ax === nx && az === nz && bx === x && bz === z)
}

/** A service loop with two approaches to its controls. Only the exit spur is gated. */
export function createStagePlan(id: StageId, seed: number) {
  const warehouse = id === 'level1'
  const pipes = id === 'level2'
  const pool = id === 'poolrooms'
  const office = id === 'level4'
  const doorWidth = pool ? 3.32 : warehouse ? 2.76 : pipes ? 2.48 : 2.2
  const start = { x: 0, y: 0, z: 0, yaw: Math.PI }
  const exit = { x: 2 * CELL, y: 0, z: 2 * CELL + 1.6 }
  const cells: Cell[] = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [2, 2]]
  const links: Link[] = [
    [0, 0, 1, 0], [1, 0, 2, 0], [2, 0, 2, 1], [1, 1, 2, 1], [0, 1, 1, 1],
    [0, 0, 0, 1], [0, 1, 0, 2],
  ]
  if (seed & 2) links.push([1, 0, 1, 1])
  if (!warehouse) cells.push([1, 2])
  if (pool) links.push([0, 2, 1, 2], [1, 1, 1, 2])
  const doors: Link[] = id === 'level3' || id === 'level4'
    ? [[1, 1, 1, 2], [1, 2, 2, 2]]
    : [[2, 1, 2, 2]]
  links.push(...doors)
  const closed = doors.map(() => true)
  const gates = doors.map(([x, z, nx, nz]): Solid => [
    (x + nx) * CELL / 2 - (nx - x) * WALL / 2, (CEILING - 0.56) / 2,
    (z + nz) * CELL / 2 - (nz - z) * WALL / 2,
    nx === x ? doorWidth : WALL, CEILING - 0.56,
    nx === x ? WALL : doorWidth, 'gate',
  ])
  const east: Cell = [2, 0], north: Cell = [0, 2]
  const [a, b] = seed & 1 ? [east, north] : [north, east]
  const actions = warehouse
    ? [action('light', [1, 1]), action('gate', a), action('lift', b)]
    : office ? [action('light', [1, 1]), action('fan', a), action('lift', b)]
      : pipes ? [action('valve', a), action('exhaust', b)]
        : pool ? [action('drain', a)] : [action('pump', a), action('fan', b)]
  const solids: Solid[] = [...gates]
  const props: Prop[] = []
  const decor: StageDecor[] = []
  const decorKinds: readonly StageDecorKind[] = warehouse ? ['pallet_jack', 'barrel']
    : pipes ? ['barrel', 'barrel']
      : pool ? []
        : office ? ['lockers']
          : ['barrel', 'barrel', 'lockers']
  const actionCells = new Set(actions.map(item => `${Math.round(item.x / CELL)},${Math.round(item.z / CELL)}`))
  const decorCells = cells.filter(([x, z]) =>
    !(x === 0 && z === 0) && !(x === 2 && z === 2) && !actionCells.has(`${x},${z}`) &&
    // Keep the white return door and the warehouse service door and lockers clear.
    !(x === 0 && z === 1) && !(warehouse && x === 2 && z === 0))
  const wallNormals: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  const usedDecorCells = new Set<string>()
  decorKinds.forEach((kind, index) => {
    for (let step = 0; step < decorCells.length; step++) {
      const cell = decorCells[(index + seed + step) % decorCells.length]
      const key = cell.join(',')
      if (usedDecorCells.has(key)) continue
      const [ix, iz] = cell
      const closed = wallNormals.filter(([dx, dz]) =>
        !links.some(link => sameLink(link, ix, iz, ix + dx, iz + dz)))
      if (!closed.length) continue
      const [dx, dz] = closed[(seed + index) % closed.length]
      const cx = ix * CELL, cz = iz * CELL
      const clearance = kind === 'lockers' ? 0.235 : kind === 'barrel' ? 0.33 : 0.32
      const x = cx + dx * (CELL / 2 - WALL - clearance)
      const z = cz + dz * (CELL / 2 - WALL - clearance)
      const ry = kind === 'pallet_jack'
        ? (dx ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : 0)
        : Math.atan2(-dx, -dz)
      const solid: Solid = kind === 'lockers'
        ? [x, 0.91, z, dx ? 0.45 : 1.8, 1.82, dx ? 1.8 : 0.45, 'prop']
        : kind === 'barrel'
          ? [x, 0.45, z, 0.6, 0.9, 0.6, 'prop']
          : [x, 0.36, z, dx ? 0.6 : 1.55, 0.72, dx ? 1.55 : 0.6, 'prop']
      decor.push({ kind, x, z, ry, solid })
      solids.push(solid)
      usedDecorCells.add(key)
      break
    }
  })
  const hasCell = (x: number, z: number) => cells.some(([cx, cz]) => cx === x && cz === z)
  for (const [x, z] of cells) {
    const cx = x * CELL, cz = z * CELL
    solids.push([cx, -0.08, cz, CELL, 0.16, CELL, 'floor'])
    solids.push([cx, CEILING, cz, CELL, 0.12, CELL, 'ceiling'])
    for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      if ((dx < 0 || dz < 0) && hasCell(x + dx, z + dz)) continue
      if (links.some(link => sameLink(link, x, z, x + dx, z + dz))) {
        solids.push(...wideOpeningSolids(x, z, dx, dz, doorWidth))
      } else {
        const half = CELL / 2 - WALL / 2
        solids.push([cx + dx * half, WALL_H / 2, cz + dz * half,
          dx ? WALL : CELL, WALL_H, dz ? WALL : CELL, 'wall'])
      }
    }
    if ((x === 0 && z === 0) || (x === 2 && z === 2)) continue
    const type: Prop['type'] = pool ? 'pillar'
      : warehouse ? ((x + z + seed) % 2 === 0 ? 'pillar'
        : (x * 3 + z * 5 + seed) % 3 === 0 ? 'boxes' : 'rack')
        : office ? ((x + z + seed) % 3 === 0 ? 'boxes' : 'desk')
          : pipes ? ((x + z + seed) % 3 === 0 ? 'pillar' : 'boiler')
            : 'machine'
    const [w, h, d] = type === 'pillar' ? [warehouse ? 0.92 : 0.72, CEILING, warehouse ? 0.92 : 0.72]
      : type === 'rack' ? [1.32, 2.36, 0.78]
        : type === 'boxes' ? [1.36, 1.32, 0.94]
          : type === 'desk' ? [1.72, 0.78, 0.94]
            : type === 'boiler' ? [1.62, 2.02, 1.34] : [1.45, 1.72, 0.98]
    const solid: Solid = [cx - 1.74, h / 2, cz - 1.9, w, h, d, 'prop']
    props.push({ type, solid })
    solids.push(solid)
  }
  for (const item of actions) solids.push([item.x, 0.8, item.z + 0.14, 0.8, 1.6, 0.4, 'prop'])
  const home = warehouse
    ? seed & 1 ? { x: 0, z: CELL } : { x: CELL, z: 0 }
    : { x: 2 * CELL, z: CELL }
  const power = new Map<string, boolean>(warehouse ? [['light', true], ['lift', true]] : [])
  const islands = cells.filter(([x, z]) => (x + z) % 2 === 0)
  if (pool) {
    for (const [x, z] of islands) solids.push([x * CELL, 0.06, z * CELL, 3, 0.12, 3, 'island'])
    for (let i = 0; i < 4; i++) {
      const height = 0.17 * (i + 1)
      solids.push([exit.x, height / 2, exit.z - 0.45 + i * 0.34, 1.84, height, 0.34, 'step'])
    }
    // The spawn and checkpoint positions must be clear before the first physics tick.
    start.y = 0.12
    for (const item of actions) item.checkpoint.x += 0.28
  }
  function isWet(x: number, z: number) {
    return pool && !power.get('drain') && !islands.some(([ix, iz]) =>
      Math.abs(x - ix * CELL) <= 1.5 && Math.abs(z - iz * CELL) <= 1.5)
  }
  return {
    id, start, exit, solids, props, decor, actions, gates, islands, isWet, doorWidth, localFloors: true,
    wing: { cells, links, solids, seed, entity: { ...home, homeX: home.x, homeZ: home.z } },
    setPower(key: string, on: boolean) { power.set(key, on) },
    isOn(key: string) { return power.get(key) === true },
    setGate(index: number, blocked: boolean) { closed[index] = blocked },
    isClosed(index: number) { return closed[index] },
    linked(x: number, z: number, nx: number, nz: number) {
      return links.some(link => sameLink(link, x, z, nx, nz)) &&
        !doors.some((link, index) => closed[index] && sameLink(link, x, z, nx, nz))
    },
  }
}

export type StagePlan = ReturnType<typeof createStagePlan>
