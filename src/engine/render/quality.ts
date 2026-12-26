import type { PerspectiveCamera, WebGLRenderer } from 'three'

export type QualityProfile = {
  /** Upper bound for the drawing buffer in pixels. */
  pixels: number
  dpr: number
  shadowSize: number
  shadowInterval: number
  anisotropy: number
  menuFps: number
  /** Point light pool active in the scene; fixed at build time to avoid shader recompiles. */
  lights: number
  /** EffectComposer film chain; minimal renders straight to the canvas. */
  post: boolean
  /** Image-based lighting from RoomEnvironment. */
  environment: boolean
  /** Normal maps on surfaces and models. */
  normalMaps: boolean
  /** Generated chunk streaming radius in cells. */
  loadRadius: number
  /** p95 window above this counts as slow for the adaptive budget. */
  frameBudgetMs: number
}

export const profiles: Record<'minimal' | 'low' | 'balanced' | 'high', QualityProfile> = {
  minimal: {
    pixels: 960 * 540, dpr: 1, shadowSize: 0, shadowInterval: Infinity, anisotropy: 1, menuFps: 8,
    lights: 2, post: false, environment: false, normalMaps: false, loadRadius: 3, frameBudgetMs: 33.3,
  },
  low: {
    pixels: 1280 * 720, dpr: 1.5, shadowSize: 0, shadowInterval: Infinity, anisotropy: 2, menuFps: 10,
    lights: 3, post: true, environment: false, normalMaps: true, loadRadius: 4, frameBudgetMs: 33.3,
  },
  balanced: {
    pixels: 1920 * 1080, dpr: 2, shadowSize: 512, shadowInterval: 0.24, anisotropy: 8, menuFps: 15,
    lights: 6, post: true, environment: true, normalMaps: true, loadRadius: 4, frameBudgetMs: 20,
  },
  high: {
    pixels: 2560 * 1440, dpr: 2.5, shadowSize: 1024, shadowInterval: 0.12, anisotropy: 16, menuFps: 30,
    lights: 6, post: true, environment: true, normalMaps: true, loadRadius: 4, frameBudgetMs: 20,
  },
}

export type Quality = keyof typeof profiles
export type QualityPreference = Quality | 'auto'

export const QUALITY_ORDER: readonly Quality[] = ['minimal', 'low', 'balanced', 'high']

export function parseQuality(value: string | null): QualityPreference {
  return value === 'minimal' || value === 'low' || value === 'balanced' || value === 'high' ? value : 'auto'
}

export function qualityPreference(): QualityPreference {
  const query = new URLSearchParams(location.search)
  if (query.has('quality')) return parseQuality(query.get('quality'))
  try {
    return parseQuality(localStorage.getItem('backrooms.quality'))
  } catch {
    return 'auto'
  }
}

export type DeviceHints = {
  /** navigator.deviceMemory in GiB, when the browser exposes it. */
  memory?: number
  cores?: number
  saveData?: boolean
  touch?: boolean
  telegram?: boolean
}

/** Read coarse device hints once before the first load. */
export function deviceHints(touch: boolean, telegram: boolean): DeviceHints {
  const nav = navigator as Navigator & {
    deviceMemory?: number
    connection?: { saveData?: boolean }
  }
  return {
    memory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    cores: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined,
    saveData: nav.connection?.saveData === true,
    touch,
    telegram,
  }
}

/** True when the device or connection cannot afford the desktop asset tier. */
export function wantsMobileAssets(quality: Quality, hints: DeviceHints = {}): boolean {
  if (hints.saveData || hints.touch || hints.telegram) return true
  if (quality === 'low' || quality === 'minimal') return true
  return (hints.memory !== undefined && hints.memory <= 4) ||
    (hints.cores !== undefined && hints.cores <= 4)
}

export function initialQuality(
  telegram: boolean,
  touch: boolean,
  preference = qualityPreference(),
  hints: DeviceHints = { touch, telegram },
): Quality {
  if (preference !== 'auto') return preference
  if (hints.saveData || (hints.memory !== undefined && hints.memory <= 2)) return 'minimal'
  const weakCores = hints.cores !== undefined && hints.cores <= 4
  if (telegram || touch) return weakCores ? 'minimal' : 'low'
  if (weakCores) return 'low'
  return hints.memory === undefined ? 'balanced' : 'high'
}

/** Software WebGL (SwiftShader, llvmpipe) cannot hold the normal profiles. */
export function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  const extension = gl.getExtension('WEBGL_debug_renderer_info')
  const raw = extension
    ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)
    : gl.getParameter(gl.RENDERER)
  return typeof raw === 'string' && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(raw)
}

export const FRAME_WINDOW = 36
export const SLOW_WINDOWS_TO_STEP = 2
export const FAST_WINDOWS_TO_RAISE = 8
export const LONG_FRAME_MS = 50
export const MIN_RESOLUTION_SCALE = 0.6
export const RESOLUTION_STEP = 0.15
export const RESOLUTION_RAISE_STEP = 0.05

export type FrameBudgetStep = {
  quality: Quality
  scale: number
  changed: boolean
  reason?: 'quality' | 'scale-down' | 'scale-up'
}

export function nextLowerQuality(current: Quality): Quality | undefined {
  const index = QUALITY_ORDER.indexOf(current)
  return index > 0 ? QUALITY_ORDER[index - 1] : undefined
}

function roundScale(value: number) {
  return Math.round(value * 100) / 100
}

/**
 * p95 frame budget with two consecutive slow windows before stepping down.
 * On the lowest profile it lowers the resolution scale before giving up.
 */
export class FrameBudget {
  private frames: number[] = []
  private slowWindows = 0
  private fastWindows = 0

  sample(ms: number, current: Quality, scale = 1): FrameBudgetStep {
    const currentScale = roundScale(Math.min(1, Math.max(MIN_RESOLUTION_SCALE, scale)))
    if (!Number.isFinite(ms) || ms <= 0) return { quality: current, scale: currentScale, changed: false }
    if (ms > LONG_FRAME_MS) {
      this.frames.length = 0
      this.slowWindows = 0
      this.fastWindows = 0
      if (currentScale > MIN_RESOLUTION_SCALE + 1e-6) {
        const next = Math.max(MIN_RESOLUTION_SCALE, roundScale(currentScale - RESOLUTION_STEP))
        return { quality: current, scale: next, changed: true, reason: 'scale-down' }
      }
      const lower = nextLowerQuality(current)
      if (lower) return { quality: lower, scale: 1, changed: true, reason: 'quality' }
      return { quality: current, scale: currentScale, changed: false }
    }
    this.frames.push(ms)
    if (this.frames.length < FRAME_WINDOW) return { quality: current, scale: currentScale, changed: false }
    const sorted = [...this.frames].sort((a, b) => a - b)
    this.frames.length = 0
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]
    const slow = p95 > profiles[current].frameBudgetMs
    if (slow) {
      this.slowWindows++
      this.fastWindows = 0
    } else {
      this.slowWindows = 0
      this.fastWindows++
    }
    if (this.slowWindows >= SLOW_WINDOWS_TO_STEP) {
      this.slowWindows = 0
      const lower = nextLowerQuality(current)
      if (lower) return { quality: lower, scale: 1, changed: true, reason: 'quality' }
      if (currentScale > MIN_RESOLUTION_SCALE + 1e-6) {
        const next = Math.max(MIN_RESOLUTION_SCALE, roundScale(currentScale - RESOLUTION_STEP))
        this.fastWindows = 0
        return { quality: current, scale: next, changed: true, reason: 'scale-down' }
      }
      return { quality: current, scale: currentScale, changed: false }
    }
    if (this.fastWindows >= FAST_WINDOWS_TO_RAISE && currentScale < 1 - 1e-6) {
      this.fastWindows = 0
      const next = Math.min(1, roundScale(currentScale + RESOLUTION_RAISE_STEP))
      return { quality: current, scale: next, changed: true, reason: 'scale-up' }
    }
    return { quality: current, scale: currentScale, changed: false }
  }
}

export function pixelRatio(quality: Quality, width: number, height: number, dpr: number, scale: number) {
  const profile = profiles[quality]
  const factor = Number.isFinite(scale) && scale > 0 ? Math.min(1, Math.max(MIN_RESOLUTION_SCALE, scale)) : 1
  const budget = Math.sqrt(profile.pixels / Math.max(1, width * height)) * factor
  return Math.min(dpr, profile.dpr, budget)
}

export function urlResolutionScale() {
  const raw = Number(new URLSearchParams(location.search).get('scale'))
  if (!Number.isFinite(raw) || raw <= 0) return 1
  return Math.min(1, Math.max(MIN_RESOLUTION_SCALE, raw))
}

/** The host may reserve part of the window for its own controls. */
export function fitRenderer(
  renderer: WebGLRenderer,
  camera: PerspectiveCamera,
  quality: Quality,
  telegram: boolean,
  scale = urlResolutionScale(),
) {
  const viewport = telegram ? renderer.domElement.getBoundingClientRect() : window.visualViewport
  const width = Math.max(1, Math.round(viewport?.width || innerWidth))
  const height = Math.max(1, Math.round(viewport?.height || innerHeight))
  const ratio = pixelRatio(quality, width, height, devicePixelRatio, scale)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  renderer.setDrawingBufferSize(width, height, ratio)
  return { width, height }
}
