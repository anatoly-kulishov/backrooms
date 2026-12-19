import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { LampState } from './level0-procedural'

export type LampPlacement = {
  x: number
  y: number
  z: number
  state: LampState
  scale?: number
}
export type LampLayer = {
  update(items: readonly LampPlacement[]): void
  pulse(time: number): void
}

function paint(geo: T.BufferGeometry, color: string) {
  const c = new T.Color(color)
  const count = geo.getAttribute('position').count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r
    colors[i * 3 + 1] = c.g
    colors[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  return geo
}

function boxPart(
  w: number, h: number, d: number,
  x: number, y: number, z: number,
  color: string,
) {
  const geo = new T.BoxGeometry(w, h, d)
  geo.translate(x, y, z)
  return paint(geo, color)
}

function cylinderPart(
  radius: number, length: number,
  axis: 'x' | 'y' | 'z',
  x: number, y: number, z: number,
  color: string, segments = 10,
) {
  const geo = new T.CylinderGeometry(radius, radius, length, segments)
  if (axis === 'x') geo.rotateZ(Math.PI / 2)
  else if (axis === 'z') geo.rotateX(Math.PI / 2)
  geo.translate(x, y, z)
  return paint(geo, color)
}

/** Aged louvered troffer: frame, reflector pan, sockets, egg-crate and screws. */
function buildBodyGeometry() {
  const frame = '#bdb59b'
  const frameDark = '#9e977e'
  const pan = '#8b876f'
  const housing = '#666253'
  const socket = '#d0c9ad'
  const screw = '#4f4c40'
  const parts: T.BufferGeometry[] = [
    boxPart(1.24, .028, .06, 0, -.014, .255, frame),
    boxPart(1.24, .028, .06, 0, -.014, -.255, frame),
    boxPart(.06, .028, .45, .59, -.014, 0, frame),
    boxPart(.06, .028, .45, -.59, -.014, 0, frame),
    boxPart(1.14, .014, .47, 0, -.012, 0, pan),
    boxPart(1.14, .05, .02, 0, -.03, .232, housing),
    boxPart(1.14, .05, .02, 0, -.03, -.232, housing),
    boxPart(.02, .05, .45, .565, -.03, 0, housing),
    boxPart(.02, .05, .45, -.565, -.03, 0, housing),
    boxPart(1.12, .024, .016, 0, -.057, 0, frameDark),
    boxPart(1.12, .024, .016, 0, -.057, .226, frameDark),
    boxPart(1.12, .024, .016, 0, -.057, -.226, frameDark),
  ]
  for (const x of [-.49, -.35, -.21, -.07, .07, .21, .35, .49]) {
    parts.push(boxPart(.016, .024, .452, x, -.057, 0, frameDark))
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(boxPart(.06, .05, .066, sx * .515, -.032, sz * .115, socket))
      parts.push(cylinderPart(.012, .008, 'y', sx * .586, -.032, sz * .252, screw, 8))
    }
  }
  const merged = mergeGeometries(parts, false)
  parts.forEach(part => part.dispose())
  if (!merged) throw new Error('Cannot build lamp fixture')
  return merged
}

function buildTubeGeometry() {
  const parts: T.BufferGeometry[] = []
  for (const z of [-.115, .115]) {
    const geo = new T.CylinderGeometry(.016, .016, 1.02, 10)
    geo.rotateZ(Math.PI / 2)
    geo.translate(0, -.028, z)
    parts.push(geo)
  }
  const merged = mergeGeometries(parts, false)
  parts.forEach(part => part.dispose())
  if (!merged) throw new Error('Cannot build lamp tubes')
  return merged
}

/** Instanced fluorescent fixtures across authored core and streamed chunks. */
export function createLampLayer(scene: T.Scene): LampLayer {
  const CAPACITY = 1024
  const bodyMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.16,
  })
  const litMat = new T.MeshStandardMaterial({
    color: '#fff5dc',
    emissive: '#fff0c4',
    emissiveIntensity: 1.32,
    roughness: 0.35,
    metalness: 0,
  })
  const dimMat = new T.MeshStandardMaterial({
    color: '#dfd3b4',
    emissive: '#c5a367',
    emissiveIntensity: 0.42,
    roughness: 0.45,
    metalness: 0,
  })
  const deadMat = new T.MeshStandardMaterial({
    color: '#7b786c',
    emissive: '#1b1812',
    emissiveIntensity: 0.07,
    roughness: 0.48,
    metalness: 0.08,
  })
  const bodyGeo = buildBodyGeometry()
  const tubeGeo = buildTubeGeometry()
  const bodies = new T.InstancedMesh(bodyGeo, bodyMat, CAPACITY)
  bodies.count = 0
  bodies.visible = false
  bodies.frustumCulled = false
  bodies.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(bodies)
  const tubes: Record<LampState, T.InstancedMesh> = {
    lit: new T.InstancedMesh(tubeGeo, litMat, CAPACITY),
    dim: new T.InstancedMesh(tubeGeo, dimMat, CAPACITY),
    dead: new T.InstancedMesh(tubeGeo, deadMat, CAPACITY),
  }
  for (const mesh of Object.values(tubes)) {
    mesh.count = 0
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
  }
  const matrix = new T.Matrix4()

  function update(items: readonly LampPlacement[]) {
    const counts: Record<LampState, number> = { lit: 0, dim: 0, dead: 0 }
    let total = 0
    for (const item of items) {
      if (total >= CAPACITY) break
      const scale = item.scale ?? 1
      matrix.makeScale(scale, scale, scale)
      matrix.setPosition(item.x, item.y, item.z)
      bodies.setMatrixAt(total, matrix)
      const index = counts[item.state]
      if (index < CAPACITY) tubes[item.state].setMatrixAt(index, matrix)
      counts[item.state] = index + 1
      total++
    }
    bodies.count = total
    bodies.visible = total > 0
    if (total > 0) bodies.instanceMatrix.needsUpdate = true
    for (const state of ['lit', 'dim', 'dead'] as const) {
      const mesh = tubes[state]
      mesh.count = Math.min(counts[state], CAPACITY)
      mesh.visible = mesh.count > 0
      if (mesh.count > 0) mesh.instanceMatrix.needsUpdate = true
    }
  }

  function pulse(time: number) {
    litMat.emissiveIntensity = 1.3 + Math.sin(time * 21.7) * 0.035 + Math.sin(time * 2.3) * 0.025
    dimMat.emissiveIntensity = 0.4 + Math.sin(time * 5.1) * 0.035
  }

  return { update, pulse }
}
