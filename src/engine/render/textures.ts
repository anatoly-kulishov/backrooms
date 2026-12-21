import type { Texture, WebGLRenderer } from 'three'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'

let loader: KTX2Loader | undefined

/** Resolve the bundled Basis transcoder relative to Vite's configured base. */
export function basisTranscoderPath(base: string) {
  return (base.endsWith('/') ? base : base + '/') + 'basis/'
}

/** Create one shared KTX2 loader for the renderer before level assets load. */
export function configureKtx2(renderer: WebGLRenderer) {
  if (!loader) {
    const base = import.meta.env.BASE_URL || '/'
    loader = new KTX2Loader().setTranscoderPath(basisTranscoderPath(base))
  }
  loader.detectSupport(renderer)
  return loader
}

export function loadKtx2Texture(url: string): Promise<Texture> {
  if (!loader) return Promise.reject(new Error('KTX2 loader is not configured'))
  return loader.loadAsync(url)
}
