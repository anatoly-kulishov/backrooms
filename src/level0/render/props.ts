import { loadPropModel } from './prop-models'
import { applyRoomDarkness } from './room-dark'
import * as T from 'three'
import type { Solid } from '../../shared/types'
import { CELL, CEILING, GATE_WIDTH, WALL } from '../world/plan'
import { createLocationPlan, type LocationPlan } from '../world/locations'
import { activeWorld } from '../world/world'
import { tuneTexture } from '../../engine/render/materials'

/** Movie armchair local offset, clear of the north doorway and the Being's route around it. */
const ARMCHAIR_LOCAL = { x: -0.2, z: 0.05, yaw: 0.42 } as const
export const parlorChair = { x: CELL + ARMCHAIR_LOCAL.x, z: CELL + ARMCHAIR_LOCAL.z, yaw: ARMCHAIR_LOCAL.yaw }

export function parlorChairFor(plan: LocationPlan) {
  const site = plan.site('armchair')
  return { x: site.x + ARMCHAIR_LOCAL.x, z: site.z + ARMCHAIR_LOCAL.z, yaw: ARMCHAIR_LOCAL.yaw }
}

export function currentParlorChair() {
  return parlorChairFor(activeWorld().locations)
}
/** Ladderback chair left in the south half of cell (1,0). */
export const officeChair = { x: CELL * 0.72, z: -CELL * 0.28, yaw: 0.55 }
/** Clear wall between the south opening and the east wall of cell (1,0). */
const returnWidth = (CELL - GATE_WIDTH) / 2 - WALL
const rightReturnX = CELL + GATE_WIDTH / 2 + returnWidth / 2
export const sunkChair = {
  // The transformed GLB extends 48 cm left and 38 cm right of its origin.
  x: rightReturnX + 0.04,
  y: -0.12,
  z: -CELL / 2 + 0.42,
  pitch: 0.38,
  yaw: 0.2,
  roll: 0.04,
}

export function placeSunkChair(chair: T.Object3D) {
  chair.position.set(sunkChair.x, sunkChair.y, sunkChair.z)
  chair.rotation.set(sunkChair.pitch, sunkChair.yaw, sunkChair.roll)
}

export function buildSunkChairFallback(plastic: T.Material) {
  const chair = new T.Group()
  chair.name = 'sunk-fallback'
  placeSunkChair(chair)
  const seat = new T.Mesh(new T.BoxGeometry(0.65, 0.12, 0.68), plastic)
  seat.position.set(0, 0.28, -0.08)
  const back = new T.Mesh(new T.BoxGeometry(0.58, 0.94, 0.1), plastic)
  back.position.set(0, 0.75, 0.21)
  chair.add(seat, back)
  return chair
}

/** Crates that carry the interactive radio and CRT in the start room. */
// Keep both crates near the south wall so the Being-sized gap around the entry pile stays open.
export const radioCrate = { x: -1.9, z: -2.15, w: 0.72, h: 0.48, d: 0.52 }
export const crtCrate = { x: 1.85, z: -2.15, w: 0.8, h: 0.48, d: 0.58 }
const tapeCrateX = CELL * 2.35

const ARMCHAIR = { w: 1.464, d: 1.386, h: 1.49 }
const LADDERBACK = { w: 0.561, d: 0.493, h: 0.902 }

export type Level0Switch = {
  id: string
  x: number
  y: number
  z: number
  axis: 0 | 1
  cell: [number, number]
  faulty?: boolean
}

const STOP_SWITCH_LOCAL = {
  x: (CELL + GATE_WIDTH) / 4,
  z: CELL / 2 - WALL / 2 - 0.02,
} as const

const START_SWITCHES: readonly Level0Switch[] = [
  { id: 'switch-start-south', x: CELL * 0.42, y: 1.22, z: -CELL / 2 + WALL / 2 + 0.02, axis: 0, cell: [0, 0] },
  { id: 'switch-start-east', x: 1.75, y: 1.24, z: CELL / 2 - WALL / 2 - 0.02, axis: 0, cell: [0, 0] },
  { id: 'switch-north-west', x: -CELL / 2 + WALL / 2 + 0.02, y: 1.2, z: CELL * 1.4, axis: 1, cell: [0, 1] },
  { id: 'switch-start-west-faulty', x: -CELL / 2 + WALL / 2 + 0.02, y: 1.18, z: CELL * 0.32, axis: 1, cell: [0, 0], faulty: true },
]

function switchesFor(plan: LocationPlan): readonly Level0Switch[] {
  const stop = plan.site('stop')
  return [
    ...START_SWITCHES,
    {
      id: 'switch-stop',
      x: stop.x + STOP_SWITCH_LOCAL.x,
      y: 1.22,
      z: stop.z + STOP_SWITCH_LOCAL.z,
      axis: 0,
      cell: [stop.cell[0], stop.cell[1]],
    },
  ]
}

/** Wall toggles mounted beside core doorways. */
export const level0Switches = switchesFor(createLocationPlan(42))
export function currentLevel0Switches() {
  return switchesFor(activeWorld().locations)
}

/** Final room-side position of a wall plate after moving it off the wall face. */
export function wallPlatePoint(
  x: number,
  y: number,
  z: number,
  axis: 0 | 1,
): { x: number; y: number; z: number } {
  if (axis === 1) return { x: x + (x > 0 ? -0.08 : 0.08), y, z }
  return { x, y, z: z + (z > 0 ? -0.08 : 0.08) }
}

function yawAabb(width: number, depth: number, yaw: number) {
  const c = Math.abs(Math.cos(yaw))
  const s = Math.abs(Math.sin(yaw))
  return { w: width * c + depth * s, d: width * s + depth * c }
}

/**
 * Sparse liminal clutter - Kane cue: one wrong chair, floor debris, outlets.
 * Enough to remember a room; not a furnished office.
 */
export function level0PropSolids(): Solid[] {
  const solids: Solid[] = []
  // Solid furniture volumes so the capsule bumps instead of clipping through.
  const chair = currentParlorChair()
  const parlor = yawAabb(ARMCHAIR.w, ARMCHAIR.d, chair.yaw)
  solids.push([chair.x, ARMCHAIR.h / 2, chair.z, parlor.w, ARMCHAIR.h, parlor.d, 'prop'])
  // Cardboard box in the far east cell corner.
  solids.push([tapeCrateX, 0.22, CELL * 0.35, 0.55, 0.44, 0.42, 'prop'])
  // Low crate near the north loop room.
  solids.push([-CELL * 0.28, 0.18, CELL * 2.15, 0.7, 0.36, 0.5, 'prop'])
  // Ladderback chair in the start-adjacent room.
  const office = yawAabb(LADDERBACK.w, LADDERBACK.d, officeChair.yaw)
  solids.push([officeChair.x, LADDERBACK.h / 2, officeChair.z, office.w, LADDERBACK.h, office.d, 'prop'])
  // Only the exposed seat and lower back block movement, clear of the gateway.
  solids.push([rightReturnX, 0.38, sunkChair.z + 0.2, 0.76, 0.76, 0.9, 'prop'])
  for (const crate of [radioCrate, crtCrate]) {
    solids.push([crate.x, crate.h / 2, crate.z, crate.w, crate.h, crate.d, 'prop'])
  }
  return solids
}

export function buildLevel0Props(scene: T.Scene) {
  const chair = currentParlorChair()
  const switches = currentLevel0Switches()
  const plastic = new T.MeshStandardMaterial({ color: '#6a6558', roughness: 0.92, metalness: 0.05 })
  const cardboard = new T.MeshStandardMaterial({ color: '#8a7348', roughness: 0.95, metalness: 0 })
  const voidMat = new T.MeshStandardMaterial({ color: '#1a1814', roughness: 0.9, metalness: 0 })
  const wood = new T.MeshStandardMaterial({ color: '#c4a86a', roughness: 0.55, metalness: 0.08 })
  const velvet = new T.MeshStandardMaterial({ color: '#4a2a5a', roughness: 0.85, metalness: 0 })
  // Collision boxes for chairs are physics-only; crates keep matching visuals.
  for (const solid of level0PropSolids()) {
    const [x, y, z, w, h, d] = solid
    // Chairs and interactive crates are built as groups elsewhere - skip their solids here.
    if (
      Math.abs(x - chair.x) < 0.05 ||
      Math.abs(x - officeChair.x) < 0.05 ||
      x === rightReturnX ||
      x === tapeCrateX ||
      Math.abs(x - radioCrate.x) < 0.05 ||
      Math.abs(x - crtCrate.x) < 0.05
    ) continue
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), h > 0.4 ? plastic : cardboard)
    mesh.position.set(x, y, z)
    scene.add(mesh)
  }

  buildParlorChair(scene, chair.x, chair.z, chair.yaw, wood, velvet)
  buildOfficeChair(scene, officeChair.x, officeChair.z, plastic, voidMat)
  void wallPlates(scene, 'outlet', [
    { x: radioCrate.x - 0.48, y: 0.42, z: -CELL / 2 + WALL / 2 + 0.02, axis: 0 },
    { x: crtCrate.x + 0.48, y: 0.42, z: -CELL / 2 + WALL / 2 + 0.02, axis: 0 },
  ])
  void wallPlates(scene, 'switch', switches)
  scene.add(buildSunkChairFallback(plastic))
}

/** Ornate high-back chair - wrong furniture in a yellow void (Kane beat). */
function buildParlorChair(
  scene: T.Scene,
  x: number,
  z: number,
  yaw: number,
  wood: T.MeshStandardMaterial,
  velvet: T.MeshStandardMaterial,
) {
  const g = new T.Group()
  g.name = 'parlor-fallback'
  g.position.set(x, 0, z)
  g.rotation.y = yaw
  const seat = new T.Mesh(new T.BoxGeometry(0.5, 0.1, 0.5), velvet)
  seat.position.y = 0.42
  const back = new T.Mesh(new T.BoxGeometry(0.5, 0.95, 0.08), velvet)
  back.position.set(0, 0.95, -0.21)
  const crest = new T.Mesh(new T.BoxGeometry(0.46, 0.12, 0.06), wood)
  crest.position.set(0, 1.42, -0.21)
  for (const [lx, lz] of [
    [-0.2, -0.2],
    [0.2, -0.2],
    [-0.2, 0.2],
    [0.2, 0.2],
  ] as const) {
    const leg = new T.Mesh(new T.CylinderGeometry(0.035, 0.04, 0.38, 6), wood)
    leg.position.set(lx, 0.19, lz)
    g.add(leg)
  }
  const armL = new T.Mesh(new T.BoxGeometry(0.06, 0.08, 0.4), wood)
  armL.position.set(-0.28, 0.62, 0)
  const armR = armL.clone()
  armR.position.x = 0.28
  g.add(seat, back, crest, armL, armR)
  scene.add(g)
}

function buildOfficeChair(
  scene: T.Scene,
  x: number,
  z: number,
  plastic: T.MeshStandardMaterial,
  voidMat: T.MeshStandardMaterial,
) {
  const g = new T.Group()
  g.name = 'office-fallback'
  g.position.set(x, 0, z)
  const seat = new T.Mesh(new T.BoxGeometry(0.48, 0.08, 0.48), plastic)
  seat.position.set(0, 0.28, 0)
  const back = new T.Mesh(new T.BoxGeometry(0.46, 0.62, 0.08), plastic)
  back.position.set(0, 0.62, -0.2)
  const stem = new T.Mesh(new T.CylinderGeometry(0.04, 0.05, 0.24, 6), voidMat)
  stem.position.set(0, 0.14, 0)
  g.add(seat, back, stem)
  scene.add(g)
}

type WallPlate = Pick<Level0Switch, 'x' | 'y' | 'z' | 'axis'>

/** Keep the controls recognizable even before the first network response. */
function plateFallback(kind: 'switch' | 'outlet') {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 96
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#bdb59c'
  ctx.fillRect(0, 0, 64, 96)
  ctx.fillStyle = '#3b362c'
  if (kind === 'switch') {
    ctx.fillRect(19, 26, 26, 44)
    ctx.fillStyle = '#e0dbc7'
    ctx.fillRect(22, 28, 20, 35)
  } else {
    for (const y of [26, 55]) {
      ctx.fillRect(22, y, 4, 10)
      ctx.fillRect(38, y, 4, 10)
      ctx.fillRect(29, y + 13, 6, 5)
    }
  }
  return tuneTexture(new T.CanvasTexture(canvas), { srgb: true })
}

/** One draw per type. Reuse the flat artwork if the GLB is unavailable. */
async function wallPlates(scene: T.Scene, kind: 'switch' | 'outlet', points: readonly WallPlate[]) {
  const [width, height] = kind === 'switch' ? [0.09, 0.15] : [0.12, 0.17]
  const fallback = new T.MeshStandardMaterial({ map: plateFallback(kind), roughness: 0.62 })
  const batch = new T.InstancedMesh(new T.PlaneGeometry(width, height), fallback, points.length)
  const placements = points.map(({ x, y, z, axis }, index) => {
    const point = wallPlatePoint(x, y, z, axis)
    const yaw = axis === 1 ? -Math.sign(x) * Math.PI / 2 : z > 0 ? Math.PI : 0
    const placement = new T.Matrix4().makeRotationY(yaw).setPosition(point.x, point.y, point.z)
    batch.setMatrixAt(index, placement)
    return placement
  })
  scene.add(batch)
  try {
    const model = await loadPropModel(`/artwork/level0/devices/${kind}.glb`)
    const part = model.getObjectByProperty('isMesh', true)
    if (!(part instanceof T.Mesh)) throw new Error('Empty wall plate')
    batch.geometry.dispose()
    fallback.map?.dispose()
    fallback.dispose()
    batch.geometry = part.geometry
    batch.material = applyRoomDarkness(part.material)
    // Meshopt stores the dequantization scale and translation on the mesh.
    placements.forEach((matrix, i) => batch.setMatrixAt(i, matrix.multiply(part.matrixWorld)))
    batch.instanceMatrix.needsUpdate = true
    batch.computeBoundingSphere()
  } catch (error) {
    console.warn(`Wall plate unavailable: ${kind}`, error)
    new T.TextureLoader().load(`/artwork/level0/decals/${kind}-detail.webp`, map => {
      fallback.map?.dispose()
      fallback.map = tuneTexture(map, { srgb: true })
      fallback.alphaTest = 0.35
      fallback.needsUpdate = true
    })
  }
}
