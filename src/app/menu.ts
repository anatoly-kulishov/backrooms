import { bindDialogs, showDialog } from './dialogs'
import { titleChoice } from './run-choice'
import { t, tFormat } from './i18n'
import { campaignSelection, dailySeed } from './campaign'
import { levelLeads, levelName } from './campaign-view'
import { currentRunResult, hasNextLevel, runTime } from './run-view'
import { isSurvival, readSurvivalBest } from './survival'
import { bindActionCode, keyLabel, loadKeyBindings } from './keybindings'

export type MenuMode = 'title' | 'pause' | 'over' | 'complete'

const root = document.documentElement
const portrait = matchMedia('(orientation: portrait)')
const stageEndings = {
  level1: 'level1EndingLead', level2: 'level2EndingLead', poolrooms: 'poolroomsEndingLead', level3: 'level3EndingLead', level4: 'level4EndingLead',
} as const
const stageReturnLeads = {
  level1: 'level1ReturnLead', level2: 'level2ReturnLead', poolrooms: 'poolroomsReturnLead', level3: 'level3ReturnLead', level4: 'level4ReturnLead',
} as const
let resumeOnRotate = false
let pauseSeconds: number | undefined

function menu() {
  return document.querySelector('main')!
}

function playButton() {
  return menu().querySelector<HTMLButtonElement>('#play')!
}

export function setPauseTime(seconds: number | undefined) {
  pauseSeconds = seconds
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
  const selection = campaignSelection()
  const { levelId } = selection
  const survival = isSurvival(new URL(location.href).searchParams)
  const { progress, continuing, selectedSeed } = titleChoice(selection, root.classList.contains('played'))
  const selectionNote = document.getElementById('selection-note')!
  const day = selectedSeed === dailySeed()
  const survivalBest = survival ? readSurvivalBest() : undefined
  selectionNote.hidden = mode !== 'title' || (survival && !survivalBest)
  if (!selectionNote.hidden) {
    selectionNote.textContent = survival
      ? tFormat('survivalNote', { time: runTime(survivalBest!.elapsed) })
      : continuing && progress
        ? tFormat('checkpointNote', { time: runTime(progress.elapsed) })
        : day && selectedSeed !== undefined
          ? tFormat('dailyNote', { seed: selectedSeed })
          : root.classList.contains('touch')
            ? t('touchHelp')
            : (() => {
                loadKeyBindings()
                const move = (['forward', 'left', 'back', 'right'] as const)
                  .map(action => keyLabel(bindActionCode(action))).join(' ')
                return tFormat('desktopHelp', { move, use: keyLabel(bindActionCode('use')) })
              })()
  }
  const result = currentRunResult()
  const finished = mode === 'over' || mode === 'complete'
  const realExit = mode === 'complete' && result?.realExit === true
  const prologue = root.classList.contains('in-prologue')
  if (mode === 'pause') {
    title.textContent = t('paused')
    playLabel.textContent = t('resume')
  } else if (mode === 'over') {
    title.textContent = t('found')
    playLabel.textContent = t(survival ? 'tryAgain' : 'newRun')
  } else if (mode === 'complete') {
    title.textContent = t(realExit ? 'realityEndingTitle' : levelId === 'level0' ? 'endingTitle' : 'stageComplete')
    playLabel.textContent = t('newRun')
  } else {
    if (levelId === 'level0') {
      const prefix = document.createElement('span')
      prefix.textContent = 'THE '
      title.replaceChildren(prefix, 'BACKROOMS')
    } else title.textContent = levelName(levelId)
    playLabel.textContent = t(survival ? 'survivalStart' : continuing ? 'continueRun' : 'enter')
  }
  if (kicker) {
    kicker.hidden = !finished && mode !== 'pause'
    kicker.textContent = mode === 'pause'
      ? (prologue ? t('prologueName') : survival ? t('survival') : levelName(levelId))
      : finished ? t(mode === 'complete' ? 'resultCompleteKicker' : 'resultOverKicker') : ''
  }
  const objective = [
    document.getElementById('objective-current')?.textContent?.trim(),
    document.getElementById('objective-count')?.textContent?.trim(),
  ].filter(Boolean).join(' · ')
  if (tagline) {
    tagline.textContent = survival
      ? mode === 'over' ? t('survivalOverLead') : mode === 'pause' ? t('survivalLead') : t('survivalLead')
      : mode === 'pause'
        ? (prologue ? t('prologueIntro') : objective || t(levelLeads[levelId]))
        : mode === 'complete'
          ? t(realExit ? (levelId === 'level0' ? 'realityEndingLead' : stageReturnLeads[levelId]) : levelId === 'level0' ? 'endingLead' : stageEndings[levelId])
          : mode === 'over' ? t('overLead')
            : t(levelLeads[levelId])
  }
  const pauseMeta = document.getElementById('pause-meta')!
  pauseMeta.hidden = mode !== 'pause' || pauseSeconds === undefined
  if (!pauseMeta.hidden) {
    pauseMeta.textContent = `${t('statTime')} ${runTime(pauseSeconds ?? 0)}`
  }
  if (summary) summary.hidden = !finished
  if (recordNote) recordNote.hidden = !finished || !recordNote.textContent
  if (leave) leave.hidden = mode === 'title' && !survival
  const build = menu().querySelector<HTMLElement>('.build > span')
  if (build) build.textContent = mode === 'title' && levelId === 'level0' ? t('build') : t('brand')
  document.getElementById('run-details')!.hidden = !finished || !result || Boolean(result?.survival)
  document.getElementById('show-controls')!.hidden = finished
  document.getElementById('show-settings')!.hidden = finished
  document.getElementById('show-journal')!.hidden = mode === 'title' || survival
  document.getElementById('show-levels')!.hidden = mode !== 'title' || survival
  document.getElementById('restart-level')!.hidden = mode !== 'pause' || survival
  document.getElementById('skip-prologue')!.hidden = mode !== 'pause' || survival || !root.classList.contains('in-prologue')
  document.getElementById('show-leaderboard')!.hidden = (mode !== 'title' && mode !== 'pause') || survival
  document.getElementById('continue-run')!.hidden = mode !== 'title' || survival || !progress || continuing
  document.getElementById('new-run')!.hidden = mode !== 'title' || survival || !continuing
  document.getElementById('same-seed')!.hidden = !finished || !result || survival
  document.getElementById('survival')!.hidden = survival || mode !== 'title'
  const next = finished && hasNextLevel()
  nextLevel.hidden = !next
  menu().dataset.next = String(next)
  document.getElementById('export-report')!.hidden = !finished || !result || survival
  document.getElementById('share-result')!.hidden = !finished || !result || survival
  document.getElementById('daily-run')!.hidden = mode !== 'title' || survival || (day && !continuing)
}

export function setMenuMode(mode: MenuMode) {
  menu().dataset.mode = mode
  document.getElementById('share-status')!.replaceChildren()
  refreshMenuLabels()
  if (!menu().hidden) {
    menu().scrollTop = 0
    const primary = menu().querySelector<HTMLButtonElement>('#next-level:not([hidden])') ?? playButton()
    primary.focus()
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
  root.classList.add('need-rotate')
  showDialog(document.querySelector<HTMLDialogElement>('#rotate')!, playButton())
}

export function clearLandscapeAsk(restoreFocus = true) {
  resumeOnRotate = false
  root.classList.remove('need-rotate')
  const dialog = document.querySelector<HTMLDialogElement>('#rotate')!
  if (dialog.open) dialog.close()
  if (restoreFocus && !menu().hidden) playButton().focus()
}

export function bindLeave(leave: () => void) {
  menu().querySelector('#leave')?.addEventListener('click', leave)
}

export function closeMenuChrome() {
  const dialog = document.querySelector<HTMLDialogElement>('dialog[open]:not(#rotate)')
  if (dialog) {
    dialog.close()
    return true
  }
  return false
}

export function bindMenuChrome() {
  bindDialogs()
  const toggle = document.getElementById('settings-toggle')!
  const menuButton = document.getElementById('show-settings')!
  const badge = document.getElementById('network-badge')!
  const openers = [toggle, menuButton, badge]
  const panel = document.querySelector<HTMLDialogElement>('#settings-panel')!
  let lastOpener: HTMLElement = toggle
  for (const opener of openers) {
    opener.addEventListener('click', () => {
      lastOpener = opener
      panel.hidden = false
      for (const node of openers) node.setAttribute('aria-expanded', 'true')
      showDialog(panel, opener, panel.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ?? document.getElementById('settings-close')!)
    })
  }
  document.getElementById('settings-close')!.addEventListener('click', () => panel.close())
  panel.addEventListener('close', () => {
    panel.hidden = true
    for (const node of openers) node.setAttribute('aria-expanded', 'false')
    if (document.activeElement === document.body) lastOpener.focus()
  })
}

/** First portrait Start game tap may start after the turn. Pause resume waits for a new tap. */
export function bindLandscapeResume(start: () => void) {
  portrait.addEventListener('change', () => {
    if (portrait.matches || !root.classList.contains('need-rotate')) return
    const resume = resumeOnRotate
    clearLandscapeAsk(!resume)
    if (resume && !menu().hidden) start()
  })
}
