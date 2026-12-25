import { showDialog } from './dialogs'
import { runTime } from './run-view'
import { GENERATOR_VERSION, type CampaignLevel } from '../../shared/run-report'
import { campaignSelection, isLevelUnlocked, readCampaignSnapshot, travelToLevel } from '../campaign/campaign'
import {
  cloudDisplayState, cloudEnabled, cloudPending, cloudStatus, fetchLeaderboard, fetchPlayerStats,
  onCloudPending, onCloudStatus, playerName, setPlayerName, syncCloud, type CloudStatus,
  type LeaderboardEntry, type PlayerStats,
} from '../campaign/cloud'
import { t, tFormat, type CopyKey } from '../content/i18n'
import { levelName } from './campaign-view'
import { campaignLevels } from '../campaign/level-registry'

const badgeKeys: Record<string, CopyKey> = {
  unseen: 'badgeUnseen',
  explorer: 'badgeExplorer',
  observer: 'badgeObserver',
  runner: 'badgeRunner',
  returned: 'badgeReturned',
  survivor: 'badgeSurvivor',
  veteran: 'badgeVeteran',
  wanderer: 'badgeWanderer',
}

const cloudKeys: Record<CloudStatus, CopyKey> = {
  disabled: 'cloudDisabled',
  connecting: 'cloudConnecting',
  ready: 'cloudReady',
  offline: 'cloudOffline',
  error: 'cloudError',
}

export function bindCloudSettings() {
  const input = document.querySelector<HTMLInputElement>('#player-name')!
  const statusNode = document.querySelector<HTMLElement>('#cloud-status')!
  const button = document.querySelector<HTMLButtonElement>('#cloud-sync')!
  const badge = document.querySelector<HTMLButtonElement>('#network-badge')!
  const badgeLabel = document.querySelector<HTMLElement>('#network-badge-label')!
  const settingsToggle = document.querySelector<HTMLButtonElement>('#settings-toggle')!
  const enabled = cloudEnabled()
  let savedName = playerName()
  let pending = cloudPending()
  const cleanName = () => input.value.trim().replace(/\s+/g, ' ').slice(0, 24)
  input.value = savedName
  input.disabled = !enabled
  button.hidden = !enabled
  input.addEventListener('input', () => render())
  input.addEventListener('change', () => {
    savedName = setPlayerName(input.value)
    input.value = savedName
    render()
  })
  input.addEventListener('keydown', event => {
    if (event.code === 'KeyM') event.stopPropagation()
    if (event.key === 'Enter' && !event.isComposing) button.focus()
  })
  const render = (state: CloudStatus = cloudStatus()) => {
    const dirty = cleanName() !== savedName
    const display = cloudDisplayState(state, enabled, dirty, pending)
    statusNode.dataset.state = display
    statusNode.textContent = display === 'unsaved'
      ? t('cloudUnsaved')
      : display === 'pending'
        ? t('cloudPending')
        : t(cloudKeys[state])
    const networkIssue = enabled && (state === 'offline' || state === 'error')
    badge.hidden = !networkIssue
    settingsToggle.classList.toggle('has-network-issue', networkIssue)
    if (networkIssue) {
      badge.dataset.state = state
      badgeLabel.textContent = t(state === 'offline' ? 'networkOffline' : 'networkIssue')
      const hint = t('networkHint')
      badge.title = hint
      badge.setAttribute('aria-label', `${badgeLabel.textContent}. ${hint}`)
    }
  }
  onCloudStatus(render)
  onCloudPending(value => {
    pending = value
    render()
  })
  document.addEventListener('backrooms:lang', () => render())
  button.addEventListener('click', async () => {
    if (button.getAttribute('aria-busy') === 'true') return
    button.setAttribute('aria-busy', 'true')
    try {
      await syncCloud(true)
    } finally {
      button.removeAttribute('aria-busy')
    }
  })
  render()
}

export function bindLeaderboardView() {
  const dialog = document.querySelector<HTMLDialogElement>('#leaderboard')!
  const select = dialog.querySelector<HTMLSelectElement>('#leaderboard-level')!
  const statsNode = dialog.querySelector<HTMLElement>('#leaderboard-stats')!
  const status = dialog.querySelector<HTMLElement>('#leaderboard-status')!
  const list = dialog.querySelector<HTMLOListElement>('#leaderboard-entries')!
  const empty = dialog.querySelector<HTMLElement>('#leaderboard-empty')!
  const emptyText = dialog.querySelector<HTMLElement>('#leaderboard-empty-text')!
  const loading = dialog.querySelector<HTMLElement>('#leaderboard-loading')!
  const retry = document.getElementById('leaderboard-retry')!
  let request = 0

  function renderEmpty(message: string) {
    emptyText.textContent = message
    list.hidden = true
    empty.hidden = false
    loading.hidden = true
    status.hidden = true
  }

  function renderLocalBest(level: CampaignLevel) {
    const best = readCampaignSnapshot().records[`${GENERATOR_VERSION}/${level}/normal`]
    statsNode.hidden = false
    statsNode.textContent = best?.outcome === 'escaped' && Number.isFinite(best.elapsed) && best.elapsed >= 0
      ? tFormat('localBest', { time: runTime(best.elapsed, true) }) : t('localNoBest')
  }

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
      : tFormat('leaderboardBest', { time: runTime(best, true) })
    statsNode.replaceChildren(overall, bestNode)
    statsNode.hidden = stats.runs === 0 && stats.wins === 0
  }

  function replayIcon(locked: boolean) {
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    icon.setAttribute('viewBox', '0 0 24 24')
    icon.setAttribute('aria-hidden', 'true')
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', locked
      ? 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z'
      : 'M8 5v14l11-7z')
    icon.append(path)
    return icon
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
      time.textContent = runTime(entry.elapsed, true)
      time.dateTime = `PT${entry.elapsed.toFixed(3)}S`
      replay.type = 'button'
      replay.className = 'leaderboard-replay'
      const locked = !isLevelUnlocked(level)
      replay.append(replayIcon(locked))
      if (locked) {
        replay.disabled = true
        replay.setAttribute('aria-label', t('levelLocked'))
        replay.title = t('levelLocked')
      } else {
        replay.setAttribute('aria-label', tFormat('replayPlayer', { name: entry.name, seed: entry.seed }))
        replay.title = tFormat('replayMapHint', { seed: entry.seed })
      }
      replay.addEventListener('click', () => {
        if (!isLevelUnlocked(level)) return
        dialog.close()
        travelToLevel(level, entry.seed)
      })
      const side = document.createElement('span')
      side.className = 'leaderboard-side'
      side.append(time, replay)
      body.append(name, details)
      item.append(rank, body, side)
      return item
    }))
  }

  async function load() {
    const currentRequest = ++request
    const level = select.value as CampaignLevel
    list.replaceChildren()
    list.hidden = true
    empty.hidden = true
    loading.hidden = true
    statsNode.hidden = true
    status.hidden = false
    retry.hidden = true
    if (!cloudEnabled()) {
      renderLocalBest(level)
      renderEmpty(t('leaderboardOffline'))
      return
    }
    status.hidden = true
    loading.hidden = false
    loading.setAttribute('aria-label', t('leaderboardLoading'))
    try {
      const [entries, stats] = await Promise.all([fetchLeaderboard(level), fetchPlayerStats()])
      if (currentRequest !== request) return
      loading.hidden = true
      status.hidden = false
      renderStats(stats, level)
      if (!entries.length) {
        renderEmpty(t('leaderboardEmpty'))
        return
      }
      renderEntries(entries, level)
      list.hidden = false
      status.textContent = ''
    } catch (error) {
      if (currentRequest !== request) return
      console.warn('Leaderboard unavailable', error)
      loading.hidden = true
      status.hidden = false
      renderLocalBest(level)
      status.textContent = t('leaderboardError')
      retry.hidden = false
    }
  }

  document.getElementById('show-leaderboard')!.addEventListener('click', () => {
    renderOptions()
    status.hidden = true
    list.replaceChildren()
    showDialog(dialog, document.getElementById('show-leaderboard')!, select)
    void load()
  })
  retry.addEventListener('click', () => { select.focus(); void load() })
  dialog.addEventListener('close', () => { request++ })
  select.addEventListener('change', () => { void load() })
  document.addEventListener('backrooms:lang', () => {
    if (!dialog.open) return
    const selected = select.value
    renderOptions()
    select.value = selected
    void load()
  })
}
