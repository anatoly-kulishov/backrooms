import type { CampaignLevel, RunLogEvent } from '../shared/run-report'
import type { CopyKey } from './i18n'

/**
 * Single list of playable levels and their UI copy. New levels register here
 * first; campaign order, menu names and loading tips follow this table.
 */
type BaseLevelMeta = {
  id: CampaignLevel
  name: CopyKey
  lead: CopyKey
  /** Loading-screen goal tip and stage objective key. */
  goal: CopyKey
  /** Journal hint about the Being's behaviour on this level. */
  beingHint: CopyKey
  /** demo levels ship in the demo build; post-release levels stay in data until enabled. */
  tier: 'demo' | 'post-release'
}

export type LevelMeta =
  | BaseLevelMeta & { kind: 'procedural'; survival: boolean }
  | BaseLevelMeta & { kind: 'stage'; goal: CopyKey & RunLogEvent; survival: false }

export const LEVEL_REGISTRY: readonly LevelMeta[] = [
  { id: 'level0', name: 'level0Name', lead: 'tagline', goal: 'loadingTipGoal', beingHint: 'journalBeingHints', kind: 'procedural', survival: true, tier: 'demo' },
  { id: 'level1', name: 'level1Name', lead: 'level1Lead', goal: 'stageLevel1', beingHint: 'journalBeingStage1', kind: 'stage', survival: false, tier: 'demo' },
  { id: 'level2', name: 'level2Name', lead: 'level2Lead', goal: 'stageLevel2', beingHint: 'journalBeingStage2', kind: 'stage', survival: false, tier: 'post-release' },
  { id: 'poolrooms', name: 'poolroomsName', lead: 'poolroomsLead', goal: 'stagePool', beingHint: 'journalBeingPool', kind: 'stage', survival: false, tier: 'post-release' },
  { id: 'level3', name: 'level3Name', lead: 'level3Lead', goal: 'stageLevel3', beingHint: 'journalBeingStage3', kind: 'stage', survival: false, tier: 'post-release' },
  { id: 'level4', name: 'level4Name', lead: 'level4Lead', goal: 'stageLevel4', beingHint: 'journalBeingStage4', kind: 'stage', survival: false, tier: 'post-release' },
]

export const campaignLevels: readonly CampaignLevel[] = LEVEL_REGISTRY.map(level => level.id)

const byId = new Map(LEVEL_REGISTRY.map(level => [level.id, level]))

export function levelMeta(id: CampaignLevel): LevelMeta {
  const meta = byId.get(id)
  if (!meta) throw new RangeError(`Unknown level: ${id}`)
  return meta
}
