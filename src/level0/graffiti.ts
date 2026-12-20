import * as T from 'three'
import { CELL, DOOR, GATE_WIDTH, WALL } from './plan'
import { MODEL_ANISOTROPY, tuneTexture } from './quality'

export type GraffitiMark = {
  paint: (c: CanvasRenderingContext2D, w: number, h: number) => void
  x: number
  y: number
  z: number
  w: number
  h: number
  axis: 'x' | 'z'
  flip?: boolean
}

const HALF = CELL / 2
const EPS = 0.01
const stubCenter = (CELL + GATE_WIDTH) / 4
const doorSegmentCenter = (HALF + DOOR / 2) / 2
// Visible face of the start-room north wall east return: from the doorway jamb to the east corner.
const startReturnCenter = (DOOR / 2 + HALF - WALL) / 2

/** Sparse authored wall markings, kept inside a single flat wall face each. */
export const LEVEL0_GRAFFITI: readonly GraffitiMark[] = [
  {
    paint: tally,
    x: -HALF + WALL + EPS,
    y: 1.55,
    z: 0.85,
    w: 0.7,
    h: 0.55,
    axis: 'x',
  },
  {
    paint: noExit,
    x: startReturnCenter,
    y: 1.7,
    z: HALF - WALL - EPS,
    w: 1.1,
    h: 0.45,
    axis: 'z',
    flip: true,
  },
  {
    paint: arrowDown,
    x: CELL * 1.5 - WALL - EPS,
    y: 1.35,
    z: CELL * 0.4,
    w: 0.45,
    h: 0.7,
    axis: 'x',
    flip: true,
  },
  {
    paint: scribble,
    // Keep clear of the perpendicular gateway return at the east corner.
    x: CELL * 2 + stubCenter - 0.08,
    y: 1.85,
    z: -HALF + WALL + EPS,
    w: 0.72,
    h: 0.5,
    axis: 'z',
  },
  {
    paint: dontLook,
    x: CELL * 4 + doorSegmentCenter,
    y: 1.6,
    z: CELL * 1.5 - WALL - EPS,
    w: 1.2,
    h: 0.4,
    axis: 'z',
    flip: true,
  },
]

/** Sparse wall markings - tally, arrows, scribbled words. Canvas so no new assets. */
export function buildLevel0Graffiti(scene: T.Scene) {
  for (const mark of LEVEL0_GRAFFITI) {
    const tex = graffitiTexture(mark.paint, 512, Math.round(512 * (mark.h / mark.w)))
    const mat = new T.MeshStandardMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      roughness: 1,
      metalness: 0,
      dithering: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    const mesh = new T.Mesh(new T.PlaneGeometry(mark.w, mark.h), mat)
    mesh.position.set(mark.x, mark.y, mark.z)
    if (mark.axis === 'x') {
      mesh.rotation.y = mark.flip ? -Math.PI / 2 : Math.PI / 2
    } else if (mark.flip) {
      mesh.rotation.y = Math.PI
    }
    scene.add(mesh)
  }
}

function graffitiTexture(
  paint: (c: CanvasRenderingContext2D, w: number, h: number) => void,
  w: number,
  h: number,
) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, w, h)
  paint(ctx, w, h)
  const tex = new T.CanvasTexture(canvas)
  return tuneTexture(tex, { srgb: true, anisotropy: MODEL_ANISOTROPY })
}

function ink(c: CanvasRenderingContext2D, alpha = 0.82) {
  c.strokeStyle = `rgba(28, 22, 14, ${alpha})`
  c.fillStyle = `rgba(28, 22, 14, ${alpha})`
  c.lineCap = 'round'
  c.lineJoin = 'round'
}

function tally(c: CanvasRenderingContext2D, w: number, h: number) {
  ink(c, 0.78)
  c.lineWidth = w * 0.035
  const n = 5
  for (let i = 0; i < n; i++) {
    const x = w * (0.18 + i * 0.14)
    c.beginPath()
    c.moveTo(x + (Math.random() - 0.5) * 4, h * 0.2)
    c.lineTo(x + (Math.random() - 0.5) * 6, h * 0.78)
    c.stroke()
  }
  c.beginPath()
  c.moveTo(w * 0.14, h * 0.28)
  c.lineTo(w * 0.82, h * 0.72)
  c.stroke()
}

function noExit(c: CanvasRenderingContext2D, w: number, h: number) {
  ink(c, 0.75)
  c.font = `700 ${Math.floor(h * 0.42)}px "IBM Plex Mono", monospace`
  c.fillText('NO EXIT', w * 0.08, h * 0.62)
  c.lineWidth = h * 0.06
  c.beginPath()
  c.moveTo(w * 0.06, h * 0.22)
  c.lineTo(w * 0.94, h * 0.78)
  c.stroke()
}

function arrowDown(c: CanvasRenderingContext2D, w: number, h: number) {
  ink(c, 0.7)
  c.lineWidth = w * 0.12
  c.beginPath()
  c.moveTo(w * 0.5, h * 0.12)
  c.lineTo(w * 0.5, h * 0.62)
  c.stroke()
  c.beginPath()
  c.moveTo(w * 0.22, h * 0.52)
  c.lineTo(w * 0.5, h * 0.88)
  c.lineTo(w * 0.78, h * 0.52)
  c.stroke()
}

function scribble(c: CanvasRenderingContext2D, w: number, h: number) {
  ink(c, 0.55)
  c.lineWidth = w * 0.02
  c.beginPath()
  c.moveTo(w * 0.1, h * 0.35)
  for (let i = 0; i < 18; i++) {
    c.lineTo(w * (0.1 + i * 0.045), h * (0.35 + Math.sin(i * 1.7) * 0.28 + (i % 3) * 0.04))
  }
  c.stroke()
  ink(c, 0.65)
  c.font = `600 ${Math.floor(h * 0.28)}px "IBM Plex Mono", monospace`
  c.fillText('???', w * 0.55, h * 0.78)
}

function dontLook(c: CanvasRenderingContext2D, w: number, h: number) {
  ink(c, 0.72)
  c.font = `700 ${Math.floor(h * 0.38)}px "IBM Plex Mono", monospace`
  c.fillText("DON'T LOOK", w * 0.06, h * 0.58)
  c.lineWidth = h * 0.04
  c.beginPath()
  c.moveTo(w * 0.05, h * 0.72)
  c.lineTo(w * 0.9, h * 0.78)
  c.stroke()
}
