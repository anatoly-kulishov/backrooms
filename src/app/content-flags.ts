import type { CampaignLevel } from '../shared/run-report'
import { campaignLevels, levelMeta } from './level-registry'

export type ContentMode = 'full' | 'demo'

export function parseContentMode(value: string | undefined): ContentMode {
  return value?.trim().toLowerCase() === 'demo' ? 'demo' : 'full'
}

export function currentContentMode(): ContentMode {
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {}
  return parseContentMode(env.VITE_CONTENT_MODE)
}

/** Hidden levels keep their saves and unlocks; enabling the flag restores them untouched. */
export function isLevelVisible(levelId: CampaignLevel, mode: ContentMode = currentContentMode()) {
  return mode === 'full' || levelMeta(levelId).tier === 'demo'
}

export function visibleCampaignLevels(mode: ContentMode = currentContentMode()): CampaignLevel[] {
  return campaignLevels.filter(level => isLevelVisible(level, mode))
}
