import * as T from 'three'
import type { CopyKey } from '../../app/content/i18n'
import type { CampaignLevel } from '../../shared/run-report'
import { createModelBuilder, type ModelBuilder } from '../render/model-builder'

export type StageNpc = {
  id: string
  x: number
  z: number
  yaw: number
  radius: number
  lines: readonly CopyKey[]
}

export type StageVisitorHandle = {
  group: T.Group
  update(time: number): void
}

const X = -1.55
const Z = 1.55

/** Eli waits in the depot receiving room. */
export const STAGE_NPCS: Partial<Record<CampaignLevel, StageNpc>> = {
  level1: {
    id: 'stage-npc-eli', x: X, z: Z, yaw: Math.atan2(-X, -Z), radius: 2.4,
    lines: ['stageNpcLevel1Line1', 'stageNpcLevel1Line2', 'stageNpcLevel1Line3'],
  },
}

export function stageNpc(levelId: CampaignLevel) {
  return STAGE_NPCS[levelId]
}

const depotTheme = {
  coat: '#394942', coatDark: '#28342f', pants: '#282b2c', boots: '#161a1a',
  hat: '#d7a244', shirt: '#b9b29a', hair: '#322d25', light: 0xffc777,
}

function standard(color: string, roughness: number, metalness = 0) {
  return new T.MeshStandardMaterial({ color, roughness, metalness, dithering: true })
}

function buildLantern(
  body: ModelBuilder,
  lamp: T.Material,
  frame: T.Material,
  hand: readonly [number, number, number],
) {
  const [x, y, z] = hand
  const centerY = y - 0.15
  body.box(lamp, [0.105, 0.135, 0.105], [x, centerY, z])
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      body.box(frame, [0.014, 0.17, 0.014], [x + sx * 0.058, centerY, z + sz * 0.058])
    }
  }
  body.box(frame, [0.155, 0.025, 0.155], [x, centerY + 0.085, z])
  body.box(frame, [0.155, 0.025, 0.155], [x, centerY - 0.085, z])
  body.box(frame, [0.115, 0.025, 0.115], [x, centerY + 0.105, z])
  body.torus(frame, 0.055, 0.01, [x, centerY + 0.12, z], [0, 0, 0], 6, 12, Math.PI)
  body.box(frame, [0.09, 0.018, 0.065], [x - 0.085, centerY - 0.102, z])
}

function addHand(
  body: ModelBuilder,
  material: T.Material,
  materialShade: T.Material,
  side: -1 | 1,
  wrist: readonly [number, number, number],
) {
  const handX = wrist[0] + side * 0.008
  const handY = wrist[1] - 0.09
  const handZ = wrist[2] + 0.025
  body.sphere(material, [0.08, 0.15, 0.06], [handX, handY, handZ], [0.1, 0, side * 0.04], 10, 6)
  for (const finger of [-1, 0, 1]) {
    body.segment(
      materialShade,
      [handX + finger * 0.019, handY - 0.04, handZ + 0.005],
      [handX + finger * 0.021, handY - 0.105, handZ + 0.012],
      0.012,
      6,
      2,
    )
  }
  body.segment(
    material,
    [handX - side * 0.032, handY + 0.03, handZ + 0.012],
    [handX - side * 0.048, handY - 0.04, handZ + 0.03],
    0.015,
    6,
    2,
  )
}

function buildHead(
  builder: ModelBuilder,
  materials: {
    skin: T.Material
    skinShade: T.Material
    hair: T.Material
    ink: T.Material
    hat: T.Material
  },
) {
  const { skin, skinShade, hair, ink, hat } = materials
  builder.sphere(skin, [0.25, 0.3, 0.24], [0, 0.17, 0.02], undefined, 14, 10)
  builder.sphere(skin, [0.19, 0.16, 0.19], [0, 0.075, 0.045], undefined, 12, 8)
  for (const side of [-1, 1]) {
    builder.sphere(skinShade, [0.04, 0.075, 0.03], [side * 0.128, 0.17, 0], undefined, 8, 6)
    builder.sphere(ink, [0.032, 0.022, 0.018], [side * 0.052, 0.185, 0.122], undefined, 8, 6)
    builder.segment(
      hair,
      [side * 0.03, 0.215, 0.119],
      [side * 0.078, 0.22, 0.108],
      0.008,
      5,
      2,
    )
  }
  builder.sphere(skinShade, [0.045, 0.075, 0.06], [0, 0.16, 0.135], undefined, 8, 6)
  builder.sphere(ink, [0.07, 0.012, 0.015], [0, 0.085, 0.135], undefined, 8, 4)
  builder.sphere(skin, [0.12, 0.03, 0.11], [0, 0.05, 0.05], undefined, 8, 4)

  builder.sphere(hair, [0.235, 0.12, 0.23], [0, 0.26, -0.015], undefined, 10, 6)
  builder.sphere(hat, [0.33, 0.22, 0.32], [0, 0.31, 0.01], undefined, 14, 8)
  builder.add(hat, new T.CylinderGeometry(0.205, 0.205, 0.024, 18), {
    position: [0, 0.228, 0.02],
    scale: [1, 1, 1.12],
  })
  builder.box(hat, [0.036, 0.032, 0.27], [0, 0.415, 0.01])
  builder.segment(hair, [-0.055, 0.105, 0.132], [0.055, 0.105, 0.132], 0.011, 6, 2)
  builder.segment(skinShade, [-0.065, 0.145, 0.128], [0.065, 0.145, 0.128], 0.012, 6, 2)
}

/** A stage survivor with a small work light. */
export function buildStageVisitor(scene: T.Scene, levelId: CampaignLevel): StageVisitorHandle | undefined {
  const npc = stageNpc(levelId)
  if (!npc) return undefined
  const theme = depotTheme
  const coat = standard(theme.coat, 0.92)
  const coatDark = standard(theme.coatDark, 0.94)
  const pants = standard(theme.pants, 0.9)
  const boots = standard(theme.boots, 0.82, 0.04)
  const skin = standard('#b89f82', 0.86)
  const skinShade = standard('#9e876e', 0.88)
  const hat = standard(theme.hat, 0.72, 0.08)
  const shirt = standard(theme.shirt, 0.9)
  const hair = standard(theme.hair, 0.92)
  const ink = standard('#241f19', 0.9)
  const glove = standard('#3a342a', 0.88)
  const reflective = standard('#d8d5c6', 0.55, 0.08)
  const lampMaterial = new T.MeshStandardMaterial({
    color: theme.light,
    emissive: theme.light,
    emissiveIntensity: 1.2,
    roughness: 0.5,
    dithering: true,
  })

  const body = createModelBuilder()

  for (const side of [-1, 1]) {
    body.sphere(boots, [0.15, 0.12, 0.28], [side * 0.105, 0.065, 0.045], undefined, 10, 6)
    body.box(ink, [0.15, 0.035, 0.29], [side * 0.105, 0.02, 0.045])
    body.segment(boots, [side * 0.105, 0.24, 0], [side * 0.105, 0.1, 0], 0.072, 8)
    const hip = [side * 0.105, 0.9, 0] as const
    const knee = [side * 0.11, 0.49, 0.018] as const
    const ankle = [side * 0.105, 0.26, 0] as const
    body.segment(pants, hip, knee, 0.08, 8)
    body.sphere(pants, [0.16, 0.16, 0.16], knee, undefined, 10, 6)
    body.segment(pants, knee, ankle, 0.064, 8)
  }

  body.sphere(pants, [0.34, 0.24, 0.24], [0, 0.91, 0], undefined, 10, 6)
  body.sphere(coatDark, [0.3, 0.22, 0.22], [0, 0.99, 0], undefined, 10, 6)
  body.sphere(coat, [0.38, 0.36, 0.25], [0, 1.1, 0], undefined, 12, 8)
  body.sphere(coat, [0.46, 0.42, 0.28], [0, 1.27, 0], undefined, 14, 10)
  body.sphere(coat, [0.44, 0.18, 0.28], [0, 0.93, 0], undefined, 12, 8)
  for (const side of [-1, 1]) {
    body.sphere(coat, [0.21, 0.2, 0.22], [side * 0.2, 1.35, 0], undefined, 10, 6)
    body.segment(coatDark, [side * 0.13, 1.46, 0.07], [side * 0.04, 1.41, 0.13], 0.032, 6, 2)
  }
  body.segment(coatDark, [0, 1.42, 0.13], [0, 0.98, 0.145], 0.018, 6, 2)

  const leftShoulder = [-0.23, 1.34, 0] as const
  const leftElbow = [-0.28, 1.07, 0.03] as const
  const leftWrist = [-0.27, 0.8, 0.1] as const
  body.segment(coat, leftShoulder, leftElbow, 0.062, 8)
  body.sphere(coat, [0.135, 0.135, 0.135], leftElbow, undefined, 10, 6)
  body.segment(coat, leftElbow, leftWrist, 0.052, 8)
  body.segment(coatDark, leftWrist, [-0.27, 0.77, 0.11], 0.055, 8, 2)
  addHand(body, glove, ink, -1, leftWrist)

  const rightShoulder = [0.23, 1.34, 0] as const
  const rightElbow = [0.28, 1.07, 0.05] as const
  const rightWrist = [0.31, 0.81, 0.14] as const
  body.segment(coat, rightShoulder, rightElbow, 0.062, 8)
  body.sphere(coat, [0.135, 0.135, 0.135], rightElbow, undefined, 10, 6)
  body.segment(coat, rightElbow, rightWrist, 0.052, 8)
  body.segment(coatDark, rightWrist, [0.313, 0.78, 0.15], 0.055, 8, 2)
  const handR: readonly [number, number, number] = [0.32, 0.69, 0.18]
  addHand(body, glove, ink, 1, rightWrist)
  buildLantern(body, lampMaterial, ink, handR)
  body.cylinder(skinShade, 0.057, 0.066, 0.15, [0, 1.48, 0.01], undefined, 10)

  const vest = standard(theme.hat, 0.72)
  for (const side of [-1, 1]) {
    body.sphere(vest, [0.17, 0.4, 0.055], [side * 0.095, 1.24, 0.132], undefined, 10, 6)
    body.box(reflective, [0.14, 0.03, 0.025], [side * 0.095, 1.17, 0.16])
    body.box(reflective, [0.14, 0.03, 0.025], [side * 0.095, 1.33, 0.16])
    body.segment(reflective, [side * 0.105, 1.43, 0.03], [side * 0.1, 1.4, 0.13], 0.018, 6, 2)
  }
  body.box(ink, [0.075, 0.1, 0.028], [0.12, 1.27, 0.162])
  body.box(shirt, [0.058, 0.082, 0.008], [0.12, 1.27, 0.18])

  const head = new T.Group()
  head.position.set(0, 1.44, 0)
  const headBuilder = createModelBuilder()
  buildHead(headBuilder, { skin, skinShade, hair, ink, hat })
  head.add(headBuilder.build({ castShadow: true, receiveShadow: true }))
  const group = new T.Group()
  group.position.set(npc.x, 0, npc.z)
  group.rotation.y = npc.yaw
  group.add(body.build({ castShadow: true, receiveShadow: true }), head)

  const light = new T.PointLight(theme.light, 0.5, 4.2, 1.8)
  const offset = new T.Vector3(handR[0], handR[1] - 0.15, handR[2] + 0.04)
    .applyAxisAngle(new T.Vector3(0, 1, 0), npc.yaw)
  light.position.set(npc.x + offset.x, offset.y, npc.z + offset.z)
  scene.add(light, group)

  return {
    group,
    update(time: number) {
      head.rotation.y = Math.sin(time * 0.42) * 0.09 + Math.sin(time * 0.17 + 1.1) * 0.035
      head.rotation.x = Math.sin(time * 0.31 + 0.5) * 0.018
      lampMaterial.emissiveIntensity = 1.2 + Math.sin(time * 2.7) * 0.1
      light.intensity = 0.5 + Math.sin(time * 2.7) * 0.035
    },
  }
}
