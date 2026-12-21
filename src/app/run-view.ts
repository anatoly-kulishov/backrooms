import { showDialog } from './dialogs'
import type { CampaignLevel, LoreEntryId, RunBadge, RunHUD, RunLogEntry, RunResult, RunSignal } from '../shared/run-report'
import { campaignSelection, clearCampaignProgress, isLevelUnlocked, nextCampaignLevel, rememberCampaignRecord, unlockNextLevel } from './campaign'
import { queueRunSubmission } from './cloud'
import { getLang, t, tFormat, type CopyKey } from './i18n'
import { readBestRun } from './record'
import { readSurvivalBest, saveSurvivalBest } from './survival'
import { isLevelVisible } from './content-flags'

const signalNames: Record<RunSignal, CopyKey> = { stop: 'signalStop', voice: 'signalVoice', screen: 'signalScreen' }
const badgeNames: Record<RunBadge, CopyKey> = {
  unseen: 'badgeUnseen', explorer: 'badgeExplorer', observer: 'badgeObserver', runner: 'badgeRunner', returned: 'badgeReturned',
}
export function badgeLabel(badge: RunBadge) { return t(badgeNames[badge]) }
const placeNames = { start: 'placeStart', north: 'placeNorth', service: 'placeService', wing: 'placeWing' } as const
const loreCopy: Record<LoreEntryId, { title: CopyKey; body: CopyKey }> = {
  'async-log': { title: 'loreAsyncTitle', body: 'loreAsyncBody' },
  'meg-notice': { title: 'loreMegTitle', body: 'loreMegBody' },
  diary: { title: 'loreDiaryTitle', body: 'loreDiaryBody' },
  'vhs-tape': { title: 'loreTapeTitle', body: 'loreTapeBody' },
  'almond-water': { title: 'loreAlmondTitle', body: 'loreAlmondBody' },
}
import { levelMeta } from './level-registry'
const stageDevices: Record<Exclude<CampaignLevel, 'level0'>, Record<string, CopyKey>> = {
  level1: { light: 'stageLight', gate: 'stageGate', lift: 'stageLift' },
  level2: { valve: 'stageValve', exhaust: 'stageExhaust' },
  poolrooms: { drain: 'stageDrain' },
  level3: { pump: 'stagePump', fan: 'stageFan' },
  level4: { light: 'stageLight', fan: 'stageFan', lift: 'stageLift' },
}

let state: RunHUD | undefined
let result: RunResult | undefined
let bestElapsed: number | undefined
let record = false

function show(id: string, value: string) {
  const node = document.getElementById(id)
  if (node && node.textContent !== value) node.textContent = value
}

export function stageTask(levelId: Exclude<CampaignLevel, 'level0'>, next: Pick<RunHUD, 'phase' | 'stage'>): CopyKey {
  if (next.phase === 'hunt') return 'objectiveHunt'
  if (next.stage?.ready) return 'stageReady'
  if (levelId === 'level1') {
    const active = next.stage?.active ?? []
    const gate = active.includes('gate')
    const lift = active.includes('lift')
    const full = active.length >= 2
    if (!gate && full) return 'stageLevel1FreeGate'
    if (gate && !lift && full) return 'stageLevel1FreeLift'
    if (!gate) return 'stageLevel1Gate'
    if (!lift) return 'stageLevel1Lift'
  }
  return levelMeta(levelId).goal
}

export function runTime(seconds: number, precision = false) {
  const minutes = Math.floor(seconds / 60)
  const whole = Math.floor(seconds % 60)
  const clock = `${String(minutes).padStart(2, '0')}:${String(whole).padStart(2, '0')}`
  if (!precision) return clock
  const separator = getLang() === 'ru' ? ',' : '.'
  return `${clock}${separator}${String(Math.floor(seconds * 100) % 100).padStart(2, '0')}`
}

export function renderRunHUD(next: RunHUD) {
  state = next
  const objective = document.getElementById('objective')!
  if (next.survival) {
    objective.hidden = true
    return
  }
  const current = document.getElementById('objective-current')!
  const count = document.getElementById('objective-count')!
  let task: CopyKey
  let summary: string
  if (next.levelId === 'level0') {
    task = next.phase === 'hunt' ? 'objectiveHunt' : next.signals.length < 2
      ? 'objectiveExplore' : !next.sealed ? 'objectiveSeal' : !next.radio || !next.crt
        ? 'objectiveActivate' : 'objectiveEnter'
    if (task === 'objectiveExplore' && next.signals.includes('voice') && !next.signals.includes('screen')) {
      task = 'voiceRecordedGoal'
    }
    summary = next.signals.length > 2 ? t('allSignals') : tFormat('objectiveSignals', { count: next.signals.length })
  } else {
    task = stageTask(next.levelId, next)
    const devices = stageDevices[next.levelId]
    const power = next.levelId === 'level1'
      ? `${tFormat('stagePower', { used: next.stage?.active.length ?? 0 })} · `
      : ''
    summary = power + Object.entries(devices).map(([id, name]) =>
      `${t(name)} ${next.stage?.active.includes(id) ? '✓' : '○'}`,
    ).join(' · ')
  }
  const timer = document.getElementById('objective-timer')!
  const seconds = next.stage?.seconds
  timer.hidden = seconds === undefined
  if (seconds !== undefined) show('objective-timer', tFormat('stageTimeLeft', { seconds: Math.max(0, Math.ceil(seconds)) }))
  show('objective-current', t(task))
  show('objective-count', summary)
  objective.dataset.state = next.phase === 'hunt' ? 'hunt'
    : next.levelId !== 'level0' && next.stage?.ready ? 'ready' : 'active'
  objective.dataset.urgent = String(Boolean(next.stage?.seconds !== undefined &&
    next.stage.seconds <= 15 && !next.stage.ready))
  if (objective.hidden) objective.hidden = false
  if (current.hidden) current.hidden = false
  if (count.hidden) count.hidden = false
}

function displayResult() {
  if (!result) return
  const list = document.getElementById('run-badges')!
  const number = new Intl.NumberFormat(getLang())
  show('stat-time', runTime(result.elapsed, true))
  show('stat-rooms', number.format(result.rooms))
  show('stat-events', number.format(result.events))
  show('stat-chases', number.format(result.chases))
  show('stat-escapes', number.format(result.escapes))
  show('stat-anomalies', number.format(result.anomalies))
  show('stat-best', bestElapsed !== undefined ? runTime(bestElapsed, true) : t('resultNone'))
  const survival = Boolean(result.survival)
  const statRows = typeof document.querySelectorAll === 'function'
    ? document.querySelectorAll<HTMLElement>('#run-stats [data-stat]')
    : []
  for (const row of statRows) {
    row.hidden = survival && row.dataset.stat !== 'rooms' && row.dataset.stat !== 'chases'
  }
  const signals = result.signals.map(signal => t(signalNames[signal])).join(' → ')
  show('run-signals', `${t('resultSignals')} · ${signals || t('resultNone')}`)
  document.getElementById('run-signals')!.hidden = result.levelId !== 'level0' || survival
  const classic = !survival && result.levelId === 'level0' && readBestRun()
  document.getElementById('classic-record')!.hidden = !classic
  if (classic) show('classic-record', tFormat('classicRecord', { time: runTime(classic.elapsed) }))
  show('record-note', record ? t('newRecord') : '')
  list.hidden = survival
  list.replaceChildren(...(survival ? [] : result.badges.map(badge => {
    const element = document.createElement('li')
    element.textContent = badgeLabel(badge)
    return element
  })))
}

export function renderRunResult(value: RunResult, persist = true) {
  result = value
  state = value
  if (value.survival) {
    const saved = persist ? saveSurvivalBest({
      elapsed: value.elapsed,
      rooms: value.rooms,
      chases: value.chases,
    }) : undefined
    bestElapsed = (saved?.best ?? readSurvivalBest())?.elapsed
    record = saved?.isRecord ?? false
    displayResult()
    return
  }
  const saved = persist ? rememberCampaignRecord(value) : undefined
  bestElapsed = saved?.best?.elapsed
  record = saved?.isRecord ?? false
  if (persist && value.outcome === 'escaped') {
    clearCampaignProgress(value.levelId)
    unlockNextLevel(value.levelId)
  }
  if (persist) queueRunSubmission(value)
  displayResult()
}

export function currentRunResult() { return result }

function displayJournal() {
  const list = document.getElementById('journal-entries')!
  const entries = state?.log ?? []
  const records = (state?.lore ?? []).map(id => {
    const item = loreCopy[id]
    const line = document.createElement('li')
    line.className = 'journal-record'
    const title = document.createElement('strong')
    title.textContent = t(item.title)
    const body = document.createElement('p')
    body.textContent = t(item.body)
    line.append(title, body)
    return line
  })
  const recordList = document.getElementById('journal-lore')!
  const recordTitle = document.getElementById('journal-lore-title')!
  recordList.replaceChildren(...records)
  recordList.hidden = recordTitle.hidden = records.length === 0
  const entry = (item: RunLogEntry) => {
    const line = document.createElement('li')
    const stamp = document.createElement('time')
    const text = document.createElement('span')
    stamp.textContent = runTime(item.at)
    const parts: string[] = [t(item.event)]
    if (item.place) parts.push(t(placeNames[item.place]))
    if (item.direction) parts.push(item.direction)
    text.textContent = parts.join(' · ')
    line.append(stamp, text)
    return line
  }
  document.getElementById('journal-empty')!.hidden = entries.length > 0 || records.length > 0
  list.replaceChildren(...entries.map(entry))
  const journal = document.getElementById('journal')
  if (journal) {
    let hints = journal.querySelector<HTMLElement>('#journal-being-hints')
    if (!hints) {
      hints = document.createElement('p')
      hints.id = 'journal-being-hints'
      hints.className = 'controls-card-goal'
      document.getElementById('journal-empty')?.after(hints)
    }
    hints.textContent = t(levelMeta(campaignSelection().levelId).beingHint)
  }
}

export function hasNextLevel() {
  if (result?.survival) return false
  const next = result?.outcome === 'escaped' && nextCampaignLevel(result.levelId)
  return Boolean(next && isLevelVisible(next) && isLevelUnlocked(next))
}

export function bindRunView() {
  const journal = document.querySelector<HTMLDialogElement>('#journal')!
  document.getElementById('show-journal')!.addEventListener('click', () => {
    displayJournal()
    showDialog(journal, document.getElementById('show-journal')!, document.getElementById('journal-title')!)
  })
  document.addEventListener('backrooms:lang', () => {
    if (state) renderRunHUD(state)
    displayResult()
    if (journal.open) displayJournal()
  })
  const share = document.getElementById('share-result')!
  const status = document.getElementById('share-status')!
  let clearStatus: number | undefined
  document.addEventListener('backrooms:lang', () => status.replaceChildren())
  share.addEventListener('click', async () => {
    if (!result) return
    const url = new URL(location.href)
    url.search = ''
    url.hash = ''
    url.searchParams.set('level', result.levelId)
    url.searchParams.set('seed', String(result.seed))
    clearTimeout(clearStatus)
    status.textContent = ''
    try {
      await navigator.clipboard.writeText(url.href)
      status.textContent = t('shareCopied')
      clearStatus = window.setTimeout(() => { status.textContent = '' }, 2400)
    } catch {
      const field = document.createElement('input')
      field.readOnly = true
      field.value = url.href
      field.setAttribute('aria-label', t('shareRun'))
      status.replaceChildren(t('shareManual'), field)
      field.focus()
      field.select()
    }
  })
}

export function onExportReport(get: () => RunResult | undefined) {
  document.getElementById('export-report')!.onclick = () => {
    const value = get()
    if (!value) return
    const file = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = `backrooms-${value.levelId}-${value.seed}.json`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
