import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Point, Solid } from '../../shared/types'

export async function initPhysics() {
  await RAPIER.init()
}

export type MotionWorld = {
  solids: readonly Solid[]
  start: Point
  /** Per-cell floor slabs instead of a single half-space floor. */
  localFloors?: boolean
}

export const dt = 1 / 60
export const PLAYER_RADIUS = 0.32
export const eyeOffset = 1.65 - 0.9
export const crouchEyeOffset = 1.02 - 0.55
const identity = { x: 0, y: 0, z: 0, w: 1 }
const CLIMB_SPEED = 1.7
/** Distance over which the climber ducks to fit the low hatch roof. */
const CLIMB_DUCK = 0.55
const TOP_MOVE_SPEED = 2.6
const TOP_MOVE_MIN = 0.25
const TOP_MOVE_MAX = 0.55
const STAND_FEET = 0.9
const CROUCH_FEET = 0.55
const STAND_HALF_HEIGHT = 0.58
const CROUCH_HALF_HEIGHT = 0.23

function smoothStep(t: number) {
  return t * t * (3 - 2 * t)
}
export type Input = {
  right: number
  forward: number
  yaw: number
  sprint: boolean
  jump: boolean
  crouch?: boolean
}
export type LadderDismount = 'top' | 'bottom' | 'jump'
export type MotionEvents = {
  /** Actual horizontal distance travelled this step, metres. */
  moved: number
  /** A jump actually left the ground or ladder. */
  jumped: boolean
  /** Sprint speed was actually applied and moved the body. */
  sprinting: boolean
  /** Stance changed to crouched this step. */
  crouched: boolean
  /** Stance changed to standing this step. */
  stood: boolean
  /** Mounted a ladder this step. */
  mountedLadder: boolean
  /** Left a ladder by top, bottom or jump. */
  dismountedLadder: boolean
  /** Why the ladder was left, when dismountedLadder is true. */
  ladderDismount?: LadderDismount
  /** Vertical distance climbed on a ladder this step, metres. */
  climbed: number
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
  topSpot?: { x: number; y: number; z: number; crouch?: boolean }
}

export class Motion {
  readonly world = new RAPIER.World({ x: 0, y: -20, z: 0 })
  private controller = this.world.createCharacterController(0.012)
  private standProbe = new RAPIER.Capsule(STAND_HALF_HEIGHT - 0.03, 0.30)
  private leanProbe = new RAPIER.Ball(0.12)
  private stepWanted = new Vector3()
  private stepNext = new Vector3()
  private body: RAPIER.RigidBody
  private capsule: RAPIER.Collider
  private vy = 0
  private vx = 0
  private vz = 0
  grounded = false

  // Only permanent level solids can be toggled. Streamed chunks own their handles.
  private readonly colliders = new Map<Solid, number>()
  private ladders: Ladder[] = []
  private climbing?: Ladder
  /** Top-landing mounts descend with the forward key that stepped onto the ladder. */
  private climbingReversed = false
  private ladderCool = 0
  private isCrouched = false
  /** Logical feet height while on a ladder or sliding through the hatch. */
  private climbFeet = 0
  /** Blended eye offset while ducking through the hatch, undefined for normal stance. */
  private smoothEye?: number
  private topMove?: {
    ladder: Ladder
    reverse: boolean
    finish: 'landing' | 'ladder' | 'bottom'
    crouch: boolean
    from: { x: number; y: number; z: number }
    to: { x: number; y: number; z: number }
    fromEye: number
    toEye: number
    fromFeet: number
    toFeet: number
    t: number
    duration: number
  }
  constructor(
    readonly setup: MotionWorld,
    start: Point = setup.start,
  ) {
    this.world.timestep = dt
    for (const solid of setup.solids) this.colliders.set(solid, this.addSolid(solid))
    this.body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, start.y + 0.915, start.z),
    )
    this.capsule = this.world.createCollider(
      RAPIER.ColliderDesc.capsule(STAND_HALF_HEIGHT, PLAYER_RADIUS),
      this.body,
    )
    this.controller.setNormalNudgeFactor(0.002)
    this.controller.enableAutostep(0.24, 0.18, false)
    this.controller.enableSnapToGround(0.24)
    this.controller.setMaxSlopeClimbAngle(Math.PI / 4)
    this.world.step()
  }

  /** Return a handle without retaining the chunk's Solid after it unloads. */
  addSolid(solid: Solid) {
    const [x, y, z, w, h, d, finish] = solid
    // A continuous floor avoids tiny lateral stalls on long box faces.
    const shape = finish === 'floor' && !this.setup.localFloors
      ? new RAPIER.ColliderDesc(new RAPIER.HalfSpace({ x: 0, y: 1, z: 0 }))
      : RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z)
    return this.world.createCollider(shape).handle
  }

  get colliderCounts() {
    return { retained: this.colliders.size, live: this.world.colliders.len() }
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
    return this.climbing !== undefined || this.topMove !== undefined
  }

  get crouched() {
    return this.isCrouched
  }

  get eyeOffset() {
    return this.smoothEye ?? (this.isCrouched ? crouchEyeOffset : eyeOffset)
  }

  /** World height of the feet, independent of crouch capsule centre shifts. */
  get feetY() {
    if (this.topMove) {
      const k = smoothStep(this.topMove.t)
      return this.topMove.fromFeet + (this.topMove.toFeet - this.topMove.fromFeet) * k
    }
    if (this.climbing) return this.climbFeet
    return this.position.y - (this.isCrouched ? CROUCH_FEET : STAND_FEET) - 0.015
  }

  private ladderTopFeet(ladder: Ladder) {
    return ladder.topSpot ? ladder.topSpot.y : ladder.topY - STAND_FEET - 0.015
  }

  private ladderBottomFeet(ladder: Ladder) {
    return ladder.bottomY - STAND_FEET - 0.015
  }

  private ladderBlend(ladder: Ladder, feet: number) {
    if (!ladder.topSpot?.crouch) return 0
    const start = this.ladderTopFeet(ladder) - CLIMB_DUCK
    return Math.max(0, Math.min(1, (feet - start) / CLIMB_DUCK))
  }

  private ladderBodyY(feet: number, blend: number) {
    return feet + STAND_FEET + (CROUCH_FEET - STAND_FEET) * blend + 0.015
  }

  private ladderEye(blend: number) {
    return eyeOffset + (crouchEyeOffset - eyeOffset) * blend
  }

  private setCrouchState(crouch: boolean) {
    this.isCrouched = crouch
    this.capsule.setHalfHeight(crouch ? CROUCH_HALF_HEIGHT : STAND_HALF_HEIGHT)
  }

  private canStand() {
    if (!this.isCrouched) return true
    const p = this.position
    const probe = this.standProbe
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

  get position() {
    return this.body.translation()
  }
  /** Furthest sideways camera offset that stays clear of walls. */
  leanClearance(side: number, yaw: number, eyeOffset: number, max = 0.42) {
    if (side === 0) return 0
    const p = this.position
    const probe = this.leanProbe
    const rx = Math.cos(yaw) * side
    const rz = -Math.sin(yaw) * side
    for (const factor of [1, 0.72, 0.48, 0.24]) {
      const dist = max * factor
      const at = { x: p.x + rx * dist, y: p.y + eyeOffset, z: p.z + rz * dist }
      let blocked = false
      this.world.intersectionsWithShape(
        at,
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
      if (!blocked) return dist
    }
    return 0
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
    this.climbing = undefined
    this.climbingReversed = false
    this.topMove = undefined
    this.smoothEye = undefined
    this.climbFeet = 0
    this.ladderCool = 0
    this.grounded = true
    this.body.setTranslation(next, true)
    this.body.setNextKinematicTranslation(next)
    this.world.step()
  }

  step({ right, forward, yaw, sprint, jump, crouch }: Input): MotionEvents {
    const events: MotionEvents = {
      moved: 0,
      jumped: false,
      sprinting: false,
      crouched: false,
      stood: false,
      mountedLadder: false,
      dismountedLadder: false,
      ladderDismount: undefined,
      climbed: 0,
    }
    const transition = this.climbing !== undefined || this.topMove !== undefined
    const wantsCrouch = crouch === true && !transition
    if (wantsCrouch && !this.isCrouched) {
      this.setStance(true)
      events.crouched = true
    } else if (!wantsCrouch && !transition && this.isCrouched && this.canStand()) {
      this.setStance(false)
      events.stood = true
    }
    const sprintRequested = sprint && !this.isCrouched
    const baseSpeed = this.isCrouched ? 2.8 : sprintRequested ? 7.5 : 4.5
    const speed = baseSpeed / Math.max(1, Math.hypot(right, forward))
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const wishX = (right * c - forward * s) * speed
    const wishZ = (-right * s - forward * c) * speed
    this.ladderCool = Math.max(0, this.ladderCool - dt)
    let pendingJump = false

    if (this.topMove) {
      const move = this.topMove
      move.t = Math.min(1, move.t + dt / move.duration)
      const k = smoothStep(move.t)
      const x = move.from.x + (move.to.x - move.from.x) * k
      const y = move.from.y + (move.to.y - move.from.y) * k
      const z = move.from.z + (move.to.z - move.from.z) * k
      this.smoothEye = move.fromEye + (move.toEye - move.fromEye) * k
      this.vx = 0
      this.vy = 0
      this.vz = 0
      this.grounded = move.finish === 'landing' && move.t >= 1
      this.body.setNextKinematicTranslation({ x, y, z })
      this.world.step()
      if (move.t >= 1) {
        if (move.finish === 'landing') {
          this.topMove = undefined
          this.smoothEye = undefined
          this.setCrouchState(move.crouch)
          this.ladderCool = 0.35
          events.dismountedLadder = true
          events.ladderDismount = 'top'
        } else {
          this.topMove = undefined
          this.climbing = move.ladder
          this.climbingReversed = move.reverse
          this.climbFeet = move.toFeet
          this.smoothEye = move.toEye
          this.grounded = false
        }
      }
      return events
    }

    if (this.climbing) {
      const ladder = this.climbing
      const vertical = this.climbingReversed ? -forward : forward
      const minFeet = this.ladderBottomFeet(ladder)
      const topFeet = this.ladderTopFeet(ladder)
      let feet = this.climbFeet
      if (vertical !== 0) feet += vertical * CLIMB_SPEED * dt
      feet = Math.max(minFeet, Math.min(topFeet, feet))
      events.climbed = Math.abs(feet - this.climbFeet)
      this.climbFeet = feet
      if (ladder.topSpot && feet >= topFeet - 0.001 && vertical > 0.1) {
        const spot = ladder.topSpot
        const blend = this.ladderBlend(ladder, feet)
        const from = { x: ladder.x, y: this.ladderBodyY(feet, blend), z: ladder.z }
        const to = {
          x: spot.x,
          y: spot.y + (spot.crouch ? CROUCH_FEET : STAND_FEET) + 0.015,
          z: spot.z,
        }
        const distance = Math.hypot(to.x - from.x, to.z - from.z)
        this.topMove = {
          ladder,
          reverse: false,
          finish: 'landing',
          crouch: spot.crouch === true,
          from,
          to,
          fromEye: this.ladderEye(blend),
          toEye: spot.crouch ? crouchEyeOffset : eyeOffset,
          fromFeet: feet,
          toFeet: spot.y,
          t: 0,
          duration: Math.max(TOP_MOVE_MIN, Math.min(TOP_MOVE_MAX, distance / TOP_MOVE_SPEED)),
        }
        this.climbing = undefined
        this.climbingReversed = false
        this.vx = 0
        this.vy = 0
        this.vz = 0
        this.grounded = false
        this.smoothEye = this.topMove.fromEye
        this.body.setNextKinematicTranslation(from)
        this.world.step()
        return events
      }
      if (jump) {
        this.climbing = undefined
        this.climbingReversed = false
        this.smoothEye = undefined
        this.ladderCool = 0.45
        this.vx = ladder.nx * 2.2
        this.vz = ladder.nz * 2.2
        this.vy = Math.sqrt(40) * 0.55
        this.grounded = false
        pendingJump = true
        events.dismountedLadder = true
        events.ladderDismount = 'jump'
      } else if (vertical < -0.1 && feet <= minFeet + 0.001) {
        const bottomY = this.ladderBodyY(minFeet, 0)
        this.climbing = undefined
        this.climbingReversed = false
        this.smoothEye = undefined
        this.setCrouchState(false)
        this.ladderCool = 0.25
        this.vx = 0
        this.vz = 0
        this.vy = 0
        this.grounded = false
        this.body.setNextKinematicTranslation({ x: ladder.x, y: bottomY, z: ladder.z })
        this.world.step()
        events.dismountedLadder = true
        events.ladderDismount = 'bottom'
      } else {
        const blend = this.ladderBlend(ladder, feet)
        this.vx = 0
        this.vy = 0
        this.vz = 0
        this.grounded = false
        this.smoothEye = this.ladderEye(blend)
        this.body.setNextKinematicTranslation({
          x: ladder.x,
          y: this.ladderBodyY(feet, blend),
          z: ladder.z,
        })
        this.world.step()
        return events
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
        const minFeet = this.ladderBottomFeet(ladder)
        const targetFeet = Math.max(minFeet, Math.min(this.ladderTopFeet(ladder), p.y - STAND_FEET - 0.015))
        const blend = this.ladderBlend(ladder, targetFeet)
        const from = { x: p.x, y: p.y, z: p.z }
        const to = { x: ladder.x, y: this.ladderBodyY(targetFeet, blend), z: ladder.z }
        const distance = Math.hypot(to.x - from.x, to.z - from.z)
        this.topMove = {
          ladder,
          finish: 'bottom',
          reverse: false,
          crouch: false,
          from,
          to,
          fromEye: this.eyeOffset,
          toEye: this.ladderEye(blend),
          fromFeet: this.feetY,
          toFeet: targetFeet,
          t: 0,
          duration: Math.max(0.12, Math.min(TOP_MOVE_MAX, distance / TOP_MOVE_SPEED)),
        }
        this.grounded = false
        this.vx = 0
        this.vy = 0
        this.vz = 0
        this.smoothEye = this.topMove.fromEye
        events.mountedLadder = true
        return events
      }
    }

    // Step onto the ladder from a raised landing: continuing forward descends,
    // reversing climbs back up to the landing.
    if (!this.climbing && this.grounded && this.ladderCool <= 0) {
      const wishLength = Math.hypot(wishX, wishZ)
      if (wishLength > 0.01) {
        const p = this.position
        for (const ladder of this.ladders) {
          const spot = ladder.topSpot
          if (!spot) continue
          if (Math.hypot(p.x - spot.x, p.z - spot.z) > 1.15) continue
          const topBodyY = spot.y + (this.isCrouched ? CROUCH_FEET : STAND_FEET) + 0.015
          if (Math.abs(p.y - topBodyY) > 0.35) continue
          const toward = wishX * ladder.nx + wishZ * ladder.nz
          if (toward <= 0.25 * wishLength) continue
          const targetFeet = this.ladderTopFeet(ladder)
          const blend = this.ladderBlend(ladder, targetFeet)
          const from = { x: p.x, y: p.y, z: p.z }
          const to = { x: ladder.x, y: this.ladderBodyY(targetFeet, blend), z: ladder.z }
          const distance = Math.hypot(to.x - from.x, to.z - from.z)
          this.topMove = {
            ladder,
            reverse: forward > 0,
            finish: 'ladder',
            crouch: spot.crouch === true,
            from,
            to,
            fromEye: this.eyeOffset,
            toEye: this.ladderEye(blend),
            fromFeet: spot.y,
            toFeet: targetFeet,
            t: 0,
            duration: Math.max(TOP_MOVE_MIN, Math.min(TOP_MOVE_MAX, distance / TOP_MOVE_SPEED)),
          }
          this.grounded = false
          this.vx = 0
          this.vy = 0
          this.vz = 0
          this.smoothEye = this.topMove.fromEye
          events.mountedLadder = true
          return events
        }
      }
    }

    // Preserve momentum across a pause in midair, even after key release.
    if ((this.grounded || right || forward) && this.ladderCool <= 0) {
      this.vx = wishX
      this.vz = wishZ
    }
    if (!pendingJump && jump && this.grounded && !this.isCrouched) {
      this.vy = Math.sqrt(40) + 10 * dt
      pendingJump = true
    }
    this.vy -= 20 * dt
    const p = this.position
    const wanted = this.stepWanted.set(this.vx * dt, this.vy * dt, this.vz * dt)
    this.controller.computeColliderMovement(this.capsule, wanted)
    const m = this.controller.computedMovement()
    const moved = Math.hypot(m.x, m.z)
    events.moved = moved
    const verticalBudget = this.vy * dt
    events.jumped = pendingJump && m.y > 0.005 && m.y >= verticalBudget * 0.5
    events.sprinting = sprintRequested && moved / dt > 5
    this.grounded = this.controller.computedGrounded() && this.vy <= 0
    if (this.grounded || (this.vy > 0 && m.y < this.vy * dt - 0.001)) this.vy = 0
    const next = this.stepNext.copy(p).add(m)
    this.body.setNextKinematicTranslation(next)
    this.world.step()
    return events
  }
}
