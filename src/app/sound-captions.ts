export type SoundArrow = '↑' | '→' | '↓' | '←'

/** Cardinal arrow from the listener's facing direction to a sound source. */
export function soundArrow(dx: number, dz: number, yaw: number): SoundArrow {
  const forward = -dx * Math.sin(yaw) - dz * Math.cos(yaw)
  const right = dx * Math.cos(yaw) - dz * Math.sin(yaw)
  const angle = Math.atan2(right, forward) * 180 / Math.PI
  if (angle >= -45 && angle <= 45) return '↑'
  if (angle > 45 && angle < 135) return '→'
  if (angle <= -45 && angle > -135) return '←'
  return '↓'
}
