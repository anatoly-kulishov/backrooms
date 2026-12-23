import * as T from 'three'
import { CELL } from '../world/plan'
import { cellCenter, type PresenceCell } from './presence-ai'
import type { PresenceCue, PresenceSpot } from './presence-types'

export const PRESENCE_FADE: Record<PresenceSpot['kind'], number> = {
  faceling: 0.75,
  smiler: 0.6,
  hound: 0.45,
  'skin-stealer': 0.75,
}

export const PRESENCE_LIFT: Record<PresenceSpot['kind'], number> = {
  faceling: 0.14,
  smiler: 0.22,
  hound: 0.05,
  'skin-stealer': 0.14,
}

export type PresenceItem = {
  group: T.Group
  spot: PresenceSpot
  baseX: number
  baseZ: number
  lastTime: number
  nextCue: number
  materials: T.Material[]
  fade?: { start: number; duration: number; lift: number }
  path?: { target: string; cells: PresenceCell[]; index: number; at: number }
}

export type PresenceUpdateContext = {
  px: number
  pz: number
  lookX: number
  lookZ: number
  time: number
  noise: number
  /** Route between cells; undefined stops movement instead of clipping walls. */
  route(from: PresenceCell, to: PresenceCell): PresenceCell[] | undefined
  routeLimit?: number
  /** Far LOD or chunk visibility. */
  canShow?: (dist: number) => boolean
  onFade?: () => void
}

/** Mark every material transparent once at build time so the first fade compiles no shader. */
export function presenceMaterials(root: T.Object3D) {
  const materials = new Set<T.Material>()
  root.traverse(object => {
    if (!(object instanceof T.Mesh)) return
    const list = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of list) {
      if (!material) continue
      material.transparent = true
      materials.add(material)
    }
  })
  return [...materials]
}

export function createPresenceItem(group: T.Group, spot: PresenceSpot): PresenceItem {
  return {
    group,
    spot,
    baseX: spot.x,
    baseZ: spot.z,
    lastTime: 0,
    nextCue: 0,
    materials: presenceMaterials(group),
  }
}

function moveGoal(
  item: PresenceItem,
  context: PresenceUpdateContext,
  dist: number,
): { x: number; z: number } | undefined {
  const hx = item.group.position.x
  const hz = item.group.position.z
  const from: PresenceCell = [Math.round(hx / CELL), Math.round(hz / CELL)]
  const to: PresenceCell = [Math.round(context.px / CELL), Math.round(context.pz / CELL)]
  if (from[0] === to[0] && from[1] === to[1]) return { x: context.px, z: context.pz }
  const target = to.join(',')
  if (!item.path || item.path.target !== target || context.time - item.path.at > 1.5) {
    const cells = context.route(from, to)
    item.path = cells ? { target, cells, index: 0, at: context.time } : undefined
  }
  const path = item.path
  if (!path || !path.cells.length) return undefined
  while (path.index < path.cells.length - 1) {
    const center = cellCenter(path.cells[path.index])
    if (Math.hypot(center.x - hx, center.z - hz) < 0.7) path.index++
    else break
  }
  void dist
  return cellCenter(path.cells[Math.min(path.index, path.cells.length - 1)])
}

function beginFade(item: PresenceItem, time: number, context: PresenceUpdateContext) {
  if (item.fade) return
  item.fade = {
    start: time,
    duration: PRESENCE_FADE[item.spot.kind],
    lift: PRESENCE_LIFT[item.spot.kind],
  }
  context.onFade?.()
}

function stepToward(
  item: PresenceItem,
  goal: { x: number; z: number },
  maxStep: number,
) {
  const gx = goal.x - item.group.position.x
  const gz = goal.z - item.group.position.z
  const goalDist = Math.hypot(gx, gz)
  if (goalDist < 1e-4) return
  const step = Math.min(goalDist, maxStep)
  if (step <= 0) return
  item.group.position.x += (gx / goalDist) * step
  item.group.position.z += (gz / goalDist) * step
  item.group.rotation.y = Math.atan2(gx, gz)
}

/** Advance one ambient creature and return its audio caption cues for this frame. */
export function updatePresenceItem(item: PresenceItem, context: PresenceUpdateContext): PresenceCue[] {
  const cues: PresenceCue[] = []
  if (item.fade) {
    const raw = Math.max(0, Math.min(1, (context.time - item.fade.start) / item.fade.duration))
    const eased = raw * raw * (3 - 2 * raw)
    for (const material of item.materials) material.opacity = 1 - eased
    item.group.position.y = eased * item.fade.lift
    if (raw >= 1) {
      item.fade = undefined
      item.group.visible = false
    }
    return cues
  }
  const dx = item.group.position.x - context.px
  const dz = item.group.position.z - context.pz
  const dist = Math.hypot(dx, dz)
  item.group.visible = context.canShow ? context.canShow(dist) : dist <= 34
  if (!item.group.visible) return cues
  const dot = dist > 0.001 ? (dx * context.lookX + dz * context.lookZ) / dist : 1
  const kind = item.spot.kind
  if (kind === 'faceling' || kind === 'smiler') {
    const hidden = kind === 'faceling'
      ? dist < 4.2
      : dist < 3.6 || (dist < 15 && dot > 0.93)
    if (hidden) beginFade(item, context.time, context)
    return cues
  }
  const dt = Math.min(0.1, Math.max(0, context.time - item.lastTime))
  item.lastTime = context.time
  if (kind === 'hound') {
    if (dist < 3.7) {
      beginFade(item, context.time, context)
      cues.push({ kind, cue: 'lunge', x: item.group.position.x, z: item.group.position.z })
      return cues
    }
    if (context.noise < 0.12 && dist < 10) {
      // A still, crouched player breaks the trail.
      beginFade(item, context.time, context)
      return cues
    }
    if (context.noise > 0.3 && dist < 18 && dt > 0) {
      const goal = moveGoal(item, context, dist)
      if (!goal) return cues
      const gx = goal.x - item.group.position.x
      const gz = goal.z - item.group.position.z
      const goalDist = Math.hypot(gx, gz)
      const step = Math.min(goalDist, Math.max(0, dist - 3.7), 1.85 * dt)
      if (step > 0) {
        item.group.position.x += (gx / goalDist) * step
        item.group.position.z += (gz / goalDist) * step
      }
      item.group.rotation.y = Math.atan2(gx, gz)
      if (dist < 9 && context.time >= item.nextCue) {
        item.nextCue = context.time + 6
        cues.push({ kind, cue: 'hunt', x: item.group.position.x, z: item.group.position.z })
      }
    }
    return cues
  }
  if (dist < 5.4) {
    beginFade(item, context.time, context)
    cues.push({ kind, cue: 'lunge', x: item.group.position.x, z: item.group.position.z })
    return cues
  }
  // Skin-Stealer stalks from behind while unseen and freezes when watched.
  if (dist < 24 && dist > 6.8 && dot < 0.45 && dt > 0) {
    const goal = moveGoal(item, context, dist)
    if (goal) stepToward(item, goal, Math.min(Math.max(0, dist - 6.8), 1.3 * dt))
  }
  if (dist < 16 && dot < 0.35 && context.time >= item.nextCue) {
    item.nextCue = context.time + 8
    cues.push({ kind, cue: 'mimic', x: item.group.position.x, z: item.group.position.z })
  }
  return cues
}

export function resetPresenceItem(item: PresenceItem) {
  item.group.visible = true
  item.group.position.set(item.baseX, 0, item.baseZ)
  item.group.rotation.y = item.spot.yaw
  item.fade = undefined
  item.path = undefined
  for (const material of item.materials) material.opacity = 1
  item.lastTime = 0
  item.nextCue = 0
}
