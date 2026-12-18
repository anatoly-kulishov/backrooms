import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Solid } from './layout'
import { dressBeing } from './level0-being'
import { CELL, CEILING, WALL, WALL_H } from './level0-plan'

/** Deterministic 0..1 from integer seed. */
function rand(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/**
 * Small procedural wing east of cell (2,1) - same modules, varied openings.
 * Keeps the hand-authored 8 rooms intact; extends only past the noclip exit.
 */
export function buildWing(seed = 42) {
  // Cells relative to the main grid. (3,1) attaches to existing (2,1).
  const cells: [number, number][] = [
    [3, 1],
    [4, 1],
    [5, 1],
    [4, 0],
    [4, 2],
  ]
  const links = new Set<string>([
    '2,1-3,1',
    '3,1-4,1',
    '4,1-5,1',
    '4,1-4,0',
    '4,1-4,2',
  ])
  // Occasionally seal one side branch for maze feel.
  if (rand(seed) > 0.45) links.delete(rand(seed + 3) > 0.5 ? '4,1-4,0' : '4,1-4,2')

  const half = CELL / 2
  const open = 1.55 / 2
  const yWall = WALL_H / 2
  const set = new Set(cells.map(([x, z]) => `${x},${z}`))
  set.add('2,1')

  function linked(ax: number, az: number, bx: number, bz: number) {
    const key = ax < bx || (ax === bx && az < bz) ? `${ax},${az}-${bx},${bz}` : `${bx},${bz}-${ax},${az}`
    return links.has(key)
  }

  const solids: Solid[] = []
  for (const [ix, iz] of cells) {
    const cx = ix * CELL
    const cz = iz * CELL
    solids.push([cx, -0.08, cz, CELL, 0.16, CELL, 'floor'])
    solids.push([cx, CEILING - 0.02, cz, CELL + 0.2, 0.08, CELL + 0.2, 'ceiling'])

    const edges: { dx: number; dz: number; neighbor: [number, number]; outer: boolean }[] = [
      { dx: 0, dz: 1, neighbor: [ix, iz + 1], outer: !set.has(`${ix},${iz + 1}`) },
      { dx: 0, dz: -1, neighbor: [ix, iz - 1], outer: !set.has(`${ix},${iz - 1}`) },
      { dx: 1, dz: 0, neighbor: [ix + 1, iz], outer: !set.has(`${ix + 1},${iz}`) },
      { dx: -1, dz: 0, neighbor: [ix - 1, iz], outer: !set.has(`${ix - 1},${iz}`) },
    ]

    for (const edge of edges) {
      const [nx, nz] = edge.neighbor
      const openDoor = !edge.outer && linked(ix, iz, nx, nz)
      // Shared edges owned by east (+X) / north (+Z) cell only.
      if (!edge.outer && (edge.dx < 0 || edge.dz < 0)) continue
      if (edge.outer || !openDoor) {
        if (edge.dx !== 0) {
          solids.push([
            cx + edge.dx * (half - WALL / 2),
            yWall,
            cz,
            WALL,
            WALL_H,
            CELL,
            'wall',
          ])
        } else {
          solids.push([
            cx,
            yWall,
            cz + edge.dz * (half - WALL / 2),
            CELL,
            WALL_H,
            WALL,
            'wall',
          ])
        }
      } else if (edge.dx !== 0) {
        const gapX = cx + edge.dx * half
        solids.push([gapX - edge.dx * WALL / 2, yWall, cz - (half + open) / 2, WALL, WALL_H, half - open, 'wall'])
        solids.push([gapX - edge.dx * WALL / 2, yWall, cz + (half + open) / 2, WALL, WALL_H, half - open, 'wall'])
        solids.push([gapX - edge.dx * WALL / 2, CEILING - 0.28, cz, WALL, 0.56, 1.55, 'wall'])
      } else {
        const gapZ = cz + edge.dz * half
        solids.push([cx - (half + open) / 2, yWall, gapZ - edge.dz * WALL / 2, half - open, WALL_H, WALL, 'wall'])
        solids.push([cx + (half + open) / 2, yWall, gapZ - edge.dz * WALL / 2, half - open, WALL_H, WALL, 'wall'])
        solids.push([cx, CEILING - 0.28, gapZ - edge.dz * WALL / 2, 1.55, 0.56, WALL, 'wall'])
      }
    }
  }

  const entity = {
    x: 5 * CELL + (rand(seed + 9) - 0.5) * 1.2,
    z: CELL + (rand(seed + 11) - 0.5) * 1.4,
    homeX: 5 * CELL,
    homeZ: CELL,
  }

  return { cells, solids, entity, seed }
}

export type Wing = ReturnType<typeof buildWing>

export type EntityCue = 'blink' | 'step' | 'whisper' | 'chase'

export const CHASE_SPEED = 1.28
export const CATCH_RADIUS = 0.92
const WING_ENTER = 15
const WING_ESCAPE = 22
const STARE_HOLD = 1.35

/** Tall dark silhouette. Wanders, then chases if you linger in the wing. */
export function buildEntity(scene: T.Scene, wing: Wing) {
  const mat = new T.MeshStandardMaterial({
    color: '#191812',
    emissive: '#000000',
    roughness: 0.91,
    metalness: 0,
  })

  const body = new T.Group()
  const placeholder = new T.Group()
  body.add(placeholder)

  // Fallback until the posed Mannequiny mesh loads (CC BY - see ASSETS.md).
  const part = (geo: T.BufferGeometry, x: number, y: number, z = 0, sx = 1, sy = 1, sz = 1) => {
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.scale.set(sx, sy, sz)
    placeholder.add(mesh)
    return mesh
  }
  part(new T.CylinderGeometry(0.07, 0.09, 1.05, 6), -0.09, 0.52)
  part(new T.CylinderGeometry(0.07, 0.09, 1.05, 6), 0.09, 0.52)
  part(new T.CylinderGeometry(0.16, 0.12, 0.95, 7), 0, 1.42)
  part(new T.SphereGeometry(0.14, 8, 6), 0, 2.05, 0, 0.85, 1.15, 0.9)
  const leftArm = part(new T.CylinderGeometry(0.045, 0.055, 1.15, 5), -0.28, 1.2, 0.02)
  leftArm.rotation.z = 0.18
  const rightArm = part(new T.CylinderGeometry(0.045, 0.055, 1.15, 5), 0.28, 1.2, 0.02)
  rightArm.rotation.z = -0.18

  body.position.set(wing.entity.x, 0, wing.entity.z)
  scene.add(body)

  let useGlb = false
  void new GLTFLoader().loadAsync('/artwork/level0/mannequiny.glb').then(gltf => {
    const model = gltf.scene
    placeholder.clear()
    placeholder.add(model)
    dressBeing(model)
    body.userData.dressed = true
    useGlb = true
  }).catch(err => console.warn('Being mesh unavailable, keeping placeholder', err))

  // Flat stain-shadow on wallpaper (Escape the Backrooms promo beat).
  const wallShadow = new T.Mesh(
    new T.PlaneGeometry(0.55, 2.2),
    new T.MeshBasicMaterial({
      color: '#0a0906',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  wallShadow.position.set(4 * CELL + 0.09, 1.2, CELL)
  wallShadow.rotation.y = Math.PI / 2
  scene.add(wallShadow)

  const spots = [
    { x: 5 * CELL, z: CELL },
    { x: 4 * CELL, z: 0 },
    { x: 4 * CELL, z: 2 * CELL },
    { x: 5 * CELL + 1.2, z: CELL - 1.1 },
    { x: 4.4 * CELL, z: CELL + 0.8 },
    { x: 5.2 * CELL, z: CELL - 1.6 },
  ]

  let cool = 0
  let spot = 0
  let target = { ...spots[0] }
  let nextWander = 4 + Math.random() * 5
  let nextShadow = 6 + Math.random() * 8
  let shadowUntil = 0
  let hiddenUntil = 0
  let approachCool = 0
  let chase = false
  let stareHold = 0
  let caught = false

  function relocate(preferFarFrom?: T.Vector3) {
    let next = spot
    for (let i = 0; i < 6; i++) {
      next = (spot + 1 + Math.floor(Math.random() * (spots.length - 1))) % spots.length
      if (!preferFarFrom) break
      const d = Math.hypot(spots[next].x - preferFarFrom.x, spots[next].z - preferFarFrom.z)
      if (d > 3.5) break
    }
    spot = next
    target = { ...spots[spot] }
    body.position.x = target.x
    body.position.z = target.z
  }

  function reset() {
    chase = false
    caught = false
    cool = 0
    stareHold = 0
    approachCool = 0
    hiddenUntil = 0
    nextWander = 3
    nextShadow = 5
    body.visible = true
    body.position.set(wing.entity.homeX, 0, wing.entity.homeZ)
    target = { x: wing.entity.homeX, z: wing.entity.homeZ }
    ;(wallShadow.material as T.MeshBasicMaterial).opacity = 0
  }

  function beginChase(time: number) {
    if (chase) return
    chase = true
    body.visible = true
    hiddenUntil = time
    cool = 0
    stareHold = 0
  }

  function update(eye: T.Vector3, look: T.Vector3, dt: number, time: number) {
    let cue: EntityCue | undefined
    if (caught) {
      return { dist: 0, cue, chasing: true, caught: true }
    }

    cool = Math.max(0, cool - dt)
    approachCool = Math.max(0, approachCool - dt)
    nextWander -= dt
    nextShadow -= dt

    body.position.y = Math.sin(time * (chase ? 2.4 : 1.15)) * (chase ? 0.028 : 0.018)
    if (!useGlb) {
      leftArm.rotation.z = 0.18 + Math.sin(time * 0.7) * 0.04
      rightArm.rotation.z = -0.18 - Math.sin(time * 0.7 + 0.4) * 0.04
    }

    const flat = Math.hypot(body.position.x - eye.x, body.position.z - eye.z)
    const to = new T.Vector3(body.position.x - eye.x, 1.55 - eye.y, body.position.z - eye.z)
    const dist = to.length()
    to.multiplyScalar(1 / Math.max(0.001, dist))
    const facing = look.dot(to)
    const staring = facing > 0.82
    const peripheral = facing > 0.15 && facing < 0.55
    const wingDist = Math.hypot(eye.x - wing.entity.homeX, eye.z - wing.entity.homeZ)
    const inWing = wingDist < WING_ENTER || eye.x > 2.6 * CELL

    if (chase) {
      if (wingDist > WING_ESCAPE && eye.x < 2.2 * CELL) {
        chase = false
        cool = 3
        relocate(eye)
        cue = 'blink'
      } else {
        const hx = eye.x - body.position.x
        const hz = eye.z - body.position.z
        const len = Math.hypot(hx, hz)
        if (len > 0.001) {
          const step = Math.min(CHASE_SPEED * dt, len)
          body.position.x += (hx / len) * step
          body.position.z += (hz / len) * step
          if (Math.floor(time * 2.2) !== Math.floor((time - dt) * 2.2)) cue = 'step'
        }
        if (flat < CATCH_RADIUS && body.visible) {
          caught = true
          cue = 'chase'
          body.rotation.y = Math.atan2(eye.x - body.position.x, eye.z - body.position.z)
          return { dist: flat, cue, chasing: true, caught: true }
        }
      }
    } else {
      // Slow drift between spots when not locked by a stare blink.
      const dx = target.x - body.position.x
      const dz = target.z - body.position.z
      const toTarget = Math.hypot(dx, dz)
      if (toTarget > 0.08 && time >= hiddenUntil) {
        const speed = 0.55 * dt
        body.position.x += (dx / toTarget) * Math.min(speed, toTarget)
        body.position.z += (dz / toTarget) * Math.min(speed, toTarget)
        if (Math.floor(time * 1.4) !== Math.floor((time - dt) * 1.4)) cue = 'step'
      } else if (nextWander <= 0 && cool <= 0) {
        relocate()
        nextWander = 5 + Math.random() * 7
        cue = 'blink'
      }

      if (inWing && staring && dist < 11) stareHold += dt
      else stareHold = Math.max(0, stareHold - dt * 0.6)

      // Early wing: blink away. Longer stare or getting too close starts the chase.
      if (staring && dist < 9 && dist > 2.2 && cool <= 0 && stareHold < STARE_HOLD) {
        relocate(eye)
        cool = 2.8
        cue = 'blink'
      }

      if (inWing && ((stareHold >= STARE_HOLD && dist < 11) || (dist < 5.2 && time >= hiddenUntil))) {
        beginChase(time)
        cue = 'chase'
      }

      // If ignored nearby, creep a few steps closer, then vanish behind.
      if (!chase && !staring && dist < 7 && dist > 3.2 && approachCool <= 0 && time >= hiddenUntil) {
        const pull = 0.9 * dt
        body.position.x += (eye.x - body.position.x) * pull * 0.08
        body.position.z += (eye.z - body.position.z) * pull * 0.08
        if (dist < 4.2) {
          hiddenUntil = time + 1.6
          body.visible = false
          relocate(eye)
          approachCool = 7
          cue = 'whisper'
        }
      }

      if (time >= hiddenUntil && !body.visible) {
        body.visible = true
        cue = cue ?? 'blink'
      }

      // Brief wall silhouette when the player is in the wing and not locked on.
      if (nextShadow <= 0 && dist < 14) {
        const side = Math.random() > 0.5 ? 1 : -1
        wallShadow.position.set(
          4 * CELL + 0.09,
          1.15 + Math.random() * 0.2,
          CELL + side * (0.4 + Math.random() * 1.2),
        )
        ;(wallShadow.material as T.MeshBasicMaterial).opacity = 0.55
        shadowUntil = time + 1.1 + Math.random() * 0.8
        nextShadow = 8 + Math.random() * 10
        if (peripheral) cue = cue ?? 'whisper'
      }
    }

    if (time > shadowUntil) {
      const m = wallShadow.material as T.MeshBasicMaterial
      m.opacity = Math.max(0, m.opacity - dt * 1.2)
    }

    body.rotation.y = Math.atan2(eye.x - body.position.x, eye.z - body.position.z)
    return { dist: body.visible ? (chase ? flat : dist) : 99, cue, chasing: chase, caught: false }
  }

  return { body, update, reset }
}
