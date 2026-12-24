import type { CampaignLevel } from '../../shared/run-report'
import { campaignLevels, newSeed, readCampaignProgress, travelToLevel } from '../campaign/campaign'
import { t, type CopyKey } from '../content/i18n'
import { levelMeta } from '../campaign/level-registry'
import { currentRunResult } from './run-view'

export const levelLeads = Object.fromEntries(
  campaignLevels.map(level => [level, levelMeta(level).lead]),
) as Record<CampaignLevel, CopyKey>

export function levelName(levelId: CampaignLevel) {
  return t(levelMeta(levelId).name)
}

function selectLevel(level: CampaignLevel) {
  const saved = readCampaignProgress(level)
  travelToLevel(level, saved?.seed ?? newSeed(), Boolean(saved))
}

export function bindCampaignView() {
  document.getElementById('same-seed')!.addEventListener('click', () => {
    const result = currentRunResult()
    if (result) travelToLevel(result.levelId, result.seed)
  })
}
