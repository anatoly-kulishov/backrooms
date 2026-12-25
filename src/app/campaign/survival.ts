import { newSeed } from './campaign'

export const SURVIVAL_PARAM = 'survival'
export const SURVIVAL_BEST_KEY = 'backrooms.survivalBest'
export const SURVIVAL_AUTO_KEY = 'backrooms.survivalAuto'
export const SURVIVAL_TIPS_KEY = 'backrooms.survivalTips'

export type SurvivalTip = 'breath' | 'water' | 'duct'
const SURVIVAL_TIPS: readonly SurvivalTip[] = ['breath', 'water', 'duct']

export function parseSurvivalTips(raw: string | null | undefined): SurvivalTip[] {
  if (!raw) return []
  try {
    const value = JSON.parse(raw) as unknown
    if (!Array.isArray(value)) return []
    const seen = new Set(value.filter(
      (item): item is SurvivalTip => typeof item === 'string' && (SURVIVAL_TIPS as readonly string[]).includes(item),
    ))
    return SURVIVAL_TIPS.filter(tip => seen.has(tip))
  } catch {
    return []
  }
}

export function survivalTipSeen(tip: SurvivalTip) {
  try {
    return parseSurvivalTips(localStorage.getItem(SURVIVAL_TIPS_KEY)).includes(tip)
  } catch {
    return false
  }
}

export function markSurvivalTip(tip: SurvivalTip) {
  try {
    const seen = parseSurvivalTips(localStorage.getItem(SURVIVAL_TIPS_KEY))
    if (seen.includes(tip)) return
    localStorage.setItem(SURVIVAL_TIPS_KEY, JSON.stringify([...seen, tip]))
  } catch {
    /* Optional storage. */
  }
}

export function clearSurvivalTips() {
  try {
    localStorage.removeItem(SURVIVAL_TIPS_KEY)
  } catch {
    /* Optional storage. */
  }
}

export type SurvivalBest = {
  elapsed: number
  rooms: number
  chases: number
}

export function isSurvival(params: URLSearchParams) {
  return params.get(SURVIVAL_PARAM) === '1'
}

export function parseSurvivalBest(raw: string | null | undefined): SurvivalBest | undefined {
  if (!raw) return undefined
  try {
    const value = JSON.parse(raw) as Partial<SurvivalBest>
    if (
      typeof value.elapsed !== 'number' || !Number.isFinite(value.elapsed) || value.elapsed < 0 ||
      typeof value.rooms !== 'number' || !Number.isFinite(value.rooms) || value.rooms < 0 ||
      typeof value.chases !== 'number' || !Number.isFinite(value.chases) || value.chases < 0
    ) return undefined
    return {
      elapsed: value.elapsed,
      rooms: Math.round(value.rooms),
      chases: Math.round(value.chases),
    }
  } catch {
    return undefined
  }
}

export function readSurvivalBest() {
  try {
    return parseSurvivalBest(localStorage.getItem(SURVIVAL_BEST_KEY))
  } catch {
    return undefined
  }
}

export function saveSurvivalBest(candidate: SurvivalBest) {
  const previous = readSurvivalBest()
  const value: SurvivalBest = {
    elapsed: candidate.elapsed,
    rooms: Math.round(candidate.rooms),
    chases: Math.round(candidate.chases),
  }
  const isRecord = !previous || value.elapsed > previous.elapsed
  const best = isRecord ? value : previous
  if (isRecord) {
    try {
      localStorage.setItem(SURVIVAL_BEST_KEY, JSON.stringify(best))
    } catch {
      /* Optional storage. */
    }
  }
  return { best, isRecord }
}

export function clearSurvivalBest() {
  try {
    localStorage.removeItem(SURVIVAL_BEST_KEY)
  } catch {
    /* Optional storage. */
  }
}

export function survivalSeed(url = new URL(location.href)) {
  const raw = url.searchParams.get('seed')
  const parsed = Number(raw)
  return raw && Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= 0xffff_ffff ? parsed : undefined
}

export function survivalUrl(url = new URL(location.href), freshRun = false) {
  const next = new URL(url.href)
  next.searchParams.set(SURVIVAL_PARAM, '1')
  next.searchParams.set('level', 'level0')
  next.searchParams.delete('resume')
  if (freshRun || survivalSeed(next) === undefined) next.searchParams.set('seed', String(newSeed()))
  return next
}

export function travelToSurvival(freshRun = false) {
  try {
    sessionStorage.setItem(SURVIVAL_AUTO_KEY, '1')
  } catch {
    /* Optional storage. */
  }
  const next = survivalUrl(new URL(location.href), freshRun)
  history.replaceState(history.state, '', next.href)
  location.reload()
}

export function leaveSurvival() {
  try {
    sessionStorage.removeItem(SURVIVAL_AUTO_KEY)
  } catch {
    /* Optional storage. */
  }
  const next = new URL(location.href)
  next.searchParams.delete(SURVIVAL_PARAM)
  next.searchParams.delete('seed')
  next.searchParams.delete('level')
  next.searchParams.delete('resume')
  history.replaceState(history.state, '', next.href)
  location.reload()
}

export function consumeSurvivalAuto() {
  try {
    const auto = sessionStorage.getItem(SURVIVAL_AUTO_KEY) === '1'
    sessionStorage.removeItem(SURVIVAL_AUTO_KEY)
    return auto
  } catch {
    return false
  }
}
