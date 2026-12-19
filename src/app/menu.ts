import { t } from './i18n'

export type MenuMode = 'title' | 'pause' | 'over' | 'complete'

const root = document.documentElement
const portrait = matchMedia('(orientation: portrait)')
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
  const tagline = menu().querySelector<HTMLElement>('.tagline')
  const playLabel = menu().querySelector('[data-play-label]')!
  const leave = menu().querySelector<HTMLButtonElement>('#leave')
  const stats = menu().querySelector<HTMLElement>('#run-stats')
  const recordNote = menu().querySelector<HTMLElement>('#record-note')
  if (mode === 'pause') {
    title.textContent = t('paused')
    playLabel.textContent = t('resume')
  } else if (mode === 'over') {
    title.textContent = t('found')
    playLabel.textContent = t('tryAgain')
  } else if (mode === 'complete') {
    title.textContent = t('endingTitle')
    playLabel.textContent = t('runAgain')
  } else {
    title.textContent = 'THE BACKROOMS'
    playLabel.textContent = t('enter')
  }
  if (tagline) {
    tagline.textContent = mode === 'complete' ? t('endingLead')
      : mode === 'over' ? t('overLead')
        : t('tagline')
  }
  if (stats) stats.hidden = mode !== 'complete'
  if (recordNote) recordNote.hidden = mode !== 'complete'
  if (leave) leave.hidden = mode === 'title'
}

export function setMenuMode(mode: MenuMode) {
  menu().dataset.mode = mode
  refreshMenuLabels()
  if (!menu().hidden && mode !== 'title') playButton().focus({ preventScroll: true })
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
  const changelog = document.querySelector<HTMLDialogElement>('#changelog[open]')
  if (changelog) {
    changelog.close()
    return true
  }
  const onboard = document.querySelector<HTMLDialogElement>('#controls-onboard[open]')
  if (onboard) {
    onboard.close()
    return true
  }
  const settings = menu().querySelector<HTMLElement>('#settings-panel:not([hidden])')
  const toggle = menu().querySelector<HTMLButtonElement>('#settings-toggle')
  if (settings && toggle) {
    toggle.click()
    toggle.focus()
    return true
  }
  const controls = menu().querySelector<HTMLDetailsElement>('.controls-menu[open]')
  if (!controls) return false
  controls.open = false
  controls.querySelector('summary')?.focus()
  return true
}

/** Compact sound settings popover in the top bar. */
export function bindMenuChrome() {
  const toggle = menu().querySelector<HTMLButtonElement>('#settings-toggle')
  const panel = menu().querySelector<HTMLElement>('#settings-panel')
  const controls = menu().querySelector<HTMLDetailsElement>('.controls-menu')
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
    if (controls?.open && !controls.contains(target)) controls.open = false
  })
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    if (!panel.hidden) {
      close()
      toggle.focus()
      return
    }
    if (controls?.open) {
      controls.open = false
      controls.querySelector('summary')?.focus()
    }
  })
  play?.addEventListener('click', () => {
    close()
    if (controls) controls.open = false
  })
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
