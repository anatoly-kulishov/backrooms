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
  const hide = standard('#1c1814', 0.92, 0.02)
  const hideWarm = standard('#2b211a', 0.9)
  const bone = standard('#4c4435', 0.88)
  const wound = standard('#4a1d1b', 0.74)
  const ember = new T.MeshBasicMaterial({ color: '#ff6a3d' })

  b.sphere(hide, [0.4, 0.4, 0.72], [0, 0.8, 0], undefined, 14, 10)
  b.sphere(hide, [0.38, 0.44, 0.44], [0, 0.84, 0.26], undefined, 14, 10)
  b.sphere(hide, [0.35, 0.36, 0.42], [0, 0.78, -0.3], undefined, 12, 8)
  b.sphere(hideWarm, [0.32, 0.28, 0.42], [0, 0.71, 0], undefined, 10, 6)
  b.sphere(wound, [0.04, 0.2, 0.32], [0.199, 0.83, 0.12], [0, 0, 0.04], 8, 6)
  b.sphere(wound, [0.04, 0.17, 0.26], [-0.195, 0.8, 0.08], [0, 0, -0.04], 8, 6)

  for (let i = -3; i <= 3; i++) {
    const z = i * 0.12
    const y = 1.0 + 0.03 * Math.cos(i * 0.7)
    b.cone(bone, 0.026, 0.11 + (i % 2 === 0 ? 0.025 : 0), [0, y, z], [-0.38, 0, 0], 6)
    for (const side of [-1, 1]) {
      b.segment(
        bone,
        [side * 0.165, 0.97 - Math.abs(i) * 0.015, z],
        [side * 0.212, 0.69, z + 0.012],
        0.012,
        5,
        2,
      )
    }
  }

  for (const side of [-1, 1]) {
    const shoulder = [side * 0.17, 0.82, 0.3] as const
    const elbow = [side * 0.2, 0.48, 0.34] as const
    const wrist = [side * 0.19, 0.16, 0.4] as const
    b.segment(hide, shoulder, elbow, 0.06, 8)
    b.sphere(hide, [0.13, 0.13, 0.13], elbow, undefined, 10, 6)
    b.segment(hide, elbow, wrist, 0.042, 8)
    b.sphere(hide, [0.09, 0.09, 0.09], wrist, undefined, 8, 6)
    b.segment(hide, wrist, [side * 0.19, 0.1, 0.445], 0.036, 8)
    b.sphere(hide, [0.14, 0.08, 0.2], [side * 0.19, 0.05, 0.48], undefined, 10, 6)
    for (const toe of [-1, 0, 1]) {
      const tx = side * 0.19 + toe * 0.035
      b.segment(hide, [tx * 0.92 + side * 0.015, 0.048, 0.54], [tx, 0.032, 0.6], 0.02, 6, 2)
      b.cone(bone, 0.014, 0.06, [tx, 0.03, 0.625], [Math.PI / 2, 0, 0], 6)
    }

    const hip = [side * 0.16, 0.78, -0.3] as const
    const knee = [side * 0.19, 0.5, -0.2] as const
    const hock = [side * 0.18, 0.22, -0.38] as const
    b.segment(hide, hip, knee, 0.07, 8)
    b.sphere(hide, [0.14, 0.14, 0.14], knee, undefined, 10, 6)
    b.segment(hide, knee, hock, 0.045, 8)
    b.sphere(hide, [0.095, 0.095, 0.095], hock, undefined, 8, 6)
    b.segment(hide, hock, [side * 0.18, 0.1, -0.32], 0.034, 8)
    b.sphere(hide, [0.13, 0.075, 0.19], [side * 0.18, 0.048, -0.29], undefined, 10, 6)
    for (const toe of [-1, 0, 1]) {
      const tx = side * 0.18 + toe * 0.033
      b.segment(hide, [tx * 0.95 + side * 0.01, 0.045, -0.23], [tx, 0.03, -0.18], 0.018, 6, 2)
      b.cone(bone, 0.013, 0.052, [tx, 0.028, -0.155], [Math.PI / 2, 0, 0], 6)
    }
  }

  b.segment(hide, [0, 0.88, 0.4], [0, 1.02, 0.62], 0.12, 10)
  b.sphere(hide, [0.3, 0.27, 0.34], [0, 1.04, 0.66], undefined, 14, 10)
  b.sphere(hide, [0.19, 0.16, 0.3], [0, 0.99, 0.83], undefined, 12, 8)
  b.sphere(hideWarm, [0.15, 0.075, 0.24], [0, 0.9, 0.82], undefined, 10, 6)
  b.sphere(bone, [0.075, 0.06, 0.075], [0, 0.975, 1], undefined, 8, 6)
  for (const side of [-1, 1]) {
    for (let tooth = 0; tooth < 3; tooth++) {
      b.cone(bone, 0.014, 0.07, [side * 0.045, 0.925, 0.88 + tooth * 0.045], [Math.PI, 0, 0], 6)
    }
    b.cone(hide, 0.06, 0.18, [side * 0.105, 1.17, 0.57], [-0.22, 0, side * -0.18], 6)
    b.sphere(ember, [0.072, 0.052, 0.045], [side * 0.086, 1.055, 0.765], undefined, 10, 6)
  }

  b.segment(hide, [0, 0.84, -0.48], [0, 0.68, -0.72], 0.05, 8)
  b.segment(hide, [0, 0.68, -0.72], [0, 0.46, -0.8], 0.036, 8)
  b.segment(hide, [0, 0.46, -0.8], [0, 0.27, -0.76], 0.024, 8)

  return b.build({ ownedMaterial: true })
}

/** Too-tall figure in a dark suit with a pale, over-wide grin. */
function buildSkinStealer() {
  const b = createModelBuilder()
  const suit = standard('#22262a', 0.89, 0.02)
  const suitDark = standard('#16191c', 0.92)
  const shirt = standard('#c5bead', 0.9)
  const tie = standard('#4a1a1c', 0.82)
  const pale = standard('#cfc7b4', 0.88)
  const paleShade = standard('#aca491', 0.9)
  const hair = standard('#1d1a17', 0.94)
  const shoe = standard('#100f0d', 0.88)
  const ink = standard('#14110f', 0.95)
  const teeth = standard('#ddd6bd', 0.72)
  const button = standard('#6f6857', 0.45, 0.35)

  for (const side of [-1, 1]) {
    b.sphere(shoe, [0.14, 0.1, 0.32], [side * 0.105, 0.055, 0.085], undefined, 10, 6)
    b.box(suitDark, [0.135, 0.035, 0.31], [side * 0.105, 0.018, 0.085])
    const hip = [side * 0.105, 0.87, 0] as const
    const knee = [side * 0.108, 0.49, 0.02] as const
    const ankle = [side * 0.105, 0.09, 0] as const
    b.segment(suit, hip, knee, 0.085, 8)
    b.sphere(suit, [0.16, 0.16, 0.16], knee, undefined, 10, 6)
    b.segment(suit, knee, ankle, 0.068, 8)

    const shoulder = [side * 0.24, 1.38, 0] as const
    const elbow = [side * 0.31, 1.02, 0.04] as const
    const wrist = [side * 0.3, 0.66, 0.12] as const
    b.segment(suit, shoulder, elbow, 0.065, 8)
    b.sphere(suit, [0.135, 0.135, 0.135], elbow, undefined, 10, 6)
    b.segment(suit, elbow, wrist, 0.052, 8)
    b.segment(suitDark, wrist, [side * 0.3, 0.63, 0.13], 0.057, 8, 2)
    b.sphere(pale, [0.09, 0.18, 0.055], [side * 0.3, 0.56, 0.145], [0.15, 0, side * 0.04], 10, 6)
    for (const finger of [-1, 0, 1]) {
      b.segment(
        paleShade,
        [side * 0.3 + finger * 0.021, 0.51, 0.15],
        [side * 0.3 + finger * 0.024, 0.43, 0.158],
        0.013,
        6,
        2,
      )
    }
    b.segment(
      pale,
      [side * 0.26, 0.6, 0.16],
      [side * 0.24, 0.52, 0.18],
      0.015,
      6,
      2,
    )
  }

  b.sphere(suit, [0.3, 0.24, 0.24], [0, 0.9, 0], undefined, 10, 6)
  b.sphere(suit, [0.45, 0.38, 0.27], [0, 1.15, 0], undefined, 14, 10)
  b.sphere(suit, [0.5, 0.42, 0.29], [0, 1.31, 0], undefined, 14, 10)
  b.sphere(suit, [0.5, 0.2, 0.3], [0, 0.92, 0], undefined, 12, 8)
  for (const side of [-1, 1]) {
    b.sphere(suit, [0.22, 0.2, 0.22], [side * 0.22, 1.4, 0], undefined, 10, 6)
    b.segment(suitDark, [side * 0.14, 1.48, 0.12], [side * 0.07, 1.2, 0.15], 0.032, 6, 2)
    b.segment(suitDark, [side * 0.07, 1.2, 0.15], [side * 0.02, 1, 0.145], 0.025, 6, 2)
  }
  b.sphere(shirt, [0.19, 0.36, 0.06], [0, 1.32, 0.125], undefined, 10, 6)
  b.sphere(shirt, [0.15, 0.22, 0.05], [0, 1.46, 0.1], undefined, 8, 6)
  b.segment(tie, [0, 1.47, 0.145], [0, 1.12, 0.15], 0.026, 6, 2)
  b.sphere(tie, [0.06, 0.06, 0.04], [0, 1.5, 0.15], undefined, 8, 6)
  b.sphere(button, [0.035, 0.035, 0.018], [0, 1.1, 0.153], undefined, 8, 6)
  b.sphere(button, [0.035, 0.035, 0.018], [0, 1, 0.15], undefined, 8, 6)
  b.cylinder(pale, 0.06, 0.07, 0.16, [0, 1.52, 0.01], undefined, 10)

  b.sphere(pale, [0.28, 0.32, 0.26], [0, 1.72, 0.025], undefined, 14, 10)
  b.sphere(pale, [0.23, 0.22, 0.23], [0, 1.61, 0.05], undefined, 12, 8)
  b.sphere(pale, [0.18, 0.12, 0.18], [0, 1.54, 0.07], undefined, 10, 6)
  for (const side of [-1, 1]) {
    b.sphere(paleShade, [0.045, 0.09, 0.035], [side * 0.14, 1.71, 0], undefined, 8, 6)
    b.sphere(ink, [0.065, 0.06, 0.035], [side * 0.06, 1.755, 0.132], undefined, 10, 6)
    b.sphere(pale, [0.02, 0.02, 0.015], [side * 0.06, 1.755, 0.15], undefined, 6, 4)
  }
  b.sphere(hair, [0.29, 0.16, 0.27], [0, 1.83, -0.005], undefined, 12, 8)
  b.sphere(hair, [0.22, 0.2, 0.12], [0, 1.73, -0.09], undefined, 10, 6)
  b.segment(paleShade, [-0.08, 1.79, 0.12], [0.08, 1.79, 0.12], 0.018, 6, 2)
  b.sphere(paleShade, [0.05, 0.11, 0.08], [0, 1.7, 0.15], [0.2, 0, 0], 8, 6)
  b.sphere(ink, [0.2, 0.05, 0.035], [0, 1.615, 0.145], undefined, 12, 6)
  for (let i = -4; i <= 4; i++) {
    const corner = Math.abs(i) / 4
    const y = 1.622 + 0.012 * corner * corner
    b.box(teeth, [0.024, 0.032, 0.018], [i * 0.028, y, 0.165], [0, 0, -i * 0.02])
  }
  for (let i = -3; i <= 3; i++) {
    const corner = Math.abs(i) / 3
    const y = 1.598 + 0.012 * corner * corner
    b.box(teeth, [0.022, 0.024, 0.018], [i * 0.029, y, 0.165], [0, 0, -i * 0.02])
  }

  return b.build({ ownedMaterial: true })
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

const HUMAN_TINT: Record<'faceling' | 'smiler' | 'skin-stealer', number> = {
  faceling: 0.56,
  smiler: 0.34,
  'skin-stealer': 0.44,
}

const HUMAN_SCALE: Record<'faceling' | 'smiler' | 'skin-stealer', number> = {
  faceling: 1,
  smiler: 1.02,
  'skin-stealer': 1.12,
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
  const kind = spot.kind as 'faceling' | 'smiler' | 'skin-stealer'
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
 * Build one watcher. With a preloaded human template, Facelings, Smilers and
 * Skin-Stealers clone it with a dark tint; otherwise (headless tests or load
 * failure) they fall back to procedural silhouettes. Hounds stay procedural.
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
  else if (spot.kind === 'skin-stealer') model = buildSkinStealer()
  else if (spot.kind === 'faceling') model = buildFaceling()
  else model = buildSmiler()
  group.add(...model.children)
  return group
}
