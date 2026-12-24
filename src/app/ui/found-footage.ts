export const CAMCORDER_STAMP = '20 JUNE 1999'

/** VHS-style timecode: HH:MM:SS, clamped and independent of locale. */
export function formatTimecode(seconds: number) {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = total % 60
  return [hours, minutes, rest].map(value => String(value).padStart(2, '0')).join(':')
}

export type CameraSway = { yaw: number; pitch: number; roll: number }

/** Small handheld camcorder drift. Disabled when motion or flashes are reduced. */
export function handheldSway(time: number, moving: number, reduced = false): CameraSway {
  if (reduced || !Number.isFinite(time)) return { yaw: 0, pitch: 0, roll: 0 }
  const energy = 1 + Math.max(0, Math.min(1, moving)) * 0.75
  return {
    yaw: (Math.sin(time * 0.73) * 0.0048 + Math.sin(time * 1.91 + 0.7) * 0.0018) * energy,
    pitch: (Math.sin(time * 0.61 + 1.3) * 0.0038 + Math.sin(time * 2.17) * 0.0014) * energy,
    roll: (Math.sin(time * 0.47 + 0.4) * 0.006 + Math.sin(time * 1.37) * 0.0018) * energy,
  }
}

const BATTERY_SECONDS = 1800
const clamp01 = (value: number) => Math.max(0, Math.min(1, value))

/** Camcorder charge as a fraction. It lasts 30 minutes of recorded run time. */
export function batteryLevel(seconds: number) {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0
  return clamp01(1 - safe / BATTERY_SECONDS)
}

export type FootageState = {
  battery: number
  lowBattery: boolean
  /** 0..1 visual tape instability for scanlines and frame roll. */
  instability: number
  /** Ambient tape-hiss loop gain. */
  noise: number
}

/** Tape artifacts grow during a chase, after a hit and when the battery runs low. */
export function camcorderState(seconds: number, chasing: boolean, hurt: boolean, reduced = false): FootageState {
  const battery = batteryLevel(seconds)
  const lowBattery = battery < 0.18
  const raw = (chasing ? 0.55 : 0) + (hurt ? 0.45 : 0) + (lowBattery ? 0.22 : 0)
  return {
    battery,
    lowBattery,
    instability: reduced ? 0 : clamp01(raw),
    noise: clamp01(0.02 + (chasing ? 0.055 : 0) + (hurt ? 0.05 : 0) + (lowBattery ? 0.025 : 0)),
  }
}

/** Per-frame VHS vertical roll and line jitter offsets in pixels. */
export function tapeJitter(time: number, instability: number) {
  if (!Number.isFinite(time) || instability <= 0) return { roll: 0, jitter: 0, opacity: 0 }
  const gain = clamp01(instability)
  return {
    roll: Math.sin(time * 7.1) * 9 * gain + Math.sin(time * 23.3) * 2 * gain,
    jitter: Math.sin(time * 41.7) * 3.2 * gain,
    opacity: 0.18 + gain * 0.5,
  }
}
