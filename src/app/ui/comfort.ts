const FLASH_KEY = 'backrooms.reduceFlashes'
const CAPTION_KEY = 'backrooms.soundCaptions'
const FOOTAGE_KEY = 'backrooms.foundFootage'
const INTRO_KEY = 'backrooms.intro'
const ROUTE_KEY = 'backrooms.routeHints'
const CAPTION_SIZE_KEY = 'backrooms.captionSize'
const SWAY_KEY = 'backrooms.cameraSway'
const AIM_COLOR_KEY = 'backrooms.aimColor'
const PRACTICE_KEY = 'backrooms.practice'
const HUD_KEY = 'backrooms.hideHud'
const GRAIN_KEY = 'backrooms.filmGrain'
const SAFETY_KEY = 'backrooms.safetyNotice'

export type CaptionSize = 'small' | 'normal' | 'large' | 'xlarge'
export type AimColor = 'white' | 'amber' | 'cyan'

let flashesReduced = false
let captionsOn = true
let captionSizeValue: CaptionSize = 'normal'
let footageOn = true
let cameraSwayOn = true
let aimColorValue: AimColor = 'white'
let practiceOn = false
let hudHidden = false
let filmGrainValue = 100
let introOn = true
let routeHintsOn = false

export function parseFlag(raw: string | null | undefined, fallback: boolean) {
  if (raw === '1' || raw === 'true') return true
  if (raw === '0' || raw === 'false') return false
  return fallback
}

export function parseCaptionSize(raw: string | null | undefined): CaptionSize {
  return raw === 'small' || raw === 'large' || raw === 'xlarge' ? raw : 'normal'
}

export function captionSize(): CaptionSize {
  return captionSizeValue
}

export function parseAimColor(raw: string | null | undefined): AimColor {
  return raw === 'amber' || raw === 'cyan' ? raw : 'white'
}

export function aimColor(): AimColor {
  return aimColorValue
}

export function cameraSwayEnabled() {
  return cameraSwayOn
}

export function practiceMode() {
  return practiceOn
}

export function hideHud() {
  return hudHidden
}

export function parseFilmGrain(raw: string | number | null | undefined) {
  if (raw === null || raw === undefined || raw === '') return 100
  const value = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(value)) return 100
  return Math.min(100, Math.max(0, Math.round(value / 5) * 5))
}

export function filmGrain() {
  return filmGrainValue
}

export function reducedFlashes() {
  return flashesReduced
}

export function soundCaptions() {
  return captionsOn
}

export function foundFootageEnabled() {
  return footageOn
}

export function introEnabled() {
  return introOn
}

export function routeHintsEnabled() {
  return routeHintsOn
}

export function loadComfortSettings() {
  const prefersReduced = typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    flashesReduced = parseFlag(localStorage.getItem(FLASH_KEY), prefersReduced)
    captionsOn = parseFlag(localStorage.getItem(CAPTION_KEY), true)
    footageOn = parseFlag(localStorage.getItem(FOOTAGE_KEY), true)
    introOn = parseFlag(localStorage.getItem(INTRO_KEY), true)
    routeHintsOn = parseFlag(localStorage.getItem(ROUTE_KEY), false)
    captionSizeValue = parseCaptionSize(localStorage.getItem(CAPTION_SIZE_KEY))
    cameraSwayOn = parseFlag(localStorage.getItem(SWAY_KEY), true)
    aimColorValue = parseAimColor(localStorage.getItem(AIM_COLOR_KEY))
    practiceOn = parseFlag(localStorage.getItem(PRACTICE_KEY), false)
    hudHidden = parseFlag(localStorage.getItem(HUD_KEY), false)
    filmGrainValue = parseFilmGrain(localStorage.getItem(GRAIN_KEY))
  } catch {
    flashesReduced = prefersReduced
    captionsOn = true
    footageOn = true
    cameraSwayOn = true
    aimColorValue = 'white'
    practiceOn = false
    hudHidden = false
    filmGrainValue = 100
    introOn = true
    routeHintsOn = false
    captionSizeValue = 'normal'
  }
  return {
    reducedFlashes: flashesReduced, soundCaptions: captionsOn,
    captionSize: captionSizeValue, foundFootage: footageOn,
    cameraSway: cameraSwayOn, aimColor: aimColorValue, practiceMode: practiceOn,
    intro: introOn, routeHints: routeHintsOn, hideHud: hudHidden,
    filmGrain: filmGrainValue,
  }
}

export function setReducedFlashes(value: boolean) {
  flashesReduced = value
  try {
    localStorage.setItem(FLASH_KEY, value ? '1' : '0')
  } catch {
    /* Optional storage. */
  }
  return flashesReduced
}

export function setSoundCaptions(value: boolean) {
  captionsOn = value
  try {
    localStorage.setItem(CAPTION_KEY, value ? '1' : '0')
  } catch {
    /* Optional storage. */
  }
  return captionsOn
}

export function setCaptionSize(value: CaptionSize) {
  captionSizeValue = parseCaptionSize(value)
  try {
    localStorage.setItem(CAPTION_SIZE_KEY, captionSizeValue)
  } catch {
    /* Optional storage. */
  }
  return captionSizeValue
}

export function setFoundFootage(value: boolean) {
  footageOn = value
  try {
    localStorage.setItem(FOOTAGE_KEY, value ? '1' : '0')
  } catch {
    /* Optional storage. */
  }
  return footageOn
}

export function setCameraSway(value: boolean) {
  cameraSwayOn = value
  try {
    localStorage.setItem(SWAY_KEY, value ? '1' : '0')
  } catch {
    /* Optional storage. */
  }
  return cameraSwayOn
}

export function setAimColor(value: AimColor) {
  aimColorValue = parseAimColor(value)
  try {
    localStorage.setItem(AIM_COLOR_KEY, aimColorValue)
  } catch {
    /* Optional storage. */
  }
  return aimColorValue
}

export function setHideHud(value: boolean) {
  hudHidden = value
  try {
    localStorage.setItem(HUD_KEY, value ? '1' : '0')
  } catch {
    /* Optional storage. */
  }
  return hudHidden
}

export function setFilmGrain(value: number) {
  filmGrainValue = parseFilmGrain(value)
  try {
    localStorage.setItem(GRAIN_KEY, String(filmGrainValue))
  } catch {
    /* Optional storage. */
  }
  return filmGrainValue
}

export function setPracticeMode(value: boolean) {
  practiceOn = value
  try {
    localStorage.setItem(PRACTICE_KEY, value ? '1' : '0')
  } catch {
    /* Optional storage. */
  }
  return practiceOn
}

export function setIntroEnabled(value: boolean) {
  introOn = value
  try {
    localStorage.setItem(INTRO_KEY, value ? '1' : '0')
  } catch {
    /* Optional storage. */
  }
  return introOn
}

export function setRouteHints(value: boolean) {
  routeHintsOn = value
  try {
    localStorage.setItem(ROUTE_KEY, value ? '1' : '0')
  } catch {
    /* Optional storage. */
  }
  return routeHintsOn
}

/** First-launch content and photosensitivity notice. Stored per device, not per run. */
export function safetyNoticeSeen() {
  try {
    return localStorage.getItem(SAFETY_KEY) === '1'
  } catch {
    return false
  }
}

export function markSafetyNoticeSeen() {
  try {
    localStorage.setItem(SAFETY_KEY, '1')
  } catch {
    /* Optional storage. */
  }
}
