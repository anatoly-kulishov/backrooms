import { mark } from './ready'

export type HostMode = 'title' | 'playing' | 'pause' | 'complete' | 'over'

type Insets = Partial<Record<'top' | 'right' | 'bottom' | 'left', number>>
type TelegramApp = {
  platform?: string
  isActive?: boolean
  isFullscreen?: boolean
  isOrientationLocked?: boolean
  viewportStableHeight?: number
  safeAreaInset?: Insets
  contentSafeAreaInset?: Insets
  isVersionAtLeast?: (version: string) => boolean
  onEvent?: (event: string, handler: () => void) => void
  BackButton?: { show?: () => void; hide?: () => void }
  ready?: () => void
  expand?: () => void
  setHeaderColor?: (color: string) => void
  setBackgroundColor?: (color: string) => void
  setBottomBarColor?: (color: string) => void
  requestFullscreen?: () => void
  lockOrientation?: () => void
  unlockOrientation?: () => void
  enableVerticalSwipes?: () => void
  disableVerticalSwipes?: () => void
  enableClosingConfirmation?: () => void
  disableClosingConfirmation?: () => void
  openLink?: (url: string) => void
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void
    selectionChanged?: () => void
  }
}

export type HapticKind = 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' | 'select'

export function haptic(kind: HapticKind) {
  const feedback = webApp()?.HapticFeedback
  if (!feedback) return
  try {
    if (kind === 'select') feedback.selectionChanged?.()
    else if (kind === 'light' || kind === 'medium' || kind === 'heavy') feedback.impactOccurred?.(kind)
    else feedback.notificationOccurred?.(kind)
  } catch { /* Older clients or disabled haptics. */ }
}

const SDK = '/telegram-web-app.js'

export function isTelegramEntry(url: URL, dedicated = false) {
  return dedicated || url.pathname === '/tg' || url.pathname === '/tg/' ||
    url.searchParams.get('tg') === '1' || /(?:^|[#&])tgWebAppVersion=/.test(url.hash)
}

function webApp() {
  const app = (window as Window & { Telegram?: { WebApp?: TelegramApp } }).Telegram?.WebApp
  return app && app.platform !== 'unknown' ? app : undefined
}

export function connectTelegram(callbacks: {
  active: (active: boolean) => void
  back: () => void
  resize: () => void
}) {
  const root = document.documentElement
  let app: TelegramApp | undefined
  let mode: HostMode = 'title'
  let busy = false
  let immersiveIntent = false
  let fullscreenRequested = false
  let shellPainted = false
  let hostReady = false
  let verticalBlocked: boolean | undefined
  let closingEnabled: boolean | undefined
  let backShown: boolean | undefined

  function supported(version: string) {
    return !!app && (!app.isVersionAtLeast || app.isVersionAtLeast(version))
  }

  function attempt(action: () => void) {
    try { action() } catch { /* Older clients keep the browser controls. */ }
  }

  function layout() {
    if (!app) return
    const height = app.viewportStableHeight
    if (typeof height === 'number' && Number.isFinite(height) && height > 0) {
      root.style.setProperty('--tg-layout-height', `${height}px`)
    }
    for (const edge of ['top', 'right', 'bottom', 'left'] as const) {
      const safeRaw = app.safeAreaInset?.[edge] ?? 0
      const contentRaw = app.contentSafeAreaInset?.[edge] ?? 0
      const safe = Number.isFinite(safeRaw) ? safeRaw : 0
      const content = Number.isFinite(contentRaw) ? contentRaw : 0
      // contentSafeAreaInset is measured from the device safe area, so the two add up.
      let inset = Math.max(safe + content, 0)
      // Fullscreen clients may omit the floating header from contentSafeAreaInset.
      if (edge === 'top' && (app.isFullscreen || fullscreenRequested)) inset = Math.max(inset, safe + 46)
      root.style.setProperty(`--telegram-inset-${edge}`, `${inset}px`)
    }
    callbacks.resize()
  }

  function refreshControls() {
    if (!app) return
    const playing = mode === 'playing'
    const back = mode !== 'title' || busy || root.classList.contains('need-rotate') ||
      !!document.querySelector('dialog[open], #settings-panel:not([hidden])')
    if (supported('6.1') && backShown !== back) {
      backShown = back
      attempt(() => back ? app?.BackButton?.show?.() : app?.BackButton?.hide?.())
    }
    if (supported('7.7') && verticalBlocked !== playing) {
      verticalBlocked = playing
      attempt(() => playing ? app?.disableVerticalSwipes?.() : app?.enableVerticalSwipes?.())
    }
    if (supported('6.2') && closingEnabled !== playing) {
      closingEnabled = playing
      attempt(() => playing ? app?.enableClosingConfirmation?.() : app?.disableClosingConfirmation?.())
    }
    if (!supported('8.0')) return
    const lock = playing && root.classList.contains('touch') && matchMedia('(orientation: landscape)').matches
    if (lock && !app.isOrientationLocked) attempt(() => app?.lockOrientation?.())
    else if (!lock && app.isOrientationLocked) attempt(() => app?.unlockOrientation?.())
  }

  function immersive() {
    immersiveIntent = true
    if (!app) return false
    if (!fullscreenRequested && supported('8.0') && app.requestFullscreen && !app.isFullscreen) {
      fullscreenRequested = true
      attempt(() => app?.requestFullscreen?.())
    }
    return true
  }

  function notifyReady() {
    if (!app || !shellPainted || hostReady) return
    hostReady = true
    attempt(() => app?.ready?.())
    mark('telegram-ready')
  }

  function attach() {
    if (app) return
    app = webApp()
    if (!app) return
    attempt(() => app?.expand?.())
    if (supported('6.1')) attempt(() => app?.setBackgroundColor?.('#12100a'))
    if (supported('6.9')) attempt(() => app?.setHeaderColor?.('#12100a'))
    if (supported('7.10')) attempt(() => app?.setBottomBarColor?.('#12100a'))
    const resize = () => { layout(); refreshControls() }
    const listen = (event: string, handler: () => void) => attempt(() => app?.onEvent?.(event, handler))
    listen('viewportChanged', resize)
    if (supported('6.1')) listen('backButtonClicked', callbacks.back)
    if (supported('8.0')) {
      for (const event of ['safeAreaChanged', 'contentSafeAreaChanged', 'fullscreenChanged']) listen(event, resize)
      listen('fullscreenFailed', () => { fullscreenRequested = false; layout() })
      listen('activated', () => { callbacks.active(true); resize() })
      listen('deactivated', () => callbacks.active(false))
      if (app.isActive === false) callbacks.active(false)
    }
    if (immersiveIntent) immersive()
    resize()
    notifyReady()
  }

  if (webApp()) attach()
  else {
    const script = document.createElement('script')
    script.src = SDK
    script.async = true
    script.addEventListener('load', attach, { once: true })
    script.addEventListener('error', () => mark('telegram-sdk-unavailable'), { once: true })
    document.head.append(script)
  }
  new MutationObserver(refreshControls).observe(root, { attributes: true, attributeFilter: ['class'] })
  const menus = new MutationObserver(refreshControls)
  for (const element of document.querySelectorAll('dialog, #settings-panel')) {
    menus.observe(element, { attributes: true, attributeFilter: ['open', 'hidden'] })
  }
  addEventListener('resize', refreshControls)
  document.addEventListener('click', event => {
    if (!app?.openLink || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return
    if (!(event.target instanceof Element)) return
    const link = event.target.closest<HTMLAnchorElement>('a[target="_blank"][href]')
    if (!link || new URL(link.href).protocol !== 'https:') return
    try {
      app.openLink(link.href)
      event.preventDefault()
    } catch { /* The browser still opens the link. */ }
  })

  return {
    ready() { shellPainted = true; notifyReady() },
    immersive,
    cancelImmersive() { immersiveIntent = false },
    setBusy(value: boolean) { busy = value; refreshControls() },
    setMode(value: HostMode) {
      mode = value
      if (mode === 'title') { immersiveIntent = false; fullscreenRequested = false }
      refreshControls()
    },
  }
}
