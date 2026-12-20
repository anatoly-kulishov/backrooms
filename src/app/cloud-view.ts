import type { CampaignLevel } from '../shared/run-report'
import { campaignLevels, campaignSelection, isLevelUnlocked, travelToLevel } from './campaign'
import {
  cloudEnabled, cloudStatus, fetchLeaderboard, fetchPlayerStats, onCloudStatus, playerName,
  setPlayerName, syncCloud, type CloudStatus, type LeaderboardEntry, type PlayerStats,
} from './cloud'
import { getLang, t, tFormat, type CopyKey } from './i18n'
import { levelName } from './campaign-view'

const badgeKeys: Record<string, CopyKey> = {
  unseen: 'badgeUnseen',
  explorer: 'badgeExplorer',
  observer: 'badgeObserver',
  runner: 'badgeRunner',
}

const cloudKeys: Record<CloudStatus, CopyKey> = {
  disabled: 'cloudDisabled',
  connecting: 'cloudConnecting',
  ready: 'cloudReady',
  offline: 'cloudOffline',
  error: 'cloudError',
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const whole = Math.floor(seconds % 60)
  const hundredths = Math.floor(seconds * 100) % 100
  const separator = getLang() === 'ru' ? ',' : '.'
  return `${String(minutes).padStart(2, '0')}:${String(whole).padStart(2, '0')}${separator}${String(hundredths).padStart(2, '0')}`
}

export function bindCloudSettings() {
  const input = document.querySelector<HTMLInputElement>('#player-name')!
  const statusNode = document.querySelector<HTMLElement>('#cloud-status')!
  const button = document.querySelector<HTMLButtonElement>('#cloud-sync')!
  const badge = document.querySelector<HTMLButtonElement>('#network-badge')!
  const badgeLabel = document.querySelector<HTMLElement>('#network-badge-label')!
  const settingsToggle = document.querySelector<HTMLButtonElement>('#settings-toggle')!
  const enabled = cloudEnabled()
  input.value = playerName()
  input.disabled = !enabled
  button.hidden = !enabled
  input.addEventListener('change', () => { input.value = setPlayerName(input.value) })
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') input.blur()
  })
  const render = (state: CloudStatus = cloudStatus()) => {
    statusNode.dataset.state = state
    statusNode.textContent = t(cloudKeys[state])
    const networkIssue = enabled && (state === 'offline' || state === 'error')
    badge.hidden = !networkIssue
    settingsToggle.classList.toggle('has-network-issue', networkIssue)
    if (networkIssue) {
      badge.dataset.state = state
      badgeLabel.textContent = t(state === 'offline' ? 'networkOffline' : 'networkIssue')
      const hint = t('networkHint')
      badge.title = hint
      badge.setAttribute('aria-label', hint)
    }
  }
  onCloudStatus(render)
  document.addEventListener('backrooms:lang', () => render())
  badge.addEventListener('click', () => {
    if (settingsToggle.getAttribute('aria-expanded') !== 'true') settingsToggle.click()
  })
  button.addEventListener('click', async () => {
    button.disabled = true
    await syncCloud(true)
    button.disabled = false
  })
  render()
}

export function bindLeaderboardView() {
  const dialog = document.querySelector<HTMLDialogElement>('#leaderboard')!
  const select = dialog.querySelector<HTMLSelectElement>('#leaderboard-level')!
  const statsNode = dialog.querySelector<HTMLElement>('#leaderboard-stats')!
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

  function renderStats(stats: PlayerStats, level: CampaignLevel) {
    const overall = document.createElement('span')
    overall.textContent = tFormat('leaderboardStats', { runs: stats.runs, wins: stats.wins })
    const best = stats.best[level]
    const bestNode = document.createElement('span')
    bestNode.textContent = best === undefined
      ? t('leaderboardNoBest')
      : tFormat('leaderboardBest', { time: formatTime(best) })
    statsNode.replaceChildren(overall, bestNode)
    statsNode.hidden = stats.runs === 0 && stats.wins === 0
  }

  function renderEntries(entries: LeaderboardEntry[], level: CampaignLevel) {
    list.replaceChildren(...entries.map((entry, index) => {
      const item = document.createElement('li')
      if (entry.you) item.className = 'is-you'
      const rank = document.createElement('span')
      const body = document.createElement('span')
      const name = document.createElement('span')
      const details = document.createElement('span')
      const time = document.createElement('time')
      const replay = document.createElement('button')
      rank.className = 'leaderboard-rank'
      rank.textContent = `${index + 1}.`
      body.className = 'leaderboard-player'
      name.className = 'leaderboard-name'
      name.textContent = entry.name
      details.className = 'leaderboard-details'
      details.textContent = [`#${entry.seed}`, ...entry.badges.map(badge => badgeKeys[badge] ? t(badgeKeys[badge]) : badge)]
        .join(' · ')
      time.className = 'leaderboard-time'
      time.textContent = formatTime(entry.elapsed)
      time.dateTime = `PT${entry.elapsed.toFixed(3)}S`
      replay.type = 'button'
      replay.className = 'leaderboard-replay'
      replay.textContent = t('replaySeed')
      if (!isLevelUnlocked(level)) {
        replay.disabled = true
        replay.title = t('levelLocked')
      }
      replay.addEventListener('click', () => {
        if (!isLevelUnlocked(level)) return
        dialog.close()
        travelToLevel(level, entry.seed)
      })
      body.append(name, details)
      item.append(rank, body, time, replay)
      return item
    }))
  }

  async function load() {
    const currentRequest = ++request
    const level = select.value as CampaignLevel
    list.replaceChildren()
    statsNode.hidden = true
    status.hidden = false
    if (!cloudEnabled()) {
      status.textContent = t('leaderboardOffline')
      return
    }
    status.textContent = t('leaderboardLoading')
    try {
      const [entries, stats] = await Promise.all([fetchLeaderboard(level), fetchPlayerStats()])
      if (currentRequest !== request) return
      renderEntries(entries, level)
      renderStats(stats, level)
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
