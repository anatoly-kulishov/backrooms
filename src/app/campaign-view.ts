import { showDialog } from './dialogs'
import type { CampaignLevel } from '../shared/run-report'
import { campaignLevels, campaignSelection, isLevelUnlocked, newSeed, nextCampaignLevel, readCampaignCollection, readCampaignProgress, travelToLevel } from './campaign'
import { t, tFormat, type CopyKey } from './i18n'
import { badgeLabel, currentRunResult } from './run-view'

const names: Record<CampaignLevel, CopyKey> = {
  level0: 'level0Name', level1: 'level1Name', level2: 'level2Name', poolrooms: 'poolroomsName', level3: 'level3Name', level4: 'level4Name',
}
export const levelLeads = { level0: 'tagline', level1: 'level1Lead', level2: 'level2Lead', poolrooms: 'poolroomsLead', level3: 'level3Lead', level4: 'level4Lead' } as const

export function levelName(levelId: CampaignLevel) {
  return t(names[levelId])
}

export function bindCampaignView() {
  const levels = document.querySelector<HTMLDialogElement>('#levels')!
  const list = levels.querySelector('#level-list')!
  const collection = levels.querySelector<HTMLElement>('#campaign-collection')!
  const entries = collection.querySelector('#collection-entries')!

  function selectLevel(level: CampaignLevel) {
    const saved = readCampaignProgress(level)
    travelToLevel(level, saved?.seed ?? newSeed(), Boolean(saved))
  }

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
    const { levelId } = campaignSelection()
    list.replaceChildren(...campaignLevels.map((level, index) => {
      const item = document.createElement('li')
      const button = document.createElement('button')
      const unlocked = isLevelUnlocked(level)
      button.type = 'button'
      button.dataset.level = level
      button.className = 'menu-action'
      button.disabled = !unlocked
      const name = document.createElement('span')
      name.className = 'level-option-name'
      name.textContent = levelName(level)
      const detail = document.createElement('span')
      detail.className = 'level-option-lead'
      detail.textContent = level === levelId ? t('levelCurrent')
        : unlocked ? t(levelLeads[level])
          : tFormat('levelLockedLead', { level: levelName(campaignLevels[index - 1]) })
      button.replaceChildren(name, detail)
      if (level === levelId) button.setAttribute('aria-current', 'true')
      button.addEventListener('click', () => {
        if (level === levelId) levels.close()
        else selectLevel(level)
      })
      item.append(button)
      return item
    }))
    renderCollection()
  }

  document.getElementById('show-levels')!.addEventListener('click', () => {
    renderLevels()
    showDialog(levels, document.getElementById('show-levels')!)
  })
  document.getElementById('same-seed')!.addEventListener('click', () => {
    const result = currentRunResult()
    if (result) travelToLevel(result.levelId, result.seed)
  })
  document.getElementById('next-level')!.addEventListener('click', () => {
    const result = currentRunResult()
    const next = result && nextCampaignLevel(result.levelId)
    if (next && isLevelUnlocked(next)) selectLevel(next)
  })
  function refreshLevels() {
    if (!levels.open) return
    const focus = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.level : undefined
    renderLevels()
    if (focus) list.querySelector<HTMLButtonElement>(`[data-level="${focus}"]`)?.focus()
  }
  document.addEventListener('backrooms:lang', refreshLevels)
  window.addEventListener('backrooms:campaign', refreshLevels)
}
