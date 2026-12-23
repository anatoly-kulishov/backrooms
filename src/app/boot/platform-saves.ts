import { mergeCampaignState, readCampaignSnapshot, type CampaignCloudState } from '../campaign/campaign'
import type { PlatformAdapter } from './platform'

const CAMPAIGN_KEY = 'backrooms.campaign.v1'

/**
 * Mirror campaign progress through the platform adapter for SDK builds.
 * Standalone keeps using localStorage directly, so it stays a no-op there.
 */
export function bindPlatformCampaignSync(adapter: PlatformAdapter, delayMs = 600): () => void {
  if (adapter.id === 'standalone' || typeof window === 'undefined') return () => {}
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined

  const flush = () => {
    timer = undefined
    if (stopped) return
    void adapter.saveData(CAMPAIGN_KEY, readCampaignSnapshot()).catch(() => {})
  }
  const schedule = (delay = delayMs) => {
    if (stopped) return
    if (timer !== undefined) clearTimeout(timer)
    timer = setTimeout(flush, delay)
  }

  const onCampaign = () => schedule()
  window.addEventListener('backrooms:campaign', onCampaign)
  void adapter.loadData<CampaignCloudState | undefined>(CAMPAIGN_KEY, undefined)
    .then(remote => {
      if (stopped || !remote || typeof remote !== 'object' || Array.isArray(remote)) return
      mergeCampaignState(remote)
      schedule(Math.min(50, delayMs))
    })
    .catch(() => {})

  return () => {
    stopped = true
    window.removeEventListener('backrooms:campaign', onCampaign)
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }
}
