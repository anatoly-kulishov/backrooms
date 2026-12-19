export type MenuMode = 'title' | 'pause' | 'over'

const root = document.documentElement
const portrait = matchMedia('(orientation: portrait)')

export function setMenuMode(mode: MenuMode) {
  document.querySelector('main')!.dataset.mode = mode
}

export function markPlayed() {
  root.classList.add('played')
}

export function isPortraitTouch() {
  return root.classList.contains('touch') && portrait.matches
}

export function askLandscape() {
  root.classList.add('need-rotate')
}

export function clearLandscapeAsk() {
  root.classList.remove('need-rotate')
}

/** After Enter/Resume in portrait, start as soon as the phone turns sideways. */
export function bindLandscapeResume(start: () => void) {
  document.querySelector('#rotate-back')?.addEventListener('click', () => clearLandscapeAsk())
  portrait.addEventListener('change', () => {
    if (portrait.matches || !root.classList.contains('need-rotate')) return
    clearLandscapeAsk()
    start()
  })
}
