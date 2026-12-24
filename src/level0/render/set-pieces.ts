import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import type { Level0Nav, NavCell, NavPoint } from '../game/nav'
import { loadPropModel } from './prop-models'
import { applyRoomDarkness } from './room-dark'
import { CELL, WALL, ladderTunnel } from '../world/plan'
import { level0SetPieceSolids, PILE_SCALE, PILE_X, PILE_Z, VENT_MOUTH_Z, VENT_ROOF_END_Z, VENT_SHAFT, LEVEL0_VENT_LADDER } from './set-piece-solids'

const PILE_YAW = 0
/** Two hazmat walkers crossing the wing hub cell (4,1) on parallel lanes. */
const HAZMAT_A = { x: 4 * CELL - 1.05, z: CELL - 1.05 }
const HAZMAT_B = { x: 4 * CELL + 1.05, z: CELL + 1.05 }
const HAZMAT_SPEED = 0.95
const HAZMAT_GAP = 1.35
const HAZMAT_ROUTE_BUFFER = 1.5
const HAZMAT_REACT_NEAR = 4.0
const HAZMAT_REACT_FAR = 5.4
const HAZMAT_ALERT_RATE = 6.0
/** Footprints in the armchair room, leading from the south doorway past the chair. */
const FOOTPRINT_START = { x: CELL + 0.42, z: CELL - 2.1 }

/** Ladder leans from the room floor up to the bottom lip of the wall tunnel. */
const LADDER_LEAN = 0.175
const LADDER_SCALE = 0.834
const LADDER_BOTTOM_Z = 0.42
const TUNNEL_DEEP = new T.Color('#070604')
const TUNNEL_SIDE = new T.Color('#443d25')
const TUNNEL_TOP = new T.Color('#302a18')
const TUNNEL_FLOOR = new T.Color('#1e190f')
/** CRT screen overlay, measured from the pile's television_02 front face. */
const TV_SCREEN = {
  x: -0.0788,
  y: 1.6161,
  z: -0.1918,
  width: 0.4,
  height: 0.29,
}
const TV_RIGHT = new T.Vector3(-0.9932, -0.06, 0.0997).normalize()
const TV_UP = new T.Vector3(-0.0646, 0.997, -0.0438).normalize()
const TV_FRONT = new T.Vector3(-0.0967, -0.0499, -0.9941).normalize()
const HAZMAT_SCALE = 0.55
const HAZMAT_MODEL_BASE_Y = 0.003

const WALL_TILE = { u: 0.82, v: 1.15 } as const

/** Match the authored room wallpaper projection on the shaft cladding. */
function projectWallpaperUv(geo: T.BufferGeometry) {
  const position = geo.getAttribute('position')
  const normal = geo.getAttribute('normal')
  const uv = geo.getAttribute('uv') as T.BufferAttribute
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const y = position.getY(i)
    const z = position.getZ(i)
    const nx = Math.abs(normal.getX(i))
    const ny = Math.abs(normal.getY(i))
    const nz = Math.abs(normal.getZ(i))
    if (ny >= nx && ny >= nz) uv.setXY(i, x / WALL_TILE.u, z / WALL_TILE.v)
    else if (nx >= nz) uv.setXY(i, z / WALL_TILE.u, y / WALL_TILE.v)
    else uv.setXY(i, x / WALL_TILE.u, y / WALL_TILE.v)
  }
  uv.needsUpdate = true
}

export const SETPIECE_MODEL_URLS = {
  ladder: '/artwork/level0/setpieces/ladder.glb',
  pile: '/artwork/level0/setpieces/furniture_pile.glb',
  hazmat: '/artwork/level0/setpieces/hazmat.glb',
  hazmatCase: '/artwork/level0/setpieces/hazmat_case.glb',
} as const

export type SetPieceAssets = {
  ladder: T.Group
  pile: T.Group
  hazmat: T.Group
  hazmatCase: T.Group
}

export const setPieceSpots = {
  ladderTunnel: { x: ladderTunnel.x, z: ladderTunnel.faceZ },
  ventShaft: { x: (VENT_SHAFT.x0 + VENT_SHAFT.x1) / 2, z: (VENT_SHAFT.z0 + VENT_ROOF_END_Z) / 2 },
  furniturePile: { x: PILE_X, z: PILE_Z },
  hazmat: { a: HAZMAT_A, b: HAZMAT_B },
} as const

export { level0SetPieceSolids, LEVEL0_VENT_LADDER }

export type SetPieceViewer = { x: number; z: number }

export type Level0SetPieces = {
  update(time: number, soften?: boolean, viewer?: SetPieceViewer): void
  attach(assets: SetPieceAssets): void
}

/** Load the four authored set-piece GLBs once through the shared prop cache. */
export async function loadLevel0SetPieceAssets(
  load: (url: string) => Promise<T.Group> = loadPropModel,
): Promise<SetPieceAssets> {
  const [ladder, pile, hazmat, hazmatCase] = await Promise.all([
    load(SETPIECE_MODEL_URLS.ladder),
    load(SETPIECE_MODEL_URLS.pile),
    load(SETPIECE_MODEL_URLS.hazmat),
    load(SETPIECE_MODEL_URLS.hazmatCase),
  ])
  return { ladder, pile, hazmat, hazmatCase }
}

/** Blend imported static set pieces into the low-lit halls without relying on chrome. */
function prepareStatic<O extends T.Object3D>(root: O, lift = 0.12): O {
  root.traverse(object => {
    if (!(object instanceof T.Mesh) || object instanceof T.SkinnedMesh) return
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of materials) {
      if (!(material instanceof T.MeshStandardMaterial)) continue
      applyRoomDarkness(material)
      material.metalness = Math.min(material.metalness, 0.2)
      if (material.map) {
        material.emissiveMap = material.map
        material.emissive.setRGB(1, 1, 1)
        material.emissiveIntensity = lift
        material.needsUpdate = true
      }
    }
  })
  return root
}

function buildFootprints() {
  const material = new T.MeshBasicMaterial({
    color: '#4a412b',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const parts: T.BufferGeometry[] = []
  // Twelve alternating prints curving from the south doorway toward the chair.
  for (let i = 0; i < 12; i++) {
    const t = i / 11
    const side = i % 2 === 0 ? -1 : 1
    const x = FOOTPRINT_START.x + Math.sin(t * 2.4) * 0.55 + side * 0.11
    const z = FOOTPRINT_START.z + t * 1.9
    const print = new T.CircleGeometry(0.085, 12)
    print.rotateX(-Math.PI / 2)
    print.scale(0.85, 1, 1.55)
    print.rotateY(side * 0.16 + Math.sin(t * 2.4) * 0.2)
    print.translate(x, 0.013, z)
    parts.push(print)
  }
  const merged = mergeGeometries(parts, false)
  parts.forEach(part => part.dispose())
  const mesh = new T.Mesh(merged ?? new T.BufferGeometry(), material)
  mesh.name = 'set-footprints'
  return mesh
}

/** Dark recessed tunnel inside the wall opening, facing the room. */
function buildTunnelInterior() {
  const t = ladderTunnel
  const x0 = t.x - t.width / 2
  const x1 = t.x + t.width / 2
  const y0 = t.bottom
  const y1 = t.bottom + t.height
  const mouthZ = t.faceZ - WALL
  const backZ = mouthZ - t.depth
  const midY = (y0 + y1) / 2
  const midZ = (mouthZ + backZ) / 2
  const parts: T.BufferGeometry[] = []
  const add = (geo: T.BufferGeometry, near: T.Color) => {
    const position = geo.getAttribute('position')
    const colors = new Float32Array(position.count * 3)
    const color = new T.Color()
    for (let i = 0; i < position.count; i++) {
      const raw = (position.getZ(i) - backZ) / Math.max(1e-5, mouthZ - backZ)
      const depth = Math.max(0, Math.min(1, raw))
      color.copy(TUNNEL_DEEP).lerp(near, depth * depth)
      colors[i * 3] = color.r
      colors[i * 3 + 1] = color.g
      colors[i * 3 + 2] = color.b
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(geo)
  }
  const side = new T.PlaneGeometry(t.depth, t.height)
  side.rotateY(Math.PI / 2)
  side.translate(x0, midY, midZ)
  add(side, TUNNEL_SIDE)
  const otherSide = new T.PlaneGeometry(t.depth, t.height)
  otherSide.rotateY(-Math.PI / 2)
  otherSide.translate(x1, midY, midZ)
  add(otherSide, TUNNEL_SIDE)
  const ceiling = new T.PlaneGeometry(t.width, t.depth)
  ceiling.rotateX(Math.PI / 2)
  ceiling.translate(t.x, y1, midZ)
  add(ceiling, TUNNEL_TOP)
  const floor = new T.PlaneGeometry(t.width, t.depth)
  floor.rotateX(-Math.PI / 2)
  floor.translate(t.x, y0, midZ)
  add(floor, TUNNEL_FLOOR)
  const back = new T.PlaneGeometry(t.width, t.height)
  back.translate(t.x, midY, backZ)
  add(back, TUNNEL_DEEP)
  const merged = mergeGeometries(parts, false) ?? new T.BufferGeometry()
  parts.forEach(part => part.dispose())
  const mesh = new T.Mesh(merged, new T.MeshBasicMaterial({ vertexColors: true }))
  mesh.name = 'set-tunnel-interior'
  return mesh
}

/** Outer shell, climbable shaft and stepped low duct share one vertex-coloured mesh. */
function buildTunnelShell(wallMat?: T.Material) {
  const t = ladderTunnel
  const pad = 0.03
  const padWidth = t.width + pad * 2
  const padHeight = t.height + pad * 2
  const midY = t.bottom + t.height / 2
  const wallZ = t.faceZ - WALL
  const backZ = wallZ - t.depth - pad
  const depth = wallZ - backZ
  const midZ = (wallZ + backZ) / 2
  const parts: T.BufferGeometry[] = []
  const shellColor = new T.Color('#6b6245')
  const duct = new T.Color('#807d65')
  const ductDark = new T.Color('#595747')
  const roof = new T.Color('#494637')
  const tread = new T.Color('#a29e80')
  const trim = new T.Color('#b39a4c')
  const push = (geo: T.BufferGeometry, color: T.Color) => {
    const position = geo.getAttribute('position')
    const colors = new Float32Array(position.count * 3)
    for (let i = 0; i < position.count; i++) {
      colors[i * 3] = color.r
      colors[i * 3 + 1] = color.g
      colors[i * 3 + 2] = color.b
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(geo)
  }
  const box = (
    w: number, h: number, d: number,
    x: number, y: number, z: number,
    color: T.Color,
  ) => {
    const geo = new T.BoxGeometry(w, h, d)
    geo.translate(x, y, z)
    push(geo, color)
  }

  const end = new T.PlaneGeometry(padWidth, padHeight)
  end.rotateY(Math.PI)
  end.translate(t.x, midY, backZ)
  push(end, shellColor)
  const west = new T.PlaneGeometry(depth, padHeight)
  west.rotateY(-Math.PI / 2)
  west.translate(t.x - t.width / 2 - pad, midY, midZ)
  push(west, shellColor)
  const east = new T.PlaneGeometry(depth, padHeight)
  east.rotateY(Math.PI / 2)
  east.translate(t.x + t.width / 2 + pad, midY, midZ)
  push(east, shellColor)
  const top = new T.PlaneGeometry(padWidth, depth)
  top.rotateX(-Math.PI / 2)
  top.translate(t.x, t.bottom + t.height + pad, midZ)
  push(top, shellColor)
  const bottom = new T.PlaneGeometry(padWidth, depth)
  bottom.rotateX(Math.PI / 2)
  bottom.translate(t.x, t.bottom - pad, midZ)
  push(bottom, shellColor)

  // --- Ventilation shaft in (4,2): raised landing, five steps down, low roof.
  const s = VENT_SHAFT
  const width = s.x1 - s.x0
  const cx = (s.x0 + s.x1) / 2
  const landingDepth = s.landingZ - s.z0
  const landingZ = s.z0 + landingDepth / 2
  const wallW = s.wall
  box(width, s.topY, landingDepth, cx, s.topY / 2, landingZ, duct)
  const landingRoofBottom = s.topY + s.crawl
  box(width + wallW * 2, s.roofThickness, landingDepth, cx,
    landingRoofBottom + s.roofThickness / 2, landingZ, roof)
  box(wallW, s.topY, landingDepth, s.x1 + wallW / 2, s.topY / 2, landingZ, ductDark)
  for (let i = 0; i < s.steps; i++) {
    const top = s.topY - (i + 1) * s.rise
    const z = s.landingZ + s.stepRun * (i + 0.5)
    box(width, top, s.stepRun, cx, top / 2, z, duct)
    box(width - 0.08, 0.025, 0.06, cx, top + 0.013, z + s.stepRun / 2 - 0.05, tread)
    const roofBottom = top + s.crawl
    box(width + wallW * 2, s.roofThickness, s.stepRun, cx,
      roofBottom + s.roofThickness / 2, z, roof)
  }
  const landingTop = landingRoofBottom + s.roofThickness
  const mouthDepth = VENT_ROOF_END_Z - VENT_MOUTH_Z
  box(width + wallW * 2, s.roofThickness, mouthDepth, cx,
    s.crawl + s.roofThickness / 2, VENT_MOUTH_Z + mouthDepth / 2, roof)
  box(width + wallW * 2, 0.045, 0.045, cx,
    s.crawl + s.roofThickness - 0.022, VENT_ROOF_END_Z, trim)
  // A short ladder rail strip hides the seam where the ladder meets the landing.
  box(0.07, 0.08, s.ladderWidth, s.x1 + wallW + 0.02, s.topY - 0.04, s.ladderZ, trim)

  const merged = mergeGeometries(parts, false) ?? new T.BufferGeometry()
  parts.forEach(part => part.dispose())
  const material = applyRoomDarkness(new T.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    emissive: '#3a3729',
    emissiveIntensity: 0.55,
    roughness: 0.94,
    metalness: 0.04,
    dithering: true,
  }))

  // Wallpaper the outer faces so the shaft reads as part of the room wall,
  // while the low tunnel mouth, stairs and interior stay dark metal.
  const outerParts: T.BufferGeometry[] = []
  const outerBox = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const geo = new T.BoxGeometry(w, h, d)
    geo.translate(x, y, z)
    projectWallpaperUv(geo)
    const position = geo.getAttribute('position')
    const colors = new Float32Array(position.count * 3).fill(1)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    outerParts.push(geo)
  }
  const outerTop = landingTop
  const cladding = 0.02
  const outerWidth = width + wallW * 2 + cladding * 2
  const outerDepth = VENT_ROOF_END_Z - s.z0
  const outerCx = cx
  const outerCz = s.z0 + outerDepth / 2
  // West face runs the whole depth; east face stops above the ladder landing.
  outerBox(cladding, outerTop, outerDepth, s.x0 - wallW - cladding / 2, outerTop / 2, outerCz)
  outerBox(cladding, outerTop, VENT_ROOF_END_Z - s.landingZ, s.x1 + wallW + cladding / 2, outerTop / 2, (s.landingZ + VENT_ROOF_END_Z) / 2)
  // Front return above the low mouth.
  outerBox(outerWidth, outerTop - s.crawl, cladding, outerCx, (outerTop + s.crawl) / 2, VENT_ROOF_END_Z + cladding / 2)
  // Top cap closes the gap to the ceiling.
  outerBox(outerWidth, cladding, outerDepth, outerCx, outerTop + cladding / 2, outerCz)
  const outerGeo = mergeGeometries(outerParts, false) ?? new T.BufferGeometry()
  outerParts.forEach(part => part.dispose())
  const outerMat = wallMat ?? material
  const combined = mergeGeometries([merged, outerGeo], true) ?? merged
  merged.dispose()
  outerGeo.dispose()
  const mesh = new T.Mesh(combined, [material, outerMat])
  mesh.name = 'set-tunnel-shell'
  mesh.receiveShadow = true
  mesh.castShadow = true
  return mesh
}

type BoneRig = {
  bone: T.Bone
  rest: T.Quaternion
  axisX: T.Vector3
  axisZ: T.Vector3
}

type HazmatFigure = {
  root: T.Group
  model: T.Group
  strideOffset: number
  carrying: boolean
  flightCase?: T.Group
  bones: {
    upperArmL: BoneRig
    lowerArmL: BoneRig
    upperArmR: BoneRig
    lowerArmR: BoneRig
    thighL: BoneRig
    calfL: BoneRig
    thighR: BoneRig
    calfR: BoneRig
    handR: T.Bone
  }
}

const POSE_QUAT = new T.Quaternion()
const HAND_POSITION = new T.Vector3()
/** The flight case hangs just below the carrying walker's right palm. */
const CASE_HAND_OFFSET = { x: -0.13, y: -0.16, z: -0.03 } as const

function rigBone(bone: T.Bone): BoneRig {
  const world = bone.getWorldQuaternion(new T.Quaternion()).invert()
  return {
    bone,
    rest: bone.quaternion.clone(),
    axisX: new T.Vector3(1, 0, 0).applyQuaternion(world).normalize(),
    axisZ: new T.Vector3(0, 0, 1).applyQuaternion(world).normalize(),
  }
}

function rotateBone(rig: BoneRig, angleX = 0, angleZ = 0) {
  rig.bone.quaternion.copy(rig.rest)
  if (angleZ) rig.bone.quaternion.multiply(POSE_QUAT.setFromAxisAngle(rig.axisZ, angleZ))
  if (angleX) rig.bone.quaternion.multiply(POSE_QUAT.setFromAxisAngle(rig.axisX, angleX))
}

function createHazmatFigure(
  template: T.Group,
  carrying: boolean,
  strideOffset: number,
  caseTemplate: T.Group,
): HazmatFigure {
  const root = new T.Group()
  const model = cloneSkeleton(template) as T.Group
  prepareStatic(model, 0.2)
  model.position.set(0, HAZMAT_MODEL_BASE_Y, 0)
  root.add(model)
  root.updateMatrixWorld(true)

  const find = (pattern: RegExp) => {
    let match: T.Bone | undefined
    model.traverse(part => {
      if (!match && part instanceof T.Bone && pattern.test(part.name)) match = part
    })
    if (!match) throw new Error(`Hazmat bone missing: ${pattern}`)
    return match
  }
  const handR = find(/^hand_r_/)
  const bones = {
    upperArmL: rigBone(find(/^upperarm_l_/)),
    lowerArmL: rigBone(find(/^lowerarm_l_/)),
    upperArmR: rigBone(find(/^upperarm_r_/)),
    lowerArmR: rigBone(find(/^lowerarm_r_/)),
    thighL: rigBone(find(/^thigh_l_/)),
    calfL: rigBone(find(/^calf_l_/)),
    thighR: rigBone(find(/^thigh_r_/)),
    calfR: rigBone(find(/^calf_r_/)),
    handR,
  }

  let flightCase: T.Group | undefined
  if (carrying) {
    const prepared = prepareStatic(caseTemplate.clone(true) as T.Group, 0.16)
    prepared.name = 'set-hazmat-case'
    prepared.scale.setScalar(HAZMAT_SCALE)
    root.add(prepared)
    flightCase = prepared
  }
  return { root, model, strideOffset, carrying, flightCase, bones }
}

function poseHazmat(figure: HazmatFigure, time: number, walking: number, alert: number) {
  const stride = Math.sin(time * 6.4 + figure.strideOffset) * 0.36 * walking * (1 - alert)
  const swing = stride * 1.2
  const { bones } = figure
  rotateBone(bones.thighL, -swing)
  rotateBone(bones.thighR, swing)
  rotateBone(bones.calfL, 0.06 + Math.max(0, -stride) * 0.9)
  rotateBone(bones.calfR, 0.06 + Math.max(0, stride) * 0.9)
  if (figure.carrying) {
    // Right arm steadies the flight case, left arm swings gently.
    rotateBone(bones.upperArmR, -0.06 - 0.06 * alert, 0.54 + 0.04 * alert)
    rotateBone(bones.lowerArmR, -0.18, 0)
    rotateBone(bones.upperArmL, stride * 0.9, -0.58)
    rotateBone(bones.lowerArmL, -0.12, 0)
    figure.root.updateMatrixWorld(true)
    bones.handR.getWorldPosition(HAND_POSITION)
    const hand = figure.root.worldToLocal(HAND_POSITION)
    figure.flightCase?.position.set(
      hand.x + CASE_HAND_OFFSET.x,
      hand.y + CASE_HAND_OFFSET.y,
      hand.z + CASE_HAND_OFFSET.z,
    )
  } else {
    // The unburdened walker raises a hand to halt when the player approaches.
    rotateBone(bones.upperArmL, stride * 1.2, -0.58)
    rotateBone(bones.upperArmR, -stride * 1.2 - 1.05 * alert, 0.58 - 0.28 * alert)
    rotateBone(bones.lowerArmL, -0.14, 0)
    rotateBone(bones.lowerArmR, -0.14 - 0.35 * alert, 0)
  }
}

type RoutePoint = { x: number; z: number; d: number }

export function buildLevel0SetPieces(
  scene: T.Scene,
  navigation: Level0Nav,
  assets?: SetPieceAssets,
  wallMat?: T.Material,
): Level0SetPieces {
  const footprints = buildFootprints()
  scene.add(footprints)

  let alert = 0
  let alerted = false
  let yawLeader = 0
  let yawFollower = 0
  let leader: HazmatFigure | undefined
  let follower: HazmatFigure | undefined
  let tvScreen: T.MeshStandardMaterial | undefined
  let attached = false

  const ladderTunnelGroup = new T.Group()
  ladderTunnelGroup.name = 'set-ladder-tunnel'
  const ladderMount = new T.Group()
  ladderMount.name = 'set-ladder-mount'
  ladderMount.position.set(VENT_SHAFT.x1 + VENT_SHAFT.wall, 0, VENT_SHAFT.ladderZ)
  ladderMount.rotation.y = Math.PI / 2
  ladderTunnelGroup.add(buildTunnelInterior(), buildTunnelShell(wallMat), ladderMount)
  scene.add(ladderTunnelGroup)

  // Shared polyline: the leader walks at leaderDistance, the follower trails
  // HAZMAT_GAP metres behind along the same route, so they never merge.
  let route: RoutePoint[] = []
  let leaderDistance = 0
  let followerDistance = 0
  let routeBlockedUntil = 0
  let gait = 0
  let rngState = 0x51f15e

  function random() {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0
    return rngState / 4294967296
  }

  function routePointAt(distance: number): { x: number; z: number; yaw: number } {
    if (!route.length) return { x: 0, z: 0, yaw: 0 }
    if (route.length === 1) return { x: route[0].x, z: route[0].z, yaw: 0 }
    let index = 1
    while (index < route.length - 1 && route[index].d < distance) index++
    const a = route[index - 1]
    const b = route[index]
    const span = Math.max(1e-5, b.d - a.d)
    const t = Math.max(0, Math.min(1, (distance - a.d) / span))
    return {
      x: a.x + (b.x - a.x) * t,
      z: a.z + (b.z - a.z) * t,
      yaw: Math.atan2(b.x - a.x, b.z - a.z),
    }
  }

  function chooseRoute(from: NavPoint): NavPoint[] | null {
    const [cx, cz] = navigation.cellAt(from.x, from.z)
    for (let attempt = 0; attempt < 32; attempt++) {
      const ox = Math.floor(random() * 5) - 2
      const oz = Math.floor(random() * 5) - 2
      const manhattan = Math.abs(ox) + Math.abs(oz)
      if (manhattan === 0 || manhattan > 3) continue
      const cell: NavCell = [cx + ox, cz + oz]
      if (!navigation.findPath([cx, cz], cell, false, true)) continue
      const center = navigation.depenetrate({ x: cell[0] * CELL, z: cell[1] * CELL }, false)
      if (!navigation.pointFree(center.x, center.z, false)) continue
      if (Math.hypot(center.x - from.x, center.z - from.z) < 2) continue
      const path = navigation.waypoints(from, center, false)
      if (path && path.length) return path
    }
    return null
  }

  function appendRoute(from: RoutePoint, path: NavPoint[]) {
    for (const point of path) {
      const last = route[route.length - 1]
      const segment = Math.hypot(point.x - last.x, point.z - last.z)
      if (segment < 0.01) continue
      route.push({ x: point.x, z: point.z, d: last.d + segment })
    }
  }

  function extendRoute() {
    const end = route[route.length - 1]
    if (!end) return false
    const path = chooseRoute({ x: end.x, z: end.z })
    if (!path) return false
    appendRoute(end, path)
    return route[route.length - 1].d > end.d + 0.1
  }

  function startRoaming() {
    const hub = navigation.depenetrate({
      x: (HAZMAT_A.x + HAZMAT_B.x) / 2,
      z: (HAZMAT_A.z + HAZMAT_B.z) / 2,
    }, false)
    let path = chooseRoute(hub)
    if (!path) {
      // Deterministic short fallback inside the open hub room.
      path = [{ x: hub.x, z: hub.z + 2.6 }, { x: hub.x + 1.6, z: hub.z + 2.6 }]
    }
    const first = path.find(point => Math.hypot(point.x - hub.x, point.z - hub.z) > 0.01) ?? path[0]
    const dx = first.x - hub.x
    const dz = first.z - hub.z
    const length = Math.max(1e-5, Math.hypot(dx, dz))
    const back = {
      x: hub.x - (dx / length) * HAZMAT_GAP,
      z: hub.z - (dz / length) * HAZMAT_GAP,
    }
    route = [
      { x: back.x, z: back.z, d: 0 },
      { x: hub.x, z: hub.z, d: HAZMAT_GAP },
    ]
    appendRoute(route[1], path)
    leaderDistance = HAZMAT_GAP
    followerDistance = 0
    const startHeading = routePointAt(leaderDistance).yaw
    yawLeader = startHeading
    yawFollower = startHeading
  }

  function place(
    figure: HazmatFigure,
    position: { x: number; z: number },
    yaw: number,
    time: number,
    walking: number,
  ) {
    figure.root.position.set(position.x, 0, position.z)
    const bob = Math.abs(Math.sin(time * 6.4 + figure.strideOffset)) * 0.018 * walking
    figure.model.position.y = HAZMAT_MODEL_BASE_Y + bob
    figure.model.rotation.z =
      Math.sin(time * 3.2) * 0.022 * walking +
      Math.sin(time * 8.5 + figure.strideOffset) * 0.008 * alert
    figure.root.rotation.y = yaw
    poseHazmat(figure, time, walking, alert)
  }

  function turn(current: number, target: number, rate: number, dt: number) {
    let diff = target - current
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    return current + diff * (1 - Math.exp(-rate * dt))
  }

  function mixYaw(from: number, to: number, amount: number) {
    let diff = to - from
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    return from + diff * amount
  }

  function attach(next: SetPieceAssets) {
    if (attached) return
    attached = true
    assets = next

    const ladder = prepareStatic(assets.ladder.clone(true), 0.16)
    ladder.rotation.x = -LADDER_LEAN
    ladder.scale.setScalar(LADDER_SCALE)
    // Center the ladder rails on local X and rest the foot on the floor.
    ladder.position.set(-0.03 * LADDER_SCALE, 0.02, LADDER_BOTTOM_Z)
    ladderMount.add(ladder)

    const pileGroup = new T.Group()
    pileGroup.name = 'set-furniture-pile'
    pileGroup.position.set(PILE_X, 0, PILE_Z)
    pileGroup.rotation.y = PILE_YAW
    pileGroup.scale.setScalar(PILE_SCALE)
    const pile = prepareStatic(assets.pile.clone(true), 0.11)
    pileGroup.add(pile)

    tvScreen = new T.MeshStandardMaterial({
      color: '#12120f',
      emissive: '#73877a',
      emissiveIntensity: 0.42,
      roughness: 0.32,
      metalness: 0.1,
      dithering: true,
    })
    applyRoomDarkness(tvScreen)
    const screen = new T.Mesh(new T.PlaneGeometry(TV_SCREEN.width, TV_SCREEN.height), tvScreen)
    screen.position
      .set(TV_SCREEN.x, TV_SCREEN.y, TV_SCREEN.z)
      .addScaledVector(TV_FRONT, 0.008)
    screen.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(TV_RIGHT, TV_UP, TV_FRONT))
    screen.name = 'set-pile-tv-screen'
    pileGroup.add(screen)
    scene.add(pileGroup)

    const hazmatGroup = new T.Group()
    hazmatGroup.name = 'set-hazmat-pair'
    leader = createHazmatFigure(assets.hazmat, true, 0, assets.hazmatCase)
    follower = createHazmatFigure(assets.hazmat, false, 0.42, assets.hazmatCase)
    hazmatGroup.add(leader.root, follower.root)
    scene.add(hazmatGroup)
    place(leader, routePointAt(leaderDistance), yawLeader, 0, 0)
    place(follower, routePointAt(followerDistance), yawFollower, 0, 0)
  }

  let lastTime = 0
  function update(time: number, soften = false, viewer?: SetPieceViewer) {
    const dt = Math.min(0.5, Math.max(0, time - lastTime))
    lastTime = time
    if (leader && follower) {
      if (viewer) {
        const nearest = Math.min(
          Math.hypot(viewer.x - leader.root.position.x, viewer.z - leader.root.position.z),
          Math.hypot(viewer.x - follower.root.position.x, viewer.z - follower.root.position.z),
        )
        if (nearest < HAZMAT_REACT_NEAR) alerted = true
        else if (nearest > HAZMAT_REACT_FAR) alerted = false
      } else {
        alerted = false
      }
      const targetAlert = alerted ? 1 : 0
      alert += (targetAlert - alert) * (1 - Math.exp(-HAZMAT_ALERT_RATE * dt))
      if (Math.abs(targetAlert - alert) < 0.002) alert = targetAlert

      while (route.length && route[route.length - 1].d - leaderDistance < HAZMAT_ROUTE_BUFFER) {
        if (time < routeBlockedUntil) break
        if (!extendRoute()) {
          routeBlockedUntil = time + 0.4
          break
        }
      }
      const nextEnd = route.length ? route[route.length - 1].d : 0
      let walking = 0
      if (route.length && leaderDistance < nextEnd - 0.001) {
        const step = dt * HAZMAT_SPEED * (1 - alert)
        leaderDistance = Math.min(nextEnd, leaderDistance + step)
        walking = (1 - alert) * Math.min(1, step / Math.max(dt * HAZMAT_SPEED, 1e-5))
      }
      gait += (walking - gait) * (1 - Math.exp(-12 * dt))
      if (Math.abs(walking - gait) < 0.002) gait = walking
      followerDistance = Math.max(0, leaderDistance - HAZMAT_GAP)
      while (route.length > 2 && route[1].d <= followerDistance + 0.01) route.shift()

      const leaderPos = routePointAt(leaderDistance)
      const followerPos = routePointAt(followerDistance)
      let targetLeader = leaderPos.yaw
      let targetFollower = followerPos.yaw
      if (viewer && alert > 0.01) {
        const toViewer = (position: { x: number; z: number }) =>
          Math.atan2(viewer.x - position.x, viewer.z - position.z)
        targetLeader = mixYaw(targetLeader, toViewer(leaderPos), alert)
        targetFollower = mixYaw(targetFollower, toViewer(followerPos), alert)
      }
      const turnRate = 2.1 + alert * 5
      yawLeader = turn(yawLeader, targetLeader, turnRate, dt)
      yawFollower = turn(yawFollower, targetFollower, turnRate, dt)
      place(leader, leaderPos, yawLeader, time, gait)
      place(follower, followerPos, yawFollower, time, gait)
    }
    if (tvScreen) {
      const flicker = soften ? 1 : 0.86 + Math.sin(time * 7.3) * 0.12 + Math.sin(time * 19.1) * 0.07
      tvScreen.emissiveIntensity = 0.42 * flicker
    }
  }

  startRoaming()
  if (assets) attach(assets)
  update(0)
  return { update, attach }
}
