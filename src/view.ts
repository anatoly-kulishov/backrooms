import * as T from 'three'

/** Fit the drawing buffer to the CSS canvas and the mobile/desktop pixel budget. */
export function fitRenderer(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
  const width = window.visualViewport?.width ?? innerWidth
  const height = window.visualViewport?.height ?? innerHeight
  camera.aspect = width / Math.max(1, height)
  camera.updateProjectionMatrix()
  const touch = document.documentElement.classList.contains('touch')
  const scale = renderScale()
  const pixels = (touch ? 1280 * 720 : 1920 * 1080) * scale * scale
  const budget = Math.sqrt(pixels / Math.max(1, width * height))
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, budget))
  renderer.setSize(width, height, false)
  return { width, height, buffer: renderer.getDrawingBufferSize(new T.Vector2()) }
}

function renderScale() {
  const raw = Number(new URLSearchParams(location.search).get('scale'))
  if (!Number.isFinite(raw) || raw <= 0) return 1
  return Math.min(1, Math.max(0.5, raw))
}
