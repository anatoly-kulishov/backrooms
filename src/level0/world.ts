import { GENERATOR_VERSION, type CampaignLevel } from '../shared/run-report'
import { createStagePlan } from './stage-plan'

export type WorldCell = readonly [number, number]
export { GENERATOR_VERSION }

export function edgeKey(ax: number, az: number, bx: number, bz: number) {
  return ax < bx || (ax === bx && az < bz)
    ? `${ax},${az}-${bx},${bz}`
    : `${bx},${bz}-${ax},${az}`
}

export function hashInt(n: number) {
  let x = n | 0
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  x ^= x >>> 16
  return (x >>> 0) / 4294967296
}

// Each candidate has a standing-height path independent of optional furniture,
// encounters and the shifting doorway between (1,0) and (1,1).
const GREETER = [2, -1] as const
const SOUTH: WorldCell = [0, -1]
const EAST: WorldCell = [1, 0]
const WEST: WorldCell = [-1, 0]
const paths: readonly WorldCell[][] = [
  [SOUTH, SOUTH, SOUTH, SOUTH],
  [SOUTH, WEST, SOUTH, SOUTH, SOUTH],
  [SOUTH, EAST, SOUTH, SOUTH, SOUTH, SOUTH],
  [SOUTH, SOUTH, WEST, WEST, SOUTH, SOUTH],
  [SOUTH, SOUTH, EAST, EAST, SOUTH, SOUTH],
  [SOUTH, EAST, SOUTH, EAST, SOUTH, SOUTH],
]

export function createWorld(levelId: CampaignLevel, seed: number, version = GENERATOR_VERSION) {
  if (version !== GENERATOR_VERSION) throw new RangeError('Unsupported world version')
  const normalized = Number.isSafeInteger(seed) ? seed >>> 0 : 42
  // Preserve the familiar distribution of rooms at the original seed.
  const salt = Math.imul(normalized ^ 42, 0x9e3779b1)
  const path = paths[Math.floor(hashInt(salt) * paths.length)] ?? paths[0]
  const route: WorldCell[] = [[0, 0], [1, 0], [2, 0], GREETER]
  const storyCells = new Map<string, number>([['2,-1', 3]])
  const passages = new Set<string>()
  for (const [dx, dz] of path) {
    const [x, z] = route[route.length - 1]
    passages.add(edgeKey(x, z, x + dx, z + dz))
    storyCells.set(`${x + dx},${z + dz}`, route.length)
    route.push([x + dx, z + dz])
  }
  return {
    levelId, seed: normalized, version, salt,
    alteredCells: new Set<string>(),
    stage: levelId === 'level0' ? undefined : createStagePlan(levelId, normalized),
    greeter: GREETER, storyCrt: route[route.length - 1], route,
    storyIndex(x: number, z: number) {
      if (x < 0 || x > 4 || z >= 0 || z < -6) return undefined
      return storyCells.get(`${x},${z}`)
    },
    isStoryEdge(ax: number, az: number, bx: number, bz: number) {
      return this.storyIndex(ax, az) !== undefined && passages.has(edgeKey(ax, az, bx, bz))
    },
  }
}

export type WorldPlan = ReturnType<typeof createWorld>

// One playable world per page. A different seed starts a fresh page/session.
let current = createWorld('level0', 42)

export function configureWorld(levelId: CampaignLevel, seed: number, version = GENERATOR_VERSION) {
  current = createWorld(levelId, seed, version)
  return current
}

export function activeWorld(): WorldPlan {
  return current
}
