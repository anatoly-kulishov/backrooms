import { Mixer } from './audio'
import { bindLanguageControls, t } from './i18n'
import barlowUrl from '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2?url'

bindLanguageControls()
const playLabel = document.querySelector('[data-play-label]')!
playLabel.textContent = t('enter')
document.addEventListener('backrooms:lang', () => {
  const menu = document.querySelector('main')
  const title = menu?.querySelector('h1')
  const mode = menu?.dataset.mode
  if (mode === 'pause' && title) {
    title.textContent = t('paused')
    playLabel.textContent = t('resume')
  } else if (mode === 'over' && title) {
    title.textContent = t('found')
    playLabel.textContent = t('tryAgain')
  } else {
    playLabel.textContent = t('enter')
  }
})

const loading = document.querySelector<HTMLElement>('#loading')!
const menu = document.querySelector('main')!
const play = menu.querySelector<HTMLButtonElement>('#play')!
const coarse = matchMedia('(pointer: coarse)')
const setTouch = (enabled: boolean) => document.documentElement.classList.toggle('touch', enabled)
setTouch(coarse.matches)
coarse.addEventListener('change', () => {
  if (!menu.hidden) setTouch(coarse.matches)
})
// A laptop with a touchscreen can start with either input.
play.addEventListener('pointerdown', event => setTouch(event.pointerType === 'touch' || coarse.matches))

const query = new URLSearchParams(location.search)
const splashShot = query.has('splashShot')
const fastBoot = splashShot || query.has('being') || query.has('shot')

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(error => {
      console.warn('Service worker unavailable', error)
    })
  }, { once: true })
}

// Rotate which frame leads so refreshes cycle room → corridor → dim.
const pictures = Array.from(loading.querySelectorAll('img'))
try {
  const index = Number(sessionStorage.getItem('backrooms.splash')) || 0
  loading.prepend(...pictures.slice(index))
  sessionStorage.setItem('backrooms.splash', String((index + 1) % pictures.length))
} catch {
  // Storage may be disabled. Keep the default order.
}

function preloadSplashFont() {
  const reveal = () => document.documentElement.classList.add('fonts-ready')
  const link = document.createElement('link')
  link.rel = 'preload'
  link.as = 'font'
  link.type = 'font/woff2'
  link.crossOrigin = 'anonymous'
  link.href = barlowUrl
  document.head.append(link)
  const loaded = document.fonts.load('800 64px "Barlow Condensed"').then(reveal, reveal)
  // Never leave the mark invisible if Font Loading API stalls.
  window.setTimeout(reveal, 1200)
  return loaded
}

const fontsReady = preloadSplashFont()

async function minimumDisplay() {
  // Count from the first painted illustration, including on cached refreshes.
  // Optional splash art should never prevent the game from starting.
  await Promise.all([
    loading.querySelector('img')!.decode().catch(() => {}),
    fontsReady,
  ])
  await new Promise(requestAnimationFrame)
  // Capture mode skips the hold so scripts can shoot Level 0 immediately.
  await new Promise(resolve => setTimeout(resolve, fastBoot ? 200 : 2800))
}

async function start() {
  const audio = new Mixer()
  const game = import('./main').then(({ main }) => main(audio))
  await Promise.all([minimumDisplay(), game, audio.load(), document.fonts.ready])

  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await loading.animate({ opacity: [1, 0] }, { duration: 420, easing: 'ease-out', fill: 'forwards' }).finished
  }
  play.disabled = false
}

start().catch(error => {
  document.querySelector('#error')!.textContent = t('loadError')
  console.error(error)
}).finally(() => {
  loading.remove()
  menu.inert = false
  menu.removeAttribute('aria-hidden')
})
