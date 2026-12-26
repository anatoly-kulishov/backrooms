import { CELL, cells, isLevel0Gateway, wingCells } from './plan'
import { seededRandom } from './seed'

export type SiteId =
  | 'entry'
  | 'poles'
  | 'stop'
  | 'armchair'
  | 'chute'
  | 'hub'
  | 'vent'
  | 'showroom'
  | 'dinner'

export type AuthoredCell = readonly [number, number]

export type SiteLocation = {
  id: SiteId
  cell: AuthoredCell
  /** Cell center in world metres. */
  x: number
  z: number
}

export type LocationPlan = {
  seed: number
  sites: Record<SiteId, SiteLocation>
  list: readonly SiteLocation[]
  site(id: SiteId): SiteLocation
  cell(id: SiteId): AuthoredCell
  at(ix: number, iz: number): SiteLocation | undefined
}

const CANONICAL_CELLS: Record<SiteId, AuthoredCell> = {
  entry: [0, 0],
  poles: [0, 1],
  stop: [0, 2],
  armchair: [1, 1],
  chute: [4, 0],
  hub: [4, 1],
  vent: [4, 2],
  showroom: [5, 0],
  dinner: [5, 2],
}

const SITE_IDS = Object.keys(CANONICAL_CELLS) as SiteId[]
const WING_KEYS = new Set(wingCells.map(([x, z]) => `${x},${z}`))
const FIXED_GENERIC = new Set(['0,0', '1,0', '2,0', '0,2'])
const ASSIGNABLE: readonly AuthoredCell[] = [...cells, ...wingCells]
  .filter(([x, z]) => !FIXED_GENERIC.has(`${x},${z}`))

function cellKey([x, z]: AuthoredCell) {
  return `${x},${z}`
}

const AUTHORED_ROOMS = new Set([...cells, ...wingCells].map(cellKey))

function center([x, z]: AuthoredCell) {
  return { x: x * CELL, z: z * CELL }
}

function hasGateway([x, z]: AuthoredCell, dx: number, dz: number) {
  return isLevel0Gateway(x, z, x + dx, z + dz)
}

function eligible(site: SiteId, cell: AuthoredCell) {
  switch (site) {
    case 'chute':
      // The ASYNC station mounts on the +z wall return.
      return !hasGateway(cell, 0, 1)
    case 'dinner':
      // The white door opens in the east wing on the -z wall return.
      return WING_KEYS.has(cellKey(cell)) && !hasGateway(cell, 0, -1)
    case 'vent':
      // The raised passage exits into the authored room to the north.
      return !hasGateway(cell, 0, -1) && AUTHORED_ROOMS.has(cellKey([cell[0], cell[1] - 1]))
    case 'poles':
      // The endless window sits on the +x wall return.
      return !hasGateway(cell, 1, 0)
    default:
      return true
  }
}

function shuffle<T>(items: readonly T[], random: () => number) {
  const list = [...items]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

const SHUFFLED_SITES: readonly SiteId[] = [
  'poles', 'stop', 'armchair', 'chute', 'hub', 'vent', 'showroom', 'dinner',
]

function createPlan(seed: number, cellsById: Record<SiteId, AuthoredCell>): LocationPlan {
  const sites = Object.fromEntries(SITE_IDS.map(id => {
    const cell = cellsById[id]
    const point = center(cell)
    return [id, { id, cell, x: point.x, z: point.z } satisfies SiteLocation]
  })) as Record<SiteId, SiteLocation>
  const list = SITE_IDS.map(id => sites[id])
  const byCell = new Map(list.map(site => [cellKey(site.cell), site]))
  return {
    seed,
    sites,
    list,
    site: id => sites[id],
    cell: id => sites[id].cell,
    at: (ix, iz) => byCell.get(`${ix},${iz}`),
  }
}

function buildShuffled(seed: number, attempt: number): Record<SiteId, AuthoredCell> | undefined {
  const random = seededRandom(
    (seed ^ Math.imul(attempt + 1, 0x9e3779b1) ^ 0x5f3759df) >>> 0,
  )
  const order = shuffle(SHUFFLED_SITES, random)
  const used = new Set<string>()
  const assigned: Partial<Record<SiteId, AuthoredCell>> = {}
  const solve = (index: number): boolean => {
    if (index >= order.length) return true
    const site = order[index]
    const options = shuffle(ASSIGNABLE.filter(cell => !used.has(cellKey(cell)) && eligible(site, cell)), random)
    for (const cell of options) {
      used.add(cellKey(cell))
      assigned[site] = cell
      if (solve(index + 1)) return true
      used.delete(cellKey(cell))
      delete assigned[site]
    }
    return false
  }
  if (!solve(0)) return undefined
  return { ...CANONICAL_CELLS, ...assigned }
}

/** Seed 42 keeps the reference tour; every other seed shuffles the named rooms. */
export function createLocationPlan(seed: number): LocationPlan {
  const normalized = Number.isSafeInteger(seed) ? seed >>> 0 : 42
  if (normalized === 42) return createPlan(normalized, CANONICAL_CELLS)
  for (let attempt = 0; attempt < 200; attempt++) {
    const cellsById = buildShuffled(normalized, attempt)
    if (cellsById) return createPlan(normalized, cellsById)
  }
  return createPlan(normalized, CANONICAL_CELLS)
}

/**
 * Interior doorways that must keep a standard centered opening so wall-mounted
 * set pieces stay on a solid wall return.
 */
export function constrainedLocationEdges(plan: LocationPlan): Array<[number, number, number, number]> {
  const edges: Array<[number, number, number, number]> = []
  const add = (cell: AuthoredCell, dx: number, dz: number) => {
    edges.push([cell[0], cell[1], cell[0] + dx, cell[1] + dz])
  }
  for (const site of plan.list) {
    const cell = site.cell
    switch (site.id) {
      case 'poles':
        add(cell, 1, 0)
        break
      case 'stop':
        add(cell, 0, 1)
        break
      case 'chute':
        add(cell, 0, -1)
        add(cell, 0, 1)
        break
      case 'dinner':
      case 'vent':
        add(cell, 0, -1)
        break
      case 'showroom':
        add(cell, 0, -1)
        add(cell, 1, 0)
        break
      default:
        break
    }
  }
  return edges
}
