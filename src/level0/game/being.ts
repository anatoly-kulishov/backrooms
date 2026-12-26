import * as T from 'three'

/** Final standing height after the pose, metres. */
const HEIGHT = 2.46
/** Horizontal squeeze so the wide spread silhouette fits doorways and the nav radius. */
const HORIZONTAL_SCALE = 0.53
/** Collision radius used by Being navigation: covers the squeezed mesh at any yaw. */
export const BEING_RADIUS = 0.5
/** Furniture colliders are coarse boxes, so the Being keeps a little less padding than its wall radius. */
export const BEING_FURNITURE_MARGIN = BEING_RADIUS * 0.6
/** Pillars and partition stubs need a bit more clearance than furniture for smooth cornering. */
export const BEING_OBSTACLE_MARGIN = BEING_RADIUS * 0.7

const BODY = { color: '#191812', roughness: 0.91, metalness: 0 }
const WET = { color: '#11110d', roughness: 0.53, metalness: 0 }

/** Additive Euler XYZ degrees from the hanging/rest neutral. Centre bones. */
const CENTER: readonly [string, number, number, number][] = [
  ['pelvis', -4, -8, -3],
  ['spine_01', 10, 5, 4],
  ['spine_02', 15, 9, 5],
  ['neck_01', -8, -5, -7],
  ['head', 6, 12, -9],
]

/** Left then right additive Euler XYZ. Names get `.l` / `.r`. */
const SIDES: readonly [string, number, number, number, number, number, number][] = [
  ['clavicle', -5, 4, 8, 8, -6, 7],
  ['upperarm', 9, -7, 5, -15, 10, -8],
  ['lowerarm', -13, 8, -5, -30, -8, 6],
  ['hand', 11, -6, -7, 13, 8, 6],
  ['thigh', 4, -4, 5, -16, 7, -5],
  ['calf', 10, 0, 0, 18, 0, 0],
  ['foot', -10, -5, 0, -2, 8, 0],
]

type Part = {
  kind: 'sphere' | 'capsule' | 'torus'
  size: [number, number, number]
  bone: string
  offset: [number, number, number]
  euler: [number, number, number]
  wet?: boolean
}

/** Growths in metres, model axes, after the height scale. */
const PARTS: readonly Part[] = [
  { kind: 'sphere', size: [0.28, 0.4, 0.25], bone: 'spine_02', offset: [0.07, 0.12, -0.13], euler: [-18, 0, -17] },
  { kind: 'capsule', size: [0.09, 0.24, 0.09], bone: 'neck_01', offset: [0.04, 0.04, -0.075], euler: [-31, 0, -18] },
  { kind: 'sphere', size: [0.155, 0.205, 0.075], bone: 'head', offset: [-0.01, 0.105, 0.075], euler: [8, 8, -9] },
  { kind: 'torus', size: [0.19, 0.1, 0.045], bone: 'neck_01', offset: [0.01, -0.045, 0.075], euler: [18, 0, -22] },
  { kind: 'capsule', size: [0.022, 0.26, 0.026], bone: 'spine_02', offset: [-0.06, -0.065, 0.105], euler: [7, -8, -34] },
  { kind: 'capsule', size: [0.105, 0.29, 0.08], bone: 'hand.l', offset: [0.018, 0.035, -0.015], euler: [16, 0, -13] },
  { kind: 'sphere', size: [0.075, 0.16, 0.018], bone: 'spine_02', offset: [0.15, 0.19, -0.216], euler: [-16, 30, -24], wet: true },
  { kind: 'capsule', size: [0.038, 0.115, 0.018], bone: 'lowerarm.l', offset: [0.035, -0.16, 0.035], euler: [12, 22, -11], wet: true },
]

function material(spec: typeof BODY, wet = false) {
  return new T.MeshStandardMaterial({
    color: spec.color,
    roughness: spec.roughness,
    metalness: spec.metalness,
    emissive: '#000000',
    emissiveIntensity: 0,
    dithering: true,
    polygonOffset: wet,
    polygonOffsetFactor: wet ? -1 : 0,
    polygonOffsetUnits: wet ? -1 : 0,
  })
}

function bone(root: T.Object3D, name: string) {
  // GLTFLoader strips dots, so `upperarm.l` lands as `upperarml`.
  const found = root.getObjectByName(name.replaceAll('.', ''))
  if (!(found instanceof T.Bone)) throw new Error(`Being bone missing: ${name}`)
  return found
}

function deg(x: number, y: number, z: number) {
  return new T.Quaternion().setFromEuler(new T.Euler(
    T.MathUtils.degToRad(x),
    T.MathUtils.degToRad(y),
    T.MathUtils.degToRad(z),
    'XYZ',
  ))
}

/** Point a bone so its child sits along `dir` in model space. */
function aim(joint: T.Bone, child: T.Bone, dir: T.Vector3) {
  joint.updateWorldMatrix(true, false)
  child.updateWorldMatrix(true, false)
  const current = child.getWorldPosition(new T.Vector3()).sub(joint.getWorldPosition(new T.Vector3()))
  if (current.lengthSq() < 1e-8) return
  const turn = new T.Quaternion().setFromUnitVectors(current.normalize(), dir.clone().normalize())
  const parentQ = new T.Quaternion()
  joint.parent?.getWorldQuaternion(parentQ)
  const next = turn.multiply(joint.getWorldQuaternion(new T.Quaternion()))
  joint.quaternion.copy(parentQ.invert().multiply(next))
  joint.updateWorldMatrix(true, true)
}

function hangArms(root: T.Object3D) {
  const downL = new T.Vector3(0.16, -0.986, 0)
  const downR = new T.Vector3(-0.16, -0.986, 0)
  const down = new T.Vector3(0, -1, 0)
  aim(bone(root, 'upperarm.l'), bone(root, 'lowerarm.l'), downL)
  aim(bone(root, 'upperarm.r'), bone(root, 'lowerarm.r'), downR)
  aim(bone(root, 'lowerarm.l'), bone(root, 'hand.l'), down)
  aim(bone(root, 'lowerarm.r'), bone(root, 'hand.r'), down)
}

/** Apply an Euler XYZ offset in model axes on top of the captured world pose. */
function twist(joint: T.Bone, x: number, y: number, z: number, rest: Map<T.Bone, T.Quaternion>) {
  const base = rest.get(joint)
  if (!base) return
  const desired = deg(x, y, z).multiply(base)
  const parentQ = new T.Quaternion()
  joint.parent?.updateWorldMatrix(true, false)
  joint.parent?.getWorldQuaternion(parentQ)
  joint.quaternion.copy(parentQ.invert().multiply(desired))
  joint.updateWorldMatrix(true, false)
}

function pose(root: T.Object3D) {
  hangArms(root)
  root.updateMatrixWorld(true)
  const angles = new Map<string, [number, number, number]>()
  for (const [name, x, y, z] of CENTER) angles.set(name, [x, y, z])
  for (const [name, lx, ly, lz, rx, ry, rz] of SIDES) {
    angles.set(`${name}.l`, [lx, ly, lz])
    angles.set(`${name}.r`, [rx, ry, rz])
  }
  // Parents first, so a child twist is composed on the already hunched torso.
  const order = [
    'pelvis',
    'thigh.l', 'calf.l', 'foot.l',
    'thigh.r', 'calf.r', 'foot.r',
    'spine_01', 'spine_02',
    'clavicle.l', 'upperarm.l', 'lowerarm.l', 'hand.l',
    'clavicle.r', 'upperarm.r', 'lowerarm.r', 'hand.r',
    'neck_01', 'head',
  ]
  const rest = new Map<T.Bone, T.Quaternion>()
  const joints = new Map<string, T.Bone>()
  for (const name of order) {
    const joint = bone(root, name)
    joint.updateWorldMatrix(true, false)
    joints.set(name, joint)
    rest.set(joint, joint.getWorldQuaternion(new T.Quaternion()))
  }
  for (const name of order) {
    const [x, y, z] = angles.get(name)!
    twist(joints.get(name)!, x, y, z, rest)
  }
  root.updateMatrixWorld(true)
  root.traverse(obj => {
    if (obj instanceof T.SkinnedMesh) obj.skeleton.update()
  })
}

function posedBox(root: T.Object3D) {
  const box = new T.Box3()
  const sample = new T.Vector3()
  root.updateMatrixWorld(true)
  root.traverse(obj => {
    if (!(obj instanceof T.SkinnedMesh)) return
    obj.skeleton.update()
    const position = obj.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      sample.fromBufferAttribute(position, i)
      obj.applyBoneTransform(i, sample)
      obj.localToWorld(sample)
      box.expandByPoint(sample)
    }
  })
  return box
}

function fitHeight(root: T.Object3D) {
  root.scale.setScalar(1)
  root.position.set(0, 0, 0)
  root.rotation.set(0, 0, 0)
  root.updateMatrixWorld(true)
  const box = posedBox(root)
  const height = Math.max(0.001, box.max.y - box.min.y)
  root.scale.setScalar(HEIGHT / height)
  root.updateMatrixWorld(true)
  const fitted = posedBox(root)
  const floor = root.parent?.getWorldPosition(new T.Vector3()).y ?? 0
  root.position.y += floor - fitted.min.y
  root.updateMatrixWorld(true)
}

function ellipsoid(size: [number, number, number], mat: T.Material) {
  const mesh = new T.Mesh(new T.SphereGeometry(0.5, 18, 14), mat)
  mesh.scale.set(size[0], size[1], size[2])
  return mesh
}

function capsule(size: [number, number, number], mat: T.Material) {
  const diameter = Math.min(size[0], size[2])
  const mesh = new T.Mesh(
    new T.CapsuleGeometry(diameter / 2, Math.max(0.001, size[1] - diameter), 5, 12),
    mat,
  )
  mesh.scale.set(size[0] / diameter, 1, size[2] / diameter)
  return mesh
}

function torus(size: [number, number, number], mat: T.Material) {
  const geo = new T.TorusGeometry(0.5, 0.16, 8, 18)
  geo.computeBoundingBox()
  const span = new T.Vector3()
  geo.boundingBox!.getSize(span)
  const mesh = new T.Mesh(geo, mat)
  mesh.scale.set(size[0] / span.x, size[1] / span.y, size[2] / span.z)
  return mesh
}

function mount(root: T.Object3D, part: Part, mat: T.Material) {
  const mesh = part.kind === 'sphere'
    ? ellipsoid(part.size, mat)
    : part.kind === 'capsule'
      ? capsule(part.size, mat)
      : torus(part.size, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  const joint = bone(root, part.bone)
  joint.updateWorldMatrix(true, false)
  mesh.position.copy(joint.getWorldPosition(new T.Vector3())).add(new T.Vector3(...part.offset))
  mesh.rotation.set(
    T.MathUtils.degToRad(part.euler[0]),
    T.MathUtils.degToRad(part.euler[1]),
    T.MathUtils.degToRad(part.euler[2]),
    'XYZ',
  )
  mesh.updateMatrixWorld(true)
  joint.attach(mesh)
}

/**
 * Pose Mannequiny into the Level 0 being and add the growths.
 * Call after the glTF root is parented in the scene.
 */
/** Scale a static creature mesh to the Being height and plant its feet on the floor. */
export function fitCreature(root: T.Object3D) {
  root.scale.setScalar(1)
  root.position.set(0, 0, 0)
  root.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(root)
  const height = Math.max(0.001, box.max.y - box.min.y)
  const scale = HEIGHT / height
  root.scale.set(scale * HORIZONTAL_SCALE, scale, scale * HORIZONTAL_SCALE)
  root.updateMatrixWorld(true)
  const fitted = new T.Box3().setFromObject(root)
  const floor = root.parent?.getWorldPosition(new T.Vector3()).y ?? 0
  root.position.y += floor - fitted.min.y
  root.traverse(obj => {
    if (obj instanceof T.Mesh) {
      obj.castShadow = true
      obj.receiveShadow = true
    }
  })
  root.updateMatrixWorld(true)
}

export function dressBeing(root: T.Object3D) {
  const bodyMat = material(BODY)
  const wetMat = material(WET, true)
  root.traverse(obj => {
    if (obj instanceof T.Mesh) {
      obj.material = bodyMat
      obj.castShadow = true
      obj.receiveShadow = true
    }
  })
  pose(root)
  fitHeight(root)
  for (const part of PARTS) mount(root, part, part.wet ? wetMat : bodyMat)
}
