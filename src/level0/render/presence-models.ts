import * as T from 'three'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import { createModelBuilder } from './model-builder'
import { poseHazmatStanding } from './set-pieces'
import type { PresenceSpot } from '../game/presence-types'

function standard(color: string, roughness: number, metalness = 0) {
  return new T.MeshStandardMaterial({ color, roughness, metalness, dithering: true })
}

/** Pale, blank-faced figure with thin limbs and a slightly sunken face. */
function buildFaceling() {
  const b = createModelBuilder()
  const skin = standard('#b8b09c', 0.93)
  const skinShade = standard('#98907e', 0.94)
  const pants = standard('#6d6759', 0.96)
  const pantsDark = standard('#585347', 0.97)
  const shoe = standard('#2f2c26', 0.9)
  const socket = standard('#27231d', 0.95)
  const mouth = standard('#1f1b17', 0.96)
  const hair = standard('#746d5e', 0.95)

  for (const side of [-1, 1]) {
    const hip = [side * 0.105, 0.88, 0] as const
    const knee = [side * 0.11, 0.48, 0.018] as const
    const ankle = [side * 0.105, 0.095, 0] as const
    b.segment(pants, hip, knee, 0.078, 8)
    b.sphere(pants, [0.16, 0.16, 0.16], knee, undefined, 10, 6)
    b.segment(pantsDark, knee, ankle, 0.064, 8)
    b.sphere(shoe, [0.15, 0.09, 0.28], [side * 0.105, 0.05, 0.065], undefined, 10, 6)
    b.sphere(shoe, [0.145, 0.035, 0.29], [side * 0.105, 0.018, 0.065], undefined, 8, 4)

    const shoulder = [side * 0.21, 1.32, 0] as const
    const elbow = [side * 0.265, 1.05, 0.04] as const
    const wrist = [side * 0.255, 0.79, 0.12] as const
    b.segment(skin, shoulder, elbow, 0.055, 8)
    b.sphere(skin, [0.115, 0.115, 0.115], elbow, undefined, 10, 6)
    b.segment(skinShade, elbow, wrist, 0.045, 8)
    b.sphere(skin, [0.075, 0.175, 0.055], [side * 0.252, 0.7, 0.145], [0.18, 0, side * 0.06], 10, 6)
    for (const finger of [-1, 0, 1]) {
      b.segment(
        skinShade,
        [side * 0.252 + finger * 0.018, 0.662, 0.15],
        [side * 0.252 + finger * 0.02, 0.585, 0.16],
        0.012,
        6,
        2,
      )
    }
    b.segment(
      skin,
      [side * 0.222, 0.72, 0.16],
      [side * 0.202, 0.64, 0.178],
      0.015,
      6,
      2,
    )
  }

  b.sphere(pantsDark, [0.34, 0.24, 0.24], [0, 0.9, 0], undefined, 10, 6)
  b.sphere(skinShade, [0.3, 0.22, 0.22], [0, 0.98, 0], undefined, 10, 6)
  b.sphere(skin, [0.36, 0.4, 0.24], [0, 1.13, 0], undefined, 12, 8)
  b.sphere(skin, [0.42, 0.34, 0.26], [0, 1.29, 0], undefined, 12, 8)
  b.sphere(skin, [0.2, 0.2, 0.22], [-0.19, 1.34, 0], undefined, 10, 6)
  b.sphere(skin, [0.2, 0.2, 0.22], [0.19, 1.34, 0], undefined, 10, 6)
  b.segment(skinShade, [-0.14, 1.37, 0.09], [-0.03, 1.35, 0.115], 0.015, 6, 2)
  b.segment(skinShade, [0.03, 1.35, 0.115], [0.14, 1.37, 0.09], 0.015, 6, 2)
  b.cylinder(skinShade, 0.056, 0.065, 0.14, [0, 1.46, 0.01], undefined, 10)

  b.sphere(skin, [0.26, 0.31, 0.25], [0, 1.59, 0.02], undefined, 14, 10)
  b.sphere(skin, [0.2, 0.17, 0.2], [0, 1.49, 0.045], undefined, 12, 8)
  for (const side of [-1, 1]) {
    b.sphere(skinShade, [0.045, 0.085, 0.035], [side * 0.132, 1.58, 0.005], undefined, 8, 6)
    b.sphere(socket, [0.055, 0.048, 0.03], [side * 0.056, 1.612, 0.123], undefined, 10, 6)
  }
  b.sphere(skinShade, [0.05, 0.1, 0.075], [0, 1.565, 0.142], undefined, 8, 6)
  b.segment(skinShade, [-0.072, 1.645, 0.112], [0.072, 1.645, 0.112], 0.016, 6, 2)
  b.sphere(mouth, [0.09, 0.026, 0.028], [0, 1.51, 0.136], undefined, 10, 4)
  b.sphere(hair, [0.235, 0.11, 0.245], [0, 1.705, -0.01], undefined, 12, 6)
  b.sphere(hair, [0.19, 0.14, 0.08], [0, 1.62, -0.095], undefined, 10, 6)

  return b.build({ castShadow: true, receiveShadow: true, ownedMaterial: true })
}

/** Emaciated quadruped with a ridge of bone, long paws and burning eyes. */
function buildHound() {
  const b = createModelBuilder()
  const hide = standard('#1d1713', 0.93, 0.02)
  const hideWarm = standard('#302219', 0.9)
  const bone = standard('#5e503c', 0.88)
  const wound = standard('#5c241d', 0.72)
  const wet = standard('#120d0b', 0.38)
  const ember = new T.MeshBasicMaterial({ color: '#ff6a3d' })

  // Narrow chest, tucked waist and bony rump instead of one uniform barrel.
  b.sphere(hide, [0.42, 0.46, 0.5], [0, 0.83, 0.27], undefined, 14, 10)
  b.sphere(hide, [0.36, 0.34, 0.44], [0, 0.84, 0.02], undefined, 12, 8)
  b.sphere(hideWarm, [0.28, 0.3, 0.34], [0, 0.82, -0.28], undefined, 12, 8)
  b.sphere(hide, [0.34, 0.36, 0.34], [0, 0.82, -0.46], undefined, 12, 8)
  b.sphere(hideWarm, [0.24, 0.2, 0.36], [0, 0.69, -0.12], undefined, 10, 6)
  for (const side of [-1, 1]) {
    b.sphere(hide, [0.17, 0.33, 0.3], [side * 0.165, 0.86, 0.29], undefined, 10, 6)
    b.sphere(hide, [0.16, 0.3, 0.28], [side * 0.16, 0.78, -0.43], undefined, 10, 6)
  }
  // Torn flanks, exposed rib tips and the uneven spine ridge that reads in low light.
  b.sphere(hideWarm, [0.045, 0.19, 0.28], [0.2, 0.86, 0.06], [0, 0, 0.05], 8, 6)
  b.sphere(wound, [0.042, 0.13, 0.2], [0.212, 0.85, 0.07], [0, 0, 0.05], 8, 6)
  b.sphere(hideWarm, [0.04, 0.15, 0.22], [-0.196, 0.82, 0.02], [0, 0, -0.05], 8, 6)
  b.sphere(wound, [0.036, 0.1, 0.15], [-0.206, 0.82, 0.03], [0, 0, -0.05], 8, 6)
  for (let rib = 0; rib < 4; rib++) {
    const z = -0.02 + rib * 0.075
    const top = 0.95 - Math.abs(rib - 1.5) * 0.02
    b.segment(bone, [0.222, top, z], [0.225, top - 0.09, z + 0.012], 0.009, 5, 2)
  }
  for (let rib = 0; rib < 2; rib++) {
    const z = 0.02 + rib * 0.08
    b.segment(bone, [-0.198, 0.93, z], [-0.208, 0.86, z + 0.01], 0.008, 5, 2)
  }
  for (let i = 0; i < 9; i++) {
    const z = -0.48 + i * 0.115
    const y = 1.02 + 0.035 * Math.cos((i - 4) * 0.55)
    const height = 0.085 + (i % 3 === 0 ? 0.04 : i % 2 === 0 ? 0.02 : 0)
    b.cone(bone, 0.024, height, [0, y, z], [-0.4, 0, (i % 2 ? 1 : -1) * 0.05], 6)
    b.sphere(hideWarm, [0.11, 0.09, 0.09], [0, y - 0.055, z], undefined, 8, 5)
  }

  const buildLeg = (side: number, front: boolean) => {
    const leg = createModelBuilder()
    const stride = side * 0.035
    const pivot: [number, number, number] = front
      ? [side * 0.17, 0.84, 0.3 + stride]
      : [side * 0.16, 0.82, -0.4 - stride]
    const local = (x: number, y: number, z: number): [number, number, number] => [
      x - pivot[0], y - pivot[1], z - pivot[2],
    ]
    if (front) {
      const elbow = local(side * 0.205, 0.5, 0.25 + stride)
      const wrist = local(side * 0.2, 0.18, 0.39 + stride)
      const ankle = local(side * 0.2, 0.09, 0.43 + stride)
      leg.tapered(hide, [0, 0, 0], elbow, 0.08, 0.052, 8)
      leg.sphere(hide, [0.125, 0.125, 0.13], elbow, undefined, 10, 6)
      leg.tapered(hideWarm, elbow, wrist, 0.05, 0.03, 8)
      leg.sphere(hide, [0.08, 0.08, 0.08], wrist, undefined, 8, 6)
      leg.tapered(hide, wrist, ankle, 0.032, 0.04, 7)
      leg.sphere(hideWarm, [0.15, 0.08, 0.21], local(side * 0.2, 0.048, 0.48 + stride), undefined, 10, 6)
      for (const toe of [-1, 0, 1]) {
        const tx = side * 0.2 + toe * 0.036
        leg.tapered(
          hide,
          local(tx * 0.94 + side * 0.012, 0.045, 0.55 + stride),
          local(tx, 0.03, 0.61 + stride),
          0.019,
          0.014,
          6,
        )
        leg.cone(bone, 0.013, 0.065, local(tx, 0.028, 0.64 + stride), [Math.PI / 2, 0, 0], 5)
      }
    } else {
      const knee = local(side * 0.205, 0.53, -0.16 - stride)
      const hock = local(side * 0.19, 0.24, -0.4 - stride)
      const ankle = local(side * 0.185, 0.09, -0.3 - stride)
      leg.tapered(hide, [0, 0, 0], knee, 0.105, 0.06, 8)
      leg.sphere(hide, [0.14, 0.15, 0.14], knee, undefined, 10, 6)
      leg.tapered(hideWarm, knee, hock, 0.055, 0.034, 8)
      leg.sphere(hide, [0.085, 0.085, 0.085], hock, undefined, 8, 6)
      leg.tapered(hide, hock, ankle, 0.032, 0.04, 7)
      leg.sphere(hideWarm, [0.14, 0.075, 0.2], local(side * 0.185, 0.046, -0.26 - stride), undefined, 10, 6)
      for (const toe of [-1, 0, 1]) {
        const tx = side * 0.185 + toe * 0.034
        leg.tapered(
          hide,
          local(tx * 0.95 + side * 0.01, 0.045, -0.2 - stride),
          local(tx, 0.03, -0.14 - stride),
          0.018,
          0.013,
          6,
        )
        leg.cone(bone, 0.012, 0.058, local(tx, 0.028, -0.11 - stride), [Math.PI / 2, 0, 0], 5)
      }
    }
    const group = leg.build({ ownedMaterial: true })
    group.position.set(...pivot)
    return group
  }

  b.tapered(hide, [0, 0.87, 0.4], [0, 1.02, 0.64], 0.15, 0.12, 10)
  b.sphere(hide, [0.29, 0.28, 0.35], [0, 1.05, 0.67], undefined, 14, 10)
  b.sphere(hideWarm, [0.16, 0.1, 0.18], [0, 1.13, 0.76], undefined, 10, 6)
  for (const side of [-1, 1]) {
    b.sphere(hideWarm, [0.16, 0.075, 0.16], [side * 0.08, 1.135, 0.78], [0, side * 0.2, side * -0.18], 10, 6)
    b.sphere(wet, [0.09, 0.08, 0.05], [side * 0.083, 1.075, 0.825], undefined, 8, 5)
    b.sphere(ember, [0.062, 0.043, 0.036], [side * 0.084, 1.075, 0.85], undefined, 10, 6)
    b.sphere(wet, [0.018, 0.036, 0.016], [side * 0.084, 1.075, 0.872], undefined, 6, 4)
    b.cone(hide, 0.062, 0.2, [side * 0.11, 1.22, 0.6], [-0.3, 0, side * -0.32], 6)
    b.cone(hideWarm, 0.035, 0.12, [side * 0.12, 1.19, 0.62], [-0.32, 0, side * -0.34], 5)
  }
  // Long muzzle, bared gums and an open lower jaw.
  b.sphere(hideWarm, [0.18, 0.14, 0.3], [0, 1.02, 0.86], undefined, 12, 8)
  b.tapered(hideWarm, [0, 1.02, 0.86], [0, 1.0, 1.02], 0.085, 0.06, 9)
  b.sphere(hide, [0.1, 0.085, 0.1], [0, 1.0, 1.04], undefined, 10, 6)
  b.sphere(wet, [0.075, 0.055, 0.055], [0, 1.0, 1.095], undefined, 8, 5)
  b.sphere(wound, [0.135, 0.045, 0.24], [0, 0.935, 0.915], [0.12, 0, 0], 10, 6)
  b.tapered(hideWarm, [0, 0.92, 0.76], [0, 0.895, 0.99], 0.07, 0.045, 8)
  b.sphere(hideWarm, [0.13, 0.07, 0.26], [0, 0.9, 0.88], [0.16, 0, 0], 10, 6)
  for (const side of [-1, 1]) {
    b.cone(bone, 0.016, 0.075, [side * 0.052, 0.955, 0.97], [Math.PI, 0, 0], 6)
    b.cone(bone, 0.014, 0.055, [side * 0.055, 0.925, 1.0], [0, 0, 0], 5)
    for (let tooth = 0; tooth < 3; tooth++) {
      b.cone(bone, 0.012, 0.055, [side * 0.045, 0.945, 0.84 + tooth * 0.045], [Math.PI, 0, 0], 5)
      b.cone(bone, 0.011, 0.045, [side * 0.04, 0.92, 0.83 + tooth * 0.043], [0, 0, 0], 5)
    }
  }

  b.tapered(hide, [0, 0.82, -0.56], [0, 0.64, -0.76], 0.05, 0.036, 8)
  b.tapered(hideWarm, [0, 0.64, -0.76], [0, 0.44, -0.84], 0.034, 0.024, 7)
  b.tapered(bone, [0, 0.44, -0.84], [0, 0.24, -0.78], 0.022, 0.01, 6)
  b.sphere(bone, [0.055, 0.055, 0.06], [0, 0.64, -0.76], undefined, 6, 4)
  b.sphere(hideWarm, [0.06, 0.06, 0.065], [0, 0.44, -0.84], undefined, 6, 4)

  const body = b.build({ ownedMaterial: true })
  const frontL = buildLeg(-1, true)
  const frontR = buildLeg(1, true)
  const rearL = buildLeg(-1, false)
  const rearR = buildLeg(1, false)
  const root = new T.Group()
  root.add(body, frontL, frontR, rearL, rearR)
  root.userData.houndRig = { body, frontL, frontR, rearL, rearR } satisfies HoundRig
  return root
}

export type HoundRig = {
  body: T.Group
  frontL: T.Group
  frontR: T.Group
  rearL: T.Group
  rearR: T.Group
}

/** Trot cycle: diagonal leg pairs swing together while the chest dips between footfalls. */
export function poseHoundGait(root: T.Object3D, phase: number, weight: number) {
  const rig = root.userData.houndRig as HoundRig | undefined
  if (!rig) return
  const amount = Math.max(0, Math.min(1, weight))
  const wave = Math.sin(phase)
  const swing = wave * 0.42 * amount
  rig.frontL.rotation.x = swing
  rig.rearR.rotation.x = swing * 0.82
  rig.frontR.rotation.x = -swing
  rig.rearL.rotation.x = -swing * 0.82
  rig.body.position.y = Math.abs(wave) * 0.022 * amount
  rig.body.rotation.z = wave * 0.022 * amount
}

/** Floating eyes and a curved double row of teeth; no body in the dark. */
function buildSmiler() {
  const b = createModelBuilder()
  const glow = new T.MeshBasicMaterial({ color: '#f8f1cd' })
  const teeth = new T.MeshBasicMaterial({ color: '#e6dfbd' })
  const gum = new T.MeshBasicMaterial({ color: '#170d0b' })

  for (const side of [-1, 1]) {
    b.sphere(glow, [0.19, 0.095, 0.03], [side * 0.13, 1.84, 0.03], [0, 0, side * 0.16], 12, 8)
  }
  b.sphere(gum, [0.62, 0.19, 0.025], [0, 1.57, 0.005], undefined, 16, 8)

  for (let i = 0; i <= 12; i++) {
    const t = -1 + i / 6
    const corner = Math.abs(t)
    const baseline = 1.56 + 0.07 * t * t
    const angle = -Math.atan(0.538 * t)
    const height = 0.05 + 0.02 * (1 - corner) + (corner > 0.86 ? 0.018 : 0)
    b.box(teeth, [0.027, height, 0.022], [t * 0.255, baseline + 0.032, 0.022], [0, 0, angle])
  }
  for (let i = 0; i < 11; i++) {
    const t = -0.9 + i * 0.18
    const corner = Math.abs(t)
    const baseline = 1.56 + 0.07 * t * t
    const angle = -Math.atan(0.538 * t)
    const height = 0.038 + 0.014 * (1 - corner)
    b.box(teeth, [0.023, height, 0.022], [t * 0.255, baseline - 0.022, 0.022], [0, 0, angle])
  }

  return b.build({ ownedMaterial: true })
}

const HUMAN_TINT: Record<'faceling' | 'smiler', number> = {
  faceling: 0.56,
  smiler: 0.34,
}

const HUMAN_SCALE: Record<'faceling' | 'smiler', number> = {
  faceling: 1,
  smiler: 1.02,
}

function tintPresenceMaterial(material: T.Material, tint: number) {
  const next = material.clone()
  if (next instanceof T.MeshStandardMaterial) {
    next.color.multiplyScalar(tint)
    next.emissive.multiplyScalar(tint)
    next.roughness = Math.max(0.78, next.roughness)
    next.metalness = Math.min(0.08, next.metalness)
  } else if (next instanceof T.MeshBasicMaterial) {
    next.color.multiplyScalar(tint)
  }
  next.transparent = true
  next.userData.sharedTextures = true
  return next
}

/** Clone a preloaded human GLB into one dark-tinted watcher with fade-owned materials. */
function buildHumanPresence(spot: PresenceSpot, template: T.Object3D) {
  const kind = spot.kind as 'faceling' | 'smiler'
  const group = new T.Group()
  group.name = 'presence-' + spot.kind
  group.position.set(spot.x, 0, spot.z)
  group.rotation.y = spot.yaw
  const model = cloneSkeleton(template) as T.Group
  let skinned = false
  model.traverse(part => {
    if (part instanceof T.Bone) skinned = true
  })
  if (skinned) poseHazmatStanding(model)
  model.scale.multiplyScalar(HUMAN_SCALE[kind])
  const tint = HUMAN_TINT[kind]
  model.traverse(object => {
    if (!(object instanceof T.Mesh)) return
    object.castShadow = true
    object.receiveShadow = true
    object.userData.sharedGeometry = true
    object.userData.ownedMaterial = true
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    const tinted = materials.map(material => tintPresenceMaterial(material, tint))
    object.material = Array.isArray(object.material) ? tinted : tinted[0]
  })
  group.add(model)
  return group
}

/**
 * Build one watcher. With a preloaded human template, Facelings and Smilers
 * clone it with a dark tint; otherwise (headless tests or load failure) they
 * fall back to procedural silhouettes. Hounds stay procedural.
 */
export function buildPresenceMesh(spot: PresenceSpot, template?: T.Object3D | null) {
  if (template && spot.kind !== 'hound') {
    try {
      return buildHumanPresence(spot, template)
    } catch (err) {
      console.warn('Presence GLB unavailable, keeping fallback silhouette', err)
    }
  }
  const group = new T.Group()
  group.name = 'presence-' + spot.kind
  group.position.set(spot.x, 0, spot.z)
  group.rotation.y = spot.yaw
  let model: T.Group
  if (spot.kind === 'hound') model = buildHound()
  else if (spot.kind === 'faceling') model = buildFaceling()
  else model = buildSmiler()
  group.add(...model.children)
  if (model.userData.houndRig) group.userData.houndRig = model.userData.houndRig
  return group
}
