import type { CampaignLevel } from '../../shared/run-report'

export type LoadingPreview = 'prologue' | 'halls' | 'stage'

export type LoadingPreviewInput = {
  levelId: CampaignLevel
  capture: boolean
  skipPrologue: boolean
  introEnabled: boolean
  introDone: boolean
  played: boolean
  resuming: boolean
}

/**
 * Pick the loading art that matches the first frame after loading:
 * the stockroom only when the prologue will actually play, otherwise Level 0 halls.
 */
export function loadingPreview(input: LoadingPreviewInput): LoadingPreview {
  if (input.levelId !== 'level0') return 'stage'
  if (input.capture || input.skipPrologue || !input.introEnabled || input.introDone ||
      input.played || input.resuming) return 'halls'
  return 'prologue'
}
