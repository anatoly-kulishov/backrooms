import type { CampaignLevel, RunLogEvent } from '../../shared/run-report'
import type { CopyKey } from '../content/i18n'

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
}

export type LevelMeta =
  | BaseLevelMeta & { kind: 'procedural'; survival: boolean }
  | BaseLevelMeta & { kind: 'stage'; goal: CopyKey & RunLogEvent; survival: false }

export const LEVEL_REGISTRY: readonly LevelMeta[] = [
  { id: 'level0', name: 'level0Name', lead: 'tagline', goal: 'loadingTipGoal', beingHint: 'journalBeingHints', kind: 'procedural', survival: true },
  { id: 'level1', name: 'level1Name', lead: 'level1Lead', goal: 'stageLevel1', beingHint: 'journalBeingStage1', kind: 'stage', survival: false },
]

export const campaignLevels: readonly CampaignLevel[] = LEVEL_REGISTRY.map(level => level.id)

const byId = new Map(LEVEL_REGISTRY.map(level => [level.id, level]))

export function levelMeta(id: CampaignLevel): LevelMeta {
  const meta = byId.get(id)
  if (!meta) throw new RangeError(`Unknown level: ${id}`)
  return meta
}
