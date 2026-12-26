import * as T from 'three'
import { CELL, coreCell } from '../world/plan'
import { corridorLow, generatedCellKind, generatedVentCell, generatedVentExitCell } from '../world/procedural'
import { cellCenter, presenceRoute, type PresenceCell } from './presence-ai'
import { buildPresenceMesh } from './presences'
import { currentLayout } from '../world/layout'
import { createLevel0Nav, type Level0Nav, type NavPoint } from './nav'
import { currentVentShaft, ventExitLadderX, ventExitLadderZ, ventExitWallZ, ventRoofEndZ, ventShaftForCell } from '../render/set-piece-solids'

/** Warning delay before the hound enters a low passage. */
export const HOUND_WARN_SECONDS = 4
/** Time a player may stay in a low passage before the hound is sent in. */
export const HOUND_SPAWN_SECONDS = 7
/** A Being that sees the player enter a low passage whistles the hound in fast. */
export const HOUND_SUMMON_SECONDS = 1.5
/** Time away from the duct zone before the camp and summon timers clear. */
export const HOUND_DUCT_CLEAR_SECONDS = 2.5
export const HOUND_SPEED = 3.7
export const HOUND_CATCH_RADIUS = 1.5
export const HOUND_GRACE_SECONDS = 0.7
export const HOUND_DISSOLVE_SECONDS = 0.8

/** Low maintenance cells are the places the Being cannot enter. */
export function survivalHoundTarget(cell: PresenceCell) {
  return !coreCell(cell[0], cell[1]) && corridorLow(cell[0], cell[1])
}

/** A low passage plus its mouth, so stepping to the edge cannot reset the hound. */
export function survivalDuctZone(cell: PresenceCell) {
  if (survivalHoundTarget(cell)) return true
  const [x, z] = cell
  for (let dx = -1; dx <= 1; dx++) {
    for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue
      if (survivalHoundTarget([x + dx, z + dz])) return true
    }
  }
  return false
}

/** The raised ventilation shafts and their ladders are also too tight for the Being. */
export function survivalVentSafe(x: number, z: number, y: number) {
  const ix = Math.round(x / CELL)
  const iz = Math.round(z / CELL)
  const shafts = [currentVentShaft()]
  if (generatedVentCell(ix, iz)) shafts.push(ventShaftForCell(ix, iz))
  if (generatedVentExitCell(ix, iz)) shafts.push(ventShaftForCell(ix, iz + 1))
  for (const shaft of shafts) {
    if (
      x >= shaft.x0 - shaft.wall && x <= shaft.x1 + shaft.wall &&
      z >= shaft.z0 - shaft.wall && z <= ventRoofEndZ(shaft) + shaft.wall
    ) return true
    if (y < 0.28) continue
    const half = shaft.ladderWidth / 2 + 0.1
    if (x >= shaft.x1 && x <= shaft.ladderX + half &&
      z >= shaft.ladderZ - half && z <= shaft.ladderZ + half) return true
    const ex = ventExitLadderX(shaft)
    if (x >= ex - half && x <= ex + half &&
      z >= ventExitLadderZ(shaft) - half && z <= ventExitWallZ(shaft) + 0.05) return true
  }
  return false
}

function cellAt(x: number, z: number): PresenceCell {
  return [Math.round(x / CELL), Math.round(z / CELL)]
}

function pickSpawnCell(target: PresenceCell, nav: Level0Nav): PresenceCell | undefined {
  const [tx, tz] = target
  const authoredTarget = nav.cells.some(([x, z]) => x === tx && z === tz)
  for (const radius of [3, 4, 5, 2, 1]) {
    const options: Array<{ cell: PresenceCell; length: number }> = []
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue
        const cell: PresenceCell = [tx + dx, tz + dz]
        if (coreCell(cell[0], cell[1])) continue
        if (generatedCellKind(cell[0], cell[1]) === 'corridor' && corridorLow(cell[0], cell[1])) continue
        if (authoredTarget) {
          if (nav.routeExists(cell, target) !== true) continue
          options.push({ cell, length: Math.abs(dx) + Math.abs(dz) })
          continue
        }
        const route = presenceRoute(cell, target)
        if (route) options.push({ cell, length: route.length })
      }
    }
    if (options.length) {
      const shortest = Math.min(...options.map(option => option.length))
      const nearest = options.filter(option => option.length <= shortest + 1)
      return nearest[Math.floor(Math.random() * nearest.length)].cell
    }
  }
  return undefined
}

/** Burn the hound away with a noisy cutout instead of popping it out of the scene. */
function applyDissolve(group: T.Group, progress: { value: number }) {
  group.traverse(object => {
    if (!(object instanceof T.Mesh)) return
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of materials) {
      if (!(material instanceof T.MeshStandardMaterial) && !(material instanceof T.MeshBasicMaterial)) continue
      const previousCompile = material.onBeforeCompile.bind(material)
      const previousKey = material.customProgramCacheKey.bind(material)
      material.onBeforeCompile = (shader, renderer) => {
        previousCompile(shader, renderer)
        shader.uniforms.uDissolve = progress
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vHoundDissolvePos;')
          .replace('#include <project_vertex>', '#include <project_vertex>\n  vHoundDissolvePos = position;')
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
uniform float uDissolve;
varying vec3 vHoundDissolvePos;
float houndDissolveHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float houndDissolveNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(houndDissolveHash(i + vec3(0.0, 0.0, 0.0)), houndDissolveHash(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(houndDissolveHash(i + vec3(0.0, 1.0, 0.0)), houndDissolveHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(houndDissolveHash(i + vec3(0.0, 0.0, 1.0)), houndDissolveHash(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(houndDissolveHash(i + vec3(0.0, 1.0, 1.0)), houndDissolveHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}`,
          )
          .replace(
            '#include <clipping_planes_fragment>',
            `#include <clipping_planes_fragment>
  float houndDissolveMask = 0.0;
  if (uDissolve > 0.001) {
    houndDissolveMask = houndDissolveNoise(vHoundDissolvePos * 8.0 + vec3(0.0, 1.7, 3.1));
    if (houndDissolveMask < uDissolve) discard;
  }`,
          )
          .replace(
            '#include <opaque_fragment>',
            `#include <opaque_fragment>
  if (uDissolve > 0.001) {
    float houndBurn = 1.0 - smoothstep(uDissolve, uDissolve + 0.14, houndDissolveMask);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.3, 0.06), houndBurn * 0.85);
  }`,
          )
      }
      material.customProgramCacheKey = () => `hound-dissolve:${previousKey()}`
      material.needsUpdate = true
    }
  })
}

/** A small pursuer that flushes the player out of low passages where the Being cannot go. */
export class SurvivalHound {
  private group?: T.Group
  private nav?: ReturnType<typeof createLevel0Nav>
  private points: NavPoint[] = []
  private pointIndex = 0
  private pathAt = 0
  private targetKey = ''
  private grace = 0
  private speed = 0
  private stride = 0
  private fading: Array<{ group: T.Group; progress: { value: number }; age: number }> = []
  private dissolveProgress?: { value: number }
  active = false

  get position() {
    const group = this.group
    return group ? { x: group.position.x, y: group.position.y, z: group.position.z } : undefined
  }

  private release(scene: T.Scene, group: T.Group) {
    scene.remove(group)
    group.traverse(object => {
      if (!(object instanceof T.Mesh)) return
      object.geometry.dispose()
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of materials) material?.dispose()
    })
  }

  private clearChase() {
    this.group = undefined
    this.dissolveProgress = undefined
    this.points = []
    this.pointIndex = 0
    this.pathAt = 0
    this.targetKey = ''
    this.grace = 0
    this.speed = 0
    this.stride = 0
    this.active = false
  }

  reset(scene: T.Scene) {
    if (this.group) this.release(scene, this.group)
    for (const item of this.fading) this.release(scene, item.group)
    this.fading = []
    this.clearChase()
  }

  /** Fade the hound instead of removing it the instant the chase is abandoned. */
  dismiss(scene: T.Scene) {
    const group = this.group
    if (group) {
      const progress = this.dissolveProgress ?? { value: 0 }
      if (!this.dissolveProgress) applyDissolve(group, progress)
      this.fading.push({ group, progress, age: 0 })
    }
    this.clearChase()
  }

  updateDissolve(dt: number, scene: T.Scene) {
    for (let i = this.fading.length - 1; i >= 0; i--) {
      const item = this.fading[i]
      item.age += dt
      item.progress.value = Math.min(1, item.age / HOUND_DISSOLVE_SECONDS)
      if (item.age >= HOUND_DISSOLVE_SECONDS) {
        this.release(scene, item.group)
        this.fading.splice(i, 1)
      }
    }
  }

  spawn(scene: T.Scene, px: number, pz: number, time: number) {
    if (this.active) return true
    const target = cellAt(px, pz)
    this.nav ??= createLevel0Nav(currentLayout().wing.cells, currentLayout().wing.links)
    const cell = pickSpawnCell(target, this.nav)
    if (!cell) return false
    const center = cellCenter(cell)
    const group = buildPresenceMesh({
      kind: 'hound',
      x: center.x,
      z: center.z,
      yaw: Math.atan2(px - center.x, pz - center.z),
      key: 'survival-hound',
    })
    group.traverse(object => {
      if (!(object instanceof T.Mesh)) return
      object.castShadow = true
      object.receiveShadow = true
    })
    const progress = { value: 0 }
    applyDissolve(group, progress)
    this.dissolveProgress = progress
    scene.add(group)
    this.group = group
    this.active = true
    this.points = []
    this.pointIndex = 0
    this.pathAt = time
    this.targetKey = `${target[0]},${target[1]}`
    this.grace = 0
    this.speed = 0.6
    this.stride = 0
    return true
  }

  /** Returns 'caught' after a bite, 'step' on a footfall, otherwise undefined. */
  update(dt: number, time: number, px: number, pz: number): 'caught' | 'step' | undefined {
    const group = this.group
    if (!this.active || !group) return undefined
    const flat = Math.hypot(group.position.x - px, group.position.z - pz)
    if (flat <= HOUND_CATCH_RADIUS) {
      this.grace += dt
      if (this.grace >= HOUND_GRACE_SECONDS) return 'caught'
    } else this.grace = 0

    const key = `${Math.round(px / CELL)},${Math.round(pz / CELL)}`
    if (key !== this.targetKey || time - this.pathAt > 0.45) {
      this.nav ??= createLevel0Nav(currentLayout().wing.cells, currentLayout().wing.links)
      const route = this.nav.waypoints({ x: group.position.x, z: group.position.z }, { x: px, z: pz }, false)
      const last = route?.[route.length - 1]
      const sameCell = last &&
        Math.round(last.x / CELL) === Math.round(px / CELL) &&
        Math.round(last.z / CELL) === Math.round(pz / CELL)
      this.points = route && sameCell ? [...route, { x: px, z: pz }] : route ?? []
      this.pointIndex = 0
      this.pathAt = time
      this.targetKey = key
    }

    while (this.pointIndex < this.points.length - 1) {
      const next = this.points[this.pointIndex]
      if (Math.hypot(next.x - group.position.x, next.z - group.position.z) < 0.24) this.pointIndex++
      else break
    }
    const waypoint = this.points[this.pointIndex]
      ?? (flat < CELL ? { x: px, z: pz } : undefined)
    if (!waypoint) return undefined

    const dx = waypoint.x - group.position.x
    const dz = waypoint.z - group.position.z
    const length = Math.hypot(dx, dz)
    let stepEvent: 'step' | undefined
    if (length > 0.001) {
      this.speed += (HOUND_SPEED - this.speed) * (1 - Math.exp(-7 * dt))
      const step = Math.min(length, this.speed * dt)
      group.position.x += (dx / length) * step
      group.position.z += (dz / length) * step
      const targetYaw = Math.atan2(dx, dz)
      let diff = targetYaw - group.rotation.y
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      group.rotation.y += diff * (1 - Math.exp(-11 * dt))
      this.stride += step
      if (this.stride >= 1.1) {
        this.stride %= 1.1
        stepEvent = 'step'
      }
    } else {
      this.speed *= Math.exp(-7 * dt)
    }
    group.position.y = Math.abs(Math.sin(time * 8)) * 0.006 * (this.speed / HOUND_SPEED)
    return stepEvent
  }
}
