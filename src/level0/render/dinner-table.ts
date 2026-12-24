import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createModelBuilder, type ModelBuilder } from './model-builder'
import { applyRoomDarkness } from './room-dark'

function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function mat(color: string, roughness: number, metalness = 0, extra: Partial<T.MeshStandardMaterialParameters> = {}) {
  return applyRoomDarkness(new T.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    dithering: true,
    ...extra,
  }))
}

function woodGrainTexture() {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  const rng = seededRandom(1999)
  const base = ctx.createLinearGradient(0, 0, 0, 512)
  base.addColorStop(0, '#6f4d30')
  base.addColorStop(0.5, '#5c3d25')
  base.addColorStop(1, '#6b482d')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 150; i++) {
    const y = rng() * 512
    const thickness = 0.5 + rng() * 2.6
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(42,25,14,0.28)' : 'rgba(132,94,58,0.2)'
    ctx.lineWidth = thickness
    ctx.beginPath()
    for (let x = -10; x <= 522; x += 18) {
      const wave = Math.sin((x + i * 37) * 0.022) * (4 + rng() * 7) + Math.sin(x * 0.07 + i) * 1.2
      if (x === -10) ctx.moveTo(x, y + wave)
      else ctx.lineTo(x, y + wave)
    }
    ctx.stroke()
  }
  for (let i = 0; i < 5; i++) {
    const x = 60 + rng() * 392
    const y = 50 + rng() * 412
    for (let ring = 0; ring < 4; ring++) {
      ctx.strokeStyle = `rgba(36,20,11,${0.3 - ring * 0.05})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(x, y, 9 + ring * 7, 4 + ring * 3, 0.2, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = 'rgba(210,185,140,0.08)'
    ctx.lineWidth = 0.8
    const y = rng() * 512
    ctx.beginPath()
    ctx.moveTo(rng() * 512, y)
    ctx.lineTo(rng() * 512, y + rng() * 30)
    ctx.stroke()
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

function plateGeometry() {
  const profile = [
    [0, 0.004], [0.05, 0.004], [0.07, 0.007], [0.095, 0.016], [0.115, 0.026],
    [0.118, 0.03], [0.112, 0.032], [0.09, 0.02], [0.062, 0.011], [0, 0.009],
  ].map(([r, y]) => new T.Vector2(r, y))
  return new T.LatheGeometry(profile, 24)
}

function addSetting(
  b: ModelBuilder,
  materials: {
    ceramic: T.Material
    steel: T.Material
    handle: T.Material
    glass: T.Material
    water: T.Material
    roast: T.Material
    gravy: T.Material
    veg: T.Material
    bread: T.Material
  },
  cx: number,
  cz: number,
  yaw: number,
  food: boolean,
  seed: number,
) {
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  const at = (lx: number, lz: number) => [cx + lx * cos + lz * sin, cz - lx * sin + lz * cos] as const
  b.add(materials.ceramic, plateGeometry(), { position: [cx, 0.782, cz] })
  const rng = seededRandom(seed)
  if (food) {
    b.sphere(materials.gravy, [0.12, 0.012, 0.095], [cx, 0.793, cz], undefined, 14, 5)
    const lumps = [
      [0.024, 0.806, -0.02, 0.088, 0.038, 0.07],
      [-0.034, 0.804, 0.022, 0.06, 0.03, 0.05],
      [0.008, 0.808, 0.038, 0.05, 0.028, 0.045],
    ] as const
    for (const [dx, y, dz, sx, sy, sz] of lumps) {
      b.sphere(materials.roast, [sx, sy, sz], [cx + dx, y, cz + dz], [0.1, rng() * 2, 0.1], 10, 6)
    }
    b.sphere(materials.veg, [0.038, 0.03, 0.036], [cx - 0.055, 0.8, cz - 0.028], undefined, 8, 5)
    b.sphere(materials.veg, [0.032, 0.026, 0.03], [cx + 0.062, 0.799, cz + 0.012], undefined, 8, 5)
    b.sphere(materials.veg, [0.028, 0.022, 0.03], [cx + 0.018, 0.8, cz + 0.058], undefined, 8, 5)
  } else {
    for (let i = 0; i < 4; i++) {
      const angle = rng() * Math.PI * 2
      const radius = 0.02 + rng() * 0.05
      b.sphere(materials.bread, [0.02, 0.012, 0.018], [cx + Math.cos(angle) * radius, 0.795, cz + Math.sin(angle) * radius], undefined, 6, 4)
    }
  }
  // Fork, knife and spoon laid out around the plate.
  const placing = (lx: number, lz: number, w: number, h: number, d: number, material: T.Material, y = 0.787) => {
    const [x, z] = at(lx, lz)
    b.add(material, new T.BoxGeometry(w, h, d), { position: [x, y, z], rotation: [0, yaw, 0] })
  }
  const forkX = -0.158
  placing(forkX, -0.07, 0.018, 0.007, 0.075, materials.steel)
  placing(forkX, -0.015, 0.026, 0.006, 0.045, materials.steel)
  for (const t of [-0.01, 0, 0.01]) placing(forkX + t * 1.0, 0.018, 0.005, 0.005, 0.032, materials.steel)
  const knifeX = 0.158
  placing(knifeX, -0.078, 0.022, 0.011, 0.078, materials.handle)
  placing(knifeX, 0.012, 0.017, 0.006, 0.105, materials.steel)
  placing(knifeX, 0.07, 0.012, 0.005, 0.025, materials.steel)
  // Tumbler with water.
  const [gx, gz] = at(0.2, -0.09)
  b.sphere(materials.ceramic, [0.13, 0.008, 0.13], [gx, 0.787, gz], undefined, 12, 4)
  b.add(materials.glass, new T.CylinderGeometry(0.034, 0.028, 0.1, 14), { position: [gx, 0.834, gz] })
  b.add(materials.water, new T.CylinderGeometry(0.028, 0.024, 0.05, 14), { position: [gx, 0.812, gz] })
}

/** Varnished wooden table with turned legs, a runner, four place settings and a bottle. */
export function buildDinnerTable(): T.Group {
  const b = createModelBuilder()
  const woodMap = woodGrainTexture()
  const woodTop = applyRoomDarkness(new T.MeshStandardMaterial({
    color: woodMap ? '#ffffff' : '#66452a',
    ...(woodMap ? { map: woodMap } : {}),
    roughness: 0.58,
    metalness: 0.02,
    dithering: true,
  }))
  const wood = mat('#4f3521', 0.66, 0.02)
  const woodDark = mat('#332215', 0.72, 0.02)
  const runner = mat('#5d3730', 0.94, 0.0)
  const runnerTrim = mat('#8c7358', 0.9, 0.0)
  const ceramic = mat('#d7d0ba', 0.42, 0.02)
  const steel = mat('#9a9d98', 0.34, 0.82)
  const handle = mat('#3c3328', 0.62, 0.05)
  const glass = mat('#cfe0db', 0.06, 0.02, { transparent: true, opacity: 0.26, depthWrite: false, side: T.DoubleSide })
  const water = mat('#9fb9b2', 0.05, 0.0, { transparent: true, opacity: 0.34, depthWrite: false })
  const roast = mat('#4d3223', 0.72, 0.02)
  const gravy = mat('#2f1d16', 0.3, 0.05)
  const veg = mat('#5f6040', 0.86, 0.0)
  const bread = mat('#8d7850', 0.9, 0.0)
  const bottle = mat('#22362b', 0.16, 0.08)
  const label = mat('#c9bb98', 0.82, 0.0)
  const cork = mat('#8a6b43', 0.88, 0.0)

  // Beveled top, apron, corner blocks, turned legs and H-stretcher.
  b.add(woodTop, new RoundedBoxGeometry(1.16, 0.05, 0.74, 3, 0.018), { position: [0, 0.755, 0] })
  b.add(wood, new RoundedBoxGeometry(0.99, 0.085, 0.035, 2, 0.01), { position: [0, 0.683, 0.3] })
  b.add(wood, new RoundedBoxGeometry(0.99, 0.085, 0.035, 2, 0.01), { position: [0, 0.683, -0.3] })
  b.add(wood, new RoundedBoxGeometry(0.035, 0.085, 0.56, 2, 0.01), { position: [0.475, 0.683, 0] })
  b.add(wood, new RoundedBoxGeometry(0.035, 0.085, 0.56, 2, 0.01), { position: [-0.475, 0.683, 0] })
  const legProfile = [
    [0.034, 0], [0.041, 0.025], [0.033, 0.06], [0.028, 0.12], [0.033, 0.17],
    [0.046, 0.24], [0.04, 0.35], [0.032, 0.5], [0.038, 0.57], [0.044, 0.61],
    [0.042, 0.66], [0.034, 0.71], [0, 0.72],
  ].map(([r, y]) => new T.Vector2(r, y))
  for (const lx of [-0.49, 0.49]) {
    for (const lz of [-0.27, 0.27]) {
      b.add(wood, new T.LatheGeometry(legProfile, 14), { position: [lx, 0, lz] })
      b.add(woodDark, new RoundedBoxGeometry(0.1, 0.07, 0.1, 2, 0.01), { position: [lx, 0.675, lz] })
    }
  }
  b.add(woodDark, new RoundedBoxGeometry(1.0, 0.035, 0.055, 2, 0.008), { position: [0, 0.19, 0] })
  for (const side of [-1, 1]) {
    b.add(woodDark, new RoundedBoxGeometry(0.055, 0.035, 0.56, 2, 0.008), { position: [side * 0.49, 0.19, 0] })
  }

  // Dusty runner down the middle with stitched edges.
  b.add(runner, new RoundedBoxGeometry(0.34, 0.005, 0.74, 2, 0.004), { position: [0, 0.781, 0] })
  for (const side of [-1, 1]) {
    b.add(runnerTrim, new T.BoxGeometry(0.012, 0.003, 0.735), { position: [side * 0.158, 0.784, 0] })
  }

  const tableware = { ceramic, steel, handle, glass, water, roast, gravy, veg, bread }
  addSetting(b, tableware, -0.42, 0, Math.PI / 2, true, 11)
  addSetting(b, tableware, 0.02, -0.22, 0, true, 23)
  addSetting(b, tableware, 0.18, 0.2, Math.PI, true, 37)
  addSetting(b, tableware, 0.42, 0, -Math.PI / 2, false, 41)

  // Dark wine bottle by the center of the runner.
  const bx = -0.06
  const bz = 0.04
  b.add(bottle, new T.CylinderGeometry(0.043, 0.046, 0.2, 16), { position: [bx, 0.884, bz] })
  b.add(bottle, new T.CylinderGeometry(0.03, 0.043, 0.055, 16), { position: [bx, 1.011, bz] })
  b.add(bottle, new T.CylinderGeometry(0.015, 0.025, 0.055, 12), { position: [bx, 1.064, bz] })
  b.add(bottle, new T.CylinderGeometry(0.017, 0.017, 0.085, 12), { position: [bx, 1.13, bz] })
  b.add(bottle, new T.TorusGeometry(0.018, 0.004, 6, 14), { position: [bx, 1.172, bz], rotation: [Math.PI / 2, 0, 0] })
  b.add(cork, new T.CylinderGeometry(0.014, 0.014, 0.025, 10), { position: [bx, 1.183, bz] })
  b.add(label, new T.BoxGeometry(0.064, 0.082, 0.006), { position: [bx, 0.885, bz + 0.047] })
  b.add(label, new T.BoxGeometry(0.064, 0.082, 0.006), { position: [bx, 0.885, bz - 0.047] })
  b.add(label, new T.BoxGeometry(0.006, 0.082, 0.064), { position: [bx + 0.047, 0.885, bz] })
  b.add(label, new T.BoxGeometry(0.006, 0.082, 0.064), { position: [bx - 0.047, 0.885, bz] })

  const group = b.build({ castShadow: true, receiveShadow: true })
  group.name = 'film-dinner-table'
  return group
}

/** Procedural stand-in replaced by ladderback_chair.glb when the asset loads. */
export function buildDinnerChairFallback(): T.Group {
  const b = createModelBuilder()
  const wood = mat('#4a3221', 0.7, 0.02)
  const woodDark = mat('#312216', 0.74, 0.02)
  const cushion = mat('#6e7566', 0.9, 0.0)
  b.add(cushion, new RoundedBoxGeometry(0.4, 0.045, 0.38, 2, 0.015), { position: [0, 0.475, 0] })
  b.add(wood, new RoundedBoxGeometry(0.45, 0.035, 0.43, 2, 0.008), { position: [0, 0.445, 0] })
  for (const sx of [-0.19, 0.19]) {
    for (const sz of [-0.18, 0.18]) {
      b.add(sx > 0 && sz ? woodDark : wood, new RoundedBoxGeometry(0.045, 0.45, 0.045, 2, 0.008), {
        position: [sx, 0.225, sz],
        rotation: [sz > 0 ? -0.04 : 0.04, 0, sx * 0.05],
      })
    }
  }
  for (const sz of [-0.18, 0.18]) {
    b.add(woodDark, new RoundedBoxGeometry(0.038, 0.44, 0.042, 2, 0.008), {
      position: [0.235, 0.67, sz],
      rotation: [0, 0, -0.11],
    })
  }
  for (const y of [0.57, 0.69, 0.81]) {
    b.add(wood, new RoundedBoxGeometry(0.028, 0.085, 0.39, 2, 0.01), { position: [0.225 - (y - 0.57) * 0.11, y, 0] })
  }
  b.add(wood, new RoundedBoxGeometry(0.035, 0.035, 0.35, 2, 0.008), { position: [0.018, 0.18, 0] })
  for (const sz of [-0.18, 0.18]) {
    b.add(wood, new RoundedBoxGeometry(0.35, 0.035, 0.035, 2, 0.008), { position: [0, 0.18, sz] })
  }
  const group = b.build({ castShadow: true, receiveShadow: true })
  group.name = 'film-dinner-chair-fallback'
  return group
}
