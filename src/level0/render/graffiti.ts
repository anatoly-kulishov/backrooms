import * as T from 'three'
import { level0Asset } from '../../app/assets/assets'
import { CELL, DOOR, GATE_WIDTH, NOCLIP_WIDTH, WALL } from '../world/plan'
import { activeWorld } from '../world/world'
import { MODEL_ANISOTROPY, tuneTexture } from '../../engine/render/materials'

type Random = () => number
type Point = readonly [number, number]
type Glyph = { advance: number; strokes: readonly (readonly Point[])[] }

export type GraffitiMark = {
  id: string
  paint: (c: CanvasRenderingContext2D, w: number, h: number, rand: Random) => void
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
// Visible face of the start-room south wall east of the blue tape doorway.
const tapeReturnCenter = (NOCLIP_WIDTH / 2 + HALF - WALL) / 2

const INK = '34, 25, 15'

function makeRandom(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function seedFrom(text: string) {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

// Hand-built uppercase stroke font. Loaded webfonts are unavailable to canvas
// in time, so every glyph is drawn as an uneven painted stroke instead.
const GLYPHS: Record<string, Glyph> = {
  A: { advance: 0.66, strokes: [[[0, 1], [0.5, 0], [1, 1]], [[0.18, 0.62], [0.82, 0.62]]] },
  B: {
    advance: 0.64,
    strokes: [
      [[0.05, 0], [0.05, 1]],
      [[0.05, 0], [0.66, 0.02], [0.9, 0.18], [0.78, 0.42], [0.05, 0.5]],
      [[0.05, 0.5], [0.78, 0.54], [0.94, 0.72], [0.8, 0.94], [0.05, 1]],
    ],
  },
  C: { advance: 0.64, strokes: [[[0.92, 0.16], [0.7, 0.03], [0.32, 0.02], [0.08, 0.22], [0.04, 0.55], [0.12, 0.84], [0.4, 0.98], [0.72, 0.96], [0.94, 0.82]]] },
  D: {
    advance: 0.66,
    strokes: [
      [[0.05, 0], [0.05, 1]],
      [[0.05, 0], [0.55, 0.02], [0.9, 0.22], [0.96, 0.5], [0.88, 0.78], [0.55, 0.97], [0.05, 1]],
    ],
  },
  E: { advance: 0.6, strokes: [[[0.92, 0], [0.06, 0], [0.06, 1], [0.94, 1]], [[0.06, 0.49], [0.76, 0.49]]] },
  F: { advance: 0.58, strokes: [[[0.92, 0], [0.06, 0], [0.06, 1]], [[0.06, 0.5], [0.76, 0.5]]] },
  G: { advance: 0.66, strokes: [[[0.92, 0.16], [0.68, 0.02], [0.32, 0.02], [0.08, 0.22], [0.04, 0.56], [0.12, 0.84], [0.4, 0.98], [0.74, 0.96], [0.94, 0.78], [0.94, 0.54], [0.54, 0.54]]] },
  H: { advance: 0.64, strokes: [[[0.05, 0], [0.05, 1]], [[0.95, 0], [0.95, 1]], [[0.05, 0.5], [0.95, 0.5]]] },
  I: { advance: 0.3, strokes: [[[0.5, 0], [0.5, 1]]] },
  J: { advance: 0.54, strokes: [[[0.15, 0], [0.9, 0]], [[0.64, 0], [0.64, 0.76], [0.5, 0.94], [0.28, 0.98], [0.06, 0.8]]] },
  K: { advance: 0.64, strokes: [[[0.05, 0], [0.05, 1]], [[0.92, 0.02], [0.08, 0.55]], [[0.28, 0.42], [0.96, 1]]] },
  L: { advance: 0.56, strokes: [[[0.06, 0], [0.06, 1], [0.92, 1]]] },
  M: { advance: 0.82, strokes: [[[0.02, 1], [0.02, 0], [0.5, 0.58], [0.98, 0], [0.98, 1]]] },
  N: { advance: 0.68, strokes: [[[0.05, 1], [0.05, 0], [0.95, 1], [0.95, 0]]] },
  O: { advance: 0.66, strokes: [[[0.5, 0.02], [0.2, 0.1], [0.05, 0.36], [0.05, 0.68], [0.2, 0.92], [0.5, 0.98], [0.8, 0.92], [0.95, 0.68], [0.95, 0.36], [0.8, 0.1], [0.5, 0.02]]] },
  P: {
    advance: 0.62,
    strokes: [
      [[0.05, 0], [0.05, 1]],
      [[0.05, 0], [0.68, 0.02], [0.92, 0.18], [0.84, 0.42], [0.6, 0.52], [0.05, 0.52]],
    ],
  },
  Q: {
    advance: 0.68,
    strokes: [
      [[0.5, 0.02], [0.2, 0.1], [0.05, 0.36], [0.05, 0.68], [0.2, 0.92], [0.5, 0.98], [0.8, 0.92], [0.95, 0.68], [0.95, 0.36], [0.8, 0.1], [0.5, 0.02]],
      [[0.58, 0.68], [0.98, 1.04]],
    ],
  },
  R: {
    advance: 0.64,
    strokes: [
      [[0.05, 0], [0.05, 1]],
      [[0.05, 0], [0.68, 0.02], [0.92, 0.18], [0.84, 0.42], [0.6, 0.52], [0.05, 0.52]],
      [[0.42, 0.52], [0.96, 1]],
    ],
  },
  S: { advance: 0.62, strokes: [[[0.9, 0.16], [0.7, 0.03], [0.36, 0.02], [0.12, 0.14], [0.06, 0.32], [0.18, 0.48], [0.48, 0.56], [0.78, 0.64], [0.94, 0.8], [0.84, 0.94], [0.56, 0.99], [0.26, 0.96], [0.06, 0.82]]] },
  T: { advance: 0.6, strokes: [[[0.02, 0], [0.98, 0]], [[0.5, 0], [0.5, 1]]] },
  U: { advance: 0.64, strokes: [[[0.05, 0], [0.05, 0.72], [0.16, 0.92], [0.5, 0.99], [0.84, 0.92], [0.95, 0.72], [0.95, 0]]] },
  V: { advance: 0.64, strokes: [[[0.02, 0], [0.5, 1], [0.98, 0]]] },
  W: { advance: 0.86, strokes: [[[0.02, 0], [0.22, 1], [0.5, 0.38], [0.78, 1], [0.98, 0]]] },
  X: { advance: 0.62, strokes: [[[0.05, 0], [0.95, 1]], [[0.95, 0], [0.05, 1]]] },
  Y: { advance: 0.62, strokes: [[[0.02, 0], [0.5, 0.52], [0.98, 0]], [[0.5, 0.52], [0.5, 1]]] },
  Z: { advance: 0.62, strokes: [[[0.05, 0], [0.94, 0], [0.06, 1], [0.96, 1]]] },
  '0': { advance: 0.62, strokes: [[[0.5, 0.02], [0.2, 0.1], [0.05, 0.36], [0.05, 0.68], [0.2, 0.92], [0.5, 0.98], [0.8, 0.92], [0.95, 0.68], [0.95, 0.36], [0.8, 0.1], [0.5, 0.02]]] },
  '1': { advance: 0.5, strokes: [[[0.15, 0.2], [0.48, 0], [0.48, 1]], [[0.1, 1], [0.9, 1]]] },
  '2': { advance: 0.62, strokes: [[[0.08, 0.2], [0.22, 0.04], [0.5, 0.01], [0.78, 0.1], [0.86, 0.28], [0.72, 0.48], [0.08, 1], [0.94, 1]]] },
  '3': { advance: 0.62, strokes: [[[0.08, 0.12], [0.34, 0.02], [0.68, 0.04], [0.86, 0.18], [0.74, 0.4], [0.42, 0.5], [0.78, 0.58], [0.92, 0.76], [0.78, 0.93], [0.46, 0.99], [0.14, 0.9]]] },
  '4': { advance: 0.62, strokes: [[[0.72, 0], [0.06, 0.68], [0.96, 0.68]], [[0.72, 0], [0.72, 1]]] },
  '5': { advance: 0.62, strokes: [[[0.88, 0], [0.12, 0], [0.08, 0.46], [0.36, 0.4], [0.72, 0.48], [0.92, 0.68], [0.84, 0.9], [0.52, 0.99], [0.18, 0.96], [0.04, 0.84]]] },
  '6': { advance: 0.62, strokes: [[[0.82, 0.08], [0.54, 0.02], [0.24, 0.14], [0.08, 0.42], [0.05, 0.7], [0.18, 0.92], [0.48, 0.99], [0.78, 0.92], [0.92, 0.72], [0.82, 0.5], [0.54, 0.42], [0.22, 0.48], [0.06, 0.64]]] },
  '7': { advance: 0.62, strokes: [[[0.04, 0], [0.96, 0], [0.38, 1]]] },
  '8': { advance: 0.62, strokes: [[[0.5, 0.48], [0.18, 0.34], [0.12, 0.16], [0.34, 0.02], [0.64, 0.02], [0.86, 0.16], [0.8, 0.34], [0.5, 0.48], [0.14, 0.64], [0.08, 0.84], [0.32, 0.98], [0.68, 0.98], [0.92, 0.84], [0.86, 0.64], [0.5, 0.48]]] },
  '9': { advance: 0.62, strokes: [[[0.88, 0.42], [0.72, 0.16], [0.44, 0.02], [0.16, 0.1], [0.06, 0.32], [0.18, 0.54], [0.48, 0.62], [0.78, 0.52], [0.9, 0.34], [0.86, 0.68], [0.68, 0.94], [0.38, 0.99], [0.12, 0.88]]] },
  "'": { advance: 0.22, strokes: [[[0.5, 0], [0.34, 0.26]]] },
  '.': { advance: 0.24, strokes: [[[0.42, 0.9], [0.5, 0.96]]] },
  ',': { advance: 0.24, strokes: [[[0.5, 0.88], [0.35, 1.08]]] },
  '-': { advance: 0.42, strokes: [[[0.06, 0.52], [0.94, 0.52]]] },
  '/': { advance: 0.46, strokes: [[[0.86, 0], [0.14, 1]]] },
  '!': { advance: 0.26, strokes: [[[0.5, 0], [0.5, 0.68]], [[0.5, 0.9], [0.5, 0.96]]] },
  '?': {
    advance: 0.56,
    strokes: [
      [[0.06, 0.18], [0.2, 0.03], [0.48, 0.02], [0.72, 0.14], [0.74, 0.32], [0.58, 0.48], [0.44, 0.6], [0.44, 0.72]],
      [[0.44, 0.9], [0.46, 0.96]],
    ],
  },
  ' ': { advance: 0.36, strokes: [] },
}

const SPACING = 0.1

function unitWidth(text: string) {
  let width = 0
  for (let i = 0; i < text.length; i++) {
    const glyph = GLYPHS[text[i]] ?? GLYPHS['?']
    width += glyph.advance + SPACING
  }
  return Math.max(0.01, width - SPACING)
}

function textWidth(text: string, size: number) {
  return unitWidth(text) * size
}

function inkStroke(
  c: CanvasRenderingContext2D,
  points: readonly Point[],
  weight: number,
  alpha: number,
  rand: Random,
) {
  if (points.length < 2) return
  c.beginPath()
  c.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i++) c.lineTo(points[i][0], points[i][1])
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.lineWidth = Math.max(1, weight * (0.82 + rand() * 0.36))
  c.strokeStyle = `rgba(${INK}, ${alpha * (0.84 + rand() * 0.22)})`
  c.stroke()
}

type ScrawlOptions = {
  align?: 'left' | 'center' | 'right'
  alpha?: number
  weight?: number
  jitter?: number
  rotate?: number
}

/** Draw one line of uneven hand-painted capitals with its top at y. */
function scrawl(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  rand: Random,
  options: ScrawlOptions = {},
) {
  const alpha = options.alpha ?? 0.78
  const weight = size * (options.weight ?? 0.095)
  const jitter = size * (options.jitter ?? 0.018)
  const width = textWidth(text, size)
  const align = options.align ?? 'left'
  const left = align === 'center' ? -width / 2 : align === 'right' ? -width : 0
  c.save()
  c.translate(x, y)
  if (options.rotate) c.rotate(options.rotate)
  let cursor = left
  for (let i = 0; i < text.length; i++) {
    const glyph = GLYPHS[text[i]] ?? GLYPHS['?']
    const cell = glyph.advance * size
    if (glyph.strokes.length) {
      const wobble = (rand() - 0.5) * size * 0.035
      for (const stroke of glyph.strokes) {
        const points = stroke.map(([px, py]): Point => [
          cursor + px * cell + (rand() - 0.5) * jitter * 2,
          wobble + py * size + (rand() - 0.5) * jitter * 2,
        ])
        inkStroke(c, points, weight, alpha, rand)
      }
    }
    cursor += (glyph.advance + SPACING) * size
  }
  c.restore()
}

type BlockOptions = ScrawlOptions & { lineGap?: number; maxSize?: number }

function scrawlBlock(
  c: CanvasRenderingContext2D,
  lines: readonly string[],
  box: { x: number; y: number; w: number; h: number },
  rand: Random,
  options: BlockOptions = {},
) {
  const gap = options.lineGap ?? 0.28
  const unit = Math.max(...lines.map(unitWidth))
  const sizeW = box.w / unit
  const sizeH = box.h / (lines.length + gap * (lines.length - 1))
  const size = Math.min(sizeW, sizeH, options.maxSize ?? Infinity)
  const totalH = size * (lines.length + gap * (lines.length - 1))
  let top = box.y + (box.h - totalH) / 2
  const align = options.align ?? 'center'
  for (const line of lines) {
    const lineX = align === 'left' ? box.x : align === 'right' ? box.x + box.w : box.x + box.w / 2
    const rotate = options.rotate ?? (rand() - 0.5) * 0.035
    scrawl(c, line, lineX, top, size, rand, { ...options, align, rotate })
    top += size * (1 + gap)
  }
  return { size, top: box.y + (box.h - totalH) / 2, totalH }
}

function underline(
  c: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y: number,
  weight: number,
  alpha: number,
  rand: Random,
) {
  const points: Point[] = []
  for (let i = 0; i <= 5; i++) {
    const t = i / 5
    points.push([x0 + (x1 - x0) * t, y + (rand() - 0.5) * weight * 1.5])
  }
  inkStroke(c, points, weight, alpha, rand)
}

function drawTally(
  c: CanvasRenderingContext2D,
  count: number,
  box: { x: number; y: number; w: number; h: number },
  rand: Random,
  alpha = 0.76,
) {
  const fullGroups = Math.floor(count / 5)
  const rest = count % 5
  // A full group is four upright strokes plus one slash.
  const slots = fullGroups * 4 + rest + Math.max(0, fullGroups + (rest ? 1 : 0) - 1) * 0.65
  const step = box.w / slots
  const weight = box.h * 0.07
  let cursor = box.x
  let remaining = count
  while (remaining > 0) {
    if (remaining >= 5) {
      const start = cursor
      for (let i = 0; i < 4; i++) {
        const x = cursor + (rand() - 0.5) * step * 0.12
        inkStroke(c, [
          [x, box.y + (rand() - 0.5) * box.h * 0.08],
          [x + (rand() - 0.5) * step * 0.12, box.y + box.h * (0.86 + rand() * 0.08)],
        ], weight, alpha, rand)
        cursor += step
      }
      inkStroke(c, [
        [start - step * 0.25, box.y + box.h * (0.78 + rand() * 0.08)],
        [start + step * 3.15, box.y + box.h * (0.16 + rand() * 0.1)],
      ], weight * 0.95, alpha, rand)
      remaining -= 5
      if (remaining > 0) cursor += step * 0.65
    } else {
      for (let i = 0; i < remaining; i++) {
        const x = cursor + (rand() - 0.5) * step * 0.12
        inkStroke(c, [
          [x, box.y + (rand() - 0.5) * box.h * 0.08],
          [x + (rand() - 0.5) * step * 0.12, box.y + box.h * (0.86 + rand() * 0.08)],
        ], weight, alpha, rand)
        cursor += step
      }
      remaining = 0
    }
  }
}

function arrowDown(
  c: CanvasRenderingContext2D,
  cx: number,
  top: number,
  bottom: number,
  halfWidth: number,
  weight: number,
  alpha: number,
  rand: Random,
) {
  inkStroke(c, [
    [cx + (rand() - 0.5) * weight, top],
    [cx + (rand() - 0.5) * weight * 1.4, (top + bottom) * 0.52],
    [cx, bottom],
  ], weight, alpha, rand)
  inkStroke(c, [
    [cx - halfWidth, bottom - (bottom - top) * 0.28],
    [cx, bottom],
    [cx + halfWidth, bottom - (bottom - top) * 0.3],
  ], weight * 0.92, alpha, rand)
}

function loopArrow(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  weight: number,
  alpha: number,
  rand: Random,
) {
  const start = -0.55
  const end = Math.PI * 2 - 0.35
  const points: Point[] = []
  const steps = 16
  for (let i = 0; i <= steps; i++) {
    const angle = start + (end - start) * (i / steps)
    const jitter = (rand() - 0.5) * weight * 0.18
    points.push([
      cx + Math.cos(angle) * (rx + jitter),
      cy + Math.sin(angle) * (ry + jitter),
    ])
  }
  inkStroke(c, points, weight, alpha, rand)
  const tip = points[points.length - 1]
  const prev = points[points.length - 2]
  const angle = Math.atan2(tip[1] - prev[1], tip[0] - prev[0])
  const head = weight * 2.4
  inkStroke(c, [
    [tip[0] - Math.cos(angle - 0.58) * head, tip[1] - Math.sin(angle - 0.58) * head],
    tip,
    [tip[0] - Math.cos(angle + 0.58) * head, tip[1] - Math.sin(angle + 0.58) * head],
  ], weight * 0.9, alpha, rand)
}

function weather(c: CanvasRenderingContext2D, w: number, h: number, rand: Random) {
  c.save()
  c.globalCompositeOperation = 'destination-out'
  const specks = Math.round((w * h) / 16000)
  for (let i = 0; i < specks; i++) {
    c.globalAlpha = 0.18 + rand() * 0.35
    const sw = 1 + rand() * 2.5
    const sh = 1 + rand() * 2
    c.fillRect(rand() * w, rand() * h, sw, sh)
  }
  for (let i = 0; i < Math.round(specks * 0.18); i++) {
    c.globalAlpha = 0.12 + rand() * 0.2
    c.fillRect(rand() * w, rand() * h, 1.2, 5 + rand() * 14)
  }
  c.restore()
}

function daysTally(c: CanvasRenderingContext2D, w: number, h: number, rand: Random) {
  drawTally(c, 9, { x: w * 0.1, y: h * 0.07, w: w * 0.8, h: h * 0.46 }, rand, 0.74)
  scrawlBlock(c, ['DAY 9'], { x: w * 0.08, y: h * 0.6, w: w * 0.84, h: h * 0.26 }, rand, {
    alpha: 0.8,
    weight: 0.105,
    lineGap: 0,
  })
  underline(c, w * 0.23, w * 0.78, h * 0.92, h * 0.022, 0.62, rand)
}

function softSteps(c: CanvasRenderingContext2D, w: number, h: number, rand: Random) {
  scrawlBlock(c, ['IT HEARS', 'YOUR STEPS'], { x: w * 0.06, y: h * 0.1, w: w * 0.88, h: h * 0.74 }, rand, {
    alpha: 0.8,
    weight: 0.095,
    lineGap: 0.3,
  })
  underline(c, w * 0.15, w * 0.86, h * 0.9, h * 0.024, 0.64, rand)
}

function stayLow(c: CanvasRenderingContext2D, w: number, h: number, rand: Random) {
  scrawlBlock(c, ['STAY LOW'], { x: w * 0.05, y: h * 0.06, w: w * 0.9, h: h * 0.34 }, rand, {
    alpha: 0.8,
    weight: 0.11,
    lineGap: 0,
  })
  arrowDown(c, w * 0.52, h * 0.46, h * 0.92, w * 0.25, h * 0.032, 0.78, rand)
}

function roomsRepeat(c: CanvasRenderingContext2D, w: number, h: number, rand: Random) {
  loopArrow(c, w * 0.19, h * 0.48, w * 0.115, h * 0.23, h * 0.032, 0.76, rand)
  scrawlBlock(c, ['ROOMS', 'REPEAT'], { x: w * 0.37, y: h * 0.13, w: w * 0.59, h: h * 0.74 }, rand, {
    alpha: 0.8,
    weight: 0.105,
    lineGap: 0.28,
  })
}

function blueTape(c: CanvasRenderingContext2D, w: number, h: number, rand: Random) {
  scrawlBlock(c, ['BLUE TAPE', 'IS A DOOR'], { x: w * 0.05, y: h * 0.08, w: w * 0.9, h: h * 0.76 }, rand, {
    alpha: 0.78,
    weight: 0.1,
    lineGap: 0.27,
  })
  underline(c, w * 0.18, w * 0.84, h * 0.93, h * 0.025, 0.62, rand)
}

function whiteDoor(c: CanvasRenderingContext2D, w: number, h: number, rand: Random) {
  scrawlBlock(c, ['WHITE DOOR', 'THREE TRUTHS'], { x: w * 0.04, y: h * 0.08, w: w * 0.92, h: h * 0.76 }, rand, {
    alpha: 0.78,
    weight: 0.1,
    lineGap: 0.27,
  })
  underline(c, w * 0.2, w * 0.86, h * 0.93, h * 0.026, 0.62, rand)
}

function megRules(c: CanvasRenderingContext2D, w: number, h: number, rand: Random) {
  scrawlBlock(c, ['M.E.G. RULE', 'DO NOT RUN'], { x: w * 0.05, y: h * 0.08, w: w * 0.9, h: h * 0.74 }, rand, {
    alpha: 0.78,
    weight: 0.1,
    lineGap: 0.27,
  })
  underline(c, w * 0.16, w * 0.84, h * 0.92, h * 0.025, 0.62, rand)
}

function asyncThreshold(c: CanvasRenderingContext2D, w: number, h: number, rand: Random) {
  inkStroke(c, [
    [w * 0.04, h * 0.08], [w * 0.96, h * 0.08], [w * 0.96, h * 0.92],
    [w * 0.04, h * 0.92], [w * 0.04, h * 0.08],
  ], w * 0.018, 0.55, rand)
  scrawlBlock(c, ['ASYNC', 'THRESHOLD 04'], { x: w * 0.08, y: h * 0.14, w: w * 0.84, h: h * 0.7 }, rand, {
    alpha: 0.8,
    weight: 0.105,
    lineGap: 0.26,
  })
}

/** Sparse authored wall markings, kept inside a single flat wall face each. */
export const LEVEL0_GRAFFITI: readonly GraffitiMark[] = [
  {
    id: 'meg-rules',
    paint: megRules,
    x: -HALF + WALL + EPS,
    y: 1.62,
    // The silhouette window occupies z = -0.95 to +0.05.
    z: -1.60,
    w: 0.95,
    h: 0.62,
    axis: 'x',
  },
  {
    id: 'async-threshold',
    paint: asyncThreshold,
    x: 4 * CELL + 1.65,
    y: 1.62,
    z: HALF - WALL - EPS,
    w: 1.15,
    h: 0.58,
    axis: 'z',
    flip: true,
  },
  {
    id: 'day-nine',
    paint: daysTally,
    x: -HALF + WALL + EPS,
    y: 1.55,
    z: 0.85,
    w: 0.78,
    h: 0.58,
    axis: 'x',
  },
  {
    id: 'it-hears-steps',
    paint: softSteps,
    x: startReturnCenter,
    y: 1.72,
    z: HALF - WALL - EPS,
    w: 1.12,
    h: 0.56,
    axis: 'z',
    flip: true,
  },
  {
    id: 'stay-low',
    paint: stayLow,
    x: CELL * 1.5 - WALL - EPS,
    y: 1.36,
    z: CELL * 0.4,
    w: 0.72,
    h: 0.66,
    axis: 'x',
    flip: true,
  },
  {
    id: 'rooms-repeat',
    paint: roomsRepeat,
    // Keep clear of the perpendicular gateway return at the east corner.
    x: CELL * 2 + stubCenter - 0.08,
    y: 1.86,
    z: -HALF + WALL + EPS,
    w: 0.78,
    h: 0.58,
    axis: 'z',
  },
  {
    id: 'blue-tape',
    paint: blueTape,
    x: tapeReturnCenter,
    y: 1.62,
    z: -HALF + WALL + EPS,
    w: 1.08,
    h: 0.44,
    axis: 'z',
  },
  {
    id: 'white-door',
    paint: whiteDoor,
    x: CELL * 4 + doorSegmentCenter,
    y: 1.62,
    z: CELL * 1.5 - WALL - EPS,
    w: 1.22,
    h: 0.52,
    axis: 'z',
    flip: true,
  },
]

export function currentLevel0Graffiti(): readonly GraffitiMark[] {
  const chute = activeWorld().locations.site('chute')
  return LEVEL0_GRAFFITI.map(mark => mark.id === 'async-threshold'
    ? { ...mark, x: chute.x + 1.65, z: chute.z + HALF - WALL - EPS }
    : mark)
}

/** Eight stencils in a 2 x 4 atlas, in the order used by blender/wall_marks.py.
 * Keep independent bounds so offscreen walls still cull individually. */
export function buildLevel0Graffiti(scene: T.Scene) {
  const fallback = fallbackStencils()
  const material = new T.MeshStandardMaterial({
    map: fallback,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    roughness: 1,
    dithering: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const textureReady = new Promise<void>(resolve => {
    new T.TextureLoader().load(level0Asset('/artwork/level0/decals/wall-marks.webp'), map => {
      material.map = tuneTexture(map, { srgb: true, anisotropy: MODEL_ANISOTROPY })
      fallback.dispose()
      resolve()
    }, undefined, () => {
      console.warn('Wall stencils unavailable, retaining hand-painted markings')
      resolve()
    })
  })

  const marks = currentLevel0Graffiti()
  marks.forEach((mark, i) => {
    const geometry = new T.PlaneGeometry(mark.w, mark.h)
    const uv = geometry.getAttribute('uv')
    for (let j = 0; j < uv.count; j++) {
      uv.setXY(j, (i % 2 + uv.getX(j)) / 2, (3 - Math.floor(i / 2) + uv.getY(j)) / 4)
    }
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(mark.x, mark.y, mark.z)
    if (mark.axis === 'x') {
      mesh.rotation.y = mark.flip ? -Math.PI / 2 : Math.PI / 2
    } else if (mark.flip) {
      mesh.rotation.y = Math.PI
    }
    scene.add(mesh)
  })
  return textureReady
}

/** The fallback uses the same UV layout and remains readable offline. */
function fallbackStencils() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  LEVEL0_GRAFFITI.forEach((mark, i) => {
    const rand = makeRandom(seedFrom(mark.id))
    ctx.save()
    ctx.translate((i % 2) * 512, Math.floor(i / 2) * 256)
    mark.paint(ctx, 512, 256, rand)
    weather(ctx, 512, 256, rand)
    ctx.restore()
  })
  return tuneTexture(new T.CanvasTexture(canvas), { srgb: true, anisotropy: MODEL_ANISOTROPY })
}

/** Painted route arrow used by generated rooms. */
export function paintGeneratedArrow(c: CanvasRenderingContext2D, w: number, h: number) {
  const rand = makeRandom(0x41a7)
  const cy = h * 0.51
  inkStroke(c, [
    [w * 0.08, cy + h * 0.02],
    [w * 0.46, cy - h * 0.025],
    [w * 0.88, cy + h * 0.01],
  ], w * 0.095, 0.76, rand)
  inkStroke(c, [
    [w * 0.65, h * 0.17],
    [w * 0.92, cy],
    [w * 0.66, h * 0.84],
  ], w * 0.085, 0.76, rand)
  inkStroke(c, [
    [w * 0.18, cy + h * 0.13],
    [w * 0.62, cy + h * 0.11],
  ], w * 0.03, 0.45, rand)
  weather(c, w, h, rand)
}

const GENERATED_WARNINGS: readonly (readonly [string, string])[] = [
  ['IT HEARS YOU', 'WALK SOFT'],
  ['STAY LOW', "DON'T MOVE"],
  ["DON'T RUN", 'STAY CALM'],
  ['IT COPIES', 'VOICES'],
  ['KILL THE LIGHT', 'IT SEES YOU'],
  ['COUNT THE', 'DOORS'],
  ['NO-CLIP', 'WAS A DOOR'],
  ['ALMOND WATER', 'HELPS'],
  ['M.E.G. SAYS', 'STAY CALM'],
  ['ASYNC 04', 'THEY LIED'],
  ['I HEARD IT', 'IN THE WALLS'],
  ['THIS IS NOT', 'A ROOM'],
]

export const GENERATED_WARNING_COUNT = GENERATED_WARNINGS.length

/** Chalk tally marks left by earlier wanderers. */
export function paintGeneratedTally(c: CanvasRenderingContext2D, w: number, h: number, variant: number) {
  const rand = makeRandom(0x7a11 + Math.abs(variant) * 97)
  const count = 4 + (Math.abs(variant) * 3) % 9
  drawTally(c, count, { x: w * 0.14, y: h * 0.2, w: w * 0.72, h: h * 0.46 }, rand, 0.78)
  inkStroke(c, [
    [w * 0.18, h * 0.82],
    [w * 0.8, h * 0.8],
  ], w * 0.035, 0.55, rand)
  weather(c, w, h, rand)
}

/** Survivor warnings for generated halls, matching the M.E.G. notice and Mara's rules. */
export function paintGeneratedWarning(c: CanvasRenderingContext2D, w: number, h: number, variant: number) {
  const rand = makeRandom(0x7a11 + Math.abs(variant) * 97)
  const lines = GENERATED_WARNINGS[((variant % GENERATED_WARNINGS.length) + GENERATED_WARNINGS.length) % GENERATED_WARNINGS.length]
  scrawlBlock(c, lines, { x: w * 0.04, y: h * 0.08, w: w * 0.92, h: h * 0.8 }, rand, {
    alpha: 0.8,
    weight: 0.1,
    lineGap: 0.3,
  })
  weather(c, w, h, rand)
}
