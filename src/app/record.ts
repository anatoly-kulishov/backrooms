import { hasCampaignWin } from './campaign'

export type RunRecord = {
  elapsed: number
  rooms: number
  events: number
}

export const BEST_RUN_KEY = 'backrooms.bestRun'

export function parseRunRecord(raw: string | null | undefined): RunRecord | undefined {
  if (!raw) return undefined
  try {
    const value = JSON.parse(raw) as Partial<RunRecord>
    if (
      typeof value.elapsed !== 'number' || !Number.isFinite(value.elapsed) || value.elapsed < 0 ||
      typeof value.rooms !== 'number' || !Number.isFinite(value.rooms) || value.rooms < 0 ||
      typeof value.events !== 'number' || !Number.isFinite(value.events) || value.events < 0
    ) return undefined
    return {
      elapsed: value.elapsed,
      rooms: Math.round(value.rooms),
      events: Math.round(value.events),
    }
  } catch {
    return undefined
  }
}

export function isBetterRun(candidate: RunRecord, best: RunRecord | undefined) {
  return !best || candidate.elapsed < best.elapsed
}

export function readBestRun() {
  try {
    return parseRunRecord(localStorage.getItem(BEST_RUN_KEY))
  } catch {
    return undefined
  }
}

export function hasEscaped() {
  return Boolean(readBestRun()) || hasCampaignWin()
}

export function clearBestRun() {
  try {
    localStorage.removeItem(BEST_RUN_KEY)
  } catch {
    /* Optional storage. */
  }
}

export function saveBestRun(candidate: RunRecord) {
  const previous = readBestRun()
  const isRecord = isBetterRun(candidate, previous)
  const best = isRecord ? candidate : previous!
  if (isRecord) {
    try {
      localStorage.setItem(BEST_RUN_KEY, JSON.stringify(best))
    } catch {
      /* Optional storage. */
    }
  }
  return { best, isRecord }
}
