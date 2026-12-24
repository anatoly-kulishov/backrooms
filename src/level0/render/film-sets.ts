import * as T from 'three'
import { t } from '../../app/content/i18n'
import type { Solid } from '../../shared/types'
import { applyRoomDarkness } from './room-dark'
import { CELL, WALL } from '../world/plan'
import { createLocationPlan, type LocationPlan } from '../world/locations'
import { activeWorld } from '../world/world'
import { placeProp } from './prop-models'
import { buildDinnerChairFallback, buildDinnerTable } from './dinner-table'
import { buildDinnerFridge } from './dinner-fridge'
import { buildDinnerSimulacrum } from './dinner-figures'

/** Authored film set pieces, placed relative to their seed-assigned cells. */
const CHUTE_LOCAL = { x: 2.15, z: -1.75 } as const
const SLOPED_LOCAL = { x: 2.15, z: -CELL / 2 + WALL } as const
const DINNER_LOCAL = { x: 1.1, z: 1.1 } as const
const FRIDGE_LOCAL = { x: -2.05, z: -2.08 } as const
const SHOWROOM_SHELF_LOCAL = { x: -(CELL / 2 - 0.65), z: -CELL / 2 + WALL + 0.08 } as const

export function filmSetSpotsFor(plan: LocationPlan) {
  const chute = plan.site('chute')
  const dinner = plan.site('dinner')
  const showroom = plan.site('showroom')
  return {
    chute: { x: chute.x + CHUTE_LOCAL.x, z: chute.z + CHUTE_LOCAL.z },
    slopedCorridor: { x: chute.x + SLOPED_LOCAL.x, z: chute.z + SLOPED_LOCAL.z },
    dinner: { x: dinner.x + DINNER_LOCAL.x, z: dinner.z + DINNER_LOCAL.z },
    showroom: { x: showroom.x + SHOWROOM_SHELF_LOCAL.x, z: showroom.z + SHOWROOM_SHELF_LOCAL.z },
  }
}

export function currentFilmSetSpots() {
  return filmSetSpotsFor(activeWorld().locations)
}

export const filmSetSpots = filmSetSpotsFor(createLocationPlan(42))

/** Collision boxes for the laundry chute and dinner room. */
export function filmSetSolids(): Solid[] {
  const plan = activeWorld().locations
  const chute = plan.site('chute')
  const dinner = plan.site('dinner')
  const tableX = dinner.x + DINNER_LOCAL.x
  const tableZ = dinner.z + DINNER_LOCAL.z
  const fridgeX = dinner.x + FRIDGE_LOCAL.x
  const fridgeZ = dinner.z + FRIDGE_LOCAL.z
  return [
    // Raised lip around the laundry chute hatch.
    [chute.x + CHUTE_LOCAL.x, 0.3, chute.z + CHUTE_LOCAL.z, 0.95, 0.6, 1.05, 'prop'],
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
  const steel = mat('#6e746f', { roughness: 0.5, metalness: 0.42 })
  const dark = mat('#0d0c0a', { roughness: 1 })
  const voidMat = mat('#15130f', { roughness: 1 })
  const wallYellow = mat('#d2bf7d', { roughness: 0.94 })
  const dim = mat('#97937f', { roughness: 0.84 })
  const plan = activeWorld().locations
  const chuteSite = plan.site('chute')
  const dinnerSite = plan.site('dinner')
  const showroomSite = plan.site('showroom')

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
  // --- Laundry chute and skewed corridor portal.
  const chute = new T.Group()
  chute.name = 'film-laundry-chute'
  chute.position.set(chuteSite.x + CHUTE_LOCAL.x, 0, chuteSite.z + CHUTE_LOCAL.z)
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
  portal.position.set(chuteSite.x + SLOPED_LOCAL.x, 0, chuteSite.z + SLOPED_LOCAL.z)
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

  // A regular stop sign on the wall return near the chute.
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
  // Reversed one on the showroom east wall return.
  addStop(showroomSite.x + CELL / 2 - WALL - 0.012, 1.78, showroomSite.z - CELL / 2 + 0.68, -Math.PI / 2, true)
  // A third sign past the dining room doorway.
  addStop(dinnerSite.x - (CELL / 2 - 0.65), 1.76, dinnerSite.z + CELL / 2 - WALL - 0.012, Math.PI, true)

  // --- Dinner room: wooden table, ladderback chairs, three pale simulacra and an open refrigerator.
  const dinner = new T.Group()
  dinner.name = 'film-dinner-room'
  const dx = dinnerSite.x + DINNER_LOCAL.x
  const dz = dinnerSite.z + DINNER_LOCAL.z
  dinner.position.set(dx, 0, dz)
  group.add(dinner)
  dinner.add(buildDinnerTable())
  const shadeLoaded = (model: T.Object3D) => model.traverse(part => {
    if (!(part instanceof T.Mesh)) return
    const materials = Array.isArray(part.material) ? part.material : [part.material]
    for (const material of materials) {
      if (material instanceof T.MeshStandardMaterial) applyRoomDarkness(material)
    }
  })
  const seats = [
    {
      x: -0.9, z: 0.0, chairYaw: Math.PI, figureYaw: Math.PI / 2 + 0.05,
      style: 'suit' as const, model: '/artwork/level0/models/dinner_suit.glb',
    },
    {
      x: 0.02, z: -0.69, chairYaw: Math.PI / 2, figureYaw: 0.06,
      style: 'cardigan' as const, model: '/artwork/level0/models/dinner_knit.glb',
    },
    {
      x: 0.18, z: 0.69, chairYaw: -Math.PI / 2, figureYaw: Math.PI - 0.08,
      style: 'dress' as const, model: '/artwork/level0/models/dinner_dress.glb',
    },
    { x: 0.93, z: 0.0, chairYaw: 0, figureYaw: 0, style: undefined, model: undefined },
  ]
  seats.forEach((seat, index) => {
    const fallback = buildDinnerChairFallback()
    fallback.position.set(seat.x, 0, seat.z)
    fallback.rotation.y = seat.chairYaw
    dinner.add(fallback)
    void placeProp(dinner, '/artwork/level0/models/ladderback_chair.glb', {
      x: seat.x,
      y: 0,
      z: seat.z,
      ry: seat.chairYaw,
      castShadow: true,
      receiveShadow: true,
    }).then(model => {
      if (!model) return
      shadeLoaded(model)
      fallback.removeFromParent()
    })
    if (!seat.style) return
    const figure = buildDinnerSimulacrum(seat.style, index)
    figure.position.set(seat.x, 0, seat.z)
    figure.rotation.y = seat.figureYaw
    const figureName = figure.name
    dinner.add(figure)
    void placeProp(dinner, seat.model, {
      x: seat.x,
      y: -0.01,
      z: seat.z,
      ry: seat.figureYaw,
      castShadow: true,
      receiveShadow: true,
      name: figureName,
    }).then(model => {
      if (!model) return
      shadeLoaded(model)
      figure.removeFromParent()
    })
  })
  // Refrigerator with its door left ajar and a pale severed head on the shelf.
  const fridge = buildDinnerFridge()
  fridge.position.set(dinnerSite.x + FRIDGE_LOCAL.x, 0, dinnerSite.z + FRIDGE_LOCAL.z)
  fridge.rotation.y = 0.78
  group.add(fridge)
  const headFallback = fridge.getObjectByName('film-dinner-head-fallback')
  void placeProp(fridge, '/artwork/level0/models/dinner_head.glb', {
    x: 0.01,
    y: 0.711,
    z: 0.045,
    rx: 0.04,
    ry: 0.34,
    rz: 0.2,
    scale: 1.08,
    castShadow: true,
    receiveShadow: true,
    name: 'film-dinner-head',
  }).then(model => {
    if (!model) return
    shadeLoaded(model)
    headFallback?.removeFromParent()
  })

  // --- Showroom fragment: shelves, price tags and the store sign on wall returns.
  const showroom = new T.Group()
  showroom.name = 'film-showroom-fragment'
  group.add(showroom)
  const shelfX = showroomSite.x + SHOWROOM_SHELF_LOCAL.x
  const shelfZ = showroomSite.z + SHOWROOM_SHELF_LOCAL.z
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
  const wallFaceZ = showroomSite.z - CELL / 2 + WALL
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
  const eastX = showroomSite.x + CELL / 2 - WALL - 0.1
  const eastZ = showroomSite.z + CELL / 2 - 0.72
  addBox(0.92, 0.06, 0.56, wood, eastX - 0.12, 0.58, eastZ, showroom).rotation.z = -0.42
  addBox(0.05, 0.52, 0.5, woodDark, eastX - 0.12, 0.28, eastZ, showroom)
  addBox(0.3, 0.22, 0.3, cardboardDark, eastX - 0.28, 0.78, eastZ, showroom).rotation.z = 0.24
  const sign2 = new T.Mesh(new T.PlaneGeometry(0.66, 0.15), signMat)
  sign2.position.set(showroomSite.x + CELL / 2 - WALL - 0.012, 1.86, eastZ)
  sign2.rotation.y = -Math.PI / 2
  showroom.add(sign2)
  // A few toy furniture floor decals: price tags stuck to the carpet.
  for (const [lx, lz, yaw] of [[showroomSite.x - 0.4, showroomSite.z - 1.4, 0.4], [showroomSite.x + 0.8, showroomSite.z + 1.2, -0.6]] as const) {
    const tag = new T.Mesh(new T.PlaneGeometry(0.2, 0.12), tagMat)
    tag.position.set(lx, 0.012, lz)
    tag.rotation.x = -Math.PI / 2
    tag.rotation.z = yaw
    showroom.add(tag)
  }

  return group
}
