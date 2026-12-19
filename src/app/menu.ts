import { t } from './i18n'

export type MenuMode = 'title' | 'pause' | 'over'

const root = document.documentElement
const portrait = matchMedia('(orientation: portrait)')
let resumeOnRotate = false

function menu() {
  return document.querySelector('main')!
}

function playButton() {
  return menu().querySelector<HTMLButtonElement>('#play')!
}

export function refreshMenuLabels() {
  const mode = (menu().dataset.mode as MenuMode | undefined) ?? 'title'
  const title = menu().querySelector('h1')!
  const playLabel = menu().querySelector('[data-play-label]')!
  const leave = menu().querySelector<HTMLButtonElement>('#leave')
  if (mode === 'pause') {
    title.textContent = t('paused')
    playLabel.textContent = t('resume')
  } else if (mode === 'over') {
    title.textContent = t('found')
    playLabel.textContent = t('tryAgain')
  } else {
    title.textContent = 'THE BACKROOMS'
    playLabel.textContent = t('enter')
  }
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
  root.classList.add('need-rotate')
}

export function clearLandscapeAsk() {
  resumeOnRotate = false
  root.classList.remove('need-rotate')
}

export function bindLeave(leave: () => void) {
  menu().querySelector('#leave')?.addEventListener('click', leave)
}

/** First portrait Enter may start after the turn. Pause resume waits for a new tap. */
export function bindLandscapeResume(start: () => void) {
  document.querySelector('#rotate-back')?.addEventListener('click', () => clearLandscapeAsk())
  portrait.addEventListener('change', () => {
    if (portrait.matches || !root.classList.contains('need-rotate')) return
    const resume = resumeOnRotate
    clearLandscapeAsk()
    if (resume && !menu().hidden) start()
  })
}

document.addEventListener('backrooms:lang', () => refreshMenuLabels())
