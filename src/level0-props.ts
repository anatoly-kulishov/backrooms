import * as T from 'three'
import type { Solid } from './layout'
import { CELL, CEILING, dampSpot, WALL } from './level0-plan'

/** Parlor chair tucked behind the (0,1)-(1,1) doorway, near the north wall. */
export const parlorChair = { x: 5.35, z: 7.05 }

/**
 * Sparse liminal clutter - Kane cue: one wrong chair, floor debris, outlets.
 * Enough to remember a room; not a furnished office.
 */
export function level0PropSolids(): Solid[] {
  const solids: Solid[] = []
  // Misplaced parlor chair (film beat) - seat + back for bump.
  solids.push([parlorChair.x, 0.42, parlorChair.z, 0.52, 0.1, 0.52, 'prop'])
  solids.push([parlorChair.x, 0.95, parlorChair.z - 0.21, 0.5, 0.95, 0.1, 'prop'])
  // Cardboard box in the far east cell corner.
  solids.push([CELL * 2.35, 0.22, CELL * 0.35, 0.55, 0.44, 0.42, 'prop'])
  // Low crate near the north loop room.
  solids.push([-CELL * 0.28, 0.18, CELL * 2.15, 0.7, 0.36, 0.5, 'prop'])
  // Plastic chair in start-adjacent room (office leftover).
  solids.push([CELL * 0.72, 0.28, -CELL * 0.28, 0.48, 0.08, 0.48, 'prop'])
  solids.push([CELL * 0.72, 0.62, -CELL * 0.48, 0.46, 0.62, 0.08, 'prop'])
  return solids
}

export function buildLevel0Props(scene: T.Scene) {
  const plastic = new T.MeshStandardMaterial({ color: '#6a6558', roughness: 0.92, metalness: 0.05 })
  const cardboard = new T.MeshStandardMaterial({ color: '#8a7348', roughness: 0.95, metalness: 0 })
  const outlet = new T.MeshStandardMaterial({ color: '#cfc8b8', roughness: 0.7, metalness: 0.15 })
  const voidMat = new T.MeshStandardMaterial({ color: '#1a1814', roughness: 0.9, metalness: 0 })
  const wood = new T.MeshStandardMaterial({ color: '#c4a86a', roughness: 0.55, metalness: 0.08 })
  const velvet = new T.MeshStandardMaterial({ color: '#4a2a5a', roughness: 0.85, metalness: 0 })
  const base = new T.MeshStandardMaterial({ color: '#9a8f6e', roughness: 0.9, metalness: 0 })
  const stainMat = new T.MeshStandardMaterial({
    color: '#4a3a22',
    transparent: true,
    opacity: 0.38,
    roughness: 1,
    metalness: 0,
    depthWrite: false,
  })

  // Collision boxes for chairs are physics-only; crates keep matching visuals.
  for (const solid of level0PropSolids()) {
    const [x, y, z, w, h, d] = solid
    // Chairs are built as groups below - skip their collider solids here.
    if (Math.abs(x - parlorChair.x) < 0.05 || Math.abs(x - CELL * 0.72) < 0.05) continue
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), h > 0.4 ? plastic : cardboard)
    mesh.position.set(x, y, z)
    scene.add(mesh)
  }

  buildParlorChair(scene, parlorChair.x, parlorChair.z, wood, velvet)
  buildOfficeChair(scene, CELL * 0.72, -CELL * 0.28, plastic, voidMat)
  buildDebris(scene, voidMat, cardboard)
  buildOutlets(scene, outlet, voidMat)
  buildBaseboards(scene, base)
  buildStains(scene, stainMat)
  buildLooseTile(scene)
  buildWallVent(scene, plastic, voidMat)
  buildSinkingProps(scene, plastic, cardboard, wood, voidMat)
}

/**
 * Glitched clutter: half through wallpaper / carpet - Escape the Backrooms beat.
 * Visual only; no colliders so the player does not snag on the clip.
 */
function buildSinkingProps(
  scene: T.Scene,
  plastic: T.MeshStandardMaterial,
  cardboard: T.MeshStandardMaterial,
  wood: T.MeshStandardMaterial,
  voidMat: T.MeshStandardMaterial,
) {
  // Office chair sunk into south wall of cell (1,0).
  {
    const g = new T.Group()
    g.position.set(CELL * 1.15, -0.08, -CELL / 2 + 0.05)
    g.rotation.y = 0.2
    g.rotation.x = 0.35
    const seat = new T.Mesh(new T.BoxGeometry(0.46, 0.08, 0.46), plastic)
    seat.position.y = 0.3
    const back = new T.Mesh(new T.BoxGeometry(0.44, 0.55, 0.08), plastic)
    back.position.set(0, 0.58, -0.18)
    g.add(seat, back)
    scene.add(g)
  }
  // Box half through floor near east corridor.
  {
    const box = new T.Mesh(new T.BoxGeometry(0.5, 0.4, 0.4), cardboard)
    box.position.set(CELL * 2.15, -0.12, CELL * 0.7)
    box.rotation.set(0.15, 0.6, 0.08)
    scene.add(box)
  }
  // Table leg / pipe piercing wallpaper in north room.
  {
    const pipe = new T.Mesh(new T.CylinderGeometry(0.04, 0.045, 1.4, 6), voidMat)
    pipe.position.set(-CELL / 2 + 0.02, 0.9, CELL * 1.7)
    pipe.rotation.z = Math.PI / 2
    pipe.rotation.y = 0.2
    scene.add(pipe)
  }
  // Drawer unit clipped into east wall of cell (0,1).
  {
    const cabinet = new T.Mesh(new T.BoxGeometry(0.7, 0.85, 0.45), wood)
    cabinet.position.set(CELL / 2 - 0.08, 0.25, CELL * 0.9)
    cabinet.rotation.y = -0.12
    scene.add(cabinet)
  }
  // Fluorescent tube fallen and half buried in carpet.
  {
    const tube = new T.Mesh(
      new T.CylinderGeometry(0.035, 0.035, 1.3, 8),
      new T.MeshStandardMaterial({
        color: '#e8f0d8',
        emissive: '#c8d8a0',
        emissiveIntensity: 0.15,
        roughness: 0.4,
        metalness: 0.1,
      }),
    )
    tube.rotation.z = Math.PI / 2
    tube.position.set(CELL * 0.3, 0.02, CELL * 1.35)
    tube.rotation.y = 0.4
    tube.rotation.x = 0.08
    scene.add(tube)
  }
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
  g.position.set(x, 0, z)
  g.rotation.y = 0.55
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
  const seat = new T.Mesh(new T.BoxGeometry(0.48, 0.08, 0.48), plastic)
  seat.position.set(x, 0.28, z)
  const back = new T.Mesh(new T.BoxGeometry(0.46, 0.62, 0.08), plastic)
  back.position.set(x, 0.62, z - 0.2)
  const stem = new T.Mesh(new T.CylinderGeometry(0.04, 0.05, 0.24, 6), voidMat)
  stem.position.set(x, 0.14, z)
  scene.add(seat, back, stem)
}

/** Small dark floor objects - shoes / bags / scraps, not loot. */
function buildDebris(scene: T.Scene, voidMat: T.MeshStandardMaterial, cardboard: T.MeshStandardMaterial) {
  const spots: Array<[number, number, number, number, number, T.MeshStandardMaterial]> = [
    [CELL * 1.35, CELL * 1.55, 0.22, 0.08, 0.14, voidMat],
    [CELL * 1.48, CELL * 1.62, 0.18, 0.07, 0.12, voidMat],
    [CELL * 0.4, CELL * 0.85, 0.28, 0.1, 0.2, cardboard],
    [-0.6, CELL * 1.1, 0.16, 0.06, 0.22, voidMat],
    [CELL * 2.05, CELL * 0.55, 0.2, 0.09, 0.15, voidMat],
    [CELL * 0.15, -0.4, 0.24, 0.05, 0.18, cardboard],
  ]
  for (const [x, z, w, h, d, mat] of spots) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
    mesh.position.set(x, h / 2 + 0.01, z)
    mesh.rotation.y = (x + z) * 0.7
    scene.add(mesh)
  }
}

function buildOutlets(scene: T.Scene, outlet: T.MeshStandardMaterial, voidMat: T.MeshStandardMaterial) {
  const plates: Array<[number, number, number, 0 | 1]> = [
    // [x, y, z, axis] axis 0 = face ±Z, 1 = face ±X
    [dampSpot.x - 0.85, 0.42, CELL / 2 - WALL / 2 - 0.02, 0],
    [CELL * 0.9, 0.4, -CELL / 2 + WALL / 2 + 0.02, 0],
    [CELL * 1.5 - WALL / 2 - 0.02, 0.4, CELL * 1.2, 1],
    [CELL * 2 + CELL / 2 - WALL / 2 - 0.02, 0.38, CELL * 0.2, 1],
    [-CELL / 2 + WALL / 2 + 0.02, 0.4, CELL * 2.1, 1],
  ]
  for (const [x, y, z, axis] of plates) {
    const plate = new T.Mesh(
      axis === 0 ? new T.BoxGeometry(0.18, 0.28, 0.03) : new T.BoxGeometry(0.03, 0.28, 0.18),
      outlet,
    )
    plate.position.set(x, y, z)
    const slots = new T.Mesh(
      axis === 0 ? new T.BoxGeometry(0.1, 0.14, 0.02) : new T.BoxGeometry(0.02, 0.14, 0.1),
      voidMat,
    )
    slots.position.set(
      axis === 0 ? x : x + (x > 0 ? -0.02 : 0.02),
      y,
      axis === 0 ? z + (z > 0 ? -0.02 : 0.02) : z,
    )
    scene.add(plate, slots)
  }
}

/** Thin skirting along a few walls - sells "room" without new floorplan. */
function buildBaseboards(scene: T.Scene, mat: T.MeshStandardMaterial) {
  const h = 0.1
  const t = 0.03
  const boards: Array<[number, number, number, number, number, number]> = [
    [0, h / 2, -CELL / 2 + WALL / 2 + t / 2 + 0.01, CELL - 0.2, h, t],
    [CELL, h / 2, -CELL / 2 + WALL / 2 + t / 2 + 0.01, CELL - 0.2, h, t],
    [CELL * 1.5, h / 2, CELL * 1.5, CELL - 0.4, h, t],
    [-CELL / 2 + WALL / 2 + t / 2 + 0.01, h / 2, CELL, t, h, CELL - 0.3],
    [CELL * 2.5 - WALL / 2 - t / 2 - 0.01, h / 2, 0, t, h, CELL - 0.3],
  ]
  for (const [x, y, z, w, hh, d] of boards) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, hh, d), mat)
    mesh.position.set(x, y, z)
    scene.add(mesh)
  }
}

function buildStains(scene: T.Scene, stainMat: T.MeshStandardMaterial) {
  for (const [x, z, r] of [
    [CELL * 1.15, CELL * 0.4, 0.4],
    [CELL * 0.2, CELL * 1.55, 0.48],
    [CELL * 2.1, -CELL * 0.2, 0.32],
    [CELL * 1.6, CELL * 1.5, 0.28],
    [-0.4, CELL * 0.9, 0.35],
  ] as const) {
    const blot = new T.Mesh(new T.CircleGeometry(r, 22), stainMat)
    blot.rotation.x = -Math.PI / 2
    blot.position.set(x, 0.012, z)
    scene.add(blot)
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
  const frame = new T.Mesh(new T.BoxGeometry(0.55, 0.35, 0.04), plastic)
  frame.position.set(CELL / 2 - 0.02, 2.35, CELL * 2 - WALL / 2 - 0.03)
  const grate = new T.Mesh(new T.BoxGeometry(0.44, 0.24, 0.02), voidMat)
  grate.position.copy(frame.position)
  grate.position.z -= 0.02
  scene.add(frame, grate)
}
