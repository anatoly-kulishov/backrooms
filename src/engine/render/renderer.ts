import * as T from 'three'
import type { Quality } from './quality'

/** Renderer bootstrap: context, colour pipeline and tone mapping for the game. */
export function createRenderer(
  canvas: HTMLCanvasElement,
  quality: Quality,
  options: { context?: WebGLRenderingContext; exposure: number; antialias?: boolean },
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    context: options.context,
    antialias: options.antialias ?? quality !== 'low',
  })
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = options.exposure
  return renderer
}

export function createGameCamera() {
  return new T.PerspectiveCamera(72, 1, 0.04, 60)
}

/** Shadow map size is driven by quality; the map is redrawn on demand. */
export function configureShadowMap(renderer: T.WebGLRenderer, size: number) {
  renderer.shadowMap.enabled = size > 0
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = size > 0
  return size
}
