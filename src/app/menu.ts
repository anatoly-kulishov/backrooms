import { t } from './i18n'
import { campaignSelection, readCampaignProgress } from './campaign'
import { levelLeads, levelName } from './campaign-view'
import { currentRunResult, hasNextLevel } from './run-view'

export type MenuMode = 'title' | 'pause' | 'over' | 'complete'

const root = document.documentElement
const portrait = matchMedia('(orientation: portrait)')
const stageEndings = {
  level1: 'level1EndingLead', poolrooms: 'poolroomsEndingLead', level3: 'level3EndingLead',
} as const
let resumeOnRotate = false
let previousFocus: HTMLElement | null = null

function menu() {
  return document.querySelector('main')!
}

function playButton() {
  return menu().querySelector<HTMLButtonElement>('#play')!
}

export function refreshMenuLabels() {
  const mode = (menu().dataset.mode as MenuMode | undefined) ?? 'title'
  const title = menu().querySelector('h1')!
  const kicker = menu().querySelector<HTMLElement>('#result-kicker')
  const tagline = menu().querySelector<HTMLElement>('.tagline')
  const playLabel = menu().querySelector('[data-play-label]')!
  const leave = menu().querySelector<HTMLButtonElement>('#leave')
  const summary = menu().querySelector<HTMLElement>('#run-summary')
  const recordNote = menu().querySelector<HTMLElement>('#record-note')
  const nextLevel = menu().querySelector<HTMLButtonElement>('#next-level')!
  const { levelId, resume } = campaignSelection()
  const progress = readCampaignProgress(levelId)
  const result = currentRunResult()
  const finished = mode === 'over' || mode === 'complete'
  if (mode === 'pause') {
    title.textContent = t('paused')
    playLabel.textContent = t('resume')
  } else if (mode === 'over') {
    title.textContent = t('found')
    playLabel.textContent = t('newRun')
  } else if (mode === 'complete') {
    title.textContent = t(levelId === 'level0' ? 'endingTitle' : 'stageComplete')
    playLabel.textContent = t('newRun')
  } else {
    title.textContent = levelId === 'level0' ? 'THE BACKROOMS' : levelName(levelId)
    playLabel.textContent = t(resume && progress ? 'continueRun' : progress ? 'newRun' : 'enter')
  }
  if (kicker) {
    kicker.hidden = !finished
    kicker.textContent = finished ? t(mode === 'complete' ? 'resultCompleteKicker' : 'resultOverKicker') : ''
  }
  if (tagline) {
    tagline.textContent = mode === 'complete' ? t(levelId === 'level0' ? 'endingLead' : stageEndings[levelId])
      : mode === 'over' ? t('overLead')
        : t(levelLeads[levelId])
  }
  if (summary) summary.hidden = !finished
  if (recordNote) recordNote.hidden = !finished || !recordNote.textContent
  if (leave) leave.hidden = mode === 'title'
  const build = menu().querySelector<HTMLElement>('.build > span')
  if (build) build.textContent = mode === 'title' && levelId === 'level0' ? t('build') : t('brand')
  document.getElementById('run-details')!.hidden = !finished || !result
  document.getElementById('show-controls')!.hidden = finished
  document.getElementById('show-journal')!.hidden = mode === 'title'
  document.getElementById('show-levels')!.hidden = mode !== 'title'
  document.getElementById('show-leaderboard')!.hidden = mode !== 'title' && mode !== 'pause'
  document.getElementById('continue-run')!.hidden = mode !== 'title' || !progress || resume
  document.getElementById('new-run')!.hidden = mode !== 'title' || !resume
  document.getElementById('same-seed')!.hidden = !finished || !result
  const next = finished && hasNextLevel()
  nextLevel.hidden = !next
  menu().dataset.next = String(next)
  document.getElementById('export-report')!.hidden = mode === 'title' || (finished && !result)
  document.getElementById('share-result')!.hidden = !finished || !result
  document.getElementById('daily-run')!.hidden = mode !== 'title'
}

export function setMenuMode(mode: MenuMode) {
  menu().dataset.mode = mode
  refreshMenuLabels()
  if (!menu().hidden && mode !== 'title') {
    const primary = menu().querySelector<HTMLButtonElement>('#next-level:not([hidden])') ?? playButton()
    primary.focus({ preventScroll: true })
  }
}

export function markPlayed() {
  root.classList.add('played')
}

export function isPortraitTouch() {
  return root.classList.contains('touch') && portrait.matches
}

export function askLandscape(autoStart = false) {
  resumeOnRotate = autoStart
  const active = document.activeElement
  previousFocus = active instanceof HTMLElement ? active : null
  root.classList.add('need-rotate')
  document.querySelector<HTMLButtonElement>('#rotate-back')?.focus({ preventScroll: true })
}

export function clearLandscapeAsk(restoreFocus = true) {
  resumeOnRotate = false
  root.classList.remove('need-rotate')
  const restore = previousFocus?.isConnected
    ? previousFocus
    : menu().querySelector<HTMLButtonElement>('#play')
  previousFocus = null
  if (restoreFocus && !menu().hidden) restore?.focus({ preventScroll: true })
}

export function bindLeave(leave: () => void) {
  menu().querySelector('#leave')?.addEventListener('click', leave)
}

export function closeMenuChrome() {
  const dialog = document.querySelector<HTMLDialogElement>('dialog[open]')
  if (dialog) {
    dialog.close()
    return true
  }
  const settings = menu().querySelector<HTMLElement>('#settings-panel:not([hidden])')
  const toggle = menu().querySelector<HTMLButtonElement>('#settings-toggle')
  if (settings && toggle) {
    toggle.click()
    toggle.focus()
    return true
  }
  return false
}

/** Compact sound settings popover in the top bar. */
export function bindMenuChrome() {
  const toggle = menu().querySelector<HTMLButtonElement>('#settings-toggle')
  const panel = menu().querySelector<HTMLElement>('#settings-panel')
  const play = menu().querySelector<HTMLButtonElement>('#play')
  if (!toggle || !panel) return
  const close = () => {
    if (panel.hidden) return
    panel.hidden = true
    toggle.setAttribute('aria-expanded', 'false')
  }
  const open = () => {
    panel.hidden = false
    toggle.setAttribute('aria-expanded', 'true')
  }
  toggle.addEventListener('click', () => {
    if (panel.hidden) open()
    else close()
  })
  document.addEventListener('pointerdown', event => {
    const target = event.target as Node
    if (!panel.hidden && !panel.contains(target) && !toggle.contains(target)) close()
  })
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    if (!panel.hidden) {
      close()
      toggle.focus()
      return
    }
  })
  play?.addEventListener('click', close)
}

/** First portrait Start game tap may start after the turn. Pause resume waits for a new tap. */
export function bindLandscapeResume(start: () => void) {
  document.querySelector('#rotate-back')?.addEventListener('click', () => clearLandscapeAsk())
  portrait.addEventListener('change', () => {
    if (portrait.matches || !root.classList.contains('need-rotate')) return
    const resume = resumeOnRotate
    clearLandscapeAsk(!resume)
    if (resume && !menu().hidden) start()
  })
}

document.addEventListener('backrooms:lang', () => refreshMenuLabels())
