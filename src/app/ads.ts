import type { PlatformAdapter } from './platform'

/** Minimum gap between full-screen interstitial ads, two minutes per store rules. */
export const AD_COOLDOWN_MS = 120_000
const STORAGE_KEY = 'backrooms.ad.lastShown'

type AdAdapter = Pick<PlatformAdapter, 'capabilities' | 'showInterstitial'>
type AdStorage = Pick<Storage, 'getItem' | 'setItem'>

function defaultStorage(): AdStorage | undefined {
  try {
    return typeof sessionStorage === 'undefined' ? undefined : sessionStorage
  } catch {
    return undefined
  }
}

/**
 * Interstitial placements are capped by time and only exist on store builds.
 * Standalone, Telegram and dev previews never request an ad.
 */
export class AdScheduler {
  private lastShownAt: number | undefined
  private readonly now: () => number
  private readonly storage: AdStorage | undefined
  private readonly cooldown: number

  constructor(options: { now?: () => number; storage?: AdStorage; cooldownMs?: number } = {}) {
    this.now = options.now ?? (() => Date.now())
    this.storage = options.storage ?? defaultStorage()
    this.cooldown = options.cooldownMs ?? AD_COOLDOWN_MS
    const raw = this.storage?.getItem(STORAGE_KEY)
    const stored = raw === null || raw === undefined ? NaN : Number(raw)
    this.lastShownAt = Number.isFinite(stored) && stored >= 0 ? stored : undefined
  }

  canShow(adapter: AdAdapter, now = this.now()) {
    if (!adapter.capabilities.ads) return false
    return this.lastShownAt === undefined || now - this.lastShownAt >= this.cooldown
  }

  async showInterstitial(adapter: AdAdapter): Promise<boolean> {
    const now = this.now()
    if (!this.canShow(adapter, now)) return false
    // Throttle even when the store returns no fill, so results screens do not retry in a loop.
    this.lastShownAt = now
    try {
      this.storage?.setItem(STORAGE_KEY, String(now))
    } catch {
      /* Optional storage. */
    }
    return adapter.showInterstitial()
  }
}
