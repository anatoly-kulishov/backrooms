import {
  currentPlatformId,
  platformSupportsAds,
  platformSupportsCloud,
  platformSupportsExternalLinks,
  platformSupportsTelegram,
  type PlatformId,
} from './platform-config'

export type { PlatformId } from './platform-config'
export type AdType = 'interstitial' | 'rewarded'

export type PlatformCapabilities = {
  externalLinks: boolean
  cloud: boolean
  telegram: boolean
  ads: boolean
}

export interface AdCallbacks {
  onOpen?: () => void
  onClose?: (completed?: boolean) => void
  onError?: (err: unknown) => void
}

export interface PlatformAdapter {
  readonly id: PlatformId
  readonly supportsExternalLinks: boolean
  readonly supportsCloud: boolean
  /** Capability flags for gameplay code; no platform id checks outside adapters. */
  readonly capabilities: PlatformCapabilities

  init(): Promise<void>
  gameplayReady(): void
  gameplayStart(): void
  gameplayStop(): void

  getLanguage(): string

  showInterstitial(callbacks?: AdCallbacks): Promise<boolean>
  showRewarded(callbacks?: AdCallbacks): Promise<boolean>

  saveData<T>(key: string, value: T): Promise<void>
  loadData<T>(key: string, fallback: T): Promise<T>

  onPause(cb: (paused: boolean) => void): () => void
}

type SdkWindow = Window & Record<string, any>

export function normalizeLanguage(value: string | undefined): 'ru' | 'en' {
  return (value ?? '').toLowerCase().startsWith('ru') ? 'ru' : 'en'
}

function loadScript(src: string, timeoutMs = 8000): Promise<void> {
  if (typeof document === 'undefined') return Promise.reject(new Error('No document'))
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    let settled = false
    const finish = (error?: Error) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      script.removeEventListener('load', onLoad)
      script.removeEventListener('error', onError)
      if (error) reject(error)
      else resolve()
    }
    const onLoad = () => finish()
    const onError = () => finish(new Error(`Failed to load ${src}`))
    const timer = window.setTimeout(() => finish(new Error(`Timed out loading ${src}`)), timeoutMs)
    script.async = true
    script.src = src
    script.addEventListener('load', onLoad, { once: true })
    script.addEventListener('error', onError, { once: true })
    document.head.append(script)
  })
}

/** Local storage is both the standalone backend and the fallback for every SDK. */
export class LocalStorageAdapter implements PlatformAdapter {
  readonly id: PlatformId = 'standalone'
  readonly supportsExternalLinks = platformSupportsExternalLinks('standalone')
  readonly supportsCloud = platformSupportsCloud('standalone')
  get capabilities(): PlatformCapabilities {
    return {
      externalLinks: platformSupportsExternalLinks(this.id),
      cloud: platformSupportsCloud(this.id),
      telegram: platformSupportsTelegram(this.id),
      ads: platformSupportsAds(this.id),
    }
  }
  private pauseListeners = new Set<(paused: boolean) => void>()
  private lifecycleBound = false

  async init(): Promise<void> {
    this.bindLifecycleListeners()
  }

  gameplayReady(): void {}
  gameplayStart(): void {}
  gameplayStop(): void {}

  getLanguage(): string {
    return normalizeLanguage(typeof navigator === 'undefined' ? 'en' : navigator.language)
  }

  async showInterstitial(callbacks?: AdCallbacks): Promise<boolean> {
    callbacks?.onClose?.(false)
    return false
  }

  async showRewarded(callbacks?: AdCallbacks): Promise<boolean> {
    callbacks?.onClose?.(false)
    return false
  }

  async saveData<T>(key: string, value: T): Promise<void> {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch (err) {
      console.warn('[platform] saveData failed:', err)
    }
  }

  async loadData<T>(key: string, fallback: T): Promise<T> {
    try {
      const raw = localStorage.getItem(key)
      if (raw === null) return fallback
      return JSON.parse(raw) as T
    } catch {
      return fallback
    }
  }

  onPause(cb: (paused: boolean) => void): () => void {
    this.bindLifecycleListeners()
    this.pauseListeners.add(cb)
    return () => { this.pauseListeners.delete(cb) }
  }

  protected emitPause(paused: boolean): void {
    for (const cb of this.pauseListeners) cb(paused)
  }

  protected bindLifecycleListeners(): void {
    if (this.lifecycleBound || typeof document === 'undefined' || typeof window === 'undefined') return
    this.lifecycleBound = true
    document.addEventListener('visibilitychange', () => this.emitPause(document.hidden))
    window.addEventListener('blur', () => this.emitPause(true))
    window.addEventListener('focus', () => {
      if (!document.hidden) this.emitPause(false)
    })
  }
}

class YandexGamesAdapter extends LocalStorageAdapter {
  override readonly id: PlatformId = 'yandex'
  override readonly supportsExternalLinks = platformSupportsExternalLinks('yandex')
  override readonly supportsCloud = platformSupportsCloud('yandex')
  private ysdk: any = null
  private player: any = null
  private readyRequested = false
  private readySent = false

  override async init(): Promise<void> {
    await super.init()
    try {
      const host = window as SdkWindow
      if (!host.YaGames?.init) await loadScript('https://yandex.ru/games/sdk/v2')
      const YaGames = host.YaGames
      if (!YaGames?.init) return
      this.ysdk = await YaGames.init()
      this.ysdk?.on?.('game_api_pause', () => this.emitPause(true))
      this.ysdk?.on?.('game_api_resume', () => this.emitPause(false))
      try {
        this.player = await this.ysdk.getPlayer?.({ scopes: false })
      } catch {
        this.player = null
      }
      if (this.readyRequested) this.sendReady()
    } catch (err) {
      console.warn('[platform] Yandex SDK unavailable', err)
    }
  }

  private sendReady() {
    if (this.readySent || !this.ysdk) return
    const loading = this.ysdk.features?.LoadingAPI
    if (!loading?.ready) return
    try {
      loading.ready()
      this.readySent = true
    } catch { /* Older SDK builds. */ }
  }

  override gameplayReady(): void {
    this.readyRequested = true
    this.sendReady()
  }

  override gameplayStart(): void {
    try { this.ysdk?.features?.GameplayAPI?.start?.() } catch { /* Optional API. */ }
  }

  override gameplayStop(): void {
    try { this.ysdk?.features?.GameplayAPI?.stop?.() } catch { /* Optional API. */ }
  }

  override getLanguage(): string {
    return normalizeLanguage(this.ysdk?.environment?.i18n?.lang ?? super.getLanguage())
  }

  override async showInterstitial(callbacks?: AdCallbacks): Promise<boolean> {
    const show = this.ysdk?.adv?.showFullscreenAdv
    if (!show) return super.showInterstitial(callbacks)
    return new Promise<boolean>(resolve => {
      let settled = false
      const finish = (shown: boolean, err?: unknown) => {
        if (settled) return
        settled = true
        this.emitPause(false)
        if (err !== undefined) callbacks?.onError?.(err)
        callbacks?.onClose?.(shown)
        resolve(shown)
      }
      this.emitPause(true)
      try {
        show.call(this.ysdk.adv, {
          callbacks: {
            onOpen: () => callbacks?.onOpen?.(),
            onClose: (wasShown: boolean) => finish(Boolean(wasShown)),
            onError: (err: unknown) => finish(false, err),
          },
        })
      } catch (err) {
        finish(false, err)
      }
    })
  }

  override async showRewarded(callbacks?: AdCallbacks): Promise<boolean> {
    const show = this.ysdk?.adv?.showRewardedVideo
    if (!show) return super.showRewarded(callbacks)
    return new Promise<boolean>(resolve => {
      let settled = false
      let rewarded = false
      const finish = (err?: unknown) => {
        if (settled) return
        settled = true
        this.emitPause(false)
        if (err !== undefined) callbacks?.onError?.(err)
        callbacks?.onClose?.(rewarded)
        resolve(rewarded)
      }
      this.emitPause(true)
      try {
        show.call(this.ysdk.adv, {
          callbacks: {
            onOpen: () => callbacks?.onOpen?.(),
            onRewarded: () => { rewarded = true },
            onClose: () => finish(),
            onError: (err: unknown) => finish(err),
          },
        })
      } catch (err) {
        finish(err)
      }
    })
  }

  override async saveData<T>(key: string, value: T): Promise<void> {
    await super.saveData(key, value)
    if (!this.player?.setData) return
    try {
      await this.player.setData({ [key]: value }, true)
    } catch (err) {
      console.warn('[platform] Yandex cloud save failed:', err)
    }
  }

  override async loadData<T>(key: string, fallback: T): Promise<T> {
    if (this.player?.getData) {
      try {
        const data = await this.player.getData([key])
        if (data && key in data && data[key] !== undefined) return data[key] as T
      } catch {
        // Fall through to localStorage.
      }
    }
    return super.loadData(key, fallback)
  }
}

class VKBridgeAdapter extends LocalStorageAdapter {
  override readonly id: PlatformId = 'vk'
  override readonly supportsExternalLinks = platformSupportsExternalLinks('vk')
  override readonly supportsCloud = platformSupportsCloud('vk')
  private bridge: any = null

  override async init(): Promise<void> {
    await super.init()
    try {
      const host = window as SdkWindow
      if (!host.vkBridge?.send) {
        await loadScript('https://unpkg.com/@vkontakte/vk-bridge/dist/browser.min.js')
      }
      this.bridge = host.vkBridge
      if (!this.bridge?.send) return
      await this.bridge.send('VKWebAppInit')
      this.bridge.subscribe?.((event: { detail?: { type?: string } }) => {
        if (event.detail?.type === 'VKWebAppViewHide') this.emitPause(true)
        else if (event.detail?.type === 'VKWebAppViewRestore') this.emitPause(false)
      })
    } catch (err) {
      console.warn('[platform] VK Bridge unavailable', err)
    }
  }

  private async showAd(type: AdType, callbacks?: AdCallbacks): Promise<boolean> {
    if (!this.bridge?.send) return false
    this.emitPause(true)
    callbacks?.onOpen?.()
    try {
      const res = await this.bridge.send('VKWebAppShowNativeAds', {
        ad_format: type === 'rewarded' ? 'reward' : 'interstitial',
      })
      const shown = Boolean(res?.result)
      this.emitPause(false)
      callbacks?.onClose?.(shown)
      return shown
    } catch (err) {
      this.emitPause(false)
      callbacks?.onError?.(err)
      callbacks?.onClose?.(false)
      return false
    }
  }

  override async showInterstitial(callbacks?: AdCallbacks): Promise<boolean> {
    if (!this.bridge?.send) return super.showInterstitial(callbacks)
    return this.showAd('interstitial', callbacks)
  }

  override async showRewarded(callbacks?: AdCallbacks): Promise<boolean> {
    if (!this.bridge?.send) return super.showRewarded(callbacks)
    return this.showAd('rewarded', callbacks)
  }

  override async saveData<T>(key: string, value: T): Promise<void> {
    await super.saveData(key, value)
    if (!this.bridge?.send) return
    try {
      await this.bridge.send('VKWebAppStorageSet', { key, value: JSON.stringify(value) })
    } catch (err) {
      console.warn('[platform] VK storage set failed:', err)
    }
  }

  override async loadData<T>(key: string, fallback: T): Promise<T> {
    if (this.bridge?.send) {
      try {
        const res = await this.bridge.send('VKWebAppStorageGet', { keys: [key] })
        const raw = res?.keys?.[0]?.value
        if (typeof raw === 'string' && raw.length) return JSON.parse(raw) as T
      } catch {
        // Fall through to localStorage.
      }
    }
    return super.loadData(key, fallback)
  }
}

class CrazyGamesAdapter extends LocalStorageAdapter {
  override readonly id: PlatformId = 'crazygames'
  override readonly supportsExternalLinks = platformSupportsExternalLinks('crazygames')
  override readonly supportsCloud = platformSupportsCloud('crazygames')
  private sdk: any = null

  override async init(): Promise<void> {
    await super.init()
    try {
      const host = window as SdkWindow
      if (!host.CrazyGames?.SDK) await loadScript('https://sdk.crazygames.com/crazygames-sdk-v3.js')
      this.sdk = host.CrazyGames?.SDK
      if (!this.sdk?.init) return
      await this.sdk.init()
    } catch (err) {
      console.warn('[platform] CrazyGames SDK unavailable', err)
    }
  }

  override gameplayReady(): void {
    try { this.sdk?.game?.loadingStop?.() } catch { /* Optional API. */ }
  }

  override gameplayStart(): void {
    try { this.sdk?.game?.gameplayStart?.() } catch { /* Optional API. */ }
  }

  override gameplayStop(): void {
    try { this.sdk?.game?.gameplayStop?.() } catch { /* Optional API. */ }
  }

  private requestAd(type: 'midgame' | 'rewarded', callbacks?: AdCallbacks): Promise<boolean> {
    const requestAd = this.sdk?.ad?.requestAd
    if (typeof requestAd !== 'function') return Promise.resolve(false)
    return new Promise<boolean>(resolve => {
      let settled = false
      const finish = (completed: boolean, err?: unknown) => {
        if (settled) return
        settled = true
        this.emitPause(false)
        if (err !== undefined) callbacks?.onError?.(err)
        callbacks?.onClose?.(completed)
        resolve(completed)
      }
      this.emitPause(true)
      try {
        const result = requestAd.call(this.sdk.ad, type, {
          adStarted: () => callbacks?.onOpen?.(),
          adFinished: () => finish(true),
          adError: (err: unknown) => finish(false, err),
        })
        if (result && typeof result.catch === 'function') {
          result.catch((err: unknown) => finish(false, err))
        }
      } catch (err) {
        finish(false, err)
      }
    })
  }

  override showInterstitial(callbacks?: AdCallbacks): Promise<boolean> {
    if (!this.sdk?.ad?.requestAd) return super.showInterstitial(callbacks)
    return this.requestAd('midgame', callbacks)
  }

  override showRewarded(callbacks?: AdCallbacks): Promise<boolean> {
    if (!this.sdk?.ad?.requestAd) return super.showRewarded(callbacks)
    return this.requestAd('rewarded', callbacks)
  }

  override async saveData<T>(key: string, value: T): Promise<void> {
    await super.saveData(key, value)
    try { this.sdk?.data?.setItem?.(key, JSON.stringify(value)) } catch { /* Fallback already saved. */ }
  }

  override async loadData<T>(key: string, fallback: T): Promise<T> {
    try {
      const raw = this.sdk?.data?.getItem?.(key)
      if (typeof raw === 'string') return JSON.parse(raw) as T
    } catch {
      // Fall through to localStorage.
    }
    return super.loadData(key, fallback)
  }
}

export function createPlatformAdapter(target?: PlatformId): PlatformAdapter {
  switch (target ?? currentPlatformId()) {
    case 'yandex':
      return new YandexGamesAdapter()
    case 'vk':
      return new VKBridgeAdapter()
    case 'crazygames':
      return new CrazyGamesAdapter()
    default:
      return new LocalStorageAdapter()
  }
}
