import type { CampaignLevel } from '../shared/run-report'
import { campaignLevels, campaignSelection, dailySeed, isLevelUnlocked, newSeed, nextCampaignLevel, readCampaignCollection, readCampaignProgress, travelToLevel } from './campaign'
import { t, type CopyKey } from './i18n'
import { badgeLabel, currentRunResult } from './run-view'

const names: Record<CampaignLevel, CopyKey> = {
  level0: 'level0Name', level1: 'level1Name', poolrooms: 'poolroomsName', level3: 'level3Name',
}
export const levelLeads = { level0: 'tagline', level1: 'level1Lead', poolrooms: 'poolroomsLead', level3: 'level3Lead' } as const

export function levelName(levelId: CampaignLevel) {
  return t(names[levelId])
}

export function bindCampaignView() {
  const { levelId } = campaignSelection()
  const levels = document.querySelector<HTMLDialogElement>('#levels')!
  const list = levels.querySelector('#level-list')!
  const collection = levels.querySelector<HTMLElement>('#campaign-collection')!
  const entries = collection.querySelector('#collection-entries')!

  function renderCollection() {
    const groups: HTMLLIElement[] = []
    for (const level of campaignLevels) {
      const { notes, badges } = readCampaignCollection(level)
      if (!notes.length && !badges.length) continue
      const group = document.createElement('li')
      const name = document.createElement('strong')
      const items = document.createElement('ul')
      name.textContent = levelName(level)
      for (const label of [...notes.map(t), ...badges.map(badgeLabel)]) {
        const item = document.createElement('li')
        item.textContent = label
        items.append(item)
      }
      group.append(name, items)
      groups.push(group)
    }
    collection.hidden = groups.length === 0
    entries.replaceChildren(...groups)
  }

  function renderLevels() {
    list.replaceChildren(...campaignLevels.map(level => {
      const item = document.createElement('li')
      const button = document.createElement('button')
      const unlocked = isLevelUnlocked(level)
      button.type = 'button'
      button.className = 'menu-action'
      button.disabled = !unlocked
      const name = document.createElement('span')
      name.className = 'level-option-name'
      name.textContent = levelName(level)
      const detail = document.createElement('span')
      detail.className = 'level-option-lead'
      detail.textContent = level === levelId ? t('levelCurrent')
        : unlocked ? t(levelLeads[level])
          : `${t('levelLocked')} · ${t('levelLockedLead')}`
      button.replaceChildren(name, detail)
      if (level === levelId) button.setAttribute('aria-current', 'true')
      button.addEventListener('click', () => {
        if (level === levelId) levels.close()
        else travelToLevel(level, newSeed())
      })
      item.append(button)
      return item
    }))
    renderCollection()
  }

  document.getElementById('show-levels')!.addEventListener('click', () => {
    renderLevels()
    levels.showModal()
  })
  document.getElementById('continue-run')!.addEventListener('click', () => {
    const progress = readCampaignProgress(levelId)
    if (progress) travelToLevel(levelId, progress.seed, true)
  })
  document.getElementById('new-run')!.addEventListener('click', () => travelToLevel(levelId, newSeed()))
  document.getElementById('daily-run')!.addEventListener('click', () => travelToLevel(levelId, dailySeed()))
  document.getElementById('same-seed')!.addEventListener('click', () => {
    const result = currentRunResult()
    if (result) travelToLevel(result.levelId, result.seed)
  })
  document.getElementById('next-level')!.addEventListener('click', () => {
    const result = currentRunResult()
    const next = result && nextCampaignLevel(result.levelId)
    if (next && isLevelUnlocked(next)) travelToLevel(next, newSeed())
  })
  document.addEventListener('backrooms:lang', () => { if (levels.open) renderLevels() })
}
