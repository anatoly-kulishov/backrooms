import { setMobileAssets } from './app/assets'
import { campaignSelection, newSeed, readCampaignProgress, travelToLevel } from './app/campaign'
import { bindCampaignView, levelLeads, levelName } from './app/campaign-view'
import { bindChangelog } from './app/changelog-ui'
import { bindCloudSettings, bindLeaderboardView } from './app/cloud-view'
import { initCloud } from './app/cloud'
import { reducedFlashes } from './app/comfort'
import { bindLanguageControls, t, tFormat, type CopyKey } from './app/i18n'
import { enterImmersive, leaveImmersive } from './app/immersive'
import { bindMenuChrome, clearLandscapeAsk, closeMenuChrome, refreshMenuLabels } from './app/menu'
import { bindControlsOnboarding, createTipRotator, deviceLoadingTips } from './app/onboarding'
import { mark } from './app/ready'
import { bindRunView } from './app/run-view'
import { bindPreferenceControls, bindShellVolume } from './app/settings-ui'
import { connectTelegram, isTelegramEntry } from './app/telegram'
import { initialQuality, isSoftwareRenderer, parseQuality, type QualityPreference } from './app/view'
import type { Mixer } from './app/audio'
import type { Level0Controller } from './level0/main'

const url = new URL(location.href)
const telegram = isTelegramEntry(url, import.meta.env.VITE_TELEGRAM === '1')
const capture = ['splashShot', 'shot', 'being', 'explore'].some(name => url.searchParams.has(name))
const root = document.documentElement
const menu = document.querySelector('main')!
const canvas = document.querySelector<HTMLCanvasElement>('#view')!
const play = menu.querySelector<HTMLButtonElement>('#play')!
const cancel = menu.querySelector<HTMLButtonElement>('#cancel-load')!
const playLabel = play.querySelector<HTMLElement>('[data-play-label]')!
const error = document.querySelector<HTMLElement>('#error')!
const loadStatus = document.querySelector<HTMLElement>('#load-status')!
const loadTip = document.querySelector<HTMLElement>('#loading-tip')!
const loadingLevel = document.querySelector<HTMLElement>('#loading-level')!
const loadingStage = document.querySelector<HTMLElement>('#loading-stage')!
const loadingPercent = document.querySelector<HTMLElement>('#loading-percent')!
const loadingBar = document.querySelector<HTMLElement>('#loading-bar')!
const loadingFill = document.querySelector<HTMLElement>('#loading-fill')!
const loadingCancel = document.querySelector<HTMLButtonElement>('#loading-cancel')!
const quality = document.querySelector<HTMLSelectElement>('#quality')!
const qualityHint = document.querySelector<HTMLElement>('#quality-hint')!
const qualityReload = document.querySelector<HTMLButtonElement>('#quality-reload')!
const loading = document.querySelector<HTMLElement>('#loading')!
const pictures = loading.querySelectorAll<HTMLImageElement>('.loading-frame')
const loop = loading.querySelector<HTMLVideoElement>('video.loading-loop')!
const coarse = matchMedia('(pointer: coarse)')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const setTouch = (enabled: boolean) => root.classList.toggle('touch', enabled)
setTouch(coarse.matches)
coarse.addEventListener('change', () => { if (!menu.hidden) setTouch(coarse.matches) })
play.addEventListener('pointerdown', event => setTouch(event.pointerType === 'touch' || (event.pointerType === '' && coarse.matches)))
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
bindCampaignView()
bindCloudSettings()
bindLeaderboardView()
bindRunView()
initCloud()
const attachVolume = bindShellVolume()
const levelId = campaignSelection().levelId
root.dataset.level = levelId
if (levelId !== 'level0') {
  const goal = document.querySelector<HTMLElement>('#controls-onboard .controls-card-goal')!
  goal.dataset.i18n = levelLeads[levelId]
  goal.textContent = t(levelLeads[levelId])
}
const onboarding = bindControlsOnboarding(
  document.querySelector<HTMLDialogElement>('#controls-onboard')!,
  document.querySelector<HTMLButtonElement>('#controls-onboard-ok')!,
)
document.getElementById('show-controls')!.addEventListener('click', onboarding.show)
const loadingTips = createTipRotator(loadTip, () => deviceLoadingTips(root.classList.contains('touch'), telegram, levelId))

let context: AudioContext | undefined
let audio: Mixer | undefined
let controller: Level0Controller | undefined
let host: ReturnType<typeof connectTelegram> | undefined
let hostActive = true
let preparing = false
let loaded = false
let preparedQuality: QualityPreference | undefined
let startupError: CopyKey | undefined
let reload = false
let queued: 'mouse' | 'touch' | undefined
let splashVideoTimer: number | undefined
let loadingHideTimer: number | undefined
let workerSeed: (() => void) | undefined

const loadStageKeys = {
  prepare: 'loadingStagePrepare',
  engine: 'loadingStageEngine',
  world: 'loadingStageWorld',
  assets: 'loadingStageAssets',
  finish: 'loadingStageFinish',
  ready: 'loadingStageReady',
} as const satisfies Record<string, CopyKey>
type LoadStageId = keyof typeof loadStageKeys
let loadStageId: LoadStageId = 'prepare'
let loadPercent = 0

function renderLoadProgress() {
  loadingLevel.textContent = levelName(levelId)
  loadingStage.textContent = t(loadStageKeys[loadStageId])
  loadingPercent.textContent = `${loadPercent}%`
  loadingFill.style.width = `${loadPercent}%`
  loadingBar.setAttribute('aria-valuenow', String(loadPercent))
  loadingBar.setAttribute('aria-label', t('loading'))
}

function setLoadProgress(stage: LoadStageId, percent: number) {
  if (!queued) return
  loadStageId = stage
  loadPercent = Math.max(loadPercent, Math.min(100, Math.round(percent)))
  renderLoadProgress()
}

function applySources(elements: Iterable<HTMLImageElement | HTMLSourceElement>) {
  for (const element of elements) {
    if (element.dataset.src && !element.hasAttribute('src')) element.src = element.dataset.src
  }
}

function renderSplash() {
  clearTimeout(splashVideoTimer)
  clearTimeout(loadingHideTimer)
  const show = Boolean(queued)
  root.classList.toggle('run-loading', show)
  menu.inert = show
  if (show) {
    loading.hidden = false
    loading.classList.remove('leaving')
    if (reducedMotion.matches || reducedFlashes()) {
      loop.pause()
      return
    }
    applySources(pictures)
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (!navigator.onLine || connection?.saveData) return
    splashVideoTimer = window.setTimeout(() => {
      if (!queued || reducedMotion.matches || reducedFlashes()) return
      if (!loop.querySelector('source[src]')) {
        applySources(loop.querySelectorAll('source'))
        loop.load()
      }
      void loop.play().catch(() => {})
    }, 1800)
    return
  }
  loop.pause()
  if (loading.hidden) {
    root.classList.remove('run-loading')
    return
  }
  if (reducedMotion.matches) {
    loading.hidden = true
    loading.classList.remove('leaving')
    root.classList.remove('run-loading')
    return
  }
  loading.classList.add('leaving')
  loadingHideTimer = window.setTimeout(() => {
    loading.hidden = true
    loading.classList.remove('leaving')
    root.classList.remove('run-loading')
  }, 260)
}
loop.addEventListener('playing', () => loop.classList.add('ready'))
reducedMotion.addEventListener('change', renderSplash)
document.getElementById('flashes-toggle')!.addEventListener('change', renderSplash)

function afterPaint() {
  return new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
}

function syncQuality() {
  const changed = preparedQuality !== undefined && loaded && preparedQuality !== parseQuality(quality.value)
  qualityHint.textContent = t(changed ? 'qualityReload' : 'qualityHint')
  qualityReload.hidden = !changed
}
quality.addEventListener('change', syncQuality)
qualityReload.addEventListener('click', () => location.reload())

function updateLaunch() {
  refreshMenuLabels()
  const readyToPlay = loaded && !root.classList.contains('played') && menu.dataset.mode === 'title'
  loadStatus.textContent = queued ? tFormat('loadingLevel', { level: levelName(levelId) })
    : readyToPlay && !menu.hidden ? t('launchReady') : ''
  loadTip.hidden = !queued
  if (queued) loadingTips.start()
  else loadingTips.stop()
  cancel.hidden = !queued
  play.setAttribute('aria-busy', String(!!queued))
  if (startupError) error.textContent = t(startupError)
  if (queued) playLabel.textContent = t('loading')
  else if (reload) playLabel.textContent = t('reloadGame')
  else if (startupError) playLabel.textContent = t('retryLoad')
  else if (readyToPlay && !readCampaignProgress(levelId)) playLabel.textContent = t('launchPlay')
  host?.setBusy(!!queued)
  syncQuality()
}

function cancelLaunch(keepImmersive = false) {
  if (!queued) return
  queued = undefined
  if (!keepImmersive) {
    host?.cancelImmersive()
    if (!telegram) leaveImmersive()
  }
  renderSplash()
  updateLaunch()
}

function activity() {
  const active = hostActive && !document.hidden
  if (!active) cancelLaunch()
  audio?.setHostActive(active)
  controller?.setActive(active)
}

host = telegram ? connectTelegram({
  active: active => { hostActive = active; activity() },
  back: () => {
    if (closeMenuChrome()) return
    if (queued) { cancelLaunch(); play.focus({ preventScroll: true }); return }
    if (root.classList.contains('need-rotate')) { clearLandscapeAsk(); return }
    controller?.back()
  },
  resize: () => controller?.resize(),
}) : undefined

function gestureAudio() {
  try {
    context ??= new AudioContext({ latencyHint: 'interactive' })
    if (context.state !== 'running') void context.resume().catch(() => {})
  } catch { /* The game can run without audio. */ }
}

async function prepare(mode: 'mouse' | 'touch') {
  preparing = true
  quality.disabled = true
  const requestedQuality = parseQuality(quality.value)
  let profile = initialQuality(telegram, mode === 'touch', requestedQuality)
  try {
    await afterPaint()
    if (!queued && !capture) return
    setLoadProgress('prepare', 12)
    const graphics = canvas.getContext('webgl2', { antialias: profile === 'high', alpha: false })
    if (!graphics) {
      startupError = 'webglError'
      mark('webgl-unavailable')
      return
    }
    mark('webgl-ready')
    if (requestedQuality === 'auto' && profile !== 'low' && isSoftwareRenderer(graphics)) {
      profile = 'low'
      mark('quality-low')
    }
    setMobileAssets(telegram && profile !== 'high')
    setLoadProgress('engine', 22)
    mark('mode-import')
    const [{ Mixer }, { level0Main }] = await Promise.all([import('./app/audio'), import('./level0/main')])
    setLoadProgress('world', 42)
    const mix = audio ?? attachVolume(() => new Mixer({ context, mode: telegram ? 'telegram' : 'browser' }))
    if (!audio) {
      audio = mix
      mix.setHostActive(hostActive && !document.hidden)
    }
    void mix.load().then(() => workerSeed?.())
    controller = await level0Main(mix, {
      telegram,
      context: graphics,
      quality: profile,
      active: hostActive && !document.hidden,
      immersive: () => { if (!host?.immersive()) enterImmersive() },
      onMode(mode) {
        if (mode === 'playing') mark('game-started')
        else if (!telegram) leaveImmersive()
        host?.setMode(mode)
        updateLaunch()
      },
      onLoadStage(stage) {
        if (stage === 'physics') setLoadProgress('world', 58)
        else if (stage === 'scene') setLoadProgress('assets', 78)
        else if (stage === 'frame') setLoadProgress('finish', 92)
        else setLoadProgress('ready', 100)
      },
      onController(value) { controller = value; activity() },
    })
    loaded = true
    preparedQuality = requestedQuality
    const autoStart = !capture && queued !== undefined && hostActive && !document.hidden &&
      !document.querySelector('dialog[open], #settings-panel:not([hidden])')
    const requestedMode = queued
    cancelLaunch(autoStart)
    if (autoStart && requestedMode) controller.requestStart(requestedMode, true)
    mark('game-ready')
  } catch (reason) {
    console.error(reason)
    startupError = 'loadError'
    reload = true
  } finally {
    preparing = false
    quality.disabled = false
    cancelLaunch()
    updateLaunch()
  }
}

function launch() {
  if (reload) { location.reload(); return }
  if (queued || !hostActive || document.hidden) return
  if (menu.dataset.mode === 'complete' || menu.dataset.mode === 'over') {
    travelToLevel(campaignSelection().levelId, newSeed())
    return
  }
  startupError = undefined
  error.textContent = ''
  gestureAudio()
  const mode = root.classList.contains('touch') ? 'touch' : 'mouse'
  if (loaded) {
    if (menu.dataset.mode === 'title' && root.classList.contains('played')) {
      const { resume, seed } = campaignSelection()
      travelToLevel(levelId, resume && seed !== undefined ? seed : newSeed(), resume)
      return
    }
    controller?.requestStart(mode)
    return
  }
  if (mode === 'touch' && !host?.immersive()) enterImmersive()
  mark('start-intent')
  queued = mode
  loadStageId = 'prepare'
  loadPercent = 0
  setLoadProgress('prepare', 6)
  applySources([pictures[0]])
  renderSplash()
  updateLaunch()
  if (!preparing) void prepare(mode)
}

function registerWebWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  void navigator.serviceWorker.register('/sw.js').then(async () => {
    const ready = await navigator.serviceWorker.ready
    const seeded = new WeakSet<ServiceWorker>()
    workerSeed = () => {
      const opus = document.createElement('audio').canPlayType('audio/ogg; codecs="opus"')
      const usedFallback = performance.getEntriesByType('resource').some(({ name }) =>
        /^\/mobile\/audio\/(?:greeter|sounds|title)\.mp3$/.test(new URL(name).pathname),
      )
      const worker = navigator.serviceWorker.controller ?? ready.active
      if (!worker || seeded.has(worker) || (opus && !usedFallback)) return
      seeded.add(worker)
      worker.postMessage('cache-audio-mp3')
    }
    navigator.serviceWorker.addEventListener('controllerchange', workerSeed)
    workerSeed()
  }).catch(reason => console.warn('Service worker unavailable', reason))
}

cancel.addEventListener('click', () => { cancelLaunch(); play.focus({ preventScroll: true }) })
loadingCancel.addEventListener('click', () => { cancelLaunch(); play.focus({ preventScroll: true }) })
document.getElementById('rotate-back')!.addEventListener('click', () => {
  host?.cancelImmersive()
  if (!telegram) leaveImmersive()
})
document.addEventListener('visibilitychange', activity)
window.addEventListener('blur', () => window.setTimeout(() => { if (!document.hasFocus()) cancelLaunch() }, 0))
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.defaultPrevented) return
  if (root.classList.contains('need-rotate')) {
    clearLandscapeAsk()
    if (!telegram) leaveImmersive()
  } else if (queued && !closeMenuChrome()) {
    cancelLaunch()
    play.focus({ preventScroll: true })
  }
})
document.addEventListener('backrooms:lang', () => { loadingTips.translate(); renderLoadProgress(); updateLaunch() })
play.addEventListener('click', launch)

mark('boot')
loading.hidden = true
menu.inert = false
menu.removeAttribute('aria-hidden')
play.disabled = false
updateLaunch()
void afterPaint().then(() => {
  mark('shell-menu-ready')
  mark('menu-ready')
  host?.ready()
  if (capture) {
    queued = 'mouse'
    void prepare('mouse')
  } else if (!queued && !document.querySelector('dialog[open]')) {
    onboarding.maybeShow()
  }
  if (!telegram) registerWebWorker()
})
