import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import type { Solid } from '../shared/types'
import { loadPropModel } from './prop-models'
import { applyRoomDarkness } from './room-dark'
import { CELL, WALL } from './plan'

/** Ladder hatch on the solid west wall of wing cell (4,2). */
const HATCH_WALL_X = 4 * CELL - CELL / 2 + WALL
const HATCH_Z = 2 * CELL
/** Furniture pile in the open wing room (5,0), TV face toward the west doorway. */
const PILE_X = 5 * CELL
const PILE_Z = 0
const PILE_YAW = Math.PI / 2
/** Two hazmat walkers crossing the wing hub cell (4,1) on parallel lanes. */
const HAZMAT_A = { x: 4 * CELL - 1.05, z: CELL - 1.05 }
const HAZMAT_B = { x: 4 * CELL + 1.05, z: CELL + 1.05 }
const HAZMAT_LANE = 0.52
const HAZMAT_LAG = 0.22
const HAZMAT_REACT_NEAR = 4.0
const HAZMAT_REACT_FAR = 5.4
const HAZMAT_ALERT_RATE = 6.0
/** Footprints in the armchair room, leading from the south doorway past the chair. */
const FOOTPRINT_START = { x: CELL + 0.42, z: CELL - 2.1 }

/** Hatch mounting transform in the local hatch group (wall plane at z = 0). */
const HATCH_SCALE = 0.78
const HATCH_DEPTH_SCALE = 0.45
const HATCH_CENTER_Y = 2.28
const HATCH_Z_OFFSET = 0.07
/** Ladder leans from the room floor up to the bottom frame of the hatch. */
const LADDER_LEAN = 0.175
const LADDER_SCALE = 0.834
const LADDER_BOTTOM_Z = 0.55
/** CRT screen overlay, measured from the pile's television_02 front face. */
const TV_SCREEN = {
  x: -0.0788,
  y: 1.6961,
  z: -0.1918,
  width: 0.4,
  height: 0.29,
}
const TV_RIGHT = new T.Vector3(-0.9932, -0.06, 0.0997).normalize()
const TV_UP = new T.Vector3(-0.0646, 0.997, -0.0438).normalize()
const TV_FRONT = new T.Vector3(-0.0967, -0.0499, -0.9941).normalize()
const HAZMAT_SCALE = 0.55
const HAZMAT_CASE_POSITION = { x: -0.3, y: 0.68, z: 0.14 }
const HAZMAT_MODEL_BASE_Y = 0.003

export const SETPIECE_MODEL_URLS = {
  hatch: '/artwork/level0/setpieces/hatch.glb',
  ladder: '/artwork/level0/setpieces/ladder.glb',
  pile: '/artwork/level0/setpieces/furniture_pile.glb',
  hazmat: '/artwork/level0/setpieces/hazmat.glb',
  hazmatCase: '/artwork/level0/setpieces/hazmat_case.glb',
} as const

export type SetPieceAssets = {
  hatch: T.Group
  ladder: T.Group
  pile: T.Group
  hazmat: T.Group
  hazmatCase: T.Group
}

export const setPieceSpots = {
  ladderHatch: { x: HATCH_WALL_X, z: HATCH_Z },
  furniturePile: { x: PILE_X, z: PILE_Z },
  hazmat: { a: HAZMAT_A, b: HAZMAT_B },
} as const

export function level0SetPieceSolids(): Solid[] {
  return [
    // Ladder footprint against the west wall; the rails lean toward the wall.
    [HATCH_WALL_X + 0.37, 0.95, HATCH_Z, 0.6, 1.9, 0.7, 'prop'],
    // Pile footprint covers the rotated furniture mound.
    [PILE_X - 0.13, 0.98, PILE_Z - 0.06, 1.7, 1.96, 2.2, 'prop'],
  ]
}

export type SetPieceViewer = { x: number; z: number }

export type Level0SetPieces = {
  update(time: number, soften?: boolean, viewer?: SetPieceViewer): void
  attach(assets: SetPieceAssets): void
}

/** Load the five authored set-piece GLBs once through the shared prop cache. */
export async function loadLevel0SetPieceAssets(
  load: (url: string) => Promise<T.Group> = loadPropModel,
): Promise<SetPieceAssets> {
  const [hatch, ladder, pile, hazmat, hazmatCase] = await Promise.all([
    load(SETPIECE_MODEL_URLS.hatch),
    load(SETPIECE_MODEL_URLS.ladder),
    load(SETPIECE_MODEL_URLS.pile),
    load(SETPIECE_MODEL_URLS.hazmat),
    load(SETPIECE_MODEL_URLS.hazmatCase),
  ])
  return { hatch, ladder, pile, hazmat, hazmatCase }
}

/** Blend imported static set pieces into the low-lit halls without relying on chrome. */
function prepareStatic(root: T.Object3D, lift = 0.12) {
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
  bones: {
    upperArmL: BoneRig
    lowerArmL: BoneRig
    upperArmR: BoneRig
    lowerArmR: BoneRig
    thighL: BoneRig
    calfL: BoneRig
    thighR: BoneRig
    calfR: BoneRig
  }
}

const POSE_QUAT = new T.Quaternion()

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
  const bones = {
    upperArmL: rigBone(find(/^upperarm_l_/)),
    lowerArmL: rigBone(find(/^lowerarm_l_/)),
    upperArmR: rigBone(find(/^upperarm_r_/)),
    lowerArmR: rigBone(find(/^lowerarm_r_/)),
    thighL: rigBone(find(/^thigh_l_/)),
    calfL: rigBone(find(/^calf_l_/)),
    thighR: rigBone(find(/^thigh_r_/)),
    calfR: rigBone(find(/^calf_r_/)),
  }

  if (carrying) {
    const flightCase = prepareStatic(caseTemplate.clone(true), 0.12)
    flightCase.scale.setScalar(HAZMAT_SCALE)
    flightCase.position.set(
      HAZMAT_CASE_POSITION.x,
      HAZMAT_CASE_POSITION.y,
      HAZMAT_CASE_POSITION.z,
    )
    root.add(flightCase)
  }
  return { root, model, strideOffset, carrying, bones }
}

function poseHazmat(figure: HazmatFigure, time: number, walking: number, alert: number) {
  const stride = Math.sin(time * 6.4 + figure.strideOffset) * (0.22 + 0.24 * walking) * (1 - alert)
  const swing = stride * 1.35
  const { bones } = figure
  rotateBone(bones.thighL, -swing)
  rotateBone(bones.thighR, swing)
  rotateBone(bones.calfL, 0.08 + Math.max(0, -stride) * 1.0)
  rotateBone(bones.calfR, 0.08 + Math.max(0, stride) * 1.0)
  if (figure.carrying) {
    // Right arm steadies the flight case, left arm swings gently.
    rotateBone(bones.upperArmR, -0.06 - 0.06 * alert, 0.54 + 0.04 * alert)
    rotateBone(bones.lowerArmR, -0.18, 0)
    rotateBone(bones.upperArmL, stride * 0.9, -0.58)
    rotateBone(bones.lowerArmL, -0.12, 0)
  } else {
    // The unburdened walker raises a hand to halt when the player approaches.
    rotateBone(bones.upperArmL, stride * 1.2, -0.58)
    rotateBone(bones.upperArmR, -stride * 1.2 - 1.05 * alert, 0.58 - 0.28 * alert)
    rotateBone(bones.lowerArmL, -0.14, 0)
    rotateBone(bones.lowerArmR, -0.14 - 0.35 * alert, 0)
  }
}

export function buildLevel0SetPieces(scene: T.Scene, assets?: SetPieceAssets): Level0SetPieces {
  const footprints = buildFootprints()
  scene.add(footprints)

  const [ax, az] = [HAZMAT_A.x, HAZMAT_A.z]
  const [bx, bz] = [HAZMAT_B.x, HAZMAT_B.z]
  const dx = bx - ax
  const dz = bz - az
  const length = Math.hypot(dx, dz)
  const perpX = -dz / length
  const perpZ = dx / length
  const omega = (Math.PI * 1.15) / length
  const startYaw = Math.atan2(dx, dz)
  let patrolPhase = 0
  let alert = 0
  let alerted = false
  let yawLeader = startYaw
  let yawFollower = startYaw
  let leader: HazmatFigure | undefined
  let follower: HazmatFigure | undefined
  let tvScreen: T.MeshStandardMaterial | undefined
  let attached = false

  function laneOf(figure: HazmatFigure) {
    return figure.carrying ? HAZMAT_LANE : -HAZMAT_LANE
  }

  function place(figure: HazmatFigure, phase: number, yaw: number, time: number) {
    const s = 0.5 + 0.5 * Math.sin(phase)
    const lane = laneOf(figure)
    figure.root.position.set(ax + dx * s + perpX * lane, 0, az + dz * s + perpZ * lane)
    const walking = Math.abs(Math.cos(phase)) * (1 - alert)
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

    const hatchGroup = new T.Group()
    hatchGroup.name = 'set-ladder-hatch'
    hatchGroup.position.set(HATCH_WALL_X, 0, HATCH_Z)
    hatchGroup.rotation.y = Math.PI / 2

    const hatch = assets.hatch.clone(true)
    hatch.rotation.x = Math.PI / 2
    hatch.scale.set(HATCH_SCALE, HATCH_DEPTH_SCALE, HATCH_SCALE)
    hatch.position.set(0, HATCH_CENTER_Y, HATCH_Z_OFFSET)
    const ladder = assets.ladder.clone(true)
    ladder.rotation.x = -LADDER_LEAN
    ladder.scale.setScalar(LADDER_SCALE)
    // Center the ladder rails on local X and rest the foot on the floor.
    ladder.position.set(-0.03 * LADDER_SCALE, 0.02, LADDER_BOTTOM_Z)
    hatchGroup.add(prepareStatic(hatch, 0.16), prepareStatic(ladder, 0.16))
    scene.add(hatchGroup)

    const pileGroup = new T.Group()
    pileGroup.name = 'set-furniture-pile'
    pileGroup.position.set(PILE_X, 0, PILE_Z)
    pileGroup.rotation.y = PILE_YAW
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
    place(leader, patrolPhase, yawLeader, 0)
    place(follower, patrolPhase - HAZMAT_LAG, yawFollower, 0)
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
      patrolPhase += dt * omega * (1 - alert)

      const phaseLeader = patrolPhase
      const phaseFollower = patrolPhase - HAZMAT_LAG
      // Velocity sign along A->B comes from cos(phase); during the brief
      // turnaround keep the previous heading until the direction settles.
      const dirLeader = Math.cos(phaseLeader) >= 0 ? 1 : -1
      const dirFollower = Math.cos(phaseFollower) >= 0 ? 1 : -1
      let targetLeader = Math.atan2(dx * dirLeader, dz * dirLeader)
      let targetFollower = Math.atan2(dx * dirFollower, dz * dirFollower)
      if (viewer && alert > 0.01) {
        const toViewer = (figure: HazmatFigure) =>
          Math.atan2(viewer.x - figure.root.position.x, viewer.z - figure.root.position.z)
        targetLeader = mixYaw(targetLeader, toViewer(leader), alert)
        targetFollower = mixYaw(targetFollower, toViewer(follower), alert)
      }
      const turnRate = 2.1 + alert * 5
      yawLeader = turn(yawLeader, targetLeader, turnRate, dt)
      yawFollower = turn(yawFollower, targetFollower, turnRate, dt)
      place(leader, phaseLeader, yawLeader, time)
      place(follower, phaseFollower, yawFollower, time)
    }
    if (tvScreen) {
      const flicker = soften ? 1 : 0.86 + Math.sin(time * 7.3) * 0.12 + Math.sin(time * 19.1) * 0.07
      tvScreen.emissiveIntensity = 0.42 * flicker
    }
  }

  if (assets) attach(assets)
  update(0)
  return { update, attach }
}
