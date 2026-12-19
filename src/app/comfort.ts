const FLASH_KEY = 'backrooms.reduceFlashes'
const CAPTION_KEY = 'backrooms.soundCaptions'

let flashesReduced = false
let captionsOn = true

export function parseFlag(raw: string | null | undefined, fallback: boolean) {
  if (raw === '1' || raw === 'true') return true
  if (raw === '0' || raw === 'false') return false
  return fallback
}

export function reducedFlashes() {
  return flashesReduced
}

export function soundCaptions() {
  return captionsOn
}

export function loadComfortSettings() {
  const prefersReduced = typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    flashesReduced = parseFlag(localStorage.getItem(FLASH_KEY), prefersReduced)
    captionsOn = parseFlag(localStorage.getItem(CAPTION_KEY), true)
  } catch {
    flashesReduced = prefersReduced
    captionsOn = true
  }
  return { reducedFlashes: flashesReduced, soundCaptions: captionsOn }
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
