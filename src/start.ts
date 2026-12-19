import { Mixer } from './app/audio'
import { bindChangelog } from './app/changelog-ui'
import { bindLanguageControls, t } from './app/i18n'
import { bindMenuChrome } from './app/menu'
import { mark } from './app/ready'
import barlowUrl from '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2?url'

bindLanguageControls()
bindChangelog()
bindMenuChrome()
document.querySelector('[data-play-label]')!.textContent = t('enter')

const loading = document.querySelector<HTMLElement>('#loading')!
const splashShownAt = performance.now()
const SPLASH_MIN_MS = 2200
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

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(error => {
      console.warn('Service worker unavailable', error)
    })
  }, { once: true })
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

async function splashPainted() {
  // Optional splash art should never prevent the game from starting.
  await Promise.all([
    loading.querySelector('img')!.decode().catch(() => {}),
    fontsReady,
  ])
  await new Promise(requestAnimationFrame)
}

function startLoaderLoop() {
  const loop = loading.querySelector<HTMLVideoElement>('video.loading-loop')
  if (!loop || !loading.isConnected) return
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (connection?.saveData) return
  const reveal = () => {
    if (loading.isConnected) loop.classList.add('ready')
  }
  loop.addEventListener('playing', reveal, { once: true })
  loop.load()
  loop.play().catch(() => {})
}

async function start() {
  mark('boot')
  const audio = new Mixer()
  mark('mode-import')
  const game = import('./level0/main').then(({ level0Main }) => level0Main(audio))
  const splash = splashPainted()
  splash.then(startLoaderLoop).catch(() => {})
  await Promise.all([splash, game, audio.load(), document.fonts.ready])
  // Let the opening still and loop breathe even on a warm cache.
  const remaining = SPLASH_MIN_MS - (performance.now() - splashShownAt)
  if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining))
  mark('menu-ready')

  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await loading.animate({ opacity: [1, 0] }, { duration: 420, easing: 'ease-out', fill: 'forwards' }).finished
  }
  play.disabled = false
}

start().catch(error => {
  document.querySelector('#error')!.textContent = t('loadError')
  console.error(error)
}).finally(() => {
  loading.querySelector('video')?.pause()
  loading.remove()
  menu.inert = false
  menu.removeAttribute('aria-hidden')
})
