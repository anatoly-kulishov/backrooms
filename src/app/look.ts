export const LOOK_SENSITIVITY_MIN = 50
export const LOOK_SENSITIVITY_MAX = 200
export const LOOK_SENSITIVITY_DEFAULT = 100
const STORAGE = 'backrooms.sensitivity'

export function clampLookSensitivity(value: number) {
  if (!Number.isFinite(value)) return LOOK_SENSITIVITY_DEFAULT
  return Math.min(LOOK_SENSITIVITY_MAX, Math.max(LOOK_SENSITIVITY_MIN, Math.round(value / 5) * 5))
}

export function parseLookSensitivity(raw: string | null | undefined) {
  if (raw === null || raw === undefined || raw === '') return LOOK_SENSITIVITY_DEFAULT
  return clampLookSensitivity(Number(raw))
}

let sensitivity = LOOK_SENSITIVITY_DEFAULT

export function lookSensitivity() {
  return sensitivity / 100
}

export function loadLookSensitivity() {
  try {
    sensitivity = parseLookSensitivity(localStorage.getItem(STORAGE))
  } catch {
    sensitivity = LOOK_SENSITIVITY_DEFAULT
  }
  return sensitivity
}

export function setLookSensitivity(value: number) {
  sensitivity = clampLookSensitivity(value)
  try {
    localStorage.setItem(STORAGE, String(sensitivity))
  } catch {
    /* Optional storage. */
  }
  return sensitivity
}
