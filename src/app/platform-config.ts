export type PlatformId = 'standalone' | 'yandex' | 'vk' | 'crazygames'

export const PLATFORM_IDS: readonly PlatformId[] = ['standalone', 'yandex', 'vk', 'crazygames']

/** Unknown or empty build flags fall back to the regular standalone web build. */
export function resolvePlatform(value?: string): PlatformId {
  const normalized = (value ?? '').trim().toLowerCase()
  return (PLATFORM_IDS as readonly string[]).includes(normalized)
    ? normalized as PlatformId
    : 'standalone'
}

/** Yandex Games, VK and CrazyGames forbid links outside their catalog. */
export function platformSupportsExternalLinks(id: PlatformId): boolean {
  return id === 'standalone'
}

/** Platform builds keep player data inside the platform storage. */
export function platformSupportsCloud(id: PlatformId): boolean {
  return id === 'standalone'
}

/** The dedicated Telegram build and `/tg/` preview only exist in standalone builds. */
export function platformSupportsTelegram(id: PlatformId): boolean {
  return id === 'standalone'
}

/**
 * Store builds may request capped interstitial ads through their own SDK.
 * CrazyGames starts ad-free: Basic Launch forbids ads until Full Launch.
 */
export function platformSupportsAds(id: PlatformId): boolean {
  return id === 'yandex' || id === 'vk'
}

export function currentPlatformId(): PlatformId {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {}
  return resolvePlatform(env.VITE_PLATFORM)
}
