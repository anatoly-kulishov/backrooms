import type { Point } from './types'

export type SoundPoint = { x: number; z: number; y?: number }

/** Stereo pan and distance attenuation for a point source around the listener. */
export function spatial(listener: Point, yaw: number, position: SoundPoint) {
  const x = position.x - listener.x
  const z = position.z - listener.z
  const distance = Math.hypot(x, z, (position.y ?? 1) - listener.y)
  return {
    pan: 0.86 * (x * Math.cos(yaw) - z * Math.sin(yaw)) / Math.max(1.3, distance),
    gain: Math.max(0, 1 - distance / 16) / Math.max(1, distance / 2.8),
  }
}
