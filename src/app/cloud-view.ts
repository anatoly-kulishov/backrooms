import type { CampaignLevel } from '../shared/run-report'
import { campaignLevels, campaignSelection } from './campaign'
import { cloudEnabled, fetchLeaderboard, type LeaderboardEntry } from './cloud'
import { getLang, t } from './i18n'
import { levelName } from './campaign-view'

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const whole = Math.floor(seconds % 60)
  const hundredths = Math.floor(seconds * 100) % 100
  const separator = getLang() === 'ru' ? ',' : '.'
  return `${String(minutes).padStart(2, '0')}:${String(whole).padStart(2, '0')}${separator}${String(hundredths).padStart(2, '0')}`
}

export function bindLeaderboardView() {
  const dialog = document.querySelector<HTMLDialogElement>('#leaderboard')!
  const select = dialog.querySelector<HTMLSelectElement>('#leaderboard-level')!
  const status = dialog.querySelector<HTMLElement>('#leaderboard-status')!
  const list = dialog.querySelector<HTMLOListElement>('#leaderboard-entries')!
  let request = 0

  function renderOptions() {
    const selected = campaignLevels.includes(select.value as CampaignLevel)
      ? select.value as CampaignLevel
      : campaignSelection().levelId
    select.replaceChildren(...campaignLevels.map(level => {
      const option = document.createElement('option')
      option.value = level
      option.textContent = levelName(level)
      return option
    }))
    select.value = selected
  }

  function renderEntries(entries: LeaderboardEntry[]) {
    list.replaceChildren(...entries.map((entry, index) => {
      const item = document.createElement('li')
      const rank = document.createElement('span')
      const name = document.createElement('span')
      const time = document.createElement('time')
      rank.className = 'leaderboard-rank'
      name.className = 'leaderboard-name'
      rank.textContent = `${index + 1}.`
      name.textContent = entry.name
      time.textContent = formatTime(entry.elapsed)
      time.dateTime = `PT${entry.elapsed.toFixed(3)}S`
      item.append(rank, name, time)
      return item
    }))
  }

  async function load() {
    const currentRequest = ++request
    const level = select.value as CampaignLevel
    list.replaceChildren()
    status.hidden = false
    if (!cloudEnabled()) {
      status.textContent = t('leaderboardOffline')
      return
    }
    status.textContent = t('leaderboardLoading')
    try {
      const entries = await fetchLeaderboard(level)
      if (currentRequest !== request) return
      renderEntries(entries)
      status.hidden = entries.length > 0
      if (!entries.length) status.textContent = t('leaderboardEmpty')
    } catch (error) {
      if (currentRequest !== request) return
      console.warn('Leaderboard unavailable', error)
      status.textContent = t('leaderboardError')
    }
  }

  document.getElementById('show-leaderboard')!.addEventListener('click', () => {
    renderOptions()
    status.hidden = true
    list.replaceChildren()
    dialog.showModal()
    void load()
  })
  select.addEventListener('change', () => { void load() })
  document.addEventListener('backrooms:lang', () => {
    if (!dialog.open) return
    const selected = select.value
    renderOptions()
    select.value = selected
    void load()
  })
}
