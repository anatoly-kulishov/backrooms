import * as T from 'three'
import type { CopyKey } from '../app/i18n'
import type { CampaignLevel } from '../shared/run-report'

export type StageNpc = {
  id: string
  x: number
  z: number
  yaw: number
  radius: number
  lines: readonly CopyKey[]
}

const X = -1.55
const Z = 1.55

/** One surviving wanderer in the starter room of every campaign stage. */
export const STAGE_NPCS: Partial<Record<CampaignLevel, StageNpc>> = {
  level1: {
    id: 'stage-npc-eli', x: X, z: Z, yaw: Math.atan2(-X, -Z), radius: 2.4,
    lines: ['stageNpcLevel1Line1', 'stageNpcLevel1Line2', 'stageNpcLevel1Line3'],
  },
  level2: {
    id: 'stage-npc-sana', x: X, z: Z, yaw: Math.atan2(-X, -Z), radius: 2.4,
    lines: ['stageNpcLevel2Line1', 'stageNpcLevel2Line2', 'stageNpcLevel2Line3'],
  },
  poolrooms: {
    id: 'stage-npc-diver', x: X, z: Z, yaw: Math.atan2(-X, -Z), radius: 2.4,
    lines: ['stageNpcPoolLine1', 'stageNpcPoolLine2', 'stageNpcPoolLine3'],
  },
  level3: {
    id: 'stage-npc-tomas', x: X, z: Z, yaw: Math.atan2(-X, -Z), radius: 2.4,
    lines: ['stageNpcLevel3Line1', 'stageNpcLevel3Line2', 'stageNpcLevel3Line3'],
  },
  level4: {
    id: 'stage-npc-vera', x: X, z: Z, yaw: Math.atan2(-X, -Z), radius: 2.4,
    lines: ['stageNpcLevel4Line1', 'stageNpcLevel4Line2', 'stageNpcLevel4Line3'],
  },
}

export function stageNpc(levelId: CampaignLevel) {
  return STAGE_NPCS[levelId]
}

function box(parent: T.Object3D, w: number, h: number, d: number, material: T.Material, x: number, y: number, z: number) {
  const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

/** A stage survivor with a small work light. */
export function buildStageVisitor(scene: T.Scene, levelId: CampaignLevel) {
  const npc = stageNpc(levelId)
  if (!npc) return
  const palettes: Record<string, { coat: string; hat: string; legs: string; light: number }> = {
    level1: { coat: '#394942', hat: '#d7a244', legs: '#282b2c', light: 0xffc777 },
    level2: { coat: '#3d5359', hat: '#cfd4cb', legs: '#252a2b', light: 0x9ff4e2 },
    poolrooms: { coat: '#1f4650', hat: '#8fc6c8', legs: '#1b2427', light: 0x8fe4ec },
    level3: { coat: '#50403a', hat: '#d27f45', legs: '#262424', light: 0xffb06a },
    level4: { coat: '#3f4a45', hat: '#b8c4a8', legs: '#232725', light: 0xd8e7c8 },
  }
  const palette = palettes[levelId] ?? palettes.level1
  const coat = new T.MeshStandardMaterial({ color: palette.coat, roughness: 0.92, metalness: 0 })
  const legs = new T.MeshStandardMaterial({ color: palette.legs, roughness: 0.9, metalness: 0 })
  const skin = new T.MeshStandardMaterial({ color: '#b89f82', roughness: 0.86, metalness: 0 })
  const hat = new T.MeshStandardMaterial({ color: palette.hat, roughness: 0.72, metalness: 0.08 })
  const ink = new T.MeshStandardMaterial({ color: '#241f19', roughness: 0.9, metalness: 0 })
  const group = new T.Group()
  group.position.set(npc.x, 0, npc.z)
  group.rotation.y = npc.yaw
  box(group, 0.17, 0.82, 0.19, legs, -0.11, 0.41, 0)
  box(group, 0.17, 0.82, 0.19, legs, 0.11, 0.41, 0)
  box(group, 0.44, 0.64, 0.25, coat, 0, 1.13, 0)
  box(group, 0.13, 0.6, 0.14, coat, -0.29, 1.09, 0.02)
  box(group, 0.13, 0.6, 0.14, coat, 0.29, 1.09, 0.02)
  const neck = new T.Mesh(new T.CylinderGeometry(0.055, 0.06, 0.12, 8), skin)
  neck.position.set(0, 1.48, 0)
  group.add(neck)
  const head = new T.Mesh(new T.SphereGeometry(0.14, 14, 10), skin)
  head.position.set(0, 1.63, 0)
  head.scale.set(0.9, 1.1, 0.92)
  group.add(head)
  const cap = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 0.09, 14), hat)
  cap.position.set(0, 1.76, 0)
  group.add(cap)
  box(group, 0.27, 0.028, 0.16, hat, 0, 1.72, 0.12)
  for (const side of [-1, 1]) {
    const eye = new T.Mesh(new T.SphereGeometry(0.017, 8, 6), ink)
    eye.position.set(side * 0.052, 1.65, 0.12)
    eye.scale.set(1.3, 0.7, 0.5)
    group.add(eye)
  }
  box(group, 0.06, 0.012, 0.012, ink, 0, 1.57, 0.12)
  box(group, 0.3, 0.24, 0.22, legs, 0.44, 0.12, 0.12)
  const lamp = box(group, 0.16, 0.16, 0.16,
    new T.MeshStandardMaterial({ color: palette.light, emissive: palette.light, emissiveIntensity: 1.2, roughness: 0.5 }),
    0.44, 0.34, 0.12)
  lamp.userData.ownedMaterial = true
  const light = new T.PointLight(palette.light, 0.5, 4.2, 1.8)
  light.position.set(npc.x + 0.34, 0.62, npc.z + 0.28)
  scene.add(light)
  group.traverse(object => {
    if (!(object instanceof T.Mesh)) return
    object.castShadow = true
    object.receiveShadow = true
  })
  scene.add(group)
}
