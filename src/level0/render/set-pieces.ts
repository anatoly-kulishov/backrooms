import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import type { Level0Nav, NavCell, NavPoint } from '../game/nav'
import { loadPropModel } from './prop-models'
import { applyRoomDarkness } from './room-dark'
import { CELL, CEILING } from '../world/plan'
import { activeWorld } from '../world/world'
import { createLocationPlan, type LocationPlan } from '../world/locations'
import {
  level0SetPieceSolids,
  LEVEL0_VENT_LADDER,
  PILE_SCALE,
  PILE_X,
  PILE_Z,
  ventExitLadderX,
  ventExitWallZ,
  ventLandingStartZ,
  ventRoofEndZ,
  ventShellStartZ,
  ventShaftForCell,
  type VentShaft,
} from './set-piece-solids'

const PILE_YAW = 0
/** Two hazmat walkers crossing the hub cell on parallel lanes, relative to its center. */
const HAZMAT_A_LOCAL = { x: -1.05, z: -1.05 } as const
const HAZMAT_B_LOCAL = { x: 1.05, z: 1.05 } as const
const HAZMAT_SPEED = 0.95
const HAZMAT_GAP = 1.35
const HAZMAT_STEP_DISTANCE = 0.47
const HAZMAT_ROUTE_BUFFER = 1.5
const HAZMAT_REACT_NEAR = 4.0
const HAZMAT_REACT_FAR = 5.4
const HAZMAT_ALERT_RATE = 6.0
/** Footprints in the armchair room, relative to its center. */
const FOOTPRINT_LOCAL = { x: 0.42, z: -2.1 } as const

/** Ladder leans from the room floor up to the bottom lip of the wall tunnel. */
const LADDER_LEAN = 0.175
const LADDER_SCALE = 0.73
const LADDER_WIDTH_SCALE = 0.945
const LADDER_BOTTOM_Z = 0.42
/** CRT screen overlay, measured from the pile's television_02 front face. */
const TV_SCREEN = {
  x: 0.0699,
  y: 1.7073,
  z: -0.5093,
  width: 0.332,
  height: 0.241,
}
const TV_RIGHT = new T.Vector3(-0.9926, 0.1197, 0.0199).normalize()
const TV_UP = new T.Vector3(0.1188, 0.992, -0.0424).normalize()
const TV_FRONT = new T.Vector3(-0.0248, -0.0397, -0.9989).normalize()
const HAZMAT_SCALE = 0.55
const HAZMAT_MODEL_BASE_Y = 0.003

const WALL_TILE = { u: 0.82, v: 1.15 } as const
const FLOOR_TILE = { u: 0.62, v: 0.62 } as const
const CEIL_TILE = { u: 0.61, v: 0.61 } as const

/** Match the authored room surface projection on the shaft cladding. */
function projectSurfaceUv(geo: T.BufferGeometry, tileU: number, tileV: number) {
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
    if (ny >= nx && ny >= nz) uv.setXY(i, x / tileU, z / tileV)
    else if (nx >= nz) uv.setXY(i, z / tileU, y / tileV)
    else uv.setXY(i, x / tileU, y / tileV)
  }
  uv.needsUpdate = true
}

function tunnelSurface(source: T.MeshStandardMaterial | undefined, fallback: string) {
  // Keep the same wallpaper, carpet and ceiling tiles as the generated low
  // corridor, slightly shaded so the hatch still reads as a recess in the wall.
  return applyRoomDarkness(new T.MeshStandardMaterial({
    map: source?.map ?? null,
    normalMap: source?.normalMap ?? null,
    normalScale: source?.normalScale ? source.normalScale.clone() : new T.Vector2(0.85, 0.85),
    roughnessMap: source?.roughnessMap ?? null,
    color: (source ? source.color.clone() : new T.Color(fallback)).multiplyScalar(0.72),
    roughness: source?.roughness ?? 0.95,
    metalness: source?.metalness ?? 0,
    dithering: true,
  }))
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

export function setPieceSpotsFor(plan: LocationPlan) {
  const vent = plan.site('vent')
  const shaft = ventShaftForCell(vent.cell[0], vent.cell[1])
  const hub = plan.site('hub')
  return {
    ventShaft: { x: (shaft.x0 + shaft.x1) / 2, z: (shaft.z0 + ventRoofEndZ(shaft)) / 2 },
    furniturePile: { x: PILE_X, z: PILE_Z },
    hazmat: {
      a: { x: hub.x + HAZMAT_A_LOCAL.x, z: hub.z + HAZMAT_A_LOCAL.z },
      b: { x: hub.x + HAZMAT_B_LOCAL.x, z: hub.z + HAZMAT_B_LOCAL.z },
    },
  }
}

export function currentSetPieceSpots() {
  return setPieceSpotsFor(activeWorld().locations)
}

export const setPieceSpots = setPieceSpotsFor(createLocationPlan(42))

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

function buildFootprints(start: { x: number; z: number }) {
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
    const x = start.x + Math.sin(t * 2.4) * 0.55 + side * 0.11
    const z = start.z + t * 1.9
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

/** Shared materials for the wallpapered raised tunnel, also reused by generated shafts. */
export type VentTunnelMaterials = {
  shell: T.MeshStandardMaterial
  walls: T.MeshStandardMaterial
  floor: T.MeshStandardMaterial
  ceiling: T.MeshStandardMaterial
}

export function createVentTunnelMaterials(
  wallMat?: T.MeshStandardMaterial,
  floorMat?: T.MeshStandardMaterial,
  ceilMat?: T.MeshStandardMaterial,
): VentTunnelMaterials {
  const shell = applyRoomDarkness(new T.MeshStandardMaterial({
    map: wallMat?.map ?? null,
    normalMap: wallMat?.normalMap ?? null,
    normalScale: wallMat?.normalScale ? wallMat.normalScale.clone() : new T.Vector2(0.85, 0.85),
    roughnessMap: wallMat?.roughnessMap ?? null,
    color: wallMat ? '#ffffff' : '#cdbb86',
    roughness: wallMat?.roughness ?? 0.95,
    metalness: wallMat?.metalness ?? 0,
    vertexColors: true,
    dithering: true,
  }))
  return {
    shell,
    walls: tunnelSurface(wallMat, '#cdbb86'),
    floor: tunnelSurface(floorMat, '#e8d9a8'),
    ceiling: tunnelSurface(ceilMat, '#fff0cc'),
  }
}

export type VentShellGeometry = {
  shell: T.BufferGeometry
  walls: T.BufferGeometry
  floor: T.BufferGeometry
  ceiling: T.BufferGeometry
}

/** Geometry for one raised wallpapered shaft: outer shell plus three interior surfaces. */
export function buildVentShellGeometry(s: VentShaft): VentShellGeometry {
  const roofEndZ = ventRoofEndZ(s)
  const startZ = ventShellStartZ(s)
  const depth = roofEndZ - startZ
  const centerZ = (startZ + roofEndZ) / 2
  const width = s.x1 - s.x0
  const cx = (s.x0 + s.x1) / 2
  const landingStartZ = ventLandingStartZ(s)
  const closedDepth = landingStartZ - startZ
  const wallW = s.wall
  const outerX0 = s.x0 - wallW
  const outerX1 = s.x1 + wallW
  const outerZ1 = roofEndZ + wallW
  const outerWidth = outerX1 - outerX0
  const outerDepth = outerZ1 - startZ
  const outerCz = (startZ + outerZ1) / 2
  const outerTop = CEILING
  const roofBottom = s.topY + s.crawl

  const parts: T.BufferGeometry[] = []
  const voidWalls: T.BufferGeometry[] = []
  const voidFloor: T.BufferGeometry[] = []
  const voidCeiling: T.BufferGeometry[] = []
  const shadeOuter = new T.Color('#ffffff')
  const box = (
    w: number, h: number, d: number,
    x: number, y: number, z: number,
    shade: T.Color,
    into: T.BufferGeometry[] = parts,
    tile: { u: number; v: number } = WALL_TILE,
  ) => {
    const geo = new T.BoxGeometry(w, h, d)
    geo.translate(x, y, z)
    projectSurfaceUv(geo, tile.u, tile.v)
    const position = geo.getAttribute('position')
    const colors = new Float32Array(position.count * 3)
    for (let i = 0; i < position.count; i++) {
      colors[i * 3] = shade.r
      colors[i * 3 + 1] = shade.g
      colors[i * 3 + 2] = shade.b
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    into.push(geo)
  }

  // Exterior shell meets the ceiling so no dark gap shows above the shaft.
  box(wallW, outerTop, outerDepth, s.x0 - wallW / 2, outerTop / 2, outerCz, shadeOuter)
  box(wallW, outerTop, closedDepth, s.x1 + wallW / 2, outerTop / 2,
    startZ + closedDepth / 2, shadeOuter)
  // East face below the low passage and above it; the south landing is the only opening.
  box(wallW, s.topY, s.landingDepth, s.x1 + wallW / 2, s.topY / 2, s.landingZ, shadeOuter)
  box(wallW, outerTop - roofBottom, s.landingDepth, s.x1 + wallW / 2,
    (outerTop + roofBottom) / 2, s.landingZ, shadeOuter)
  // Front fascia closes the raised tunnel up to the ceiling.
  box(outerWidth, outerTop, wallW, cx, outerTop / 2, roofEndZ + wallW / 2, shadeOuter)

  // Wallpapered wall below the exit hatch in the north room, flush with the shared wall.
  box(outerWidth, s.topY, 0.012, cx, s.topY / 2, startZ - 0.006, shadeOuter)
  // Interior repeats the same wallpapered low passage as the generated crawl corridors:
  // wallpaper walls, carpet floor and acoustic ceiling, each on its own tile grid.
  const innerY = (s.topY + roofBottom) / 2
  box(width, s.topY, depth, cx, s.topY / 2, centerZ, shadeOuter, voidFloor, FLOOR_TILE)
  box(width, s.roofThickness, depth, cx, roofBottom + s.roofThickness / 2, centerZ, shadeOuter, voidCeiling, CEIL_TILE)
  box(0.012, s.crawl, depth, s.x0 + 0.006, innerY, centerZ, shadeOuter, voidWalls)
  box(0.012, s.crawl, closedDepth, s.x1 - 0.006, innerY, startZ + closedDepth / 2, shadeOuter, voidWalls)
  box(width, s.crawl, 0.012, cx, innerY, roofEndZ - 0.006, shadeOuter, voidWalls)

  const merge = (list: T.BufferGeometry[]) => {
    const merged = mergeGeometries(list, false) ?? new T.BufferGeometry()
    list.forEach(part => part.dispose())
    return merged
  }
  return {
    shell: merge(parts),
    walls: merge(voidWalls),
    floor: merge(voidFloor),
    ceiling: merge(voidCeiling),
  }
}

/** Wallpapered ventilation shaft: a raised low passage high on the wall with a ladder landing. */
function buildTunnelShell(
  wallMat: T.MeshStandardMaterial | undefined,
  floorMat: T.MeshStandardMaterial | undefined,
  ceilMat: T.MeshStandardMaterial | undefined,
  s: VentShaft,
) {
  const geometry = buildVentShellGeometry(s)
  const materials = createVentTunnelMaterials(wallMat, floorMat, ceilMat)
  const mesh = new T.Mesh(geometry.shell, materials.shell)
  mesh.name = 'set-tunnel-shell'
  mesh.receiveShadow = true
  mesh.castShadow = true
  const voidGroup = new T.Group()
  voidGroup.name = 'set-tunnel-void'
  const addVoid = (
    name: string,
    geo: T.BufferGeometry,
    material: T.MeshStandardMaterial,
  ) => {
    const part = new T.Mesh(geo, material)
    part.name = name
    part.receiveShadow = true
    part.castShadow = true
    voidGroup.add(part)
  }
  addVoid('set-tunnel-void-walls', geometry.walls, materials.walls)
  addVoid('set-tunnel-void-floor', geometry.floor, materials.floor)
  addVoid('set-tunnel-void-ceiling', geometry.ceiling, materials.ceiling)
  mesh.add(voidGroup)
  return mesh
}


/** Prepared ladder model template matching the authored vertical ladders. */
export function prepareVentLadderTemplate(source: T.Group): T.Group {
  const template = prepareStatic(source.clone(true), 0.16)
  template.rotation.x = -LADDER_LEAN
  template.scale.set(LADDER_SCALE * LADDER_WIDTH_SCALE, LADDER_SCALE, LADDER_SCALE)
  template.position.set(-0.03 * LADDER_SCALE * LADDER_WIDTH_SCALE, 0.02, LADDER_BOTTOM_Z)
  template.updateMatrixWorld(true)
  return template
}

/** One instanced draw per ladder mesh part for a list of wall mounts. */
export function buildVentLadderInstances(
  template: T.Group,
  mounts: ReadonlyArray<{ x: number; z: number; yaw: number }>,
  parent: T.Object3D,
) {
  if (!mounts.length) return
  const mountMatrices = mounts.map(mount => new T.Matrix4().compose(
    new T.Vector3(mount.x, 0, mount.z),
    new T.Quaternion().setFromEuler(new T.Euler(0, mount.yaw, 0)),
    new T.Vector3(1, 1, 1),
  ))
  const instanceMatrix = new T.Matrix4()
  template.traverse(part => {
    if (!(part instanceof T.Mesh)) return
    const material = Array.isArray(part.material) ? part.material[0] : part.material
    const mesh = new T.InstancedMesh(part.geometry, material, mountMatrices.length)
    mesh.name = 'set-ladder-mesh'
    for (let i = 0; i < mountMatrices.length; i++) {
      instanceMatrix.multiplyMatrices(mountMatrices[i], part.matrixWorld)
      mesh.setMatrixAt(i, instanceMatrix)
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.userData.sharedGeometry = true
    parent.add(mesh)
  })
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
    footR: BoneRig
    footL: BoneRig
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
    footR: rigBone(find(/^foot_r_/)),
    footL: rigBone(find(/^foot_l_/)),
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

/** Static standing pose for cloned hazmat presences: arms hang, knees relaxed. */
export function poseHazmatStanding(root: T.Object3D) {
  root.updateMatrixWorld(true)
  const find = (pattern: RegExp) => {
    let match: T.Bone | undefined
    root.traverse(part => {
      if (!match && part instanceof T.Bone && pattern.test(part.name)) match = part
    })
    if (!match) throw new Error(`Hazmat bone missing: ${pattern}`)
    return match
  }
  rotateBone(rigBone(find(/^upperarm_l_/)), 0, -0.58)
  rotateBone(rigBone(find(/^lowerarm_l_/)), -0.14, 0)
  rotateBone(rigBone(find(/^upperarm_r_/)), 0, 0.58)
  rotateBone(rigBone(find(/^lowerarm_r_/)), -0.14, 0)
  rotateBone(rigBone(find(/^calf_l_/)), 0.06, 0)
  rotateBone(rigBone(find(/^calf_r_/)), 0.06, 0)
  root.updateMatrixWorld(true)
}

function poseHazmat(figure: HazmatFigure, phase: number, walking: number, alert: number) {
  const cycle = phase + figure.strideOffset
  const stride = Math.sin(cycle) * 0.36 * walking * (1 - alert)
  const swing = stride * 1.2
  const kneeL = 0.06 + Math.max(0, -stride) * 0.95
  const kneeR = 0.06 + Math.max(0, stride) * 0.95
  const { bones } = figure
  rotateBone(bones.thighL, -swing)
  rotateBone(bones.thighR, swing)
  rotateBone(bones.calfL, kneeL)
  rotateBone(bones.calfR, kneeR)
  // Counter-rotate the ankles so the toe lifts on the swing leg instead of digging in.
  rotateBone(bones.footL, (swing - (kneeL - 0.06)) * 0.6)
  rotateBone(bones.footR, (-swing - (kneeR - 0.06)) * 0.6)
  if (figure.carrying) {
    // Right arm steadies the flight case, left arm swings gently.
    rotateBone(bones.upperArmR, -0.06 - 0.06 * alert, 0.54 + 0.04 * alert)
    rotateBone(bones.lowerArmR, -0.18, 0)
    rotateBone(bones.upperArmL, stride * 1.05, -0.58)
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
  wallMat?: T.MeshStandardMaterial,
  floorMat?: T.MeshStandardMaterial,
  ceilMat?: T.MeshStandardMaterial,
): Level0SetPieces {
  const plan = activeWorld().locations
  const armchair = plan.site('armchair')
  const hub = plan.site('hub')
  const hazmatA = { x: hub.x + HAZMAT_A_LOCAL.x, z: hub.z + HAZMAT_A_LOCAL.z }
  const hazmatB = { x: hub.x + HAZMAT_B_LOCAL.x, z: hub.z + HAZMAT_B_LOCAL.z }
  const footprints = buildFootprints({
    x: armchair.x + FOOTPRINT_LOCAL.x,
    z: armchair.z + FOOTPRINT_LOCAL.z,
  })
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
  const vent = plan.site('vent')
  const shaft = ventShaftForCell(vent.cell[0], vent.cell[1])
  const ladderGroup = new T.Group()
  ladderGroup.name = 'set-ladders'
  const ladderMount = new T.Group()
  ladderMount.name = 'set-ladder-mount'
  ladderMount.position.set(shaft.x1 + shaft.wall, 0, shaft.ladderZ)
  ladderMount.rotation.y = Math.PI / 2
  const exitLadderMount = new T.Group()
  exitLadderMount.name = 'set-ladder-mount-exit'
  exitLadderMount.position.set(ventExitLadderX(shaft), 0, ventExitWallZ(shaft))
  exitLadderMount.rotation.y = Math.PI
  ladderTunnelGroup.add(buildTunnelShell(wallMat, floorMat, ceilMat, shaft), ladderGroup)
  scene.add(ladderTunnelGroup)

  // Shared polyline: the leader walks at leaderDistance, the follower trails
  // HAZMAT_GAP metres behind along the same route, so they never merge.
  let route: RoutePoint[] = []
  let leaderDistance = 0
  let followerDistance = 0
  let routeBlockedUntil = 0
  let gait = 0
  let gaitPhase = 0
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
    const hubPoint = navigation.depenetrate({
      x: (hazmatA.x + hazmatB.x) / 2,
      z: (hazmatA.z + hazmatB.z) / 2,
    }, false)
    let path = chooseRoute(hubPoint)
    if (!path) {
      // Deterministic short fallback inside the open hub room.
      path = [{ x: hubPoint.x, z: hubPoint.z + 2.6 }, { x: hubPoint.x + 1.6, z: hubPoint.z + 2.6 }]
    }
    const first = path.find(point => Math.hypot(point.x - hubPoint.x, point.z - hubPoint.z) > 0.01) ?? path[0]
    const dx = first.x - hubPoint.x
    const dz = first.z - hubPoint.z
    const length = Math.max(1e-5, Math.hypot(dx, dz))
    const back = {
      x: hubPoint.x - (dx / length) * HAZMAT_GAP,
      z: hubPoint.z - (dz / length) * HAZMAT_GAP,
    }
    route = [
      { x: back.x, z: back.z, d: 0 },
      { x: hubPoint.x, z: hubPoint.z, d: HAZMAT_GAP },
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
    phase: number,
    time: number,
    walking: number,
  ) {
    figure.root.position.set(position.x, 0, position.z)
    const cycle = phase + figure.strideOffset
    const bob = Math.abs(Math.sin(cycle)) * 0.022 * walking
    figure.model.position.y = HAZMAT_MODEL_BASE_Y + bob
    figure.model.rotation.z =
      Math.sin(cycle * 0.5) * 0.022 * walking +
      Math.sin(time * 8.5 + figure.strideOffset) * 0.008 * alert
    figure.root.rotation.y = yaw
    poseHazmat(figure, phase, walking, alert)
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

    // Both ladders draw as instances of one template, so the second costs no draw calls.
    const template = prepareVentLadderTemplate(assets.ladder)
    buildVentLadderInstances(template, [
      { x: ladderMount.position.x, z: ladderMount.position.z, yaw: ladderMount.rotation.y },
      { x: exitLadderMount.position.x, z: exitLadderMount.position.z, yaw: exitLadderMount.rotation.y },
    ], ladderGroup)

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
    place(leader, routePointAt(leaderDistance), yawLeader, 0, 0, 0)
    place(follower, routePointAt(followerDistance), yawFollower, 0, 0, 0)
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
        gaitPhase += (step / HAZMAT_STEP_DISTANCE) * Math.PI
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
      place(leader, leaderPos, yawLeader, gaitPhase, time, gait)
      place(follower, followerPos, yawFollower, gaitPhase, time, gait)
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
