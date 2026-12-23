export const LOOK_SENSITIVITY_MIN = 50
export const LOOK_SENSITIVITY_MAX = 200
export const LOOK_SENSITIVITY_DEFAULT = 100
export const FIELD_OF_VIEW_MIN = 60
export const FIELD_OF_VIEW_MAX = 100
export const FIELD_OF_VIEW_DEFAULT = 72
const STORAGE = 'backrooms.sensitivity'
const FOV_STORAGE = 'backrooms.fov'
const INVERT_STORAGE = 'backrooms.invertY'

export function clampLookSensitivity(value: number) {
  if (!Number.isFinite(value)) return LOOK_SENSITIVITY_DEFAULT
  return Math.min(LOOK_SENSITIVITY_MAX, Math.max(LOOK_SENSITIVITY_MIN, Math.round(value / 5) * 5))
}

export function parseLookSensitivity(raw: string | null | undefined) {
  if (raw === null || raw === undefined || raw === '') return LOOK_SENSITIVITY_DEFAULT
  return clampLookSensitivity(Number(raw))
}

let sensitivity = LOOK_SENSITIVITY_DEFAULT
let fieldOfView = FIELD_OF_VIEW_DEFAULT
let invertY = false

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

export function clampFieldOfView(value: number) {
  if (!Number.isFinite(value)) return FIELD_OF_VIEW_DEFAULT
  return Math.min(FIELD_OF_VIEW_MAX, Math.max(FIELD_OF_VIEW_MIN, Math.round(value)))
}

export function parseFieldOfView(raw: string | null | undefined) {
  if (raw === null || raw === undefined || raw === '') return FIELD_OF_VIEW_DEFAULT
  return clampFieldOfView(Number(raw))
}

export function parseInvertY(raw: string | null | undefined) {
  return raw === '1' || raw === 'true'
}

export function fieldOfViewSetting() {
  return fieldOfView
}

export function invertLookY() {
  return invertY
}

export function loadLookPreferences() {
  loadLookSensitivity()
  try {
    fieldOfView = parseFieldOfView(localStorage.getItem(FOV_STORAGE))
    invertY = parseInvertY(localStorage.getItem(INVERT_STORAGE))
  } catch {
    fieldOfView = FIELD_OF_VIEW_DEFAULT
    invertY = false
  }
  return { sensitivity, fieldOfView, invertY }
}

export function setFieldOfView(value: number) {
  fieldOfView = clampFieldOfView(value)
  try {
    localStorage.setItem(FOV_STORAGE, String(fieldOfView))
  } catch {
    /* Optional storage. */
  }
  return fieldOfView
}

export function setInvertLookY(value: boolean) {
  invertY = value
  try {
    localStorage.setItem(INVERT_STORAGE, value ? '1' : '0')
  } catch {
    /* Optional storage. */
  }
  return invertY
}
