import { gallery } from '../classic/underground/underground-plan'
import { streetLimits } from '../classic/house/exterior/block'
import { chest, flight, treads } from '../classic/house/rooms/house-plan'
import type { Door } from '../classic/house/rooms/doors'
import RAPIER from '@dimforge/rapier3d-compat'
import { layouts, spawn, type Solid, type Room } from './layout'
import { Vector3 } from 'three'
import { type Passage, type Gate } from '../classic/house/portals'

export const dt = 1 / 60
export const eyeOffset = 1.65 - 0.9
export const crouchEyeOffset = 1.02 - 0.55
const identity = { x: 0, y: 0, z: 0, w: 1 }
const CLIMB_SPEED = 1.7
const STAND_FEET = 0.9
const CROUCH_FEET = 0.55
const STAND_HALF_HEIGHT = 0.58
const CROUCH_HALF_HEIGHT = 0.23
export type Input = {
  right: number
  forward: number
  yaw: number
  sprint: boolean
  jump: boolean
  crouch?: boolean
}
export type Ladder = {
  x: number
  z: number
  /** Wall normal pointing into the room. */
  nx: number
  nz: number
  width: number
  bottomY: number
  topY: number
  /** Optional feet target on a raised platform; dismounts when reaching the top. */
  topSpot?: { x: number; y: number; z: number }
}

export class Motion {
  readonly world = new RAPIER.World({ x: 0, y: -20, z: 0 })
  private controller = this.world.createCharacterController(0.012)
  private body: RAPIER.RigidBody
  private capsule: RAPIER.Collider
  private vy = 0
  private vx = 0
  private vz = 0
  grounded = false

  private jerry?: RAPIER.Collider
  private beth?: RAPIER.Collider
  private colliders = new Map<Solid, number>()
  private ladders: Ladder[] = []
  private climbing?: Ladder
  private ladderCool = 0
  private isCrouched = false
  constructor(
    start = spawn,
    readonly room: Room = 'garage',
  ) {
    this.world.timestep = dt
    for (const solid of layouts[room]) this.addCollider(solid)
    if (room === 'garage') {
      const { x, width, start, run, rise, count } = flight
      // A thin sloping prism keeps the walking surface continuous while
      // leaving room to cross beneath it. The last tread is the flat lip.
      const points = []
      const top = start - (count - 1) * run
      for (const side of [-1, 1]) {
        const edge = x + (side * width) / 2
        points.push(
          edge,
          0,
          start + run,
          edge,
          0,
          start,
          edge,
          rise * (count - 1),
          top,
          edge,
          rise * count,
          top,
        )
      }
      this.world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(points))!)
      const [cx, cy, cz, w, h, d] = treads[count - 1]
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(cx, cy, cz))
    }
    if (room === 'lab') {
      // A thin ramp follows the stair noses and leaves headroom under the landing.
      const { x, width, height, edge, run, count } = gallery
      const points = []
      for (const side of [-1, 1]) {
        const u = x + side * width / 2
        for (const offset of [0, -0.16]) {
          points.push(u, height + offset, edge, u, height + offset, edge + run,
            u, offset, edge + (count + 1) * run)
        }
      }
      this.world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(points))!)
    }
    this.body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, start.y + 0.915, start.z),
    )
    this.capsule = this.world.createCollider(RAPIER.ColliderDesc.capsule(STAND_HALF_HEIGHT, 0.32), this.body)
    this.controller.setNormalNudgeFactor(0.002)
    this.controller.enableAutostep(0.24, 0.18, false)
    this.controller.enableSnapToGround(0.24)
    this.controller.setMaxSlopeClimbAngle(Math.PI / 4)
    this.world.step()
  }

  private addCollider(solid: Solid) {
    const [x, y, z, w, h, d, finish] = solid
    // Keep individual risers for aiming. A continuous incline under the
    // tread noses prevents the first-person camera bouncing on each step.
    if (finish === 'tread' || finish === 'tank tread') return
    // Level 0 uses local floor slabs so lower modules and stairs can exist.
    if (finish === 'floor' && this.room === 'level0') {
      const collider = this.world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z))
      this.colliders.set(solid, collider.handle)
      return
    }
    // A continuous floor avoids tiny lateral stalls on long box faces.
    if (finish === 'floor') {
      this.world.createCollider(new RAPIER.ColliderDesc(new RAPIER.HalfSpace({ x: 0, y: 1, z: 0 })))
      return
    }
    // The layout bounds include the empty corners around the diagonal chest.
    const shape = finish === 'chest'
      ? RAPIER.ColliderDesc.cuboid(chest.width / 2, h / 2, chest.depth / 2)
          .setRotation({ x: 0, y: Math.sin(chest.yaw / 2), z: 0, w: Math.cos(chest.yaw / 2) })
      : RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
    const collider = this.world.createCollider(shape.setTranslation(x, y, z))
    this.colliders.set(solid, collider.handle)
  }

  /** Add a streamed wall collider. Returns its Rapier handle. */
  addSolid(solid: Solid) {
    this.addCollider(solid)
    return this.colliders.get(solid) ?? -1
  }

  removeSolid(handle: number) {
    if (handle < 0) return
    const collider = this.world.getCollider(handle)
    if (!collider) return
    this.world.removeCollider(collider, true)
  }

  addLadder(ladder: Ladder) {
    this.ladders.push(ladder)
  }

  removeLadder(ladder: Ladder) {
    this.ladders = this.ladders.filter(item => item !== ladder)
  }

  get onLadder() {
    return this.climbing !== undefined
  }

  get crouched() {
    return this.isCrouched
  }

  get eyeOffset() {
    return this.isCrouched ? crouchEyeOffset : eyeOffset
  }

  private canStand() {
    if (!this.isCrouched) return true
    const p = this.position
    const probe = new RAPIER.Capsule(STAND_HALF_HEIGHT - 0.03, 0.30)
    let blocked = false
    this.world.intersectionsWithShape(
      { x: p.x, y: p.y + (STAND_FEET - CROUCH_FEET), z: p.z },
      identity,
      probe,
      collider => {
        if (collider === this.capsule) return true
        blocked = true
        return false
      },
      undefined,
      undefined,
      this.capsule,
    )
    return !blocked
  }

  private setStance(crouch: boolean) {
    if (crouch === this.isCrouched) return
    this.isCrouched = crouch
    this.capsule.setHalfHeight(crouch ? CROUCH_HALF_HEIGHT : STAND_HALF_HEIGHT)
    const p = this.position
    const next = {
      x: p.x,
      y: p.y + (crouch ? -(STAND_FEET - CROUCH_FEET) : STAND_FEET - CROUCH_FEET),
      z: p.z,
    }
    this.body.setTranslation(next, true)
    this.body.setNextKinematicTranslation(next)
  }

  placeDoor({ solid, x, z, yaw }: Door) {
    const collider = this.world.getCollider(this.colliders.get(solid)!)
    collider.setTranslation({ x, y: solid[1], z })
    collider.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
  }

  placeBeth({ x, z }: { x: number; z: number }) {
    this.beth ??= this.world.createCollider(RAPIER.ColliderDesc.capsule(0.7, 0.22))
    this.beth.setTranslation({ x, y: 0.92, z })
  }

  placeJerry({ bodyX, bodyZ }: { bodyX: number; bodyZ: number }) {
    this.jerry ??= this.world.createCollider(RAPIER.ColliderDesc.capsule(0.7, 0.23))
    this.jerry.setTranslation({ x: bodyX, y: 0.94, z: bodyZ })
  }

  get position() {
    return this.body.translation()
  }

  setSolid(solid: Solid, enabled: boolean) {
    this.world.getCollider(this.colliders.get(solid)!).setEnabled(enabled)
  }

  /** Snap the capsule to feet coordinates. Clears horizontal momentum. */
  warp(feet: { x: number; y: number; z: number }) {
    const next = {
      x: feet.x,
      y: feet.y + (this.isCrouched ? CROUCH_FEET : STAND_FEET) + 0.015,
      z: feet.z,
    }
    this.vx = 0
    this.vz = 0
    this.vy = 0
    this.grounded = true
    this.body.setTranslation(next, true)
    this.body.setNextKinematicTranslation(next)
    this.world.step()
  }

  // The receiving controller takes over the same airborne trajectory.
  transfer(view: Passage, target: Motion) {
    const arrival = view.map(this.position)
    const velocity = view.rotate({ x: this.vx, y: this.vy, z: this.vz })
    target.vx = velocity.x
    target.vy = velocity.y
    target.vz = velocity.z
    target.grounded = this.grounded
    const depth = view.to.depth(arrival)
    if (depth < 0.001) arrival.addScaledVector(view.to.normal, 0.001 - depth)
    target.body.setTranslation(arrival, true)
    target.body.setNextKinematicTranslation(arrival)
    target.world.step()
  }

  // The capsule reaches through thin walls before its center crosses.
  // Only ignore nearby shapes wholly behind the portal plane. Query their
  // live poses before Rapier borrows the world for the movement callback.
  private portalFilter(gate: Gate) {
    const front = new RAPIER.HalfSpace(gate.normal.clone().negate())
    const plane = gate.origin.clone().addScaledVector(gate.normal, 0.001)
    const nearby: RAPIER.Collider[] = []
    // Include the capsule and one full sprint step in either direction.
    this.world.collidersWithAabbIntersectingAabb(this.position, { x: 0.5, y: 1.1, z: 0.5 }, (c) => {
      nearby.push(c)
      return true
    })
    const skip = new Set<number>()
    for (const c of nearby) {
      if (c.shapeType() !== RAPIER.ShapeType.HalfSpace && !c.intersectsShape(front, plane, identity))
        skip.add(c.handle)
    }
    return (c: RAPIER.Collider) => !skip.has(c.handle)
  }

  step({ right, forward, yaw, sprint, jump, crouch }: Input, gates: Gate[] = [], forming: Gate[] = []) {
    const wantsCrouch = crouch === true && !this.climbing
    if (wantsCrouch && !this.isCrouched) this.setStance(true)
    else if (!wantsCrouch && this.isCrouched && this.canStand()) this.setStance(false)
    const baseSpeed = this.isCrouched ? 2.8 : sprint ? 7.5 : 4.5
    const speed = baseSpeed / Math.max(1, Math.hypot(right, forward))
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const wishX = (right * c - forward * s) * speed
    const wishZ = (-right * s - forward * c) * speed
    this.ladderCool = Math.max(0, this.ladderCool - dt)

    if (this.climbing) {
      const ladder = this.climbing
      const p = this.position
      let y = p.y
      if (forward !== 0) y += forward * CLIMB_SPEED * dt
      y = Math.max(ladder.bottomY, Math.min(ladder.topY, y))
      if (ladder.topSpot && y >= ladder.topY - 0.001 && forward > 0.1) {
        this.climbing = undefined
        this.ladderCool = 0.35
        this.vx = 0
        this.vy = 0
        this.vz = 0
        this.grounded = true
        this.body.setNextKinematicTranslation({
          x: ladder.topSpot.x,
          y: ladder.topSpot.y + STAND_FEET + 0.015,
          z: ladder.topSpot.z,
        })
        this.world.step()
        return
      }
      if (jump) {
        this.climbing = undefined
        this.ladderCool = 0.45
        this.vx = ladder.nx * 2.2
        this.vz = ladder.nz * 2.2
        this.vy = Math.sqrt(40) * 0.55
        this.grounded = false
      } else if (forward < -0.1 && y <= ladder.bottomY + 0.001) {
        this.climbing = undefined
        this.ladderCool = 0.25
        this.vx = 0
        this.vz = 0
        this.vy = 0
        this.grounded = false
      } else {
        this.vx = 0
        this.vy = 0
        this.vz = 0
        this.grounded = false
        this.body.setNextKinematicTranslation({ x: ladder.x, y, z: ladder.z })
        this.world.step()
        return
      }
    }

    if (!this.climbing && this.grounded && !this.isCrouched && this.ladderCool <= 0 && forward > 0.25) {
      const p = this.position
      const wishLength = Math.hypot(wishX, wishZ)
      for (const ladder of this.ladders) {
        const dx = p.x - ladder.x
        const dz = p.z - ladder.z
        const along = dx * ladder.nx + dz * ladder.nz
        const lateral = dx * -ladder.nz + dz * ladder.nx
        const toward = wishX * ladder.nx + wishZ * ladder.nz
        if (Math.abs(lateral) > ladder.width / 2 + 0.22) continue
        if (along < -0.45 || along > 0.45) continue
        if (toward >= -0.25 * wishLength) continue
        this.climbing = ladder
        this.grounded = false
        this.vx = 0
        this.vy = 0
        this.vz = 0
        this.body.setNextKinematicTranslation({
          x: ladder.x,
          y: Math.min(ladder.topY, Math.max(ladder.bottomY, p.y)),
          z: ladder.z,
        })
        this.world.step()
        return
      }
    }

    // Preserve momentum across a pause in midair, even after key release.
    if ((this.grounded || right || forward) && this.ladderCool <= 0) {
      this.vx = wishX
      this.vz = wishZ
    }
    if (jump && this.grounded && !this.isCrouched) this.vy = Math.sqrt(40) + 10 * dt
    this.vy -= 20 * dt
    const p = this.position
    const wanted = new Vector3(this.vx * dt, this.vy * dt, this.vz * dt)
    // Ease only the outward part of a step. Moving across the street or
    // turning back stays responsive. The solid boundary also stops jumps.
    if (this.room === 'garage' && wanted.x !== 0) {
      const remaining = wanted.x < 0 ? p.x - streetLimits.west : streetLimits.east - p.x
      if (remaining < 2) wanted.x *= Math.max(0.18, remaining / 2)
    }
    const predicted = wanted.clone().add(p)
    // Keep the passage open while the capsule straddles the plane, even
    // when a sideways step will be clamped to the rim below.
    const opening = gates.find(
      (gate) =>
        gate.depth(p) > 0 &&
        gate.depth(p) < 0.5 &&
        (Math.abs(gate.lateral(predicted)) <= 0.48 ||
          (gate.depth(p) < 0.34 && Math.abs(gate.lateral(p)) <= 0.48)) &&
        gate.inHeight(p),
    )
    this.controller.computeColliderMovement(
      this.capsule,
      wanted,
      undefined,
      undefined,
      opening && this.portalFilter(opening),
    )
    const m = this.controller.computedMovement()
    this.grounded = this.controller.computedGrounded() && this.vy <= 0
    if (this.grounded || (this.vy > 0 && m.y < this.vy * dt - 0.001)) this.vy = 0
    const next = new Vector3().copy(p).add(m)
    for (const door of [...gates, ...forming]) {
      if (next.y < door.origin.y || next.y > door.origin.y + 3.1) continue
      const active = gates.includes(door)
      const depth = door.depth(p),
        side = depth < 0 ? -1 : 1
      if (Math.abs(door.lateral(next)) > 1.12 || door.depth(next) * side >= 0.34) continue
      // Only a capsule centered in the opening may pass, only from the front.
      const offset = door.lateral(next)
      if (active && side === 1 && Math.abs(offset) <= 0.48 && door.inHeight(next)) continue
      if (active && side === 1 && depth < 0.34 && Math.abs(door.lateral(p)) <= 0.48) {
        next.addScaledVector(door.across, Math.sign(offset) * 0.479 - offset)
      } else {
        next.addScaledVector(door.normal, side * 0.34 - door.depth(next))
      }
    }
    this.body.setNextKinematicTranslation(next)
    this.world.step()
  }
}
