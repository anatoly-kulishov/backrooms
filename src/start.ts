import { level0Asset, setMobileAssets } from './app/assets/assets'
import { campaignSelection, newSeed, readCampaignProgress, selectCampaignRun, travelToLevel } from './app/campaign/campaign'
import { bindCampaignView, levelLeads, levelName } from './app/ui/campaign-view'
import { bindChangelog } from './app/ui/changelog-ui'
import { bindCloudSettings, bindLeaderboardView } from './app/ui/cloud-view'
import { devModeEnabled, mountDevPanel } from './app/boot/dev-mode'
import { initCloud } from './app/campaign/cloud'
import { introEnabled, reducedFlashes } from './app/ui/comfort'
import { loadingPreview } from './app/ui/loading-preview'
import { applyPlatformLanguage, bindLanguageControls, t, tFormat, type CopyKey } from './app/content/i18n'
import { enterImmersive, leaveImmersive } from './app/ui/immersive'
import { bindMenuChrome, clearLandscapeAsk, closeMenuChrome, refreshMenuLabels } from './app/ui/menu'
import { bindCredits } from './app/content/credits'
import { bindControlsOnboarding, bindSafetyNotice, createTipRotator, deviceLoadingTips } from './app/ui/onboarding'
import { mark } from './app/boot/ready'
import { bindRunView, runTime } from './app/ui/run-view'
import { bindMapView } from './app/ui/map-view'
import { showDialog } from './app/ui/dialogs'
import { launchKey, titleChoice } from './app/campaign/run-choice'
import { bindPreferenceControls, bindProgressReset, bindSettingsTabs, bindShellVolume } from './app/ui/settings-ui'
import { connectTelegram, isTelegramEntry } from './app/boot/telegram'
import { createPlatformAdapter } from './app/boot/platform'
import { AdScheduler } from './app/boot/ads'
import { bindPlatformCampaignSync } from './app/boot/platform-saves'
import { deviceHints, initialQuality, isSoftwareRenderer, parseQuality, wantsMobileAssets, type QualityPreference } from './engine/render/quality'
import { Mixer } from './app/audio/audio'
import { consumeSurvivalAuto, isSurvival, leaveSurvival, survivalSeed, survivalUrl, travelToSurvival } from './app/campaign/survival'
import type { Level0Controller } from './level0/main'
import { startWebVitals } from './app/boot/web-vitals'

const url = new URL(location.href)
const root = document.documentElement
const vitals = startWebVitals()
Object.assign(window, { __backroomsVitals: () => vitals.snapshot() })
const platform = createPlatformAdapter()
const ads = new AdScheduler()
let survival = isSurvival(url.searchParams)
const capture = ['splashShot', 'shot', 'being', 'explore'].some(name => url.searchParams.has(name))
// Survival is the only public mode for now; dev and capture URLs keep access to internal levels.
if (!survival && !capture && !url.searchParams.has('dev')) {
  const seeded = survivalUrl(url)
  history.replaceState(history.state, '', seeded.href)
  url.href = seeded.href
  survival = true
}
if (survival && survivalSeed(url) === undefined) {
  const seeded = survivalUrl(url)
  history.replaceState(history.state, '', seeded.href)
  url.href = seeded.href
}
const autoSurvival = survival ? consumeSurvivalAuto() : false
const telegram = platform.capabilities.telegram && isTelegramEntry(url, import.meta.env.VITE_TELEGRAM === '1')
root.dataset.platform = platform.id
root.dataset.survival = String(survival)
const externalLinksAllowed = platform.capabilities.externalLinks && !telegram
root.classList.toggle('no-external-links', !externalLinksAllowed)
if (!externalLinksAllowed) document.querySelector('.menu-credit')?.remove()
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
const menuLoop = document.querySelector<HTMLVideoElement>('#menu-loop')!
const portraitPoster = matchMedia('(max-width: 519px) and (orientation: portrait)')
let menuLoopStarted = false
let menuLoopBase: string | undefined
function menuLoopSource() {
  if (!compactLoading()) return '/loading/menu-loop'
  return portraitPoster.matches ? '/mobile/loading/menu-loop-portrait' : '/mobile/loading/menu-loop'
}
function syncMenuLoop() {
  const visible = !root.classList.contains('played') && !queued &&
    menu.dataset.mode === 'title' && root.dataset.level === 'level0' && !document.hidden &&
    !reducedMotion.matches && !reducedFlashes()
  if (!visible) {
    menuLoop.pause()
    if (root.classList.contains('played') || queued) root.classList.remove('menu-loop-ready')
    return
  }
  const base = menuLoopSource()
  if (menuLoopBase && menuLoopBase !== base) {
    menuLoop.pause()
    menuLoop.classList.remove('ready')
    root.classList.remove('menu-loop-ready')
    menuLoopStarted = false
  }
  if (menuLoopStarted) {
    if (menuLoop.paused) void menuLoop.play().catch(() => {})
    return
  }
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (!navigator.onLine || connection?.saveData) return
  menuLoopStarted = true
  menuLoopBase = base
  menuLoop.muted = true
  menuLoop.querySelectorAll<HTMLSourceElement>('source').forEach(source => {
    source.src = base + (source.type === 'video/webm' ? '.webm' : '.mp4')
  })
  menuLoop.load()
  void menuLoop.play().catch(() => {
    menuLoopStarted = false
    menuLoopBase = undefined
    root.classList.remove('menu-loop-ready')
  })
}
menuLoop.addEventListener('playing', () => {
  menuLoop.classList.add('ready')
  root.classList.add('menu-loop-ready')
})
let loopPreview: string | undefined
function setLoopPreview(preview: 'prologue' | 'halls') {
  const mobile = compactLoading()
  const base = preview === 'halls'
    ? mobile ? '/mobile/loading/halls-loop' : '/loading/halls-loop'
    : mobile ? '/mobile/loading/loop' : '/loading/loop'
  if (loopPreview === base) return
  loopPreview = base
  loop.classList.remove('ready')
  loop.querySelectorAll<HTMLSourceElement>('source').forEach(source => {
    source.src = base + (source.type === 'video/webm' ? '.webm' : '.mp4')
  })
  loop.load()
}
const LOADING_FADE_MS = 420
const coarse = matchMedia('(pointer: coarse)')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const setTouch = (enabled: boolean) => root.classList.toggle('touch', enabled)
setTouch(coarse.matches)
coarse.addEventListener('change', () => {
  if (!menu.hidden) {
    setTouch(coarse.matches)
    updateLaunch()
  }
})
root.classList.toggle('telegram', telegram)
if (!telegram) {
  const manifest = document.createElement('link')
  manifest.rel = 'manifest'
  manifest.href = `${import.meta.env.BASE_URL}manifest.webmanifest`
  document.head.append(manifest)
}

bindLanguageControls()
bindChangelog()
bindMenuChrome()
bindPreferenceControls()
bindSettingsTabs()
bindProgressReset()
bindCampaignView()
bindCloudSettings()
bindLeaderboardView()
bindRunView()
bindMapView()
if (devModeEnabled(url.searchParams)) mountDevPanel()
initCloud()
void platform.init()
  .then(() => {
    applyPlatformLanguage(platform.getLanguage())
    bindPlatformCampaignSync(platform)
  })
  .catch(reason => console.warn('Platform adapter unavailable', reason))
const attachVolume = bindShellVolume()
// The title theme lives outside the level bundle: create the mixer before any
// run starts so the first menu gesture can unlock and resume its AudioContext.
const audio = attachVolume(() => new Mixer({ mode: telegram ? 'telegram' : 'browser' }))
let platformPaused = false
let levelId = survival ? 'level0' : campaignSelection().levelId
function syncLevel() {
  root.dataset.level = levelId
  const goal = document.querySelector<HTMLElement>('#controls-onboard .controls-card-goal')!
  const key = survival ? 'survivalLead' : levelId === 'level0' ? 'onboardGoal' : levelLeads[levelId]
  goal.dataset.i18n = key
  goal.textContent = t(key)
}
syncLevel()
bindControlsOnboarding()
bindCredits()
bindSafetyNotice()
const loadingTips = createTipRotator(loadTip, () => deviceLoadingTips(root.classList.contains('touch'), telegram, levelId, survival))

let controller: Level0Controller | undefined
let host: ReturnType<typeof connectTelegram> | undefined
let hostActive = true
let preparing = false
let preparedRun: string | undefined
let loaded = false
let preparedQuality: QualityPreference | undefined
let startupError: CopyKey | undefined
let reload = false
let queued: 'mouse' | 'touch' | undefined
let loadingHideTimer: number | undefined
let workerSeed: (() => void) | undefined
audio.setHostActive(hostActive && !document.hidden)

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
  loadingLevel.textContent = survival ? t('survival') : levelName(levelId)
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

function applySources(elements: Iterable<HTMLImageElement | HTMLSourceElement>, mobile = false) {
  for (const element of elements) {
    if (element.dataset.src && !element.hasAttribute('src')) element.src = level0Asset(element.dataset.src, mobile)
  }
}
function compactLoading() {
  return telegram || root.classList.contains('touch')
}

function currentLoadingPreview() {
  const played = root.classList.contains('played')
  const selection = campaignSelection()
  const choice = titleChoice(selection, played)
  const resuming = !survival && Boolean(selection.resume && choice.progress && choice.continuing)
  let introDone = false
  try { introDone = sessionStorage.getItem('backrooms.introDone') === '1' } catch { /* Optional storage. */ }
  return loadingPreview({
    levelId,
    capture,
    skipPrologue: url.searchParams.has('skipPrologue'),
    introEnabled: introEnabled(),
    introDone,
    played,
    resuming,
  })
}

function renderSplash() {
  clearTimeout(loadingHideTimer)
  const show = Boolean(queued)
  const preview = currentLoadingPreview()
  loading.dataset.preview = preview
  root.classList.toggle('run-loading', show)
  menu.inert = show
  if (show) menu.setAttribute('aria-hidden', 'true')
  else menu.removeAttribute('aria-hidden')
  loading.inert = !show
  if (show) {
    loading.hidden = false
    loading.classList.remove('leaving')
    loadingCancel.focus({ preventScroll: true })
    applySources(pictures, compactLoading())
    syncMenuLoop()
    if (reducedMotion.matches || reducedFlashes()) {
      loop.pause()
      return
    }
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (!navigator.onLine || connection?.saveData) return
    // The pre-rendered loop is small enough to start with the splash instead
    // of waiting for a long load that may never happen on fast devices.
    loop.muted = true
    setLoopPreview(preview)
    void loop.play().catch(() => {})
    return
  }
  if (loading.hidden) {
    loop.pause()
    root.classList.remove('run-loading')
    syncMenuLoop()
    return
  }
  if (reducedMotion.matches) {
    loop.pause()
    loading.hidden = true
    loading.classList.remove('leaving')
    root.classList.remove('run-loading')
    return
  }
  loading.classList.add('leaving')
  loadingHideTimer = window.setTimeout(() => {
    loop.pause()
    loading.hidden = true
    loading.classList.remove('leaving')
    root.classList.remove('run-loading')
  }, LOADING_FADE_MS)
}
loop.addEventListener('playing', () => loop.classList.add('ready'))
reducedMotion.addEventListener('change', () => { renderSplash(); syncMenuLoop() })
portraitPoster.addEventListener('change', syncMenuLoop)
document.getElementById('flashes-toggle')!.addEventListener('change', () => { renderSplash(); syncMenuLoop() })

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
  loadStatus.textContent = queued
    ? tFormat('loadingLevel', { level: survival ? t('survival') : levelName(levelId) })
    : readyToPlay && !menu.hidden ? t('launchReady') : ''
  loadTip.hidden = !queued
  if (queued) loadingTips.start()
  else loadingTips.stop()
  cancel.hidden = !queued
  play.setAttribute('aria-busy', String(!!queued))
  if (startupError) {
    error.textContent = t(startupError)
    play.setAttribute('aria-describedby', 'error')
  } else play.removeAttribute('aria-describedby')
  if (queued) playLabel.textContent = t('loading')
  else if (reload) playLabel.textContent = t('reloadGame')
  else if (startupError && startupError !== 'checkpointChanged') playLabel.textContent = t('retryLoad')
  else if (readyToPlay && (survival || !readCampaignProgress(levelId))) {
    playLabel.textContent = t(survival ? 'survivalStart' : 'launchPlay')
  }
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
  if (!keepImmersive) {
    play.focus()
    if (startupError) error.scrollIntoView({ block: 'nearest' })
  }
}

function activity() {
  const active = hostActive && !document.hidden && !platformPaused
  if (!active) cancelLaunch()
  audio?.setHostActive(active)
  controller?.setActive(active)
}

platform.onPause(paused => {
  platformPaused = paused
  activity()
})

host = telegram ? connectTelegram({
  active: active => { hostActive = active; activity() },
  back: () => {
    if (closeMenuChrome()) return
    if (queued) { cancelLaunch(); return }
    if (root.classList.contains('need-rotate')) { clearLandscapeAsk(); return }
    controller?.back()
  },
  resize: () => controller?.resize(),
}) : undefined

function gestureAudio() {
  audio.unlock()
}

function currentRunKey(selection = campaignSelection()) {
  return (survival ? 's:' : '') + launchKey(selection)
}

async function prepare(mode: 'mouse' | 'touch') {
  preparing = true
  if (!capture) preparedRun = currentRunKey()
  quality.disabled = true
  const requestedQuality = parseQuality(quality.value)
  const hints = deviceHints(mode === 'touch', telegram)
  let profile = initialQuality(telegram, mode === 'touch', requestedQuality, hints)
  try {
    await afterPaint()
    if (!queued && !capture) return
    setLoadProgress('prepare', 12)
    const graphics = canvas.getContext('webgl2', {
      antialias: profile !== 'low' && profile !== 'minimal',
      alpha: false,
    })
    if (!graphics) {
      startupError = 'webglError'
      mark('webgl-unavailable')
      return
    }
    mark('webgl-ready')
    if (requestedQuality === 'auto' && profile !== 'minimal' && isSoftwareRenderer(graphics)) {
      profile = 'minimal'
      mark('quality-minimal')
    }
    audio.setMinimal(profile === 'minimal')
    setMobileAssets(wantsMobileAssets(profile, hints))
    setLoadProgress('engine', 22)
    mark('mode-import')
    const { level0Main } = await import('./level0/main')
    if (preparedRun && preparedRun !== currentRunKey()) return
    setLoadProgress('world', 42)
    const mix = audio
    void mix.load().then(() => {
      workerSeed?.()
      mix.warmSpeech()
    })
    controller = await level0Main(mix, {
      telegram,
      context: graphics,
      quality: profile,
      active: hostActive && !document.hidden && !platformPaused,
      immersive: () => { if (!host?.immersive()) enterImmersive() },
      onMode(mode) {
        if (mode === 'playing') {
          preparedRun = undefined
          mark('game-started')
          platform.gameplayStart()
        } else {
          platform.gameplayStop()
          if (!telegram) leaveImmersive()
          if (mode === 'complete' || mode === 'over') void ads.showInterstitial(platform)
        }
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
    if (preparedRun && preparedRun !== currentRunKey()) {
      refreshCampaign()
      return
    }
    const autoStart = !capture && queued !== undefined && hostActive && !document.hidden && !platformPaused &&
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
    if (!loaded) preparedRun = undefined
    quality.disabled = false
    cancelLaunch()
    updateLaunch()
  }
}

function launch() {
  if (reload) { location.reload(); return }
  if (queued || !hostActive || document.hidden) return
  if (!survival && (menu.dataset.mode === 'complete' || menu.dataset.mode === 'over')) {
    travelToLevel(campaignSelection().levelId, newSeed())
    return
  }
  startupError = undefined
  error.textContent = ''
  gestureAudio()
  const mode = root.classList.contains('touch') ? 'touch' : 'mouse'
  if (loaded) {
    controller?.requestStart(mode)
    return
  }
  if (mode === 'touch' && !host?.immersive()) enterImmersive()
  mark('start-intent')
  queued = mode
  loadStageId = 'prepare'
  loadPercent = 0
  setLoadProgress('prepare', 6)
  applySources([pictures[0]], compactLoading())
  renderSplash()
  updateLaunch()
  if (!preparing) void prepare(mode)
}

function canWarmDeferred() {
  if (!navigator.onLine) return false
  const nav = navigator as Navigator & {
    deviceMemory?: number
    connection?: { saveData?: boolean; effectiveType?: string }
  }
  if (nav.connection?.saveData) return false
  if (nav.connection?.effectiveType && /(^|-)2g$/.test(nav.connection.effectiveType)) return false
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2) return false
  return !root.classList.contains('touch')
}

function registerWebWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || import.meta.env.BASE_URL !== '/') return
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
    // Warm optional assets in the background so the menu stays instant and
    // offline play is still ready once the browser is idle. Skip the desktop
    // heavy list on phones, slow or metered connections and low-memory devices.
    window.setTimeout(() => {
      if (!canWarmDeferred()) return
      const worker = navigator.serviceWorker.controller ?? ready.active
      worker?.postMessage('cache-deferred')
    }, 2000)
  }).catch(reason => console.warn('Service worker unavailable', reason))
}

cancel.addEventListener('click', () => cancelLaunch())
loadingCancel.addEventListener('click', () => cancelLaunch())
document.getElementById('rotate')!.addEventListener('close', () => {
  if (!root.classList.contains('need-rotate')) return
  clearLandscapeAsk()
  host?.cancelImmersive()
  if (!telegram) leaveImmersive()
})
document.getElementById('rotate-back')!.addEventListener('click', () => {
  document.querySelector<HTMLDialogElement>('#rotate')!.close()
})
document.addEventListener('visibilitychange', () => { activity(); syncMenuLoop() })
window.addEventListener('blur', () => window.setTimeout(() => { if (!document.hasFocus()) cancelLaunch() }, 0))
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || event.defaultPrevented) return
  if (root.classList.contains('need-rotate')) {
    event.preventDefault()
    clearLandscapeAsk()
    if (!telegram) leaveImmersive()
  } else if (queued && !closeMenuChrome()) {
    cancelLaunch()
  }
})
document.addEventListener('backrooms:lang', () => { loadingTips.translate(); renderLoadProgress(); updateLaunch(); refreshMenuLabels() })
document.addEventListener('backrooms:keybindings', refreshMenuLabels)
if (url.searchParams.has('telemetry')) {
  const logVitals = () => console.info('[backrooms] vitals', vitals.snapshot())
  window.addEventListener('pagehide', logVitals)
  document.addEventListener('visibilitychange', () => { if (document.hidden) logVitals() })
}
function refreshCampaign() {
  if (survival || menu.hidden || menu.dataset.mode !== 'title') return
  const selection = campaignSelection()
  if (preparedRun && preparedRun !== currentRunKey(selection)) {
    // A late sync can unlock the linked level or replace its checkpoint during import.
    controller?.pause()
    cancelLaunch()
    startupError = 'checkpointChanged'
    reload = loaded
  }
  if (selection.levelId !== levelId) {
    levelId = selection.levelId
    syncLevel()
  }
  if (!queued) updateLaunch()
}
window.addEventListener('backrooms:campaign', refreshCampaign)

const replaceDialog = document.querySelector<HTMLDialogElement>('#replace-run')!
const confirmReplace = document.getElementById('replace-confirm')!
document.getElementById('replace-cancel')!.addEventListener('click', () => replaceDialog.close())

function chooseRun(opener: HTMLElement) {
  if (survival) {
    const mode = menu.dataset.mode
    if (mode === 'complete' || mode === 'over') {
      travelToSurvival(true)
      return
    }
    return launch()
  }
  if (menu.dataset.mode !== 'title' || reload) return launch()
  const selection = campaignSelection()
  const played = root.classList.contains('played')
  const { progress, continuing, selectedSeed } = titleChoice(selection, played)
  const resume = Boolean(progress && (opener.id === 'continue-run' || (opener === play && continuing)))
  const seed = resume ? progress?.seed
    : opener.id === 'new-run' ? newSeed() : selectedSeed
  const changed = selection.seed !== seed || selection.resume !== resume
  // A prepared scene belongs to a single map. Never start it under a different selection.
  if ((preparedRun && preparedRun !== currentRunKey(selection)) || selection.levelId !== levelId || (played ? !resume : (preparing || loaded) && changed)) {
    travelToLevel(selection.levelId, seed ?? newSeed(), resume)
    return
  }
  function start() {
    if (changed && seed !== undefined) selectCampaignRun(selection.levelId, seed, resume)
    launch()
  }
  if (!progress || resume) return start()
  document.getElementById('replace-hint')!.textContent = tFormat('replaceHint', { time: runTime(progress.elapsed) })
  confirmReplace.onclick = () => {
    replaceDialog.close()
    start()
  }
  showDialog(replaceDialog, opener)
}
for (const button of [play, document.getElementById('continue-run')!, document.getElementById('new-run')!]) {
  button.addEventListener('pointerdown', event => setTouch(event.pointerType === 'touch' || (event.pointerType === '' && coarse.matches)))
  button.addEventListener('click', () => chooseRun(button))
}
const survivalButton = document.getElementById('survival')!
survivalButton.addEventListener('pointerdown', event => setTouch(event.pointerType === 'touch' || (event.pointerType === '' && coarse.matches)))
survivalButton.addEventListener('click', () => {
  if (survival || menu.dataset.mode !== 'title' || reload || queued) return
  gestureAudio()
  travelToSurvival()
})
document.getElementById('leave')!.addEventListener('click', () => {
  if (survival) leaveSurvival()
})

mark('boot')
loading.hidden = true
menu.inert = false
menu.removeAttribute('aria-hidden')
play.disabled = false
updateLaunch()
root.classList.add('menu-ready')
syncMenuLoop()
void afterPaint().then(() => {
  mark('shell-menu-ready')
  mark('menu-ready')
  host?.ready()
  platform.gameplayReady()
  if (capture) {
    queued = 'mouse'
    void prepare('mouse')
  }
  if (!telegram) registerWebWorker()
  if (devModeEnabled(url.searchParams)) {
    let devPlay = false
    try {
      devPlay = sessionStorage.getItem('backrooms.devPlay') === '1'
      sessionStorage.removeItem('backrooms.devPlay')
    } catch { /* Optional session storage. */ }
    if (devPlay) play.click()
  }
  if (autoSurvival && !reload) play.click()
})
