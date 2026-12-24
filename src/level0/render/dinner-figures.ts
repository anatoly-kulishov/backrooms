import * as T from 'three'
import { createModelBuilder, type ModelBuilder, type Vec3 } from './model-builder'
import { applyRoomDarkness } from './room-dark'

export type SimulacrumStyle = 'suit' | 'cardigan' | 'dress' | 'fridge'

type Surface = T.MeshStandardMaterial

type Palette = {
  skin: Surface
  skinShade: Surface
  skinDeep: Surface
  lips: Surface
  socket: Surface
  eyeWhite: Surface
  iris: Surface
  hair: Surface
  cloth: Surface
  clothShade: Surface
  clothTrim: Surface
  shirt: Surface
  tie: Surface
  trousers: Surface
  shoe: Surface
  sole: Surface
  button: Surface
  metal: Surface
}

function standard(
  color: string,
  roughness = 0.88,
  metalness = 0.02,
  extra: Partial<T.MeshStandardMaterialParameters> = {},
) {
  return applyRoomDarkness(new T.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    dithering: true,
    ...extra,
  }))
}

function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

const palettes = new Map<SimulacrumStyle, Palette>()

function palette(style: SimulacrumStyle): Palette {
  const cached = palettes.get(style)
  if (cached) return cached
  const colors = style === 'suit'
    ? {
      skin: '#c6bda8', shade: '#a69c87', deep: '#817765', lips: '#87685f',
      hair: '#332a22', cloth: '#3c4248', clothShade: '#2a3035', clothTrim: '#515961',
      shirt: '#d2cab2', tie: '#5f2d2b', trousers: '#343a3f', shoe: '#1c1916',
    }
    : style === 'cardigan'
      ? {
        skin: '#c0b7a3', shade: '#a09682', deep: '#7c7262', lips: '#8a6a5f',
        hair: '#6a6153', cloth: '#8b7442', clothShade: '#6c5a33', clothTrim: '#a08b57',
        shirt: '#cec6ae', tie: '#4a3a2c', trousers: '#3e3b33', shoe: '#241f1b',
      }
      : style === 'dress'
        ? {
          skin: '#c9c1ae', shade: '#a9a08c', deep: '#857c6b', lips: '#94675f',
          hair: '#3e2c22', cloth: '#5d6e62', clothShade: '#46554c', clothTrim: '#93a08b',
          shirt: '#d5ccb6', tie: '#5c4a3e', trousers: '#6d675b', shoe: '#33241f',
        }
        : {
          skin: '#b3ab99', shade: '#928a79', deep: '#6f6758', lips: '#6c5752',
          hair: '#231e1a', cloth: '#4a4a44', clothShade: '#353530', clothTrim: '#5d5c54',
          shirt: '#bdb6a2', tie: '#3c2f2b', trousers: '#3b3a35', shoe: '#1a1714',
        }
  const result: Palette = {
    skin: standard(colors.skin, 0.93, 0.01),
    skinShade: standard(colors.shade, 0.94, 0.01),
    skinDeep: standard(colors.deep, 0.95, 0.0),
    lips: standard(colors.lips, 0.82, 0.0),
    socket: standard('#241f1a', 0.96, 0),
    eyeWhite: standard(style === 'fridge' ? '#c5bfaa' : '#d9d2bd', 0.55, 0.02),
    iris: standard('#181512', 0.7, 0.0),
    hair: standard(colors.hair, 0.95, 0.0),
    cloth: standard(colors.cloth, 0.9, 0.01),
    clothShade: standard(colors.clothShade, 0.92, 0.01),
    clothTrim: standard(colors.clothTrim, 0.88, 0.01),
    shirt: standard(colors.shirt, 0.9, 0.0),
    tie: standard(colors.tie, 0.86, 0.02),
    trousers: standard(colors.trousers, 0.92, 0.01),
    shoe: standard(colors.shoe, 0.72, 0.04),
    sole: standard('#171512', 0.95, 0.0),
    button: standard('#6b6454', 0.42, 0.35),
    metal: standard('#8e928c', 0.34, 0.78),
  }
  palettes.set(style, result)
  return result
}

function headTiltFor(style: SimulacrumStyle) {
  if (style === 'suit') return { pitch: -0.07, yaw: 0.24, roll: 0.17, look: -0.011 }
  if (style === 'cardigan') return { pitch: 0.2, yaw: -0.16, roll: -0.13, look: 0.008 }
  if (style === 'dress') return { pitch: 0.04, yaw: -0.2, roll: 0.27, look: -0.007 }
  return { pitch: 0.04, yaw: 0.34, roll: 0.2, look: 0.006 }
}

/** Head with carved sockets, nose, lips, ears and loose hair. Origin sits at the neck base. */
export function buildDinnerHeadGroup(style: SimulacrumStyle, severed = false): T.Group {
  const m = palette(style)
  const h = createModelBuilder()
  if (severed) {
    h.cylinder(m.skinShade, 0.064, 0.072, 0.1, [0, -0.045, 0], undefined, 12)
    h.cylinder(m.skinDeep, 0.062, 0.062, 0.014, [0, -0.1, 0], undefined, 12)
    h.sphere(m.skinDeep, [0.06, 0.03, 0.055], [0, -0.092, 0.008], undefined, 8, 5)
  }
  // Narrow skull, face block, sunken cheeks, jaw and chin.
  h.sphere(m.skin, [0.238, 0.312, 0.258], [0, 0.15, 0.012], undefined, 16, 12)
  h.sphere(m.skin, [0.202, 0.215, 0.19], [0, 0.095, 0.06], undefined, 14, 10)
  h.sphere(m.skin, [0.176, 0.128, 0.172], [0, 0.032, 0.058], undefined, 14, 8)
  h.sphere(m.skin, [0.088, 0.068, 0.078], [0, -0.026, 0.098], undefined, 10, 7)
  for (const side of [-1, 1]) {
    const s = side as -1 | 1
    h.sphere(m.skinShade, [0.068, 0.052, 0.052], [s * 0.068, 0.105, 0.127], [0, s * 0.25, s * 0.12], 10, 6)
    // Heavy brow, dark sunken eye with a pinprick glint, eyelids and bags.
    h.sphere(m.skinShade, [0.096, 0.03, 0.046], [s * 0.057, 0.191, 0.124], [0, 0, s * 0.09], 10, 6)
    h.sphere(m.socket, [0.078, 0.056, 0.034], [s * 0.061, 0.153, 0.127], undefined, 10, 6)
    h.sphere(m.iris, [0.036, 0.026, 0.018], [s * 0.061, 0.152, 0.139], undefined, 10, 6)
    const look = style === 'fridge' ? 0.004 * s : headTiltFor(style).look
    h.sphere(m.eyeWhite, [0.01, 0.009, 0.009], [s * 0.061 + look * 3, 0.154, 0.148], undefined, 6, 4)
    h.sphere(m.skinShade, [0.063, 0.02, 0.024], [s * 0.061, 0.167, 0.14], undefined, 10, 4)
    h.sphere(m.skinShade, [0.058, 0.011, 0.019], [s * 0.061, 0.139, 0.137], undefined, 10, 4)
    h.sphere(m.skinDeep, [0.058, 0.011, 0.017], [s * 0.061, 0.132, 0.132], [0.1, 0, s * 0.05], 8, 4)
    h.sphere(m.skinDeep, [0.014, 0.009, 0.012], [s * 0.015, 0.065, 0.163], undefined, 8, 4)
    // Ear and hollow.
    h.sphere(m.skinShade, [0.038, 0.074, 0.046], [s * 0.128, 0.131, 0.008], [0, s * -0.2, s * 0.1], 10, 7)
    h.sphere(m.skinDeep, [0.016, 0.04, 0.021], [s * 0.138, 0.132, 0.021], undefined, 8, 5)
  }
  // Small narrow nose bridge, tip and nostrils.
  h.tapered(m.skinShade, [0, 0.176, 0.128], [0, 0.096, 0.148], 0.011, 0.018, 8)
  h.sphere(m.skin, [0.038, 0.03, 0.034], [0, 0.086, 0.153], undefined, 10, 6)
  h.sphere(m.skinShade, [0.042, 0.015, 0.024], [0, 0.075, 0.151], undefined, 8, 4)
  // Thin closed or slack mouth slit and muted lips.
  const open = style === 'fridge' ? 0.026 : style === 'cardigan' ? 0.018 : 0.011
  h.sphere(m.socket, [0.078, open, 0.024], [0, 0.032, 0.143], undefined, 12, 5)
  h.sphere(m.skinShade, [0.068, 0.012, 0.022], [0, 0.041, 0.146], undefined, 10, 4)
  h.sphere(m.lips, [0.06, 0.014, 0.022], [0, 0.018, 0.148], undefined, 10, 4)
  for (const side of [-1, 1]) h.sphere(m.skinDeep, [0.013, 0.011, 0.015], [side * 0.04, 0.032, 0.139], undefined, 6, 4)
  h.sphere(m.skinShade, [0.042, 0.088, 0.048], [0.076, 0.05, 0.094], [0, 0, -0.16], 8, 5)
  h.sphere(m.skinShade, [0.042, 0.088, 0.048], [-0.076, 0.05, 0.094], [0, 0, 0.16], 8, 5)

  if (style === 'suit' || style === 'fridge') {
    h.sphere(m.hair, [0.248, 0.112, 0.245], [0, 0.248, -0.018], undefined, 14, 8)
    h.sphere(m.hair, [0.145, 0.03, 0.195], [-0.034, 0.282, -0.008], [0, 0, 0.14], 10, 5)
    h.sphere(m.hair, [0.205, 0.085, 0.066], [0, 0.183, -0.108], undefined, 10, 6)
    for (const side of [-1, 1]) {
      h.sphere(m.hair, [0.03, 0.08, 0.05], [side * 0.119, 0.158, -0.002], undefined, 8, 5)
    }
    if (style === 'fridge') {
      h.sphere(m.skinDeep, [0.07, 0.018, 0.034], [0.038, 0.288, 0.066], [0, 0, -0.14], 8, 4)
      h.sphere(m.skinDeep, [0.028, 0.04, 0.022], [0.031, 0.142, 0.148], [0, 0, 0.2], 6, 4)
    }
  } else if (style === 'cardigan') {
    for (const side of [-1, 1]) {
      h.sphere(m.hair, [0.042, 0.075, 0.11], [side * 0.121, 0.165, -0.04], undefined, 10, 6)
    }
    h.sphere(m.hair, [0.2, 0.078, 0.06], [0, 0.172, -0.113], undefined, 10, 6)
    h.sphere(m.hair, [0.11, 0.012, 0.1], [0.03, 0.287, -0.04], [0, 0, 0.05], 8, 4)
  } else {
    h.sphere(m.hair, [0.258, 0.165, 0.255], [0, 0.225, -0.02], undefined, 14, 9)
    for (const side of [-1, 1]) h.sphere(m.hair, [0.07, 0.245, 0.155], [side * 0.127, 0.12, -0.02], undefined, 10, 6)
    h.sphere(m.hair, [0.238, 0.255, 0.12], [0, 0.13, -0.098], undefined, 12, 7)
    h.sphere(m.hair, [0.198, 0.05, 0.046], [0, 0.247, 0.114], [0.16, 0, 0], 12, 5)
  }

  const group = h.build({ castShadow: true, receiveShadow: true })
  const tilt = headTiltFor(style)
  group.rotation.order = 'YXZ'
  group.rotation.set(tilt.pitch, tilt.yaw, tilt.roll)
  return group
}

function addHand(b: ModelBuilder, m: Palette, side: -1 | 1, reach: number) {
  const hx = side * 0.23
  const hy = 0.795
  const hz = 0.4 + reach
  b.sphere(m.skin, [0.092, 0.038, 0.116], [hx, hy, hz], [0.06, side * 0.06, 0], 10, 6)
  b.segment(m.skin, [hx - side * 0.038, hy + 0.004, hz + 0.012], [hx - side * 0.082, hy - 0.008, hz + 0.055], 0.014, 6, 2)
  const lengths = [0.05, 0.064, 0.06, 0.047]
  for (let i = 0; i < 4; i++) {
    const x0 = hx + (i - 1.5) * 0.021
    const x1 = x0 + (i - 1.5) * 0.006
    const z0 = hz + 0.045
    b.sphere(m.skin, [0.025, 0.024, 0.028], [x0, hy + 0.004, z0], undefined, 8, 5)
    b.segment(m.skinShade, [x0, hy + 0.002, z0], [x1, hy - 0.014, z0 + lengths[i]], 0.012, 6, 2)
    b.sphere(m.skinShade, [0.022, 0.012, 0.022], [x1, hy - 0.017, z0 + lengths[i]], undefined, 6, 4)
  }
}

/** Seated pale figure in muted clothes, leaning toward a dinner table with both hands on it. */
export function buildDinnerSimulacrum(style: Exclude<SimulacrumStyle, 'fridge'>, index = 0): T.Group {
  const m = palette(style)
  const b = createModelBuilder()
  const dress = style === 'dress'
  const rng = seededRandom(900 + index * 77)
  const lean = 0.04 + rng() * 0.025

  // Hips, waist, chest and shoulders.
  b.sphere(m.cloth, [0.37, 0.24, 0.3], [0, 0.57, -0.03 - lean * 0.2], undefined, 14, 9)
  b.sphere(dress ? m.cloth : m.clothShade, [0.34, 0.27, 0.26], [0, 0.72, 0.0], undefined, 14, 9)
  b.sphere(m.cloth, [0.43, 0.37, 0.29], [0, 0.92, 0.05 + lean], undefined, 16, 11)
  b.sphere(m.cloth, [0.49, 0.25, 0.27], [0, 1.035, 0.07 + lean], undefined, 16, 9)
  for (const side of [-1, 1] as const) {
    b.sphere(m.cloth, [0.2, 0.19, 0.22], [side * 0.225, 1.04, 0.075 + lean], undefined, 12, 8)
  }

  // Neck and collar base.
  b.sphere(m.skinShade, [0.15, 0.09, 0.13], [0, 1.075, 0.072 + lean], undefined, 10, 6)
  b.tapered(m.skinShade, [0, 1.06, 0.075 + lean], [0, 1.16, 0.09 + lean], 0.064, 0.054, 12)

  if (style === 'suit') {
    b.sphere(m.shirt, [0.15, 0.34, 0.06], [0, 0.975, 0.185 + lean], undefined, 12, 7)
    for (const side of [-1, 1] as const) {
      b.sphere(m.clothShade, [0.095, 0.35, 0.042], [side * 0.09, 0.98, 0.2 + lean], [0, 0, side * -0.28], 10, 6)
      b.sphere(m.shirt, [0.08, 0.1, 0.05], [side * 0.052, 1.085, 0.15 + lean], [0, 0, side * -0.42], 8, 5)
    }
    b.sphere(m.tie, [0.062, 0.05, 0.04], [0, 1.06, 0.205 + lean], undefined, 8, 5)
    b.tapered(m.tie, [0, 1.035, 0.205 + lean], [0, 0.83, 0.185 + lean], 0.032, 0.018, 5)
    b.box(m.clothTrim, [0.085, 0.012, 0.022], [0.145, 1.005, 0.195 + lean], [0, 0, -0.1])
    b.sphere(m.button, [0.032, 0.032, 0.016], [0, 0.87, 0.189 + lean], undefined, 8, 5)
    b.sphere(m.button, [0.032, 0.032, 0.016], [0, 0.78, 0.166], undefined, 8, 5)
    b.sphere(m.button, [0.032, 0.032, 0.016], [-0.015, 0.7, 0.145], undefined, 8, 5)
  } else if (style === 'cardigan') {
    b.sphere(m.shirt, [0.135, 0.34, 0.062], [0, 0.975, 0.186 + lean], undefined, 12, 7)
    for (const side of [-1, 1] as const) {
      b.sphere(m.shirt, [0.085, 0.1, 0.05], [side * 0.055, 1.085, 0.15 + lean], [0, 0, side * -0.45], 8, 5)
      b.box(m.clothTrim, [0.092, 0.018, 0.022], [side * 0.135, 0.8, 0.155], [0.1, 0, 0])
    }
    b.box(m.clothShade, [0.04, 0.33, 0.025], [0, 0.92, 0.196 + lean])
    for (const y of [1.0, 0.91, 0.82, 0.73]) b.sphere(m.button, [0.032, 0.032, 0.016], [0, y, y > 0.85 ? 0.21 + lean : 0.17], undefined, 8, 5)
  } else {
    // Dress V neckline, trim, belt, buttons and a faded floral print.
    b.sphere(m.skin, [0.135, 0.2, 0.052], [0, 1.04, 0.186 + lean], undefined, 10, 6)
    for (const side of [-1, 1] as const) {
      b.sphere(m.clothTrim, [0.042, 0.28, 0.042], [side * 0.056, 0.995, 0.198 + lean], [0, 0, side * -0.27], 8, 6)
      b.sphere(m.clothTrim, [0.085, 0.1, 0.05], [side * 0.06, 1.09, 0.15 + lean], [0, 0, side * -0.5], 8, 5)
    }
    b.add(m.clothShade, new T.TorusGeometry(0.172, 0.022, 8, 22), {
      position: [0, 0.73, 0],
      rotation: [Math.PI / 2, 0, 0],
      scale: [1, 0.8, 1],
    })
    b.sphere(m.button, [0.05, 0.04, 0.022], [0, 0.73, 0.152], undefined, 8, 5)
    for (const side of [-1, 1] as const) {
      b.sphere(m.clothTrim, [0.032, 0.032, 0.02], [side * 0.08, 1.045, 0.19], undefined, 6, 4)
      b.sphere(m.clothTrim, [0.028, 0.028, 0.02], [side * 0.11, 1.0, 0.185], undefined, 6, 4)
    }
    const dots: Vec3[] = [
      [-0.12, 0.92, 0.164], [0.14, 0.87, 0.156], [-0.07, 0.82, 0.169], [0.09, 0.79, 0.16],
      [-0.17, 0.63, 0.095], [0.14, 0.61, 0.14], [-0.06, 0.59, 0.17], [0.19, 0.56, 0.1],
      [-0.13, 0.55, 0.13], [0.02, 0.53, 0.19], [-0.2, 0.56, -0.01], [0.21, 0.59, 0.03],
    ]
    for (const [x, y, z] of dots) {
      b.sphere(rng() > 0.35 ? m.clothTrim : m.shirt, [0.032, 0.032, 0.02], [x, y, z], undefined, 6, 4)
    }
    // Skirt draped over the lap and knees.
    b.sphere(m.cloth, [0.43, 0.24, 0.36], [0, 0.58, 0.02], undefined, 14, 8)
    for (const side of [-1, 1] as const) {
      b.segment(m.cloth, [side * 0.102, 0.585, -0.02], [side * 0.118, 0.55, 0.3], 0.105, 12, 3)
      b.sphere(m.cloth, [0.22, 0.17, 0.17], [side * 0.118, 0.545, 0.31], undefined, 10, 6)
    }
  }

  // Arms: sleeves for the men, bare pale forearms for the dress.
  for (const side of [-1, 1] as const) {
    const shoulder: Vec3 = [side * 0.225, 1.035, 0.075 + lean]
    const elbow: Vec3 = [side * 0.292, 0.875, 0.17 + lean]
    const wrist: Vec3 = [side * 0.236, 0.81, 0.345]
    b.sphere(m.cloth, [0.17, 0.175, 0.175], shoulder, undefined, 12, 7)
    if (!dress) {
      b.segment(m.cloth, shoulder, elbow, 0.059, 10, 3)
      b.sphere(m.cloth, [0.124, 0.124, 0.124], elbow, undefined, 10, 6)
      b.segment(m.cloth, elbow, wrist, 0.051, 10, 3)
      b.sphere(m.shirt, [0.078, 0.058, 0.078], [side * 0.237, 0.811, 0.35], undefined, 8, 5)
      b.sphere(m.metal, [0.028, 0.02, 0.028], [side * 0.237, 0.811, 0.389], undefined, 6, 4)
    } else {
      b.segment(m.cloth, shoulder, [side * 0.275, 0.955, 0.12 + lean], 0.062, 10, 3)
      b.sphere(m.cloth, [0.13, 0.11, 0.13], [side * 0.27, 0.955, 0.12 + lean], undefined, 10, 6)
      b.segment(m.skin, elbow, wrist, 0.042, 10, 3)
      b.sphere(m.skin, [0.098, 0.095, 0.098], elbow, undefined, 10, 6)
      b.sphere(m.clothTrim, [0.088, 0.05, 0.088], [side * 0.271, 0.947, 0.128 + lean], undefined, 8, 5)
    }
    addHand(b, m, side, index === 1 ? 0.012 : index === 2 ? -0.008 : 0)
  }

  // Seated legs: trousers and leather shoes, or stockings and low heels.
  for (const side of [-1, 1] as const) {
    const hip: Vec3 = [side * 0.102, 0.575, -0.015]
    const knee: Vec3 = [side * 0.118, 0.552, 0.3]
    const ankle: Vec3 = [side * 0.11, 0.135, 0.335]
    if (dress) {
      b.sphere(m.skinShade, [0.15, 0.15, 0.15], knee, undefined, 10, 6)
      b.segment(m.skinShade, knee, ankle, 0.057, 10, 3)
      b.sphere(m.shoe, [0.135, 0.085, 0.25], [side * 0.11, 0.06, 0.41], undefined, 10, 6)
      b.box(m.shoe, [0.08, 0.055, 0.055], [side * 0.11, 0.03, 0.32])
      b.sphere(m.shoe, [0.12, 0.03, 0.2], [side * 0.11, 0.028, 0.41], undefined, 8, 4)
    } else {
      b.segment(m.trousers, hip, knee, 0.088, 12, 3)
      b.sphere(m.trousers, [0.17, 0.16, 0.18], knee, undefined, 10, 6)
      b.segment(m.trousers, knee, ankle, 0.066, 10, 3)
      b.sphere(m.shoe, [0.14, 0.095, 0.27], [side * 0.11, 0.06, 0.405], undefined, 10, 6)
      b.add(m.sole, new T.BoxGeometry(0.145, 0.025, 0.27), { position: [side * 0.11, 0.028, 0.405] })
    }
  }

  const group = b.build({ castShadow: true, receiveShadow: true })
  const head = buildDinnerHeadGroup(style)
  head.position.set(0, 1.13, 0.08 + lean)
  group.add(head)
  group.name = `film-dinner-simulacrum-${index + 1}`
  return group
}
