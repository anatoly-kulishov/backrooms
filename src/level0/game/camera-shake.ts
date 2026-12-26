export const CAMERA_SHAKE_DECAY = 1.6
/** Trauma for a Being attack or a hit that knocks the player back. */
export const HIT_TRAUMA = 0.7
export const CAMERA_SHAKE_MAX_OFFSET = { x: 0.04, y: 0.03, z: 0.035, roll: 0.022 } as const

export type CameraShakeOffset = {
  x: number
  y: number
  z: number
  roll: number
}

const REST: CameraShakeOffset = { x: 0, y: 0, z: 0, roll: 0 }

/** Decaying sum-of-sines camera trauma, scaled by the comfort shake strength. */
export class CameraShake {
  trauma = 0
  private clock = 0

  add(amount: number) {
    this.trauma = Math.min(1, this.trauma + Math.max(0, amount))
  }

  reset() {
    this.trauma = 0
    this.clock = 0
  }

  update(realDt: number, strength: number): CameraShakeOffset {
    if (this.trauma <= 0) return REST
    this.trauma = Math.max(0, this.trauma - CAMERA_SHAKE_DECAY * Math.max(0, realDt))
    if (this.trauma <= 0) return REST
    this.clock += Math.max(0, realDt) * 30
    const scale = this.trauma * this.trauma * Math.max(0, Math.min(1, strength))
    return {
      x: Math.sin(this.clock * 1.7) * CAMERA_SHAKE_MAX_OFFSET.x * scale,
      y: Math.sin(this.clock * 2.3) * CAMERA_SHAKE_MAX_OFFSET.y * scale,
      z: Math.sin(this.clock * 1.3) * CAMERA_SHAKE_MAX_OFFSET.z * scale,
      roll: Math.sin(this.clock * 1.1) * CAMERA_SHAKE_MAX_OFFSET.roll * scale,
    }
  }
}
