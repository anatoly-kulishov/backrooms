import { showDialog } from './dialogs'

export type LevelMapSnapshot = {
  explored?: Iterable<string>
  player?: { x: number; z: number; yaw: number }
  prologue?: { x: number; z: number; yaw: number }
  elapsed?: number
  survival?: boolean
}

type Box = { x: number; y: number; w: number; h: number }

const MIN_ZOOM = 0.65
const MAX_ZOOM = 5
const ZOOM_STEP = 1.28

let provider: (() => LevelMapSnapshot) | undefined
let renderer: ((snapshot: LevelMapSnapshot) => string) | undefined
let canvas: HTMLElement | null = null
let svgEl: SVGSVGElement | null = null
let baseBox: Box | undefined
let viewBox: Box | undefined
const pointers = new Map<number, { x: number; y: number }>()
let lastPointer = { x: 0, y: 0 }
let pinch: { lastDist: number; lastMidX: number; lastMidY: number } | undefined
let hasOpenedMap = false

export function setMapStateProvider(next: (() => LevelMapSnapshot) | undefined) {
  provider = next
}

/** The Level 0 game layer owns the SVG builder; the shell only hosts the dialog. */
export function setMapRenderer(next: ((snapshot: LevelMapSnapshot) => string) | undefined) {
  renderer = next
}

function currentSnapshot(): LevelMapSnapshot {
  if (provider) return provider()
  return { explored: [] }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function currentZoom() {
  if (!baseBox || !viewBox) return 1
  return baseBox.w / viewBox.w
}

function clampBox(box: Box): Box {
  if (!baseBox) return box
  const w = clamp(box.w, baseBox.w / MAX_ZOOM, baseBox.w / MIN_ZOOM)
  const h = baseBox.h * (w / baseBox.w)
  let x = box.x
  let y = box.y
  if (w >= baseBox.w) x = baseBox.x - (w - baseBox.w) / 2
  else x = clamp(x, baseBox.x, baseBox.x + baseBox.w - w)
  if (h >= baseBox.h) y = baseBox.y - (h - baseBox.h) / 2
  else y = clamp(y, baseBox.y, baseBox.y + baseBox.h - h)
  return { x, y, w, h }
}

function syncView() {
  if (!svgEl || !viewBox || !baseBox) return
  svgEl.setAttribute(
    'viewBox',
    `${viewBox.x.toFixed(1)} ${viewBox.y.toFixed(1)} ${viewBox.w.toFixed(1)} ${viewBox.h.toFixed(1)}`,
  )
  const level = document.getElementById('map-zoom-level')
  if (level) level.textContent = `${Math.round((baseBox.w / viewBox.w) * 100)}%`
  const zoomIn = document.getElementById('map-zoom-in') as HTMLButtonElement | null
  const zoomOut = document.getElementById('map-zoom-out') as HTMLButtonElement | null
  if (zoomIn) zoomIn.disabled = currentZoom() >= MAX_ZOOM - 0.001
  if (zoomOut) zoomOut.disabled = currentZoom() <= MIN_ZOOM + 0.001
  const center = document.getElementById('map-center-player') as HTMLButtonElement | null
  if (center) center.disabled = !svgEl.dataset.playerX
}

function svgPoint(clientX: number, clientY: number) {
  if (!svgEl) return undefined
  const ctm = svgEl.getScreenCTM()
  if (!ctm) return undefined
  const point = svgEl.createSVGPoint()
  point.x = clientX
  point.y = clientY
  return point.matrixTransform(ctm.inverse())
}

function zoomBy(factor: number, anchor?: { x: number; y: number }) {
  if (!baseBox || !viewBox) return
  const nextZoom = clamp(currentZoom() * factor, MIN_ZOOM, MAX_ZOOM)
  const ratio = currentZoom() / nextZoom
  const w = viewBox.w * ratio
  const h = viewBox.h * ratio
  const ax = anchor?.x ?? viewBox.x + viewBox.w / 2
  const ay = anchor?.y ?? viewBox.y + viewBox.h / 2
  const x = ax - (ax - viewBox.x) * ratio
  const y = ay - (ay - viewBox.y) * ratio
  viewBox = clampBox({ x, y, w, h })
  syncView()
}

function panByPixels(dx: number, dy: number) {
  if (!svgEl || !viewBox) return
  const ctm = svgEl.getScreenCTM()
  if (!ctm || !ctm.a || !ctm.d) return
  viewBox = clampBox({
    ...viewBox,
    x: viewBox.x - dx / ctm.a,
    y: viewBox.y - dy / ctm.d,
  })
  syncView()
}

function renderMap(resetView = false) {
  const dialog = document.querySelector<HTMLDialogElement>('#level-map')
  if (!dialog || !canvas || !renderer) return
  const previous = !resetView && baseBox && viewBox
    ? {
        zoom: baseBox.w / viewBox.w,
        cx: viewBox.x + viewBox.w / 2,
        cy: viewBox.y + viewBox.h / 2,
        baseW: baseBox.w,
        baseH: baseBox.h,
        originX: Number(svgEl?.dataset.originX),
        originY: Number(svgEl?.dataset.originY),
      }
    : undefined
  canvas.innerHTML = renderer(currentSnapshot())
  svgEl = canvas.querySelector('svg')
  if (!svgEl) return
  const [x, y, w, h] = (svgEl.getAttribute('viewBox') ?? '0 0 1 1').split(/\s+/).map(Number)
  baseBox = { x, y, w, h }
  if (previous) {
    const vw = baseBox.w / previous.zoom
    const vh = baseBox.h / previous.zoom
    const moved =
      !Number.isFinite(previous.originX) || !Number.isFinite(previous.originY) ||
      previous.originX !== Number(svgEl.dataset.originX) ||
      previous.originY !== Number(svgEl.dataset.originY) ||
      previous.baseW !== baseBox.w || previous.baseH !== baseBox.h
    const playerX = Number(svgEl.dataset.playerX)
    const playerY = Number(svgEl.dataset.playerY)
    const hasPlayer = Number.isFinite(playerX) && Number.isFinite(playerY)
    let centerX = previous.cx
    let centerY = previous.cy
    if (hasPlayer) {
      const outside =
        playerX < previous.cx - vw * 0.38 || playerX > previous.cx + vw * 0.38 ||
        playerY < previous.cy - vh * 0.38 || playerY > previous.cy + vh * 0.38
      if (moved || outside) {
        centerX = playerX
        centerY = playerY
      }
    } else if (moved) {
      viewBox = { ...baseBox }
      syncView()
      return
    }
    viewBox = clampBox({ x: centerX - vw / 2, y: centerY - vh / 2, w: vw, h: vh })
  } else {
    viewBox = { ...baseBox }
  }
  syncView()
}

function bindControls() {
  const zoomIn = document.getElementById('map-zoom-in')
  const zoomOut = document.getElementById('map-zoom-out')
  const reset = document.getElementById('map-reset')
  const center = document.getElementById('map-center-player')
  zoomIn?.addEventListener('click', () => zoomBy(ZOOM_STEP))
  zoomOut?.addEventListener('click', () => zoomBy(1 / ZOOM_STEP))
  reset?.addEventListener('click', () => {
    if (!baseBox) return
    viewBox = { ...baseBox }
    syncView()
  })
  center?.addEventListener('click', () => {
    if (!svgEl || !baseBox) return
    const px = Number(svgEl.dataset.playerX)
    const py = Number(svgEl.dataset.playerY)
    if (!Number.isFinite(px) || !Number.isFinite(py)) return
    const zoom = Math.max(currentZoom(), 1.7)
    const w = baseBox.w / zoom
    const h = baseBox.h / zoom
    viewBox = clampBox({ x: px - w / 2, y: py - h / 2, w, h })
    syncView()
  })
}

function bindPointerControls() {
  if (!canvas) return
  canvas.addEventListener('wheel', event => {
    if (!svgEl || !viewBox) return
    event.preventDefault()
    const anchor = svgPoint(event.clientX, event.clientY)
    zoomBy(event.deltaY < 0 ? 1.14 : 1 / 1.14, anchor)
  }, { passive: false })

  canvas.addEventListener('pointerdown', event => {
    if (!svgEl || !viewBox) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (!(event.target instanceof Node) || !svgEl.contains(event.target)) return
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    try { svgEl.setPointerCapture(event.pointerId) } catch { /* Optional capture. */ }
    if (pointers.size === 1) {
      lastPointer = { x: event.clientX, y: event.clientY }
      canvas?.classList.add('is-dragging')
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]
      pinch = {
        lastDist: Math.hypot(a.x - b.x, a.y - b.y),
        lastMidX: (a.x + b.x) / 2,
        lastMidY: (a.y + b.y) / 2,
      }
    }
  })

  canvas.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId) || !svgEl || !viewBox) return
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.size === 1) {
      const dx = event.clientX - lastPointer.x
      const dy = event.clientY - lastPointer.y
      lastPointer = { x: event.clientX, y: event.clientY }
      if (dx || dy) panByPixels(dx, dy)
      return
    }
    if (pointers.size >= 2 && pinch) {
      const [a, b] = [...pointers.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const midX = (a.x + b.x) / 2
      const midY = (a.y + b.y) / 2
      if (pinch.lastDist > 0 && dist > 0) {
        const anchor = svgPoint(midX, midY)
        zoomBy(dist / pinch.lastDist, anchor)
        panByPixels(midX - pinch.lastMidX, midY - pinch.lastMidY)
      }
      pinch = { lastDist: dist, lastMidX: midX, lastMidY: midY }
    }
  })

  const release = (event: PointerEvent) => {
    if (!pointers.has(event.pointerId)) return
    pointers.delete(event.pointerId)
    if (pointers.size === 1) {
      const [remaining] = [...pointers.values()]
      lastPointer = { x: remaining.x, y: remaining.y }
      pinch = undefined
    } else if (pointers.size === 0) {
      pinch = undefined
      canvas?.classList.remove('is-dragging')
    }
  }
  canvas.addEventListener('pointerup', release)
  canvas.addEventListener('pointercancel', release)
  canvas.addEventListener('lostpointercapture', release)

  canvas.addEventListener('dblclick', event => {
    if (!svgEl || !viewBox) return
    const anchor = svgPoint(event.clientX, event.clientY)
    zoomBy(1.6, anchor)
  })
}

export function bindMapView() {
  const button = document.getElementById('show-map')
  const dialog = document.querySelector<HTMLDialogElement>('#level-map')
  canvas = document.getElementById('level-map-canvas')
  if (!button || !dialog || !canvas) return
  bindControls()
  bindPointerControls()
  const openMap = () => {
    if (dialog.open) return
    renderMap(!hasOpenedMap)
    hasOpenedMap = true
    showDialog(dialog, button, document.getElementById('map-title') ?? undefined)
  }
  button.addEventListener('click', openMap)
  window.addEventListener('backrooms:open-map', openMap)
  document.addEventListener('backrooms:lang', () => {
    if (dialog.open) renderMap(false)
  })
}
