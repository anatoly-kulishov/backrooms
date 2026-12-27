import { level0Asset } from '../../app/assets/assets'
import * as T from 'three'
import { gltfLoader } from '../../engine/render/gltf'
import { BEING_FURNITURE_MARGIN, BEING_OBSTACLE_MARGIN, BEING_RADIUS, fitCreature } from '../game/being'
import { BASE_BEING_HABIT, beingHabit, type BeingEnvironment, type BeingHabit } from '../game/being-habits'
import { CELL, coreCell, level0Spawn, roomSolids, wingCells, wingEntrance } from './plan'
import { createCorePlan, hashInt } from './core'
import { createLocationPlan } from './locations'
import { createLevel0Nav, type NavCell, type NavPoint } from '../game/nav'
import type { Level0Metrics } from '../game/metrics'
import { activeWorld } from './world'
import { corridorLow, generatedCellKind } from './procedural'
import { SURVIVAL_BREATH_NEAR_SCALE } from '../game/survival'
import { prepareModel } from '../../engine/render/materials'

/** Start beyond sight range, sometimes on the opposite side of the main rooms. */
function beingHome(seed: number, cells: NavCell[], links: [number, number, number, number][]): NavCell {
  if (seed === 42) return [5, 1]
  const east = cells[Math.floor(hashInt(seed ^ 0x683da41b) * cells.length)]
  // Generated rooms depend on the active world. Standalone wing previews use the east wing.
  if (seed !== activeWorld().seed || hashInt(seed ^ 0x51637f9d) < 0.53) return east
  const nav = createLevel0Nav(cells, links, {
    radius: BEING_RADIUS, obstacleMargin: BEING_RADIUS, furnitureMargin: BEING_RADIUS,
    allowCell: (x, z) => !corridorLow(x, z),
  })
  const candidates: NavCell[] = [[-3, 1], [-3, 2], [-2, 3], [-1, 3], [1, 3], [1, 4], [3, -2], [4, -1]]
  const start = Math.floor(hashInt(seed ^ 0x2d531a43) * candidates.length)
  for (let i = 0; i < candidates.length; i++) {
    const cell = candidates[(start + i) % candidates.length]
    if (activeWorld().storyIndex(...cell) !== undefined || generatedCellKind(...cell) === 'corridor') continue
    const point = { x: cell[0] * CELL, z: cell[1] * CELL }
    if (nav.hasSight(level0Spawn, point) || !nav.pointFree(point.x, point.z, false)) continue
    if (nav.routeExists(cell, [0, 0], true, true, 96)) return cell
  }
  return east
}

export function buildWing(seed = activeWorld().seed) {
  const core = seed === activeWorld().seed ? activeWorld().core : createCorePlan(seed)
  const cells = wingCells.map(([x, z]) => [x, z] as [number, number])
  const linkPairs: [number, number, number, number][] = [
    wingEntrance,
    [3, 1, 4, 1],
    [4, 1, 5, 1],
    [4, 1, 4, 0],
    [4, 0, 5, 0],
    [5, 0, 5, 1],
    [4, 1, 4, 2],
    [4, 2, 5, 2],
    [5, 2, 5, 1],
  ]
  const links = linkPairs.filter(edge => core.opening(...edge).width > 0)
  const solids = roomSolids(cells, links, core)
  const [ix, iz] = beingHome(seed, cells, links)
  const homeX = ix * CELL, homeZ = iz * CELL
  return { cells, solids, entity: { x: homeX, z: homeZ, homeX, homeZ }, seed, links }
}

export type Wing = ReturnType<typeof buildWing>

export type EntityCue = 'attack' | 'blink' | 'step' | 'whisper' | 'mimic' | 'chase' | 'knock' | 'scrape'
export type EntityState = 'roam' | 'investigate' | 'listen' | 'search' | 'chase'

export const CHASE_SPEED = BASE_BEING_HABIT.chaseSpeed
export const CATCH_RADIUS = 0.95
const STARE_HOLD = 1.5
/** Pause after losing sight: the Being stands still and listens before searching. */
export const LISTEN_TIME = BASE_BEING_HABIT.listenTime
const WALK_NOISE = 6
const SPRINT_NOISE = 16
const JUMP_NOISE = 11
const REACH_RANGE = 3
const REACH_DELAY = 0.45
const REACH_WINDUP = 0.6
const STALL_TIME = 1.2
/** Far sight and hearing update at 10 Hz; close contact is checked every frame. */
const SENSE_INTERVAL = 0.1

export type EntityInput = {
  /** Stage machinery, steam, water and lights that tune the Being's habits. */
  environment?: BeingEnvironment
  player?: {
    x: number
    z: number
    vx?: number
    vz?: number
    speed?: number
    /** Legacy requested-sprint flag, kept for existing callers. */
    sprint?: boolean
    /** Actual sprint movement event from Motion.step(). */
    sprinting?: boolean
    jumped?: boolean
    crouched?: boolean
    protected?: boolean
    chaseRest?: boolean
    noiseScale?: number
    /** Almond water or other calm: scales the noise the Being can hear. */
    mask?: number
    /** Standing in a room with its lights switched off or blacked out: sight range drops. */
    dark?: boolean
    /** Crouched and still in Survival: breath and faint steps no longer give the player away. */
    holdingBreath?: boolean
    /** On the vent landing or ladder: the Being can hear/see the sound but cannot reach it. */
    unreachable?: boolean
    sealed?: boolean
  }
}

function turnToward(current: number, target: number, rate: number, dt: number) {
  let diff = target - current
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2
  return current + diff * (1 - Math.exp(-rate * dt))
}

/** Tall dark silhouette. Patrols every room, tracks noise, hunts and searches. */
export function buildEntity(scene: T.Scene, wing: Wing, metrics?: Level0Metrics) {
  // Patrol stays in authored rooms and the wing. Noise, investigation and
  // chase unlock generated cells so the Being can actually reach the player.
  let anchorCell: NavCell = [Math.round(wing.entity.x / CELL), Math.round(wing.entity.z / CELL)]
  const quietPatrolAfter = 15 + hashInt(wing.seed ^ 0x1534e1b5) * 14
  let patrolDraw = 0
  let randomized = false
  const patrolRoll = () => randomized ? Math.random() : hashInt(wing.seed ^ Math.imul(++patrolDraw, 0x51e46c91))
  const highCell = (x: number, z: number) => !corridorLow(x, z)
  let state: EntityState = 'roam'
  function allowedCell(x: number, z: number) {
    // The Being is taller than the low maintenance ducts and must never fold
    // into them. Players can break line of sight and noise by crouching there.
    if (corridorLow(x, z)) return false
    if (coreCell(x, z)) return true
    if (state !== 'roam') return true
    return !coreCell(anchorCell[0], anchorCell[1])
  }
  const nav = createLevel0Nav(wing.cells, wing.links, {
    allowCell: allowedCell,
    // Sight follows walls and low passages, never the roam patrol bounds.
    sightCell: highCell,
    radius: BEING_RADIUS,
    furnitureMargin: BEING_FURNITURE_MARGIN,
    obstacleMargin: BEING_OBSTACLE_MARGIN,
  })
  const authoredCells = new Set(nav.cells.map(([x, z]) => `${x},${z}`))
  const authoredList = nav.cells.map(([x, z]) => [x, z] as NavCell)
  // Lift only the grazing edges in shadow. The mesh still writes depth and receives fog.
  const alertRim = { value: 0 }
  function shadeBeing(material: T.Material) {
    if (!(material instanceof T.MeshStandardMaterial)) return
    material.onBeforeCompile = shader => {
      shader.uniforms.uBeingAlert = alertRim
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uBeingAlert;')
        .replace('#include <opaque_fragment>', `
          float rim = 1.0 - smoothstep(0.0, 0.6, abs(dot(normal, geometryViewDir)));
          rim *= 1.0 - smoothstep(6.0, 18.0, length(vViewPosition));
          vec3 edge = mix(vec3(0.065, 0.055, 0.038), vec3(0.19, 0.085, 0.045), uBeingAlert);
          outgoingLight = max(outgoingLight, edge * rim);
          #include <opaque_fragment>`)
    }
    material.customProgramCacheKey = () => 'being-rim'
  }
  const mat = new T.MeshStandardMaterial({
    color: '#191812',
    emissive: '#000000',
    roughness: 0.91,
    metalness: 0,
  })
  shadeBeing(mat)

  const body = new T.Group()
  const placeholder = new T.Group()
  body.add(placeholder)

  // Fallback until the Bacteria lifeform mesh loads (CC BY - see docs/assets.md).
  const part = (geo: T.BufferGeometry, x: number, y: number, z = 0, sx = 1, sy = 1, sz = 1) => {
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.scale.set(sx, sy, sz)
    mesh.castShadow = true
    mesh.receiveShadow = true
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
  const dressedReady = typeof window === 'undefined'
    ? Promise.resolve()
    : gltfLoader().loadAsync(level0Asset('/artwork/level0/models/bacteria_lifeform.glb')).then(gltf => {
      const model = prepareModel(gltf.scene)
      placeholder.clear()
      placeholder.add(model)
      fitCreature(model)
      model.traverse(obj => {
        if (!(obj instanceof T.Mesh)) return
        for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) shadeBeing(material)
      })
      body.userData.dressed = true
      useGlb = true
    }).catch(err => console.warn('Being mesh unavailable, keeping placeholder', err))

  const hubSite = wing.seed === activeWorld().seed
    ? activeWorld().locations.site('hub')
    : createLocationPlan(wing.seed).site('hub')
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
  wallShadow.position.set(hubSite.x + 0.09, 1.2, hubSite.z)
  wallShadow.rotation.y = Math.PI / 2
  scene.add(wallShadow)

  let caught = false
  let dormant = false
  let yaw = -Math.PI / 2
  let target: NavPoint = { x: wing.entity.homeX, z: wing.entity.homeZ }
  let wait = 0
  let stateUntil = 0
  let lastKnown: NavPoint | undefined
  let lostSight = 0
  let windup = 0
  let lungeTime = 0
  let lungeCool = 0
  let lungeCount = 0
  let spotTime = 0
  let stareHold = 0
  let frozeNoted = false
  let searchPoints: NavPoint[] = []
  let searchIndex = 0
  let listenUntil = 0
  let listenAt: NavPoint | undefined
  let patrolOrder = shuffledCells()
  let patrolIndex = 0
  let stride = 0
  let gaitPhase = 0
  let gaitWeight = 0
  let stepSide = 1
  let whisperCool = 0
  let nextMimicAt = 12 + Math.random() * 10
  let nextNoiseAt = 0
  let nextShadow = 5 + Math.random() * 8
  let shadowUntil = 0
  let blockedTime = 0
  let reachTime = 0
  let strikeRange = CATCH_RADIUS
  let stuckAnchor: NavPoint = { x: wing.entity.homeX, z: wing.entity.homeZ }
  let stallAnchor: NavPoint = { x: wing.entity.homeX, z: wing.entity.homeZ }
  let stallTime = 0
  let quietTime = 0
  let twitch = 0
  let avoidSign: 1 | -1 | 0 = 0
  let nextPaceChange = 4 + patrolRoll() * 5
  let hurryUntil = 0
  let searchSince = 0
  let chaseStalls = 0
  let routeCache: {
    x: number
    z: number
    cell: string
    sealed: boolean
    state: EntityState
    path: NavPoint[] | null
  } | undefined
  let repathClock = 0
  let losCache: { at: number; value: boolean; cell: string; sealed: boolean; x: number; z: number } | undefined
  let noiseCache: {
    at: number
    length: number | undefined
    cell: string
    sealed: boolean
    x: number
    z: number
  } | undefined

  function nearbyCellsAt(x: number, z: number, radius: number, authoredOnly = false): NavCell[] {
    const cx = Math.round(x / CELL)
    const cz = Math.round(z / CELL)
    const list: NavCell[] = []
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const cell: NavCell = [cx + dx, cz + dz]
        const key = `${cell[0]},${cell[1]}`
        if (authoredOnly ? authoredCells.has(key) : allowedCell(cell[0], cell[1])) list.push(cell)
      }
    }
    return list
  }

  function shuffledCells() {
    let list = nearbyCellsAt(body.position.x, body.position.z, 3, true)
    if (!list.length) {
      list = nearbyCellsAt(body.position.x, body.position.z, 3)
        .filter(([x, z]) => allowedCell(x, z))
    }
    if (!list.length) {
      let nearest = nav.cells[0]
      let best = Infinity
      for (const cell of nav.cells) {
        const dist = Math.hypot(cell[0] * CELL - body.position.x, cell[1] * CELL - body.position.z)
        if (dist < best) {
          best = dist
          nearest = cell
        }
      }
      list = [nearest]
    }
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(patrolRoll() * (i + 1))
      ;[list[i], list[j]] = [list[j], list[i]]
    }
    return list
  }

  function cellPoint(cell: NavCell, spread = 1.25): NavPoint {
    return nav.clampPoint({
      x: cell[0] * CELL + (Math.random() - 0.5) * spread * 2,
      z: cell[1] * CELL + (Math.random() - 0.5) * spread * 2,
    })
  }

  /** Approximate noise source inside the player's cell, not a wallhack exact fix. */
  function noisyPoint(x: number, z: number, error: number): NavPoint {
    const cell = nav.cellAt(x, z)
    if (!cell) return { x, z }
    const cx = cell[0] * CELL
    const cz = cell[1] * CELL
    const limit = CELL / 2 - 0.55
    const nx = Math.min(cx + limit, Math.max(cx - limit, x + (Math.random() - 0.5) * 2 * error))
    const nz = Math.min(cz + limit, Math.max(cz - limit, z + (Math.random() - 0.5) * 2 * error))
    return nav.clampPoint({ x: nx, z: nz })
  }

  function resetStall() {
    stallAnchor = { x: body.position.x, z: body.position.z }
    stallTime = 0
  }

  function stalled(dt: number) {
    const moved = Math.hypot(body.position.x - stallAnchor.x, body.position.z - stallAnchor.z)
    if (moved > 0.3) {
      resetStall()
      return false
    }
    stallTime += dt
    return stallTime >= STALL_TIME
  }

  /** When the player stays quiet far away, drift patrol toward their nearest authored room. */
  function nearestAuthoredPoint(steer: NavPoint) {
    const ranked = authoredList
      .map(cell => ({
        cell,
        dist: Math.hypot(cell[0] * CELL - steer.x, cell[1] * CELL - steer.z),
      }))
      .sort((a, b) => a.dist - b.dist)
    const pick = ranked[Math.floor(Math.random() * Math.min(3, ranked.length))] ?? ranked[0]
    return cellPoint(pick.cell)
  }

  function nextPatrolPoint(steer?: NavPoint) {
    if (steer && quietTime >= quietPatrolAfter) {
      quietTime = 0
      if (!coreCell(anchorCell[0], anchorCell[1])) {
        const around = nearbyCellsAt(steer.x, steer.z, 4).filter(([x, z]) => allowedCell(x, z))
        if (around.length) {
          const pick = around[Math.floor(Math.random() * around.length)]
          return cellPoint(pick)
        }
      }
      return nearestAuthoredPoint(steer)
    }
    if (patrolIndex >= patrolOrder.length) {
      patrolOrder = shuffledCells()
      patrolIndex = 0
    }
    return cellPoint(patrolOrder[patrolIndex++])
  }

  function startSearch(from: NavPoint, time: number, habit: BeingHabit = BASE_BEING_HABIT) {
    state = 'search'
    searchSince = time
    investigation = undefined
    lured = false
    stareHold = 0
    spotTime = 0
    frozeNoted = false
    resetStall()
    lastKnown = { x: from.x, z: from.z }
    const origin = nav.cellAt(from.x, from.z)
    const scored = nearbyCellsAt(from.x, from.z, 4)
      .filter(([x, z]) => x !== origin[0] || z !== origin[1])
      .map(cell => ({
        cell,
        score: Math.abs(cell[0] - origin[0]) + Math.abs(cell[1] - origin[1]) + Math.random() * 2.4,
      }))
      .sort((a, b) => a.score - b.score)
    searchPoints = [
      { x: from.x, z: from.z },
      ...scored.slice(0, habit.searchCells).map(({ cell }) => cellPoint(cell, 1.8)),
    ]
    searchIndex = 0
    wait = 0
    stateUntil = time + habit.searchTime
  }

  function reset() {
    reachCache = undefined
    investigation = undefined
    lured = false
    listenAt = undefined
    listenUntil = 0
    state = 'roam'
    caught = false
    yaw = -Math.PI / 2
    body.rotation.y = yaw
    body.visible = !dormant
    wallShadow.visible = !dormant
    body.position.set(wing.entity.homeX, 0, wing.entity.homeZ)
    anchorCell = [Math.round(wing.entity.homeX / CELL), Math.round(wing.entity.homeZ / CELL)]
    patrolDraw = 0
    patrolOrder = shuffledCells()
    nextPaceChange = 4 + patrolRoll() * 5
    hurryUntil = 0
    patrolIndex = 0
    target = nextPatrolPoint()
    wait = 0
    stateUntil = 0
    lastKnown = undefined
    lostSight = 0
    windup = 0
    lungeTime = 0
    lungeCool = 0
    lungeCount = 0
    spotTime = 0
    stareHold = 0
    frozeNoted = false
    searchPoints = []
    searchIndex = 0
    stride = 0
    gaitPhase = 0
    gaitWeight = 0
    stepSide = 1
    whisperCool = 0
    nextMimicAt = 12 + Math.random() * 10
    nextNoiseAt = 0
    nextShadow = 5 + Math.random() * 8
    shadowUntil = 0
    blockedTime = 0
    reachTime = 0
    stuckAnchor = { x: wing.entity.homeX, z: wing.entity.homeZ }
    resetStall()
    quietTime = 0
    twitch = 0
    searchSince = 0
    chaseStalls = 0
    routeCache = undefined
    repathClock = 0
    losCache = undefined
    noiseCache = undefined
    placeholder.rotation.set(0, 0, 0)
    alertRim.value = 0
    placeholder.position.y = 0
    placeholder.scale.set(1, 1, 1)
    ;(wallShadow.material as T.MeshBasicMaterial).opacity = 0
  }

  /**
   * Can the Being strike the player from where it stands? Sight lines block
   * walls, closed doors, low crawl passages and large obstacles, while low
   * furniture may still be clawed over.
   */
  function canAttack(px: number, pz: number, sealed: boolean) {
    return nav.hasSight({ x: body.position.x, z: body.position.z }, { x: px, z: pz }, sealed)
  }

  function enterChase(px: number, pz: number) {
    state = 'chase'
    lured = false
    lastKnown = { x: px, z: pz }
    lostSight = 0
    windup = 0.45
    lungeTime = 0
    wait = 0
    blockedTime = 0
    chaseStalls = 0
    stuckAnchor = { x: body.position.x, z: body.position.z }
    routeCache = undefined
    repathClock = 0
    resetStall()
  }

  function walkToward(goal: NavPoint, speed: number, sealed: boolean, dt: number) {
    let moved = 0
    let lastDx = 0
    let lastDz = 0
    // A body that starts inside furniture steps out to the nearest free spot first.
    const free = nav.depenetrate(body.position, sealed)
    const push = Math.hypot(free.x - body.position.x, free.z - body.position.z)
    if (push > 0.001) {
      lastDx = (free.x - body.position.x) / push
      lastDz = (free.z - body.position.z) / push
      body.position.x = free.x
      body.position.z = free.z
      moved += push
    }
    // A last-known point can sit just beyond a low passage the Being cannot
    // enter. Aim at the nearest reachable point instead of grinding the edge.
    const reachableGoal = nav.pointFree(goal.x, goal.z, sealed) ? goal : nav.depenetrate(goal, sealed)
    const cellKey = nav.cellAt(body.position.x, body.position.z).join(',')
    repathClock -= dt
    const stale = !routeCache || routeCache.sealed !== sealed || routeCache.state !== state ||
      routeCache.cell !== cellKey ||
      Math.hypot(routeCache.x - reachableGoal.x, routeCache.z - reachableGoal.z) > 0.75
    if (stale || repathClock <= 0) {
      const navStart = metrics ? performance.now() : 0
      const path = nav.waypoints(body.position, reachableGoal, sealed)
      if (metrics) metrics.recordNav(performance.now() - navStart)
      routeCache = { x: reachableGoal.x, z: reachableGoal.z, cell: cellKey, sealed, state, path }
      repathClock = 0.35
    }
    const route = routeCache?.path
    if (!route) return { moved, dx: lastDx, dz: lastDz, routed: false }
    let waypoint = route[route.length - 1] ?? reachableGoal
    for (const point of route) {
      if (Math.hypot(point.x - body.position.x, point.z - body.position.z) > 0.18) {
        waypoint = point
        break
      }
    }
    const dx = waypoint.x - body.position.x
    const dz = waypoint.z - body.position.z
    const len = Math.hypot(dx, dz)
    if (len < 1e-4) return { moved, dx: lastDx, dz: lastDz, routed: true }
    const step = Math.min(speed * dt, len)
    const dirX = dx / len
    const dirZ = dz / len
    const from = { x: body.position.x, z: body.position.z }
    const ahead = { x: from.x + dirX * step, z: from.z + dirZ * step }
    if (nav.canStep(from, ahead, sealed)) {
      avoidSign = 0
      body.position.x = ahead.x
      body.position.z = ahead.z
      return { moved: moved + step, dx: dirX, dz: dirZ, routed: true }
    }
    // Straight step hit a sofa, pillar or partition: take the free heading closest to the waypoint.
    // Keep the previous side of avoidance to avoid frame-by-frame left/right twitching.
    const desired = Math.atan2(dirZ, dirX)
    const signs: Array<1 | -1> = avoidSign === 0 ? [1, -1] : [avoidSign, avoidSign === 1 ? -1 : 1]
    const pick = (distance: number) => {
      let best: { x: number; z: number; dx: number; dz: number; score: number; sign: 1 | -1 } | undefined
      for (let k = 1; k <= 16; k++) {
        for (const sign of signs) {
          const ang = desired + sign * k * (Math.PI / 16)
          const rx = Math.cos(ang)
          const rz = Math.sin(ang)
          const next = { x: from.x + rx * distance, z: from.z + rz * distance }
          if (!nav.canStep(from, next, sealed)) continue
          const score = Math.hypot(waypoint.x - next.x, waypoint.z - next.z) + k * 0.01
          if (!best || score < best.score) best = { x: next.x, z: next.z, dx: rx, dz: rz, score, sign }
        }
      }
      return best
    }
    // Avoidance stays within this frame's speed * dt budget so movement
    // speed does not scale with the frame rate.
    const best = pick(step) ?? pick(step * 0.5) ?? pick(step * 0.25)
    if (!best) return { moved, dx: lastDx, dz: lastDz, routed: true }
    avoidSign = best.sign
    const localStep = Math.hypot(best.x - from.x, best.z - from.z)
    body.position.x = best.x
    body.position.z = best.z
    return { moved: moved + localStep, dx: best.dx, dz: best.dz, routed: true }
  }

  function update(eye: T.Vector3, look: T.Vector3, dt: number, time: number, input?: EntityInput) {
    let cue: EntityCue | undefined
    if (caught) {
      return { dist: 0, cue, chasing: true, caught: true, state }
    }
    if (dormant) {
      return { dist: Number.POSITIVE_INFINITY, cue, chasing: false, caught: false, state }
    }

    randomized = input?.environment?.pressure !== undefined
    let movedNow = 0
    const advanceStride = (distance: number, limit: number) => {
      if (distance > 0) movedNow += distance
      gaitPhase += (distance / limit) * Math.PI
      stride += distance
      if (stride < limit) return false
      stride %= limit
      stepSide = -stepSide
      return true
    }
    const habit = beingHabit(input?.environment)
    anchorCell = nav.cellAt(body.position.x, body.position.z)
    const player = input?.player
    const px = player?.x ?? eye.x
    const pz = player?.z ?? eye.z
    const unreachable = player?.unreachable === true
    const sealed = player?.sealed ?? false
    const vx = player?.vx ?? 0
    const vz = player?.vz ?? 0
    const speed = player?.speed ?? 0
    const flat = Math.hypot(body.position.x - px, body.position.z - pz)
    const toPlayerX = (px - body.position.x) / Math.max(0.001, flat)
    const toPlayerZ = (pz - body.position.z) / Math.max(0.001, flat)
    const facingX = Math.sin(yaw)
    const facingZ = Math.cos(yaw)
    const facingPlayer = toPlayerX * facingX + toPlayerZ * facingZ
    const playerCell = `${Math.round(px / CELL)},${Math.round(pz / CELL)}`
    // Every consumer of sight is within 26 m; far sight updates at SENSE_INTERVAL,
    // close contact every frame so a runner cannot slip past inside one tick.
    let los = false
    if (!unreachable && flat < 28) {
      const close = flat <= habit.nearSense
      if (close || !losCache || losCache.cell !== playerCell || losCache.sealed !== sealed ||
        Math.hypot(losCache.x - px, losCache.z - pz) > 0.5 ||
        time < losCache.at || time - losCache.at >= SENSE_INTERVAL) {
        losCache = {
          at: time,
          value: nav.hasSight(body.position, { x: px, z: pz }, sealed),
          cell: playerCell,
          sealed,
          x: px,
          z: pz,
        }
      }
      los = losCache.value
    }
    const brokeRest = player?.chaseRest === true && !player.protected && los && flat < habit.nearSense
    const protectedNow = player?.protected === true || (player?.chaseRest === true && !brokeRest)
    const jumped = player?.jumped === true
    const holdingBreath = player?.holdingBreath === true
    // A held breath hides the player from the Being's near sense until it almost touches them.
    const nearSense = habit.nearSense * (holdingBreath ? SURVIVAL_BREATH_NEAR_SCALE : 1)
    // A dark room hides the player at range; close proximity still gives them away.
    const sightRange = habit.visionRange * (player?.dark ? 0.55 : 1)
    const sees = !protectedNow && los && flat <= sightRange &&
      (facingPlayer >= habit.visionDot || flat <= nearSense)

    const toBeing = new T.Vector3(body.position.x - eye.x, 1.55 - eye.y, body.position.z - eye.z)
    if (toBeing.lengthSq() > 1e-6) toBeing.normalize()
    const lookDot = look.dot(toBeing)
    const watched = !protectedNow && los && flat < 12 && lookDot > 0.88 && facingPlayer > -0.15
    const peripheral = !protectedNow && los && flat < 10 && lookDot > 0.15 && lookDot < 0.55

    // Hearing follows real movement speed, not the held sprint key: crouch
    // sprint is capped at 2.8 m/s and must stay within walking noise.
    const running = player?.sprinting === true || speed > 6
    const baseNoise = jumped
      ? JUMP_NOISE
      : running
        ? SPRINT_NOISE
        : speed > 0.45
          ? player?.crouched ? 2.5 : WALK_NOISE
          : 0
    const noiseRadius = protectedNow
      ? 0
      : baseNoise * (player?.noiseScale ?? 1) * (player?.mask ?? 1) * (holdingBreath ? 0.15 : 1) * habit.hearingScale
    const inNoiseRange = !unreachable && noiseRadius > 0 && flat <= noiseRadius
    if (inNoiseRange && (!noiseCache || noiseCache.cell !== playerCell || noiseCache.sealed !== sealed ||
      Math.hypot(noiseCache.x - px, noiseCache.z - pz) > 0.5 ||
      time < noiseCache.at || time - noiseCache.at >= SENSE_INTERVAL)) {
      const navStart = metrics ? performance.now() : 0
      const length = nav.routeLength(body.position, { x: px, z: pz }, sealed, false)
      if (metrics) metrics.recordNav(performance.now() - navStart)
      noiseCache = { at: time, length, cell: playerCell, sealed, x: px, z: pz }
    }
    const heard = inNoiseRange && noiseCache?.length !== undefined && noiseCache.length <= noiseRadius

    if (sees || heard || state !== 'roam') quietTime = 0
    else quietTime += dt

    // Out of sight, the Being may stop to listen or hurry along its existing
    // route. A sound never gives it the player's location or a free attack.
    if (!protectedNow && state === 'roam' && !heard && !sees) {
      nextPaceChange -= dt
      if (nextPaceChange <= 0 && !los && flat > 4 && flat < 20) {
        nextPaceChange = 13 + patrolRoll() * 15
        nextMimicAt = Math.max(nextMimicAt, time + 7)
        resetStall()
        if (patrolRoll() < 0.5) {
          cue = 'knock'
          wait = 2 + patrolRoll() * 2.5
        } else {
          cue = 'scrape'
          if (Math.hypot(target.x - body.position.x, target.z - body.position.z) < 0.5) {
            target = nextPatrolPoint()
          }
          wait = 0.45
          hurryUntil = time + 2.6 + patrolRoll() * 2.2
        }
      }
    } else hurryUntil = 0

    whisperCool = Math.max(0, whisperCool - dt)
    if (state === 'roam' && cue === undefined && time >= nextMimicAt && flat > 7 && flat < 26 && !protectedNow) {
      // From the dark it copies a human voice to pull the player closer.
      cue = 'mimic'
      nextMimicAt = time + 16 + Math.random() * 14
    }
    nextShadow -= dt
    if (peripheral && whisperCool <= 0) {
      cue = 'whisper'
      whisperCool = 3.5
      twitch = 0.3
    }

    if (state !== 'chase') {
      if (watched) {
        stareHold += dt
        if (stareHold > 0.18 && !frozeNoted) {
          cue = cue ?? 'blink'
          frozeNoted = true
        }
      } else {
        stareHold = Math.max(0, stareHold - dt * 1.5)
        frozeNoted = false
      }
      if (sees) {
        spotTime += dt
        const alertDelay = flat <= habit.nearSense ? 0.05 : flat <= 7 ? 0.14 : habit.alertDelay
        if (spotTime >= alertDelay || stareHold >= STARE_HOLD) {
          enterChase(px, pz)
          cue = 'chase'
        }
      } else {
        spotTime = Math.max(0, spotTime - dt)
      }
      const chasing = (): boolean => state === 'chase'
      if (!chasing() && watched && stareHold >= STARE_HOLD && flat < 9) {
        enterChase(px, pz)
        cue = 'chase'
      }
      // A fresh search keeps at least 1.5 s before noise pulls it back to investigate.
      if (!chasing() && heard && !lured && !(state === 'search' && time - searchSince < 1.5)) {
        if (state !== 'investigate') {
          state = 'investigate'
          wait = 0
          nextNoiseAt = time
          resetStall()
        }
        if (time >= nextNoiseAt) {
          investigation = undefined
          target = noisyPoint(px, pz, running ? 1.1 : 1.8)
          nextNoiseAt = time + (running ? 0.5 : 0.75)
          wait = 0
        }
        stateUntil = time + 10
      }
    }

    let desiredYaw = yaw
    let turnRate = 10

    if (state === 'chase') {
      // Track the live player only through the view cone; walls alone do not grant sight.
      if (sees) {
        lostSight = 0
        lastKnown = { x: px, z: pz }
      } else if (heard && noiseCache) {
        // Running footsteps stay audible behind furniture, so circling a pile
        // does not drop the chase; quiet movement or distance still breaks it.
        lostSight = Math.max(0, lostSight - dt * 1.5)
        lastKnown = { x: px, z: pz }
      } else {
        lostSight += dt
      }
      if (lostSight > habit.loseSight) {
        windup = 0
        lungeTime = 0
        state = 'listen'
        listenAt = { ...(lastKnown ?? { x: px, z: pz }) }
        listenUntil = time + habit.listenTime
        target = listenAt
        cue = cue ?? 'blink'
      } else if (unreachable) {
        windup = 0
        lungeTime = 0
        reachTime = 0
        desiredYaw = Math.atan2(px - body.position.x, pz - body.position.z)
        turnRate = 14
      } else if (windup > 0) {
        // Short tell before the first step: gives the player a chance to sprint.
        windup = Math.max(0, windup - dt)
        desiredYaw = Math.atan2(px - body.position.x, pz - body.position.z)
        turnRate = 22
      } else if (reachTime > 0) {
        // A short strike and a reach over low furniture both give time to dodge.
        reachTime = Math.max(0, reachTime - dt)
        desiredYaw = Math.atan2(px - body.position.x, pz - body.position.z)
        turnRate = 24
        if (reachTime <= 0) {
          if (!protectedNow && flat <= strikeRange && canAttack(px, pz, sealed)) {
            caught = true
            cue = 'chase'
            yaw = desiredYaw
            body.rotation.y = yaw
            return { dist: flat, cue, chasing: true, caught: true, state }
          }
          blockedTime = 0
        }
      } else {
        lungeCool = Math.max(0, lungeCool - dt)
        let goal = lastKnown ?? { x: px, z: pz }
        if (sees) {
          const lead = 0.22
          const tx = px + vx * lead
          const tz = pz + vz * lead
          const off = Math.hypot(tx - px, tz - pz)
          const scale = off > 1.2 ? 1.2 / off : 1
          goal = { x: px + (tx - px) * scale, z: pz + (tz - pz) * scale }
        }
        if ((sees || heard) && flat < 5.5 && lungeCool <= 0 && lungeTime <= 0) {
          lungeTime = 0.85
          lungeCount++
          // Repeated lunges get their own audible tell before the burst.
          if (lungeCount > 1) cue = cue ?? 'chase'
        }
        if (lungeTime > 0) {
          lungeTime -= dt
          if (lungeTime <= 0) lungeCool = habit.lungeCooldown
        }
        const chaseSpeed = lungeTime > 0 ? habit.lungeSpeed : habit.chaseSpeed
        const move = walkToward(goal, chaseSpeed, sealed, dt)
        if (sees) {
          desiredYaw = Math.atan2(px - body.position.x, pz - body.position.z)
          turnRate = 18
        } else if (move.moved > 0) {
          desiredYaw = Math.atan2(move.dx, move.dz)
          turnRate = 16
        }
        if (advanceStride(move.moved, 0.85)) cue = cue ?? 'step'
        // Two stalled windows in a row mean the chase is genuinely blocked: give up to listen.
        if (stalled(dt)) {
          chaseStalls++
          routeCache = undefined
          repathClock = 0
          if (chaseStalls >= 2) {
            chaseStalls = 0
            windup = 0
            lungeTime = 0
            state = 'listen'
            listenAt = { ...(lastKnown ?? { x: px, z: pz }) }
            listenUntil = time + habit.listenTime
            target = listenAt
            cue = cue ?? 'blink'
          }
        } else chaseStalls = 0
        const anchorDist = Math.hypot(body.position.x - stuckAnchor.x, body.position.z - stuckAnchor.z)
        if (anchorDist > 0.35) {
          stuckAnchor = { x: body.position.x, z: body.position.z }
          blockedTime = 0
        } else if (los && flat > CATCH_RADIUS) blockedTime += dt
        else blockedTime = 0
        const distance = Math.hypot(body.position.x - px, body.position.z - pz)
        const close = distance <= CATCH_RADIUS
        if (state === 'chase' && !protectedNow && canAttack(px, pz, sealed)) {
          // A runner touching the creature is caught at once. A still or slow
          // player gets the telegraphed strike wind-up and can still dodge it.
          if (close && speed > 1.5) {
            caught = true
            cue = 'chase'
            yaw = Math.atan2(px - body.position.x, pz - body.position.z)
            body.rotation.y = yaw
            return { dist: distance, cue, chasing: true, caught: true, state }
          }
          if (close || blockedTime >= REACH_DELAY && distance <= REACH_RANGE) {
            reachTime = REACH_WINDUP
            strikeRange = (close ? CATCH_RADIUS : REACH_RANGE) + 0.35
            blockedTime = 0
            cue = 'attack'
            desiredYaw = Math.atan2(px - body.position.x, pz - body.position.z)
            turnRate = 24
          }
        }
      }
    }

    if (state === 'listen') {
      if (time >= listenUntil) {
        startSearch(listenAt ?? target, time, habit)
      } else {
        const point = listenAt ?? target
        desiredYaw = Math.atan2(point.x - body.position.x, point.z - body.position.z)
        turnRate = 9
      }
    }

    if (state === 'search') {
      if (time > stateUntil) {
        state = 'roam'
        wait = 0
        target = nextPatrolPoint({ x: px, z: pz })
        resetStall()
      } else if (watched && stareHold > 0.18) {
        desiredYaw = Math.atan2(px - body.position.x, pz - body.position.z)
        turnRate = 12
      } else if (wait > 0) {
        wait -= dt
      } else {
        const goal = searchPoints[searchIndex]
        if (!goal || Math.hypot(goal.x - body.position.x, goal.z - body.position.z) < 0.6) {
          searchIndex++
          wait = 0.8 + Math.random() * 0.8
          resetStall()
          if (searchIndex >= searchPoints.length) {
            state = 'roam'
            wait = 0
            target = nextPatrolPoint({ x: px, z: pz })
          }
        } else {
          const move = walkToward(goal, habit.searchSpeed, sealed, dt)
          if (!move.routed || stalled(dt)) {
            // Search point is unreachable or blocked: try the next one instead of waiting out the timer.
            searchIndex++
            wait = 0.35
            resetStall()
            if (searchIndex >= searchPoints.length) {
              state = 'roam'
              wait = 0
              target = nextPatrolPoint({ x: px, z: pz })
            }
          } else {
            if (move.moved > 0) {
              desiredYaw = Math.atan2(move.dx, move.dz)
              turnRate = 14
            }
            if (advanceStride(move.moved, 1.2)) cue = cue ?? 'step'
          }
        }
      }
    }

    if (state === 'investigate') {
      if (watched && stareHold > 0.18) {
        desiredYaw = Math.atan2(px - body.position.x, pz - body.position.z)
        turnRate = 12
      } else if (wait > 0) {
        wait -= dt
        if (wait <= 0) startSearch(target, time, habit)
      } else if (Math.hypot(target.x - body.position.x, target.z - body.position.z) < 0.65) {
        wait = 0.7
      } else if (time > stateUntil) {
        startSearch(investigation ? body.position : target, time, habit)
      } else {
        const goal = investigation ? investigationGoal(sealed) : target
        const move = goal && walkToward(goal, habit.searchSpeed, sealed, dt)
        if (!move || !move.routed || stalled(dt)) {
          startSearch(investigation ? body.position : target, time, habit)
        } else {
          if (move.moved > 0) {
            desiredYaw = Math.atan2(move.dx, move.dz)
            turnRate = 14
          }
          if (advanceStride(move.moved, 1.25)) cue = cue ?? 'step'
        }
      }
    }

    if (state === 'roam') {
      if (sees) {
        // Notice the player before resuming the patrol route.
        desiredYaw = Math.atan2(px - body.position.x, pz - body.position.z)
        turnRate = 8
      } else if (watched && stareHold > 0.18) {
        desiredYaw = Math.atan2(px - body.position.x, pz - body.position.z)
        turnRate = 12
      } else if (wait > 0) {
        wait -= dt
        desiredYaw = yaw + Math.sin(time * 0.9) * dt * 0.8
        turnRate = 2
      } else if (Math.hypot(target.x - body.position.x, target.z - body.position.z) < 0.5) {
        wait = time < hurryUntil ? 0 : 1.2 + patrolRoll() * 2.4
        target = nextPatrolPoint({ x: px, z: pz })
        resetStall()
      } else {
        const move = walkToward(target, time < hurryUntil ? 2.25 : habit.walkSpeed, sealed, dt)
        if (!move.routed || stalled(dt)) {
          target = nextPatrolPoint({ x: px, z: pz })
          resetStall()
          wait = 0
        } else {
          if (move.moved > 0) {
            desiredYaw = Math.atan2(move.dx, move.dz)
            turnRate = 8
          }
          if (advanceStride(move.moved, 1.45)) cue = cue ?? 'step'
        }
      }
    }

    yaw = turnToward(yaw, desiredYaw, turnRate, dt)
    body.rotation.y = yaw
    const pacing = state === 'chase' ? 3.1 : 1.15
    const breathBob = Math.sin(time * pacing) * (state === 'chase' ? 0.024 : 0.014)

    // Procedural body language on top of the static mesh: step-driven gait,
    // idle breathing, lunge stretch, reach wind-up and a peripheral whisper twitch.
    twitch = Math.max(0, twitch - dt)
    const alert = state === 'investigate' || state === 'search' || state === 'listen'
    const moving = movedNow > 0.0005
    gaitWeight += ((moving ? 1 : 0) - gaitWeight) * (1 - Math.exp(-10 * dt))
    if (gaitWeight < 0.002 && !moving) gaitWeight = 0
    const stepWave = Math.sin(gaitPhase)
    const stepLift = Math.abs(stepWave)
    const lungeK = lungeTime > 0 ? 1 : 0
    const windupK = windup > 0 ? 1 - windup / 0.45 : 0
    alertRim.value = Math.sin(Math.PI * windupK)
    const reachK = reachTime > 0 ? 1 - reachTime / REACH_WINDUP : 0
    const twitchK = twitch > 0 ? Math.sin((0.3 - twitch) * 55) * (twitch / 0.3) : 0
    const baseLean = state === 'chase' ? 0.1 : alert ? 0.055 : 0.028
    placeholder.rotation.x = baseLean
      + Math.sin(gaitPhase * 2) * 0.022 * gaitWeight
      + Math.sin(time * pacing) * 0.006 * (1 - gaitWeight * 0.5)
      + lungeK * 0.07
      - reachK * 0.33
      - windupK * 0.04
    placeholder.rotation.z = stepWave * stepSide * 0.06 * gaitWeight
      + Math.sin(time * pacing * 0.5) * 0.012 * (1 - gaitWeight)
      + twitchK * 0.06
    placeholder.rotation.y = alert
      ? Math.sin(time * 1.8) * 0.1
      : state === 'roam'
        ? Math.sin(time * 0.55) * 0.035
        : Math.sin(time * 1.2) * 0.025
    placeholder.position.y = stepLift * (state === 'chase' ? 0.048 : 0.028) * gaitWeight
      + breathBob * (1 - gaitWeight * 0.6)
    placeholder.scale.y = 1 + Math.sin(time * (state === 'chase' ? 5.5 : 1.7)) * 0.006
      + stepLift * 0.012 * gaitWeight

    if (!useGlb) {
      const swing = state === 'chase' ? 0.28 : 0.04
      leftArm.rotation.z = 0.18 + Math.sin(time * 0.7) * swing
      rightArm.rotation.z = -0.18 - Math.sin(time * 0.7 + 0.4) * swing
    }

    // Brief wall silhouette near the wing.
    if (nextShadow <= 0 && flat < 14) {
      const side = Math.random() > 0.5 ? 1 : -1
      wallShadow.position.set(
        hubSite.x + 0.09,
        1.15 + Math.random() * 0.2,
        hubSite.z + side * (0.4 + Math.random() * 1.2),
      )
      ;(wallShadow.material as T.MeshBasicMaterial).opacity = 0.55
      shadowUntil = time + 1.1 + Math.random() * 0.8
      nextShadow = 8 + Math.random() * 10
    }
    if (time > shadowUntil) {
      const m = wallShadow.material as T.MeshBasicMaterial
      m.opacity = Math.max(0, m.opacity - dt * 1.2)
    }

    return { dist: flat, cue, chasing: state === 'chase', caught: false, state, brokeRest }
  }

  // Investigation can leave the patrol area, but cannot go through low ducts.
  const investigationNav = createLevel0Nav(wing.cells, wing.links, {
    allowCell: highCell,
  })
  const routeBudget = 4096
  type Route = { sealed: boolean; path: NavCell[] }
  let investigation: Route | undefined
  /** A powered device keeps the Being pinned until it arrives or gives up. */
  let lured = false
  let reachCache: {
    origin: string
    routes: Map<string, NavCell[] | null | undefined>
  } | undefined

  function routeTo(x: number, z: number, sealed: boolean) {
    const from = nav.cellAt(body.position.x, body.position.z)
    const origin = from.join(',') + '|' + sealed
    if (reachCache?.origin !== origin) reachCache = { origin, routes: new Map() }
    const to = nav.cellAt(x, z)
    const key = to.join(',')
    const routes = reachCache.routes
    if (!routes.has(key)) {
      if (routes.size >= 32) routes.clear()
      routes.set(key, investigationNav.routeCells(from, to, sealed, true, routeBudget))
    }
    return routes.get(key)
  }

  function canReach(x: number, z: number, sealed = false) {
    // A budget-limited search is inconclusive. Only accept a confirmed path.
    return Boolean(routeTo(x, z, sealed))
  }

  // Follow the confirmed route one cell at a time. The local grid only has to
  // handle the next doorway and its furniture, even on a very long journey.
  function investigationGoal(sealed: boolean): NavPoint | undefined {
    const [x, z] = nav.cellAt(body.position.x, body.position.z)
    let route = investigation
    let index = route?.path.findIndex(([cx, cz]) => cx === x && cz === z) ?? -1
    if (!route || route.sealed !== sealed || index < 0) {
      const path = routeTo(target.x, target.z, sealed)
      if (!path) return undefined
      route = investigation = { path, sealed }
      index = 0
    }
    const next = route.path[index + 1]
    // Near targets use the obstacle-aware grid directly. Cell-center hops can
    // cycle when a doorway inside the target cell is blocked by a furniture pile.
    if (!next || index + 2 === route.path.length ||
      Math.hypot(target.x - body.position.x, target.z - body.position.z) <= CELL * 2.5) return target
    return nav.clampPoint({ x: next[0] * CELL, z: next[1] * CELL })
  }

  /** Move the Being to an off-screen cell and start a fresh investigation. */
  function ambush(x: number, z: number, targetX: number, targetZ: number, time: number, sealed = false) {
    if (dormant || caught || state === 'chase') return false
    const from = nav.cellAt(x, z)
    const to = nav.cellAt(targetX, targetZ)
    if (investigationNav.routeExists(from, to, sealed, true, routeBudget) !== true) return false
    reachCache = undefined
    investigation = undefined
    state = 'roam'
    caught = false
    body.position.set(x, 0, z)
    anchorCell = from
    patrolOrder = shuffledCells()
    patrolIndex = 0
    target = { x, z }
    wait = 0
    stateUntil = 0
    lastKnown = undefined
    lostSight = 0
    windup = 0
    lungeTime = 0
    lungeCool = 0
    lungeCount = 0
    spotTime = 0
    stareHold = 0
    frozeNoted = false
    searchPoints = []
    searchIndex = 0
    listenAt = undefined
    listenUntil = 0
    stride = 0
    gaitPhase = 0
    gaitWeight = 0
    stepSide = 1
    blockedTime = 0
    reachTime = 0
    stuckAnchor = { x, z }
    resetStall()
    quietTime = 0
    chaseStalls = 0
    routeCache = undefined
    repathClock = 0
    losCache = undefined
    noiseCache = undefined
    return investigate(targetX, targetZ, time, sealed)
  }

  /** Hide the Being completely until the level wakes it, optionally at a chosen ambush spot. */
  function setDormant(value: boolean, spawn?: NavPoint) {
    if (dormant === value) return
    dormant = value
    reset()
    if (dormant || !spawn) return
    body.position.set(spawn.x, 0, spawn.z)
    anchorCell = nav.cellAt(spawn.x, spawn.z)
    target = nextPatrolPoint()
  }

  /** Move the Being to a generated-hall anchor and rebuild its patrol there. */
  function place(x: number, z: number, faceYaw?: number) {
    if (dormant) {
      dormant = false
    }
    reset()
    if (faceYaw !== undefined) {
      yaw = faceYaw
      body.rotation.y = yaw
    }
    body.visible = true
    wallShadow.visible = true
    body.position.set(x, 0, z)
    anchorCell = nav.cellAt(x, z)
    patrolOrder = shuffledCells()
    patrolIndex = 0
    target = nextPatrolPoint()
    resetStall()
    return true
  }

  /** Send the Being toward a reachable procedural noise without teleporting it. */
  function investigate(x: number, z: number, time: number, sealed = false) {
    return startInvestigation(x, z, time, sealed, false)
  }

  /**
   * A powered radio or TV can pull the Being off a chase and pin it to the device.
   * Only a device the player reached and switched on calls this.
   */
  function lure(x: number, z: number, time: number, sealed = false) {
    return startInvestigation(x, z, time, sealed, true)
  }

  function startInvestigation(x: number, z: number, time: number, sealed: boolean, force: boolean) {
    if (dormant || caught || (!force && state === 'chase')) return false
    const path = routeTo(x, z, sealed)
    if (!path) return false
    investigation = { path, sealed }
    lured = force
    state = 'investigate'
    target = { x, z }
    wait = 0
    // Distant calls across generated rooms need enough time to walk the route.
    stateUntil = time + Math.max(12, path.length * CELL / BASE_BEING_HABIT.searchSpeed + 8)
    nextNoiseAt = time
    blockedTime = 0
    if (force) {
      windup = 0
      lungeTime = 0
      reachTime = 0
      lostSight = 0
      lastKnown = undefined
      spotTime = 0
      stareHold = 0
    }
    resetStall()
    return true
  }

  return { body, update, reset, setDormant, place, canReach, investigate, lure, ambush, dressedReady }
}
