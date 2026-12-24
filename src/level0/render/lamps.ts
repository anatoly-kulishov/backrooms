import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { LampState } from '../world/procedural'

/** Local bounds of the procedural troffer around its placement point. */
export const LAMP_FIXTURE = {
  halfX: 0.62,
  halfZ: 0.285,
  bottomY: -0.069,
  topY: 0,
}

export function lampFixtureBox(
  x: number,
  y: number,
  z: number,
  scale = 1,
  target = new T.Box3(),
) {
  target.min.set(x - LAMP_FIXTURE.halfX * scale, y + LAMP_FIXTURE.bottomY * scale, z - LAMP_FIXTURE.halfZ * scale)
  target.max.set(x + LAMP_FIXTURE.halfX * scale, y + LAMP_FIXTURE.topY, z + LAMP_FIXTURE.halfZ * scale)
  return target
}

export type LampPlacement = {
  x: number
  y: number
  z: number
  state: LampState
  scale?: number
}
type LampDip = { x: number; z: number; amount: number }
export type LampLayer = {
  setChunk(key: string, items: readonly LampPlacement[], fade?: boolean): void
  removeChunk(key: string): void
  count(): number
  pulse(time: number, reduced?: boolean, dip?: LampDip): void
}

const CAPACITY = 1024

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

type LampRecord = {
  chunk: string
  item: LampPlacement
  bodySlot: number
  tubeSlot: number
  transition?: T.Vector4
}
type MeshEntries = {
  mesh: T.InstancedMesh
  entries: LampRecord[]
  dirty: Set<number>
  flicker?: T.InstancedBufferAttribute
  transition?: T.InstancedBufferAttribute
}

/** Incremental instanced fluorescent fixtures across authored core and streamed chunks. */
export function createLampLayer(scene: T.Scene): LampLayer {
  const lampTime = { value: 0 }
  const fadeClock = { value: 0 }
  const lampDip = { value: new T.Vector3() }
  function flickerMaterial(material: T.MeshStandardMaterial, amplitude: number) {
    material.onBeforeCompile = shader => {
      shader.uniforms.uLampTime = lampTime
      shader.uniforms.uFadeClock = fadeClock
      shader.uniforms.uLampDip = lampDip
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aFlicker;
          varying float vFlicker;
          attribute vec4 aFade;
          varying vec4 vFade;
          uniform vec3 uLampDip;
          varying float vLampDip;`,
        )
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vFlicker = aFlicker;
          vFade = aFade;
          vLampDip = distance(instanceMatrix[3].xz, uLampDip.xy) < 2.5 ? uLampDip.z : 0.;`)
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uLampTime;\nvarying float vFlicker;\nuniform float uFadeClock;\nvarying vec4 vFade;\nvarying float vLampDip;',
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float lampFlicker = 1.0 + sin(uLampTime * (5.5 + vFlicker * 3.5) + vFlicker * 37.0) * ${amplitude.toFixed(3)} + sin(uLampTime * (17.0 + vFlicker * 11.0) + vFlicker * 11.0) * ${(amplitude * 0.35).toFixed(3)};
           totalEmissiveRadiance *= max(0.35, lampFlicker);
           totalEmissiveRadiance = mix(vFade.rgb, totalEmissiveRadiance, smoothstep(0., 0.6, uFadeClock - vFade.w));
           totalEmissiveRadiance *= 1. - vLampDip;`,
        )
    }
    material.customProgramCacheKey = () => `lamp-flicker-${amplitude}`
    return material
  }
  const bodyMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.16,
    dithering: true,
  })
  const litMat = flickerMaterial(new T.MeshStandardMaterial({
    color: '#fff5dc',
    emissive: '#fff0c4',
    emissiveIntensity: 1.42,
    roughness: 0.35,
    metalness: 0,
    dithering: true,
  }), 0.11)
  const dimMat = flickerMaterial(new T.MeshStandardMaterial({
    color: '#dfd3b4',
    emissive: '#c5a367',
    emissiveIntensity: 0.38,
    roughness: 0.45,
    metalness: 0,
    dithering: true,
  }), 0.085)
  const deadMat = flickerMaterial(new T.MeshStandardMaterial({
    color: '#7b786c',
    emissive: '#1b1812',
    emissiveIntensity: 0.07,
    roughness: 0.48,
    metalness: 0.08,
    dithering: true,
  }), 0)
  const materials = { lit: litMat, dim: dimMat, dead: deadMat }
  const bodyGeo = buildBodyGeometry()
  const tubeGeo = buildTubeGeometry()
  const matrix = new T.Matrix4()

  function meshEntries(
    geo: T.BufferGeometry,
    material: T.Material,
    flicker = false,
  ): MeshEntries {
    let geometry = geo
    let attribute: T.InstancedBufferAttribute | undefined
    let transition: T.InstancedBufferAttribute | undefined
    if (flicker) {
      geometry = geo.clone()
      attribute = new T.InstancedBufferAttribute(new Float32Array(CAPACITY), 1)
      attribute.setUsage(T.DynamicDrawUsage)
      geometry.setAttribute('aFlicker', attribute)
      transition = new T.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4)
      transition.setUsage(T.DynamicDrawUsage)
      geometry.setAttribute('aFade', transition)
    }
    const mesh = new T.InstancedMesh(geometry, material, CAPACITY)
    mesh.count = 0
    mesh.visible = false
    mesh.frustumCulled = true
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    return { mesh, entries: [], dirty: new Set(), flicker: attribute, transition }
  }

  const bodies = meshEntries(bodyGeo, bodyMat)
  const tubes: Record<LampState, MeshEntries> = {
    lit: meshEntries(tubeGeo, litMat, true),
    dim: meshEntries(tubeGeo, dimMat, true),
    dead: meshEntries(tubeGeo, deadMat, true),
  }
  const chunkRecords = new Map<string, LampRecord[]>()
  let warned = false

  function write(target: MeshEntries, slot: number, item: LampPlacement) {
    const scale = item.scale ?? 1
    matrix.makeScale(scale, scale, scale)
    matrix.setPosition(item.x, item.y, item.z)
    target.mesh.setMatrixAt(slot, matrix)
    if (target.flicker) {
      const raw = Math.sin(item.x * 12.9898 + item.z * 78.233) * 43758.5453
      target.flicker.setX(slot, raw - Math.floor(raw))
      const fade = target.entries[slot].transition
      target.transition?.setXYZW(slot, fade?.x ?? 0, fade?.y ?? 0, fade?.z ?? 0, fade?.w ?? -1)
    }
    target.dirty.add(slot)
  }

  function flush(target: MeshEntries) {
    const count = target.entries.length
    target.mesh.count = count
    target.mesh.visible = count > 0
    if (count > 0) {
      target.mesh.computeBoundingSphere()
      if (target.dirty.size) {
        const attribute = target.mesh.instanceMatrix
        for (const slot of target.dirty) {
          if (slot < count) {
            attribute.addUpdateRange(slot * 16, 16)
            target.flicker?.addUpdateRange(slot, 1)
            target.transition?.addUpdateRange(slot * 4, 4)
          }
        }
        attribute.needsUpdate = true
        if (target.flicker) target.flicker.needsUpdate = true
        if (target.transition) target.transition.needsUpdate = true
      }
    }
    target.dirty.clear()
  }

  function flushTargets(touched: Set<MeshEntries>) {
    for (const target of touched) flush(target)
  }

  function removeRecord(record: LampRecord, touched: Set<MeshEntries>) {
    const bodySlot = record.bodySlot
    const lastBody = bodies.entries.pop()
    if (lastBody) {
      if (lastBody !== record) {
        bodies.entries[bodySlot] = lastBody
        lastBody.bodySlot = bodySlot
        write(bodies, bodySlot, lastBody.item)
      }
      touched.add(bodies)
    }
    record.bodySlot = -1

    const tube = tubes[record.item.state]
    const tubeSlot = record.tubeSlot
    const lastTube = tube.entries.pop()
    if (lastTube) {
      if (lastTube !== record) {
        tube.entries[tubeSlot] = lastTube
        lastTube.tubeSlot = tubeSlot
        write(tube, tubeSlot, lastTube.item)
      }
      touched.add(tube)
    }
    record.tubeSlot = -1
  }

  function removeChunkRecords(key: string, touched: Set<MeshEntries>) {
    const records = chunkRecords.get(key)
    if (!records) return false
    for (const record of [...records]) removeRecord(record, touched)
    chunkRecords.delete(key)
    return true
  }

  function removeChunk(key: string) {
    const touched = new Set<MeshEntries>()
    if (!removeChunkRecords(key, touched)) return
    flushTargets(touched)
  }

  function setChunk(key: string, items: readonly LampPlacement[], fade = false) {
    const touched = new Set<MeshEntries>()
    const previous = fade ? chunkRecords.get(key) : undefined
    removeChunkRecords(key, touched)
    const records: LampRecord[] = []
    for (const item of items) {
      if (bodies.entries.length >= CAPACITY) {
        if (!warned) {
          warned = true
          console.warn('Lamp instance capacity reached')
        }
        break
      }
      const tube = tubes[item.state]
      const record: LampRecord = {
        chunk: key,
        item,
        bodySlot: bodies.entries.length,
        tubeSlot: tube.entries.length,
      }
      const old = previous?.[records.length]
      if (old && old.item.x === item.x && old.item.z === item.z) {
        record.transition = old.transition
        if (old.item.state !== item.state) {
          const from = materials[old.item.state]
          const c = from.emissive.clone().multiplyScalar(from.emissiveIntensity)
          record.transition = new T.Vector4(c.r, c.g, c.b, fadeClock.value)
        }
      }
      bodies.entries.push(record)
      write(bodies, record.bodySlot, item)
      touched.add(bodies)
      tube.entries.push(record)
      write(tube, record.tubeSlot, item)
      touched.add(tube)
      records.push(record)
    }
    chunkRecords.set(key, records)
    flushTargets(touched)
  }

  function count() {
    return bodies.entries.length
  }

  function pulse(seconds: number, reduced = false, dip?: LampDip) {
    if (dip && !reduced) lampDip.value.set(dip.x, dip.z, dip.amount)
    else lampDip.value.z = 0
    const time = reduced ? 0 : seconds
    fadeClock.value = seconds
    lampTime.value = time
    litMat.emissiveIntensity = 1.3 + Math.sin(time * 2.3) * 0.012
    dimMat.emissiveIntensity = 0.4 + Math.sin(time * 1.7) * 0.01
  }

  return { setChunk, removeChunk, count, pulse }
}
