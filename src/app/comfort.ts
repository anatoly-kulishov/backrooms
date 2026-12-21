const FLASH_KEY = 'backrooms.reduceFlashes'
const CAPTION_KEY = 'backrooms.soundCaptions'
const FOOTAGE_KEY = 'backrooms.foundFootage'
const INTRO_KEY = 'backrooms.intro'
const ROUTE_KEY = 'backrooms.routeHints'
const NAVIGATION_KEY = 'backrooms.navigation'

export type NavigationMode = 'full' | 'minimal' | 'off'

let flashesReduced = false
let captionsOn = true
let footageOn = true
let introOn = true
let routeHintsOn = false
let navigationMode: NavigationMode = 'full'

export function parseFlag(raw: string | null | undefined, fallback: boolean) {
  if (raw === '1' || raw === 'true') return true
  if (raw === '0' || raw === 'false') return false
  return fallback
}

export function parseNavigationMode(raw: string | null | undefined): NavigationMode {
  return raw === 'minimal' || raw === 'off' ? raw : 'full'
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

export function navigationHints(): NavigationMode {
  return navigationMode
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
    navigationMode = parseNavigationMode(localStorage.getItem(NAVIGATION_KEY))
  } catch {
    flashesReduced = prefersReduced
    captionsOn = true
    footageOn = true
    introOn = true
    routeHintsOn = false
    navigationMode = 'full'
  }
  return {
    reducedFlashes: flashesReduced, soundCaptions: captionsOn,
    foundFootage: footageOn, intro: introOn, routeHints: routeHintsOn,
    navigation: navigationMode,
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

export function setFoundFootage(value: boolean) {
  footageOn = value
  try {
    localStorage.setItem(FOOTAGE_KEY, value ? '1' : '0')
  } catch {
    /* Optional storage. */
  }
  return footageOn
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

export function setNavigationMode(value: NavigationMode) {
  navigationMode = parseNavigationMode(value)
  try {
    localStorage.setItem(NAVIGATION_KEY, navigationMode)
  } catch {
    /* Optional storage. */
  }
  return navigationMode
}
