import { level0Asset } from '../app/assets'
import * as T from 'three'
import type { Solid } from '../shared/types'
import { CELL, CEILING, GATE_WIDTH, WALL, level0Vent } from './plan'
import { tuneTexture } from './quality'

/** Movie armchair in cell (1,1), clear of the north doorway. */
export const parlorChair = { x: 5.05, z: 6.05, yaw: 0.42 }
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
export const radioCrate = { x: -1.9, z: -1.55, w: 0.72, h: 0.48, d: 0.52 }
export const crtCrate = { x: 1.85, z: -1.55, w: 0.8, h: 0.48, d: 0.58 }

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

/** Wall toggles mounted beside core doorways. */
export const level0Switches: readonly Level0Switch[] = [
  { id: 'switch-start-south', x: CELL * 0.42, y: 1.22, z: -CELL / 2 + WALL / 2 + 0.02, axis: 0, cell: [0, 0] },
  { id: 'switch-start-east', x: CELL / 2 - WALL / 2 - 0.02, y: 1.24, z: CELL * 0.55, axis: 1, cell: [0, 0] },
  { id: 'switch-north-west', x: -CELL / 2 + WALL / 2 + 0.02, y: 1.2, z: CELL * 1.55, axis: 1, cell: [0, 1] },
  { id: 'switch-start-west-faulty', x: -CELL / 2 + WALL / 2 + 0.02, y: 1.18, z: CELL * 0.32, axis: 1, cell: [0, 0], faulty: true },
  { id: 'switch-stop', x: (CELL + GATE_WIDTH) / 4, y: 1.22, z: CELL * 2.5 - WALL / 2 - 0.02, axis: 0, cell: [0, 1] },
]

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
  const parlor = yawAabb(ARMCHAIR.w, ARMCHAIR.d, parlorChair.yaw)
  solids.push([parlorChair.x, ARMCHAIR.h / 2, parlorChair.z, parlor.w, ARMCHAIR.h, parlor.d, 'prop'])
  // Cardboard box in the far east cell corner.
  solids.push([CELL * 2.35, 0.22, CELL * 0.35, 0.55, 0.44, 0.42, 'prop'])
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
  const plateLoads: Promise<void>[] = []
  const trackLoad = () => {
    let settle!: () => void
    plateLoads.push(new Promise<void>(resolve => { settle = resolve }))
    return settle
  }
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
      Math.abs(x - parlorChair.x) < 0.05 ||
      Math.abs(x - officeChair.x) < 0.05 ||
      x === rightReturnX ||
      Math.abs(x - radioCrate.x) < 0.05 ||
      Math.abs(x - crtCrate.x) < 0.05
    ) continue
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), h > 0.4 ? plastic : cardboard)
    mesh.position.set(x, y, z)
    scene.add(mesh)
  }

  buildParlorChair(scene, parlorChair.x, parlorChair.z, wood, velvet)
  buildOfficeChair(scene, officeChair.x, officeChair.z, plastic, voidMat)
  buildOutlets(scene, trackLoad())
  buildSwitches(scene, trackLoad())
  buildVentTrim(scene)
  scene.add(buildSunkChairFallback(plastic))
  buildLooseTile(scene)
  buildWallVent(scene, plastic, voidMat)
  return Promise.all(plateLoads).then(() => undefined)
}

/** Ornate high-back chair - wrong furniture in a yellow void (Kane beat). */
function buildParlorChair(
  scene: T.Scene,
  x: number,
  z: number,
  wood: T.MeshStandardMaterial,
  velvet: T.MeshStandardMaterial,
) {
  const g = new T.Group()
  g.name = 'parlor-fallback'
  g.position.set(x, 0, z)
  g.rotation.y = parlorChair.yaw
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

const wallMaps = new T.TextureLoader()

function wallPlate(url: string, onSettled?: () => void) {
  const map = wallMaps.load(level0Asset(url), () => onSettled?.(), undefined, () => onSettled?.())
  tuneTexture(map, { srgb: true, anisotropy: 8 })
  return new T.MeshStandardMaterial({
    map,
    transparent: true,
    alphaTest: 0.35,
    roughness: 0.62,
    metalness: 0.04,
    dithering: true,
    side: T.DoubleSide,
  })
}

function placeWallPlate(
  scene: T.Scene,
  mat: T.MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
  axis: 0 | 1,
  width: number,
  height: number,
) {
  const plate = new T.Mesh(new T.PlaneGeometry(width, height), mat)
  const point = wallPlatePoint(x, y, z, axis)
  plate.position.set(point.x, point.y, point.z)
  // Old box plates sat inside the wall thickness; planes have to sit on the room face.
  if (axis === 1) plate.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2
  else if (z > 0) plate.rotation.y = Math.PI
  scene.add(plate)
}

function buildOutlets(scene: T.Scene, onSettled?: () => void) {
  const mat = wallPlate('/artwork/level0/outlet-detail.webp', onSettled)
  // Only beside powered devices in the start room; bare walls stay bare.
  const plates: Array<[number, number, number, 0 | 1]> = [
    [radioCrate.x - 0.48, 0.42, -CELL / 2 + WALL / 2 + 0.02, 0],
    [crtCrate.x + 0.48, 0.42, -CELL / 2 + WALL / 2 + 0.02, 0],
  ]
  for (const [x, y, z, axis] of plates) placeWallPlate(scene, mat, x, y, z, axis, 0.12, 0.17)
}

function buildSwitches(scene: T.Scene, onSettled?: () => void) {
  const mat = wallPlate('/artwork/level0/switch-detail.webp', onSettled)
  // Toggle plates beside a few doorways, above outlet height.
  for (const item of level0Switches) {
    placeWallPlate(scene, mat, item.x, item.y, item.z, item.axis, 0.09, 0.15)
  }
}

/** Metal rims around the start-room vent mouth and its room (1,1) exit. */
function buildVentTrim(scene: T.Scene) {
  const v = level0Vent
  const steel = new T.MeshStandardMaterial({ color: '#a6aa9f', roughness: 0.45, metalness: 0.15 })
  const add = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), steel)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  const t = 0.055
  const height = v.ceilingY - v.floorY
  const midY = (v.floorY + v.ceilingY) / 2
  const entryZ = v.entryZ - 0.015
  add(v.entryWidth + 2 * t, t, 0.03, v.entryX, v.ceilingY + t / 2, entryZ)
  add(v.entryWidth + 2 * t, t, 0.03, v.entryX, v.floorY - t / 2, entryZ)
  add(t, height + 2 * t, 0.03, v.entryX - v.entryWidth / 2 - t / 2, midY, entryZ)
  add(t, height + 2 * t, 0.03, v.entryX + v.entryWidth / 2 + t / 2, midY, entryZ)

  const exitX = v.exitX + 0.015
  const midZ = (v.zTurn + v.zBack) / 2
  const width = v.zBack - v.zTurn
  add(0.03, t, width + 2 * t, exitX, v.ceilingY + t / 2, midZ)
  add(0.03, t, width + 2 * t, exitX, v.floorY - t / 2, midZ)
  add(0.03, height + 2 * t, t, exitX, midY, v.zTurn - t / 2)
  add(0.03, height + 2 * t, t, exitX, midY, v.zBack + t / 2)

  // Panel seams on the exposed side and underside of the run in room (1,1).
  const floorBottom = v.floorY - 0.08
  for (const bandX of [3.15, 3.75, 4.35]) {
    add(0.045, height + 2 * t, 0.025, bandX, midY, v.zBack + v.wall + 0.012)
    add(0.045, 0.025, width + 2 * t, bandX, floorBottom - 0.012, midZ)
  }
}

function buildLooseTile(scene: T.Scene) {
  const tile = new T.Mesh(
    new T.BoxGeometry(0.62, 0.03, 0.62),
    new T.MeshStandardMaterial({ color: '#e4e0d4', roughness: 0.88, metalness: 0 }),
  )
  tile.position.set(CELL, CEILING - 0.18, CELL)
  tile.rotation.z = 0.08
  tile.rotation.x = 0.04
  scene.add(tile)
}

function buildWallVent(scene: T.Scene, plastic: T.MeshStandardMaterial, voidMat: T.MeshStandardMaterial) {
  const x = CELL / 2 - 0.02
  const y = 2.35
  const z = CELL * 2 - WALL / 2 - 0.03
  const frame = new T.Mesh(new T.BoxGeometry(0.58, 0.38, 0.035), plastic)
  frame.position.set(x, y, z)
  const recess = new T.Mesh(new T.BoxGeometry(0.46, 0.27, 0.02), voidMat)
  recess.position.set(x, y, z - 0.022)
  scene.add(frame, recess)
  for (let i = -3; i <= 3; i++) {
    const slat = new T.Mesh(new T.BoxGeometry(0.46, 0.028, 0.022), plastic)
    slat.position.set(x, y + i * 0.036, z - 0.034)
    slat.rotation.x = -0.32
    scene.add(slat)
  }
  for (const [sx, sy] of [[-0.26, 0.16], [0.26, 0.16], [-0.26, -0.16], [0.26, -0.16]] as const) {
    const bolt = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.02, 8), voidMat)
    bolt.rotation.x = Math.PI / 2
    bolt.position.set(x + sx, y + sy, z - 0.025)
    scene.add(bolt)
  }
}
