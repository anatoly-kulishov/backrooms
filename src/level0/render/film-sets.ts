import * as T from 'three'
import { t } from '../../app/content/i18n'
import type { Solid } from '../../shared/types'
import { applyRoomDarkness } from './room-dark'
import { CELL, WALL } from '../world/plan'

/** Authored film set pieces placed in the east wing cells that stay free of core pillars. */
const CHUTE_CELL = { x: 4 * CELL, z: 0 }
const DINNER_CELL = { x: 5 * CELL, z: 2 * CELL }

export const filmSetSpots = {
  chute: { x: CHUTE_CELL.x + 2.15, z: CHUTE_CELL.z - 1.75 },
  slopedCorridor: { x: CHUTE_CELL.x + 2.15, z: -CELL / 2 + WALL },
  dinner: { x: DINNER_CELL.x + 1.1, z: DINNER_CELL.z + 1.1 },
  showroom: { x: 5 * CELL - (CELL / 2 - 0.65), z: -CELL / 2 + WALL + 0.08 },
  mural: { x: CHUTE_CELL.x - (CELL / 2 - 0.55), z: -CELL / 2 + WALL + 0.025 },
} as const

/** Collision boxes for the laundry chute and dinner room. */
export function filmSetSolids(): Solid[] {
  const tableX = DINNER_CELL.x + 1.1
  const tableZ = DINNER_CELL.z + 1.1
  const fridgeX = DINNER_CELL.x + 1.95
  const fridgeZ = DINNER_CELL.z + 1.95
  return [
    // Raised lip around the laundry chute hatch in the north-west corner of (4,0).
    [CHUTE_CELL.x + 2.15, 0.3, CHUTE_CELL.z - 1.75, 0.95, 0.6, 1.05, 'prop'],
    // Dinner table and the refrigerator with the pale occupant.
    [tableX, 0.55, tableZ, 1.32, 1.1, 1.0, 'prop'],
    [fridgeX, 0.82, fridgeZ, 0.72, 1.64, 0.72, 'prop'],
  ]
}

function canvasTexture(
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  reactive = false,
) {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  const draw = () => {
    ctx.clearRect(0, 0, width, height)
    paint(ctx, width, height)
  }
  draw()
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  if (reactive) {
    const redraw = () => {
      draw()
      tex.needsUpdate = true
    }
    document.addEventListener('backrooms:lang', redraw)
    tex.addEventListener('dispose', () => document.removeEventListener('backrooms:lang', redraw))
  }
  return tex
}

function muralTexture() {
  return canvasTexture(640, 560, (ctx, w, h) => {
    ctx.fillStyle = '#d3c17e'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(52, 44, 30, 0.75)'
    ctx.lineWidth = 7
    ctx.lineCap = 'round'
    // Crude gathering of figures around a dark doorway: eyes, stick limbs and arrows.
    ctx.strokeRect(36, 34, w - 72, h - 68)
    ctx.fillStyle = 'rgba(38, 32, 22, 0.82)'
    ctx.fillRect(w / 2 - 58, h - 230, 116, 190)
    ctx.fillStyle = '#d3c17e'
    ctx.fillRect(w / 2 - 40, h - 214, 80, 174)
    for (const [cx, cy, scale] of [[128, 230, 1], [512, 220, 0.9], [220, 380, 0.85], [440, 370, 1.05]] as const) {
      ctx.strokeStyle = 'rgba(54, 45, 30, 0.85)'
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.ellipse(cx, cy, 38 * scale, 46 * scale, 0.1, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = 'rgba(40, 34, 24, 0.9)'
      ctx.beginPath()
      ctx.ellipse(cx - 13 * scale, cy - 8 * scale, 5 * scale, 7 * scale, 0, 0, Math.PI * 2)
      ctx.ellipse(cx + 13 * scale, cy - 8 * scale, 5 * scale, 7 * scale, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(54, 45, 30, 0.85)'
      ctx.beginPath()
      ctx.moveTo(cx, cy + 44 * scale)
      ctx.lineTo(cx, cy + 130 * scale)
      ctx.moveTo(cx - 55 * scale, cy + 80 * scale)
      ctx.lineTo(cx + 55 * scale, cy + 78 * scale)
      ctx.moveTo(cx, cy + 130 * scale)
      ctx.lineTo(cx - 34 * scale, cy + 186 * scale)
      ctx.moveTo(cx, cy + 130 * scale)
      ctx.lineTo(cx + 38 * scale, cy + 184 * scale)
      ctx.stroke()
    }
    // Repeating crude eyes along the bottom and one long arrow to the dark opening.
    ctx.fillStyle = 'rgba(46, 38, 26, 0.8)'
    for (let i = 0; i < 7; i++) {
      ctx.beginPath()
      ctx.ellipse(70 + i * 86, h - 46, 22, 11, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#d3c17e'
      ctx.beginPath()
      ctx.arc(70 + i * 86, h - 46, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(46, 38, 26, 0.8)'
    }
    ctx.strokeStyle = 'rgba(122, 42, 32, 0.78)'
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.moveTo(100, h - 112)
    ctx.lineTo(w / 2 - 76, h - 112)
    ctx.lineTo(w / 2 - 34, h - 138)
    ctx.moveTo(w / 2 - 76, h - 112)
    ctx.lineTo(w / 2 - 34, h - 86)
    ctx.stroke()
  })
}

function storeSignTexture() {
  return canvasTexture(768, 160, (ctx, w, h) => {
    ctx.fillStyle = '#233042'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#d7c58e'
    ctx.lineWidth = 8
    ctx.strokeRect(8, 8, w - 16, h - 16)
    ctx.fillStyle = '#f0e2b4'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 54px Georgia, serif'
    ctx.fillText(t('signStoreTop'), w / 2, 56, w - 80)
    ctx.font = 'bold 44px Georgia, serif'
    ctx.fillText(t('signStoreBottom'), w / 2, 112, w - 80)
  }, true)
}

function priceTagTexture() {
  return canvasTexture(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#efe6c8'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#9c8e62'
    ctx.lineWidth = 6
    ctx.strokeRect(5, 5, w - 10, h - 10)
    ctx.fillStyle = '#a22a20'
    ctx.textAlign = 'center'
    ctx.font = 'bold 58px "Arial Narrow", Arial, sans-serif'
    ctx.fillText('$19.99', w / 2, 86)
    ctx.fillStyle = '#3a3324'
    ctx.font = 'bold 26px "Arial Narrow", Arial, sans-serif'
    ctx.fillText(t('signShelf'), w / 2, 128, w - 20)
  }, true)
}

function stopTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2, radius = 118
    ctx.beginPath()
    for (let i = 0; i < 8; i++) {
      const angle = Math.PI / 8 + i * Math.PI / 4
      const x = cx + Math.cos(angle) * radius
      const y = cy + Math.sin(angle) * radius
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.closePath()
    ctx.fillStyle = '#a92a20'
    ctx.fill()
    ctx.lineWidth = 9
    ctx.strokeStyle = '#e5ded0'
    ctx.stroke()
    ctx.fillStyle = '#ece7db'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 82px "Arial Narrow", Arial, sans-serif'
    ctx.fillText('STOP', cx, cy + 6)
  })
}

export function buildFilmSets(scene: T.Scene) {
  const group = new T.Group()
  group.name = 'film-wing-sets'
  scene.add(group)

  const mat = (color: string, extra: Partial<T.MeshStandardMaterialParameters> = {}) =>
    applyRoomDarkness(new T.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0.02, ...extra }))
  const wood = mat('#6c5434', { roughness: 0.8 })
  const woodDark = mat('#3c2e1d', { roughness: 0.75 })
  const pale = mat('#d8d1bd', { roughness: 0.96 })
  const paleShade = mat('#c2baa4', { roughness: 0.96 })
  const steel = mat('#6e746f', { roughness: 0.5, metalness: 0.42 })
  const dark = mat('#0d0c0a', { roughness: 1 })
  const voidMat = mat('#15130f', { roughness: 1 })
  const wallYellow = mat('#d2bf7d', { roughness: 0.94 })
  const cabinetMat = mat('#b9b6a2', { roughness: 0.72, metalness: 0.08 })
  const dim = mat('#97937f', { roughness: 0.84 })

  const addBox = (
    w: number, h: number, d: number, material: T.Material,
    x: number, y: number, z: number,
    parent: T.Object3D = group,
  ) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const addCylinder = (
    rt: number, rb: number, h: number, material: T.Material,
    x: number, y: number, z: number,
    parent: T.Object3D = group,
  ) => {
    const mesh = new T.Mesh(new T.CylinderGeometry(rt, rb, h, 12), material)
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  // --- Laundry chute and skewed corridor portal in the north-west corner of (4,0).
  const chute = new T.Group()
  chute.name = 'film-laundry-chute'
  chute.position.set(CHUTE_CELL.x + 2.15, 0, CHUTE_CELL.z - 1.75)
  group.add(chute)
  // Floor hatch: dark mouth, sloped steel trough and raised lip rails.
  addBox(0.9, 0.04, 0.94, steel, 0, 0.02, 0, chute)
  const mouth = addBox(0.72, 0.01, 0.74, dark, 0.02, 0.045, 0, chute)
  mouth.rotation.z = 0.02
  const trough = addBox(0.68, 0.03, 0.86, dim, 0.02, 0.1, 0, chute)
  trough.rotation.x = 0.2
  trough.rotation.z = -0.05
  addBox(0.08, 0.12, 0.98, steel, -0.46, 0.07, 0, chute)
  addBox(0.08, 0.12, 0.98, steel, 0.46, 0.07, 0, chute)
  addBox(0.98, 0.14, 0.08, steel, 0, 0.08, -0.46, chute)
  addBox(0.98, 0.18, 0.08, steel, 0, 0.1, 0.46, chute)
  // The wall portal above: skewed jambs and lintel over a dark sloped corridor.
  const portal = new T.Group()
  portal.name = 'film-sloped-corridor'
  portal.position.set(CHUTE_CELL.x + 2.15, 0, -CELL / 2 + WALL)
  portal.rotation.y = Math.PI
  group.add(portal)
  const corridorDark = addBox(0.86, 1.86, 0.03, voidMat, 0, 1.05, -0.08, portal)
  corridorDark.castShadow = false
  // A slanted floor plane receding into the dark opening.
  const ramp = addBox(0.98, 0.05, 0.9, dim, 0, 0.3, -0.32, portal)
  ramp.rotation.x = -0.42
  const leftJamb = addBox(0.16, 2.12, 0.24, wallYellow, -0.56, 1.06, -0.02, portal)
  leftJamb.rotation.z = -0.03
  const rightJamb = addBox(0.16, 2.1, 0.24, wallYellow, 0.56, 1.05, -0.02, portal)
  rightJamb.rotation.z = 0.16
  const lintel = addBox(1.34, 0.2, 0.24, wallYellow, 0.02, 2.1, -0.02, portal)
  lintel.rotation.z = 0.13
  addBox(0.06, 1.15, 0.05, steel, -0.42, 1.05, 0.06, portal)
  addBox(0.05, 1.5, 0.06, steel, -0.33, 0.76, -0.12, portal).rotation.x = -0.36

  // Crude mural on the south wall return beside the gateway in (4,0).
  const muralMap = muralTexture()
  const muralMat = applyRoomDarkness(new T.MeshStandardMaterial({
    ...(muralMap ? { map: muralMap } : {}),
    color: muralMap ? '#ffffff' : '#c9b672',
    roughness: 0.94,
  }))
  const mural = new T.Mesh(new T.PlaneGeometry(0.98, 0.86), muralMat)
  mural.name = 'film-mural'
  mural.position.set(CHUTE_CELL.x - (CELL / 2 - 0.55), 1.55, -CELL / 2 + WALL + 0.025)
  group.add(mural)

  // A regular stop sign on the north wall return of (4,0).
  const stopMap = stopTexture()
  const stopMat = applyRoomDarkness(new T.MeshStandardMaterial({
    ...(stopMap ? { map: stopMap } : {}),
    color: stopMap ? '#ffffff' : '#a92a20',
    transparent: !!stopMap,
    alphaTest: stopMap ? 0.35 : 0,
    side: T.DoubleSide,
    roughness: 0.82,
  }))
  const addStop = (x: number, y: number, z: number, yaw: number, reversed: boolean, parent: T.Object3D = group) => {
    const geo = new T.PlaneGeometry(0.62, 0.62)
    if (reversed) geo.scale(-1, 1, 1)
    const sign = new T.Mesh(geo, stopMat)
    sign.position.set(x, y, z)
    sign.rotation.y = yaw
    parent.add(sign)
    return sign
  }
  // Reversed one on the showroom east wall return near (5,0).
  addStop(5 * CELL + CELL / 2 - WALL - 0.012, 1.78, -CELL / 2 + 0.68, -Math.PI / 2, true)
  // A third sign past the dining room doorway.
  addStop(DINNER_CELL.x - (CELL / 2 - 0.65), 1.76, DINNER_CELL.z + CELL / 2 - WALL - 0.012, Math.PI, true)

  // --- Dinner room in (5,2): table, chairs, three pale simulacra and a refrigerator.
  const dinner = new T.Group()
  dinner.name = 'film-dinner-room'
  const dx = DINNER_CELL.x + 1.1
  const dz = DINNER_CELL.z + 1.1
  dinner.position.set(dx, 0, dz)
  group.add(dinner)
  // Table.
  addBox(1.1, 0.07, 0.68, wood, 0, 0.74, 0, dinner)
  addBox(1.02, 0.1, 0.6, woodDark, 0, 0.64, 0, dinner)
  for (const [lx, lz] of [[-0.46, -0.26], [0.46, -0.26], [-0.46, 0.26], [0.46, 0.26]] as const) {
    addBox(0.07, 0.62, 0.07, wood, lx, 0.31, lz, dinner)
  }
  // Three plates and a few dark, unidentifiable lumps of food.
  for (const [lx, lz] of [[-0.3, 0], [0.05, -0.18], [0.3, 0.16]] as const) {
    const plate = addCylinder(0.11, 0.11, 0.014, pale, lx, 0.786, lz, dinner)
    plate.castShadow = false
    addBox(0.11, 0.035, 0.08, mat('#6b5a45'), lx, 0.805, lz, dinner)
  }
  const addSimulacrum = (
    seatX: number, seatZ: number, yaw: number, tilt: number, seed: number,
  ) => {
    const figure = new T.Group()
    figure.position.set(seatX, 0, seatZ)
    figure.rotation.y = yaw
    dinner.add(figure)
    // A plain chair behind the figure.
    addBox(0.4, 0.06, 0.4, woodDark, 0, 0.45, -0.04, figure)
    addBox(0.4, 0.52, 0.06, woodDark, 0, 0.73, -0.24, figure)
    for (const [lx, lz] of [[-0.17, -0.18], [0.17, -0.18], [-0.17, 0.14], [0.17, 0.14]] as const) {
      addBox(0.05, 0.44, 0.05, woodDark, lx, 0.22, lz, figure)
    }
    // Seated pale body: hips, torso, arms, legs, neck and head tilted wrong.
    addBox(0.34, 0.22, 0.3, pale, 0, 0.56, 0.02, figure)
    const torso = addCylinder(0.16, 0.19, 0.52, paleShade, 0, 0.9, 0.04, figure)
    torso.rotation.x = 0.08
    for (const side of [-1, 1]) {
      const arm = addCylinder(0.05, 0.06, 0.46, pale, side * 0.23, 0.88, 0.12, figure)
      arm.rotation.x = 0.72
      arm.rotation.z = side * -0.18
      const leg = addCylinder(0.065, 0.07, 0.44, paleShade, side * 0.1, 0.28, 0.2, figure)
      leg.rotation.x = 1.15
    }
    addCylinder(0.055, 0.06, 0.1, paleShade, 0, 1.18, 0.04, figure)
    const head = new T.Mesh(new T.SphereGeometry(0.14, 12, 9), pale)
    head.position.set(0.01 * seed, 1.33, 0.05)
    head.scale.set(0.9, 1.12, 0.92)
    head.rotation.z = tilt
    head.castShadow = true
    head.receiveShadow = true
    figure.add(head)
    // Two dark hollows where eyes should be.
    for (const side of [-1, 1]) {
      const eye = new T.Mesh(new T.SphereGeometry(0.024, 6, 5), voidMat)
      eye.position.set(side * 0.05, 1.345, 0.165)
      figure.add(eye)
    }
    return figure
  }
  addSimulacrum(-0.68, 0.02, Math.PI / 2, 0.16, 1)
  addSimulacrum(0.04, -0.51, Math.PI, -0.24, 2)
  addSimulacrum(0.42, 0.36, -Math.PI * 0.72, 0.3, 3)
  // Refrigerator with its door left ajar and a pale severed head on the shelf.
  const fridge = new T.Group()
  fridge.name = 'film-dinner-fridge'
  fridge.position.set(dx + 0.85, 0, dz + 0.85)
  fridge.rotation.y = -2.2
  group.add(fridge)
  addBox(0.62, 1.56, 0.6, cabinetMat, 0, 0.78, 0, fridge)
  addBox(0.54, 0.72, 0.04, mat('#e1decd'), 0, 1.16, 0.31, fridge)
  addBox(0.54, 0.68, 0.04, mat('#e1decd'), 0, 0.4, 0.31, fridge)
  addBox(0.04, 0.28, 0.05, steel, 0.24, 1.1, 0.35, fridge)
  addBox(0.04, 0.28, 0.05, steel, 0.24, 0.42, 0.35, fridge)
  // Open upper compartment: dark cavity and the pale head.
  addBox(0.54, 0.7, 0.02, voidMat, 0.02, 1.16, 0.305, fridge)
  const door = new T.Group()
  door.position.set(0.3, 0, 0.3)
  door.rotation.y = 1.05
  fridge.add(door)
  addBox(0.58, 0.68, 0.045, mat('#d4d1bf'), 0.29, 1.16, 0.02, door)
  addBox(0.45, 0.05, 0.07, steel, 0.29, 0.95, 0.06, door)
  const head = new T.Mesh(new T.SphereGeometry(0.13, 12, 9), pale)
  head.position.set(0.02, 1.1, 0.34)
  head.scale.set(0.95, 1.1, 0.95)
  head.castShadow = true
  fridge.add(head)
  addCylinder(0.045, 0.05, 0.16, paleShade, 0.02, 0.99, 0.34, fridge)

  // --- Showroom fragment in (5,0): shelves, price tags and the store sign on wall returns.
  const showroom = new T.Group()
  showroom.name = 'film-showroom-fragment'
  group.add(showroom)
  const shelfX = 5 * CELL - (CELL / 2 - 0.65)
  const shelfZ = -CELL / 2 + WALL + 0.08
  // South wall return left of the gateway.
  addBox(0.98, 2.22, 0.22, woodDark, shelfX, 1.11, shelfZ, showroom)
  for (const y of [0.55, 1.12, 1.7, 2.14]) addBox(0.92, 0.04, 0.32, wood, shelfX, y, shelfZ + 0.06, showroom)
  const cardboard = mat('#9c8557', { roughness: 0.96 })
  const cardboardDark = mat('#7c6843', { roughness: 0.96 })
  for (let i = 0; i < 3; i++) {
    addBox(0.26, 0.22, 0.22, i % 2 ? cardboard : cardboardDark, shelfX - 0.28 + i * 0.28, 0.7, shelfZ + 0.08, showroom)
    addBox(0.25, 0.25, 0.22, i % 2 ? cardboardDark : cardboard, shelfX - 0.28 + i * 0.28, 1.26, shelfZ + 0.08, showroom)
    addBox(0.24, 0.2, 0.2, cardboard, shelfX - 0.26 + i * 0.26, 1.83, shelfZ + 0.07, showroom)
  }
  const signMap = storeSignTexture()
  const signMat = applyRoomDarkness(new T.MeshStandardMaterial({
    ...(signMap ? { map: signMap, emissiveMap: signMap } : {}),
    color: signMap ? '#ffffff' : '#233042',
    roughness: 0.7,
    emissive: signMap ? '#8b7a4a' : '#000000',
    emissiveIntensity: signMap ? 0.16 : 0,
  }))
  const wallFaceZ = -CELL / 2 + WALL
  const sign = new T.Mesh(new T.PlaneGeometry(1.04, 0.216), signMat)
  // Mount the sign flush on the wall above the shelf instead of letting it float.
  sign.position.set(shelfX, 2.42, wallFaceZ + 0.012)
  showroom.add(sign)
  const tagMap = priceTagTexture()
  const tagMat = applyRoomDarkness(new T.MeshStandardMaterial({
    ...(tagMap ? { map: tagMap } : {}),
    color: tagMap ? '#ffffff' : '#efe6c8',
    roughness: 0.9,
  }))
  for (const [ty, tx] of [[0.36, -0.18], [0.96, 0.14], [1.52, -0.06]] as const) {
    const tag = new T.Mesh(new T.PlaneGeometry(0.18, 0.11), tagMat)
    tag.position.set(shelfX + tx, ty, shelfZ + 0.23)
    showroom.add(tag)
  }
  // Overturned display table and a crooked price placard on the east return.
  const eastX = 5 * CELL + CELL / 2 - WALL - 0.1
  const eastZ = CELL / 2 - 0.72
  addBox(0.92, 0.06, 0.56, wood, eastX - 0.12, 0.58, eastZ, showroom).rotation.z = -0.42
  addBox(0.05, 0.52, 0.5, woodDark, eastX - 0.12, 0.28, eastZ, showroom)
  addBox(0.3, 0.22, 0.3, cardboardDark, eastX - 0.28, 0.78, eastZ, showroom).rotation.z = 0.24
  const sign2 = new T.Mesh(new T.PlaneGeometry(0.66, 0.15), signMat)
  sign2.position.set(5 * CELL + CELL / 2 - WALL - 0.012, 1.86, eastZ)
  sign2.rotation.y = -Math.PI / 2
  showroom.add(sign2)
  // A few toy furniture floor decals: price tags stuck to the carpet.
  for (const [lx, lz, yaw] of [[4 * CELL + 0.4, -1.4, 0.4], [5 * CELL + 0.8, 1.2, -0.6]] as const) {
    const tag = new T.Mesh(new T.PlaneGeometry(0.2, 0.12), tagMat)
    tag.position.set(lx, 0.012, lz)
    tag.rotation.x = -Math.PI / 2
    tag.rotation.z = yaw
    showroom.add(tag)
  }

  return group
}
