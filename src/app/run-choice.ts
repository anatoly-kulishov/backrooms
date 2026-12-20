import { campaignSelection, readCampaignProgress } from './campaign'

/** An explicit map link selects that map. Returning from play prioritizes the checkpoint. */
export function titleChoice(selection = campaignSelection(), played = false) {
  const { levelId, seed, resume } = selection
  const progress = readCampaignProgress(levelId)
  const selectedSeed = played ? undefined : seed
  const continuing = Boolean(progress && (resume || selectedSeed === undefined))
  return { progress, continuing, selectedSeed }
}

/** Only the selected map and its checkpoint affect a pending start. */
export function launchKey(selection = campaignSelection()) {
  const { levelId, seed, resume } = selection
  return JSON.stringify([levelId, seed, resume, readCampaignProgress(levelId)])
}
