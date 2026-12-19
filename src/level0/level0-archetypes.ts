/** Seed-42 modular wing authored from the Level 0 design spec. */

export type PortEdge = 'N' | 'S' | 'E' | 'W'
export type ArchetypeId =
  | 'yellow'
  | 'corridor'
  | 'columns'
  | 'partition'
  | 'pocket'
  | 'perspective'
  | 'step'
  | 'landmark'

export type Port = {
  id: string
  cell: [number, number]
  edge: PortEdge
  offset: number
  clearWidth: number
  clearHeight: number
  floorY: number
  kind: 'walk' | 'vista'
}

export type ModuleNode = {
  id: number
  slug: string
  archetype: ArchetypeId
  cells: [number, number][]
  ports: Port[]
  landmark?: 'mirrored-stop'
  floorDrop?: number
}

export type ModuleLink = { a: string; b: string }

export type ModuleGraph = {
  seed: number
  modules: ModuleNode[]
  links: ModuleLink[]
  usedLandmarks: string[]
}

export const ARCHETYPE_WEIGHTS: Record<ArchetypeId, number> = {
  yellow: 26,
  corridor: 19,
  columns: 16,
  partition: 15,
  pocket: 10,
  perspective: 8,
  step: 6,
  landmark: 0,
}

type Slot = { id: number; slug: string; archetype: ArchetypeId; cells: [number, number][] }

/** 14 modules east of the noclip wing, on the 3.6 m cell grid of the core. */
const SLOTS: Slot[] = [
  { id: 0, slug: 'm00', archetype: 'yellow', cells: [[6, 1]] },
  { id: 1, slug: 'm01', archetype: 'yellow', cells: [[7, 1]] },
  { id: 2, slug: 'm02', archetype: 'columns', cells: [[8, 1], [9, 1], [8, 2], [9, 2]] },
  { id: 3, slug: 'm03', archetype: 'partition', cells: [[10, 1], [11, 1]] },
  { id: 4, slug: 'm04', archetype: 'perspective', cells: [[12, 1], [13, 1], [14, 1]] },
  { id: 5, slug: 'm05', archetype: 'yellow', cells: [[15, 1]] },
  { id: 6, slug: 'm06', archetype: 'landmark', cells: [[16, 0], [17, 0], [16, 1], [17, 1]] },
  { id: 7, slug: 'm07', archetype: 'corridor', cells: [[18, 1], [19, 1]] },
  { id: 8, slug: 'm08', archetype: 'yellow', cells: [[20, 1]] },
  { id: 9, slug: 'm09', archetype: 'pocket', cells: [[20, 0]] },
  { id: 10, slug: 'm10', archetype: 'partition', cells: [[10, 2], [11, 2]] },
  { id: 11, slug: 'm11', archetype: 'yellow', cells: [[12, 2]] },
  { id: 12, slug: 'm12', archetype: 'step', cells: [[13, 2], [14, 2]] },
  { id: 13, slug: 'm13', archetype: 'yellow', cells: [[15, 2]] },
]

/** Walk links between slots, each at a shared cell edge. */
const LINKS: Array<[string, string]> = [
  ['m00', 'm01'],
  ['m01', 'm02'],
  ['m02', 'm03'],
  ['m03', 'm04'],
  ['m04', 'm05'],
  ['m05', 'm06'],
  ['m06', 'm07'],
  ['m07', 'm08'],
  ['m08', 'm09'],
  // Side loop: partition hall -> yellow -> back into long perspective.
  ['m03', 'm10'],
  ['m10', 'm11'],
  ['m11', 'm04'],
  // Stepped side branch: long perspective -> step -> yellow -> main yellow.
  ['m04', 'm12'],
  ['m12', 'm13'],
  ['m13', 'm05'],
]

function opposite(edge: PortEdge): PortEdge {
  return edge === 'N' ? 'S' : edge === 'S' ? 'N' : edge === 'E' ? 'W' : 'E'
}

function side(cell: [number, number], edge: PortEdge): [number, number] {
  const [x, z] = cell
  if (edge === 'N') return [x, z + 1]
  if (edge === 'S') return [x, z - 1]
  if (edge === 'E') return [x + 1, z]
  return [x - 1, z]
}

function sharedPorts(a: Slot, b: Slot): Array<{ from: [number, number]; to: [number, number]; edge: PortEdge }> {
  const result = []
  for (const ca of a.cells) {
    for (const cb of b.cells) {
      for (const edge of ['N', 'S', 'E', 'W'] as PortEdge[]) {
        const [nx, nz] = side(ca, edge)
        if (nx === cb[0] && nz === cb[1]) result.push({ from: ca, to: cb, edge })
      }
    }
  }
  return result
}

function portWidth(archetype: ArchetypeId, edge: PortEdge, index: number) {
  if (archetype === 'corridor' || archetype === 'step' || archetype === 'pocket') return 1.6
  if (archetype === 'landmark') return 4.0
  if (archetype === 'yellow' || archetype === 'partition') return index % 2 === 0 ? 1.6 : 2.4
  return 3.6
}

function rng(seed: number) {
  let value = seed >>> 0
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 4294967296
  }
}

export function generateLevel0ModuleGraph(seed = 42): ModuleGraph {
  const random = rng(seed)
  const modules: ModuleNode[] = SLOTS.map(slot => ({
    id: slot.id,
    slug: slot.slug,
    archetype: slot.archetype,
    cells: slot.cells.map(([x, z]) => [x, z] as [number, number]),
    ports: [] as Port[],
    landmark: slot.archetype === 'landmark' ? 'mirrored-stop' as const : undefined,
    floorDrop: slot.archetype === 'step' ? -0.45 : undefined,
  }))
  const bySlug = new Map(modules.map(module => [module.slug, module]))
  const links: ModuleLink[] = []
  for (const [aSlug, bSlug] of LINKS) {
    const a = bySlug.get(aSlug)!
    const b = bySlug.get(bSlug)!
    const shared = sharedPorts(a, b)[0]
    if (!shared) throw new Error(`Modules ${aSlug} and ${bSlug} do not share a cell edge`)
    const offset = Math.round((random() - 0.5) * 6) / 10
    const make = (owner: ModuleNode, cell: [number, number], edge: PortEdge, kind: 'walk') => {
      const index = owner.ports.length
      owner.ports.push({
        id: `${owner.slug}-p${index}`,
        cell,
        edge,
        offset,
        clearWidth: portWidth(owner.archetype, edge, index),
        clearHeight: owner.archetype === 'landmark' ? 2.55 : 2.4,
        floorY: 0,
        kind,
      })
    }
    make(a, shared.from, shared.edge, 'walk')
    make(b, shared.to, opposite(shared.edge), 'walk')
    links.push({ a: a.slug, b: b.slug })
  }
  // Entry from the authored wing's east gateway.
  const first = bySlug.get('m00')!
  first.ports.push({
    id: 'm00-entry',
    cell: [6, 1],
    edge: 'W',
    offset: 0,
    clearWidth: 3.2,
    clearHeight: 2.4,
    floorY: 0,
    kind: 'walk',
  })
  // Open exit to the infinite ordinary fallback east of the seed-42 wing.
  const last = bySlug.get('m08')!
  last.ports.push({
    id: 'm08-exit',
    cell: [20, 1],
    edge: 'E',
    offset: 0,
    clearWidth: 3.6,
    clearHeight: 2.4,
    floorY: 0,
    kind: 'walk',
  })
  return {
    seed,
    modules,
    links,
    usedLandmarks: ['mirrored-stop'],
  }
}

export const level0Seed42 = generateLevel0ModuleGraph(42)
