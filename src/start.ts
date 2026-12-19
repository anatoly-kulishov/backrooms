import { setMobileAssets } from './app/assets'
import { bindChangelog } from './app/changelog-ui'
import { bindLanguageControls, t, type CopyKey } from './app/i18n'
import { enterImmersive } from './app/immersive'
import { bindMenuChrome, clearLandscapeAsk, closeMenuChrome } from './app/menu'
import { mark } from './app/ready'
import { connectTelegram, isTelegramEntry } from './app/telegram'
import { initialQuality, isSoftwareRenderer, parseQuality } from './app/view'
import { bindPreferenceControls } from './app/settings-ui'
import { bindControlsOnboarding, createTipRotator, deviceLoadingTips } from './app/onboarding'
import type { Mixer } from './app/audio'
import type { Level0Controller } from './level0/main'
import barlowUrl from '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2?url'

const telegram = isTelegramEntry(new URL(location.href), import.meta.env.VITE_TELEGRAM === '1')
const root = document.documentElement
const loading = document.querySelector<HTMLElement>('#loading')!
const splashShownAt = performance.now()
const SPLASH_MIN_MS = 2200
const menu = document.querySelector('main')!
const play = menu.querySelector<HTMLButtonElement>('#play')!
const error = document.querySelector<HTMLElement>('#error')!
const coarse = matchMedia('(pointer: coarse)')
const setTouch = (enabled: boolean) => root.classList.toggle('touch', enabled)
setTouch(coarse.matches)
coarse.addEventListener('change', () => {
  if (!menu.hidden) setTouch(coarse.matches)
})
// A laptop with a touchscreen can start with either input.
play.addEventListener('pointerdown', event => setTouch(event.pointerType === 'touch' || coarse.matches))

root.classList.toggle('telegram', telegram)
if (!telegram) {
  const manifest = document.createElement('link')
  manifest.rel = 'manifest'
  manifest.href = '/manifest.webmanifest'
  document.head.append(manifest)
}
bindLanguageControls()
bindChangelog()
bindMenuChrome()
bindPreferenceControls()
const controlsOnboarding = bindControlsOnboarding(
  document.querySelector<HTMLDialogElement>('#controls-onboard')!,
  document.querySelector<HTMLButtonElement>('#controls-onboard-ok')!,
)
const loadingTips = () => deviceLoadingTips(root.classList.contains('touch'), telegram)
let splashTips: ReturnType<typeof createTipRotator> | undefined

document.querySelector('[data-play-label]')!.textContent = t('enter')

function exposeMenu() {
  splashTips?.stop()
  splashTips = undefined
  loading.querySelector('video')?.pause()
  loading.remove()
  menu.inert = false
  menu.removeAttribute('aria-hidden')
}

function registerWebWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  void navigator.serviceWorker.register('/sw.js').then(async () => {
    const opus = document.createElement('audio').canPlayType('audio/ogg; codecs="opus"')
    const usedFallback = performance.getEntriesByType('resource').some(({ name }) =>
      /^\/mobile\/audio\/(?:greeter|sounds|title)\.mp3$/.test(new URL(name).pathname),
    )
    if (opus && !usedFallback) return
    const seeded = new WeakSet<ServiceWorker>()
    function seed(worker: ServiceWorker | null) {
      if (!worker || seeded.has(worker)) return
      seeded.add(worker)
      worker.postMessage('cache-audio-mp3')
    }
    navigator.serviceWorker.addEventListener('controllerchange', () => seed(navigator.serviceWorker.controller))
    seed((await navigator.serviceWorker.ready).active)
  }).catch(error => console.warn('Service worker unavailable', error))
}

function afterPaint() {
  return new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
}

function preloadSplashFont() {
  const reveal = () => root.classList.add('fonts-ready')
  const link = document.createElement('link')
  link.rel = 'preload'
  link.as = 'font'
  link.type = 'font/woff2'
  link.crossOrigin = 'anonymous'
  link.href = barlowUrl
  document.head.append(link)
  const loaded = document.fonts.load('800 64px "Barlow Condensed"').then(reveal, reveal)
  window.setTimeout(reveal, 1200)
  return loaded
}

function applySources(elements: Iterable<HTMLImageElement | HTMLSourceElement>) {
  for (const element of elements) {
    if (element.dataset.src) element.src = element.dataset.src
  }
}

function startLoaderLoop() {
  const loop = loading.querySelector<HTMLVideoElement>('video.loading-loop')
  if (!loop || !loading.isConnected || !navigator.onLine) return
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (connection?.saveData) return
  applySources(loop.querySelectorAll('source'))
  loop.addEventListener('playing', () => {
    if (loading.isConnected) loop.classList.add('ready')
  }, { once: true })
  loop.load()
  loop.play().catch(() => {})
}

async function startWeb() {
  const pictures = loading.querySelectorAll<HTMLImageElement>('img[data-src]')
  splashTips = createTipRotator(document.querySelector<HTMLElement>('#loading-tip')!, loadingTips)
  splashTips.start()
  applySources(pictures)
  mark('mode-import')
  const audio = import('./app/audio').then(({ Mixer }) => new Mixer())
  const game = Promise.all([audio, import('./level0/main')]).then(([mix, { level0Main }]) => level0Main(mix))
  const splash = Promise.all([pictures[0].decode().catch(() => {}), preloadSplashFont()]).then(afterPaint)
  splash.then(startLoaderLoop).catch(() => {})
  await Promise.all([splash, game, audio.then(mix => mix.load()), document.fonts.ready])
  const remaining = SPLASH_MIN_MS - (performance.now() - splashShownAt)
  if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining))
  mark('menu-ready')
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await loading.animate({ opacity: [1, 0] }, { duration: 420, easing: 'ease-out', fill: 'forwards' }).finished
  }
  play.disabled = false
}

function startTelegram() {
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!
  const cancel = document.querySelector<HTMLButtonElement>('#cancel-load')!
  const loadStatus = document.querySelector<HTMLElement>('#load-status')!
  const loadTip = document.querySelector<HTMLElement>('#load-tip')!
  const quality = document.querySelector<HTMLSelectElement>('#quality')!
  const volume = document.querySelector<HTMLInputElement>('#volume')!
  const sound = document.querySelector<HTMLInputElement>('#sound-toggle')!
  const readout = document.querySelector<HTMLOutputElement>('#volume-label')!
  let soundValue: number | undefined
  let soundEnabled = true
  let context: AudioContext | undefined
  let audio: Mixer | undefined
  let mixer: Promise<Mixer> | undefined
  let controller: Level0Controller | undefined
  let preparing = false
  let loaded = false
  let reload = false
  let hostActive = true
  let queued: 'mouse' | 'touch' | undefined
  let startupError: CopyKey | undefined
  const loadTipRotator = createTipRotator(loadTip, loadingTips)

  function startLoadTips() {
    loadTip.hidden = false
    loadTipRotator.start()
  }

  function stopLoadTips() {
    loadTipRotator.stop()
    loadTip.hidden = true
    loadTip.textContent = ''
  }

  function updateActivity() {
    const active = hostActive && !document.hidden
    if (!active) cancelLaunch()
    audio?.setHostActive(active)
    controller?.setActive(active)
  }

  const host = connectTelegram({
    active: active => { hostActive = active; updateActivity() },
    back: () => {
      if (closeMenuChrome()) return
      if (queued) { cancelLaunch(); return }
      if (root.classList.contains('need-rotate')) { clearLandscapeAsk(); return }
      controller?.back()
    },
    resize: () => controller?.resize(),
  })

  function updateLaunch() {
    loadStatus.textContent = queued ? t('loadingGame') : ''
    cancel.hidden = !queued
    if (queued) startLoadTips()
    else stopLoadTips()
    play.setAttribute('aria-busy', String(!!queued))
    const label = play.querySelector('[data-play-label]')!
    if (queued) label.textContent = t('loading')
    else if (reload) label.textContent = t('reloadGame')
    else if (menu.dataset.mode === 'title') label.textContent = t('enter')
    host.setBusy(!!queued)
  }

  function cancelLaunch(keepImmersive = false) {
    if (!queued) return
    queued = undefined
    if (!keepImmersive) host.cancelImmersive()
    updateLaunch()
  }

  function gestureAudio() {
    try {
      context ??= new AudioContext({ latencyHint: 'interactive' })
      if (context.state !== 'running') void context.resume().catch(() => {})
    } catch { /* The game can run without audio. */ }
  }

  function getMixer() {
    return mixer ??= import('./app/audio').then(({ Mixer }) => {
      audio = new Mixer({ context, mode: 'telegram' })
      audio.setHostActive(hostActive && !document.hidden)
      if (soundValue !== undefined) {
        volume.valueAsNumber = soundValue
        volume.dispatchEvent(new Event('input'))
      }
      if (sound.checked !== soundEnabled) {
        sound.checked = soundEnabled
        sound.dispatchEvent(new Event('change'))
      }
      return audio
    })
  }

  function requestGame(mode: 'mouse' | 'touch', gestureUsed: boolean) {
    if (hostActive && !document.hidden) controller?.requestStart(mode, gestureUsed)
  }

  function startQueued() {
    const mode = queued
    cancelLaunch(true)
    // A mouse start needs a fresh click to request pointer lock after the world loads.
    if (mode === 'touch') requestGame(mode, true)
  }

  async function prepare(mode: 'mouse' | 'touch') {
    preparing = true
    let profile = initialQuality(true, mode === 'touch', parseQuality(quality.value) ?? 'auto')
    try {
      await afterPaint()
      if (!queued) return
      const graphics = canvas.getContext('webgl2', { antialias: profile === 'high', alpha: false })
      if (!graphics) {
        startupError = 'webglError'
        error.textContent = t(startupError)
        mark('webgl-unavailable')
        return
      }
      if (quality.value === 'auto' && profile !== 'low' && isSoftwareRenderer(graphics)) {
        profile = 'low'
        mark('quality-low')
      }
      mark('webgl-ready')
      setMobileAssets(profile !== 'high')
      mark('mode-import')
      const [mix, { level0Main }] = await Promise.all([getMixer(), import('./level0/main')])
      void mix.load()
      controller = await level0Main(mix, {
        telegram: true,
        context: graphics,
        quality: profile,
        active: hostActive && !document.hidden,
        immersive: () => { if (!host.immersive()) enterImmersive() },
        onMode(mode) {
          if (mode === 'playing') mark('game-started')
          host.setMode(mode)
        },
        onController(value) { controller = value; updateActivity() },
      })
      loaded = true
      mark('game-ready')
      startQueued()
    } catch (reason) {
      console.error(reason)
      startupError = 'loadError'
      error.textContent = t(startupError)
      reload = true
    } finally {
      preparing = false
      cancelLaunch()
    }
  }

  function launch() {
    if (reload) { location.reload(); return }
    if (queued || !hostActive || document.hidden) return
    startupError = undefined
    error.textContent = ''
    gestureAudio()
    const mode = root.classList.contains('touch') ? 'touch' : 'mouse'
    if (loaded) {
      requestGame(mode, false)
      return
    }
    if (!host.immersive() && mode === 'touch') enterImmersive()
    mark('start-intent')
    queued = mode
    updateLaunch()
    if (!preparing) void prepare(mode)
  }

  document.querySelector('#settings-toggle')?.addEventListener('click', () => {
    if (document.querySelector('#settings-panel')?.hasAttribute('hidden')) return
    gestureAudio()
    // Defer all audio code until the player opens sound settings or starts a run.
    void getMixer().catch(() => {})
  })
  volume.addEventListener('input', () => {
    if (audio) return
    soundValue = volume.valueAsNumber
    soundEnabled = soundValue > 0
    sound.checked = soundEnabled
    readout.value = soundValue ? `${soundValue}%` : t('off')
  })
  sound.addEventListener('change', () => {
    if (!audio) soundEnabled = sound.checked
  })
  document.addEventListener('visibilitychange', updateActivity)
  window.addEventListener('blur', () => {
    window.setTimeout(() => { if (!document.hasFocus()) cancelLaunch() }, 0)
  })
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && queued) cancelLaunch()
  })
  document.addEventListener('backrooms:lang', () => {
    updateLaunch()
    if (startupError) error.textContent = t(startupError)
  })
  cancel.addEventListener('click', () => { cancelLaunch(); play.focus({ preventScroll: true }) })
  play.addEventListener('click', launch)
  play.disabled = false
  exposeMenu()
  void afterPaint().then(() => {
    mark('shell-menu-ready')
    mark('menu-ready')
    host.ready()
    controlsOnboarding.maybeShow()
  })
}

mark('boot')
if (telegram) startTelegram()
else {
  startWeb().catch(reason => {
    error.textContent = t('loadError')
    console.error(reason)
  }).finally(() => {
    exposeMenu()
    if (!play.disabled) controlsOnboarding.maybeShow()
    void afterPaint().then(registerWebWorker)
  })
}
