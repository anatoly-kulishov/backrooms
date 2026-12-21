import type { PerspectiveCamera, WebGLRenderer } from 'three'

export const profiles = {
  low: { pixels: 1280 * 720, dpr: 1.5, shadowSize: 0, shadowInterval: Infinity, anisotropy: 4, menuFps: 10 },
  balanced: { pixels: 1920 * 1080, dpr: 2, shadowSize: 512, shadowInterval: 0.24, anisotropy: 8, menuFps: 15 },
  high: { pixels: 2560 * 1440, dpr: 2.5, shadowSize: 1024, shadowInterval: 0.12, anisotropy: 16, menuFps: 30 },
} as const

export type Quality = keyof typeof profiles
export type QualityPreference = Quality | 'auto'

export function parseQuality(value: string | null): QualityPreference {
  return value === 'low' || value === 'balanced' || value === 'high' ? value : 'auto'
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

export function initialQuality(telegram: boolean, touch: boolean, preference = qualityPreference()): Quality {
  if (preference !== 'auto') return preference
  return telegram || touch ? 'balanced' : 'high'
}

/** Software WebGL (SwiftShader, llvmpipe) cannot hold the normal profiles. */
export function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  const extension = gl.getExtension('WEBGL_debug_renderer_info')
  const raw = extension
    ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)
    : gl.getParameter(gl.RENDERER)
  return typeof raw === 'string' && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(raw)
}

/** Ignore isolated stalls and require two consecutive slow windows before stepping down. */
export class FrameBudget {
  private samples = 0
  private slow = 0
  private slowWindows = 0

  sample(ms: number, current: Quality): Quality {
    if (current === 'low' || ms <= 0) return current
    if (ms > 42) this.slow++
    if (++this.samples < 60) return current
    this.slowWindows = this.slow >= 30 ? this.slowWindows + 1 : 0
    this.samples = this.slow = 0
    if (this.slowWindows < 2) return current
    this.slowWindows = 0
    return current === 'high' ? 'balanced' : 'low'
  }
}

export function pixelRatio(quality: Quality, width: number, height: number, dpr: number, scale: number) {
  const profile = profiles[quality]
  const factor = Number.isFinite(scale) && scale > 0 ? Math.min(1, Math.max(0.5, scale)) : 1
  const budget = Math.sqrt(profile.pixels / Math.max(1, width * height)) * factor
  return Math.min(dpr, profile.dpr, budget)
}

/** The host may reserve part of the window for its own controls. */
export function fitRenderer(renderer: WebGLRenderer, camera: PerspectiveCamera, quality: Quality, telegram: boolean) {
  const viewport = telegram ? renderer.domElement.getBoundingClientRect() : window.visualViewport
  const width = Math.max(1, Math.round(viewport?.width || innerWidth))
  const height = Math.max(1, Math.round(viewport?.height || innerHeight))
  const scale = Number(new URLSearchParams(location.search).get('scale'))
  const ratio = pixelRatio(quality, width, height, devicePixelRatio, scale)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  renderer.setDrawingBufferSize(width, height, ratio)
  return { width, height }
}
