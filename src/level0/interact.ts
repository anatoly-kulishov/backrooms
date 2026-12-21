import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { CopyKey } from '../app/i18n'
import { reducedFlashes } from '../app/comfort'
import { crtCrate, level0Switches, radioCrate, wallPlatePoint } from './props'
import type { StagePlan } from './stage-plan'
import { stageLabels } from './stage-run'
import { dialDisplay, Tuner } from './tuning'
import { CELL } from './plan'
import { MODEL_ANISOTROPY, tuneTexture } from '../engine/render/materials'
import { LEVEL0_LORE, REALITY_EXIT, REALITY_EXIT_ID, TRUTH_LORE_IDS, loreInteractId } from './lore'
import { stageNpc } from './visitors'
import { STAGE_RETURN, STAGE_RETURN_ID } from './stage-return'
import { createModelBuilder } from './model-builder'

export const STORY_CRT = 'story-crt'
export const VOICE = 'story-voice'
export const STOP = 'switch-stop'

export type InteractId = string
export type InteractCue = 'tune' | 'click' | 'signal' | 'fault'
export type InteractKind = 'radio' | 'crt' | 'switch' | 'device' | 'voice' | 'lore' | 'exit' | 'npc'
export type FarCrtRequest = {
  id: InteractId
  x: number
  y: number
  z: number
  yaw: number
  tiltX?: number
  tiltZ?: number
}
export type InteractResult = {
  id: InteractId
  kind: InteractKind
  on: boolean
  cue: InteractCue
  message: CopyKey
  x: number
  y: number
  z: number
  cell?: [number, number]
}

type Spot = {
  id: InteractId
  kind: InteractKind
  label: CopyKey
  x: number
  y: number
  z: number
  radius: number
  cell?: [number, number]
  faulty?: boolean
}

/** Static snow and scanlines shared by CRT screens. */
function crtScreenTexture() {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 96
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.fillStyle = '#07130c'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (let y = 0; y < canvas.height; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(154, 214, 174, 0.22)' : 'rgba(0, 0, 0, 0.28)'
    ctx.fillRect(0, y, canvas.width, 2)
  }
  let seed = 1337
  for (let i = 0; i < 520; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    const x = seed % canvas.width
    seed = (seed * 1664525 + 1013904223) >>> 0
    const y = seed % canvas.height
    seed = (seed * 1664525 + 1013904223) >>> 0
    ctx.fillStyle = `rgba(180, 232, 198, ${0.08 + (seed % 30) / 100})`
    ctx.fillRect(x, y, 1 + (seed % 2), 1)
  }
  const gradient = ctx.createRadialGradient(64, 48, 12, 64, 48, 76)
  gradient.addColorStop(0, 'rgba(0,0,0,0)')
  gradient.addColorStop(1, 'rgba(0,0,0,0.72)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const texture = new T.CanvasTexture(canvas)
  tuneTexture(texture, { srgb: true, anisotropy: MODEL_ANISOTROPY, repeat: true })
  return texture
}

export type InteractOptions = {
  stage?: StagePlan
  voice?: { x: number; z: number }
  /** Forward the powered state to the instanced furniture screen shader. */
  setCrtPower?: (x: number, y: number, z: number, on: boolean) => void
}

/** Two inspectable props in the start room: a portable radio and a CRT. */
export function buildLevel0Interactables(scene: T.Scene, options: InteractOptions = {}) {
  const wood = new T.MeshStandardMaterial({ color: '#7b6240', roughness: 0.86, metalness: 0.02 })
  const woodDark = new T.MeshStandardMaterial({ color: '#5f4a30', roughness: 0.9, metalness: 0.02 })
  const plastic = new T.MeshStandardMaterial({ color: '#302e27', roughness: 0.72, metalness: 0.06 })
  const metal = new T.MeshStandardMaterial({ color: '#8a8370', roughness: 0.48, metalness: 0.4 })
  const grille = new T.MeshStandardMaterial({ color: '#15140f', roughness: 0.82, metalness: 0.12 })
  const led = new T.MeshStandardMaterial({
    color: '#4b140d',
    emissive: '#e04a25',
    emissiveIntensity: 0.08,
    roughness: 0.5,
  })
  const antenna = new T.MeshStandardMaterial({ color: '#b5af9c', roughness: 0.35, metalness: 0.65 })
  const woodLight = new T.MeshStandardMaterial({ color: '#8c7046', roughness: 0.82, metalness: 0.02 })
  const metalDark = new T.MeshStandardMaterial({ color: '#35342e', roughness: 0.52, metalness: 0.4 })
  const panel = new T.MeshStandardMaterial({ color: '#4d473b', roughness: 0.66, metalness: 0.06 })
  const plasticLight = new T.MeshStandardMaterial({ color: '#454137', roughness: 0.64, metalness: 0.05 })
  const paperLabel = new T.MeshStandardMaterial({ color: '#c9c0a4', roughness: 0.9, metalness: 0 })
  const screenMap = crtScreenTexture()
  const screenMaterial = (emit: number) => new T.MeshStandardMaterial({
    ...(screenMap ? { map: screenMap, emissiveMap: screenMap } : {}),
    color: screenMap ? '#8fb79b' : '#0b100d',
    emissive: '#7fa68a',
    emissiveIntensity: emit,
    roughness: 0.25,
    metalness: 0.08,
    dithering: true,
  })
  const screen = screenMaterial(0)

  function shadow<T extends T.Object3D>(group: T) {
    group.traverse(obj => {
      if (!(obj instanceof T.Mesh)) return
      obj.castShadow = !(Array.isArray(obj.material) ? obj.material[0] : obj.material).transparent
      obj.receiveShadow = true
    })
    return group
  }

  function crate(w: number, h: number, d: number) {
    const b = createModelBuilder()
    b.add(wood, new RoundedBoxGeometry(w - 0.02, h - 0.02, d - 0.02, 2, 0.024), {
      position: [0, h / 2, 0],
    })
    for (const y of [0.06, h - 0.06]) {
      for (const side of [-1, 1]) {
        b.box(woodDark, [w + 0.012, 0.072, 0.036], [0, y, side * (d / 2 + 0.004)])
        b.box(woodDark, [0.036, 0.072, d + 0.012], [side * (w / 2 + 0.004), y, 0])
      }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      b.box(woodLight, [0.054, h - 0.085, 0.054], [sx * (w / 2 - 0.004), h / 2, sz * (d / 2 - 0.004)])
    }
    for (const sz of [-1, 1]) {
      const length = Math.hypot(w - 0.17, h - 0.21)
      const angle = Math.atan2(h - 0.21, w - 0.17) * sz
      b.add(woodLight, new T.BoxGeometry(length, 0.055, 0.022), {
        position: [0, h / 2, sz * (d / 2 + 0.012)],
        rotation: [0, 0, angle],
      })
    }
    for (const side of [-1, 1]) {
      for (const y of [h * 0.3, h * 0.7]) {
        b.box(woodDark, [w - 0.03, 0.012, 0.01], [0, y, side * (d / 2 + 0.006)])
      }
      b.torus(metalDark, 0.052, 0.011, [side * (w / 2 + 0.015), h * 0.62, 0], [0, Math.PI / 2, 0], 6, 12, Math.PI)
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0.06, h - 0.06]) {
      b.sphere(metalDark, [0.024, 0.024, 0.014], [sx * (w / 2 - 0.09), y, sz * (d / 2 + 0.028)], undefined, 6, 4)
    }
    b.box(paperLabel, [0.16, 0.11, 0.008], [w * 0.18, h * 0.58, d / 2 + 0.014])
    b.box(metalDark, [0.105, 0.012, 0.006], [w * 0.18, h * 0.58 + 0.018, d / 2 + 0.02])
    b.box(metalDark, [0.08, 0.012, 0.006], [w * 0.18, h * 0.58 - 0.008, d / 2 + 0.02])
    return shadow(b.build({ castShadow: true, receiveShadow: true }))
  }

  function place(group: T.Group, x: number, z: number, y: number) {
    group.position.set(x, y, z)
    group.rotation.y = Math.atan2(-x, -z)
    if (!options.stage) scene.add(group)
  }

  // Radio on the south-west crate.
  const radio = new T.Group()
  const rb = createModelBuilder()
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    rb.cylinder(metalDark, 0.018, 0.022, 0.024, [sx * 0.16, 0.012, sz * 0.065], undefined, 10)
  }
  rb.add(plastic, new RoundedBoxGeometry(0.42, 0.21, 0.2, 3, 0.028), { position: [0, 0.125, 0] })
  rb.add(panel, new RoundedBoxGeometry(0.39, 0.17, 0.02, 2, 0.015), { position: [0, 0.125, 0.104] })
  for (const sx of [-1, 1]) rb.box(metalDark, [0.024, 0.04, 0.032], [sx * 0.11, 0.245, -0.02])
  rb.box(metalDark, [0.26, 0.026, 0.038], [0, 0.27, -0.02])
  rb.sphere(metal, [0.032, 0.032, 0.012], [-0.105, 0.13, 0.12], undefined, 10, 6)
  rb.torus(metalDark, 0.031, 0.006, [0.1, 0.1, 0.125], undefined, 6, 16)
  for (const x of [0.06, 0.095, 0.13]) rb.box(panel, [0.026, 0.014, 0.012], [x, 0.054, 0.119])
  rb.box(metalDark, [0.022, 0.006, 0.012], [0.155, 0.193, 0.12])
  radio.add(rb.build({ castShadow: true, receiveShadow: true }))

  const radioGrille = new T.Mesh(new T.CircleGeometry(0.064, 20), grille)
  radioGrille.position.set(-0.105, 0.13, 0.117)
  radio.add(radioGrille)
  for (let i = -3; i <= 3; i++) {
    const bar = new T.Mesh(new T.BoxGeometry(0.012, 0.105, 0.006), metal)
    bar.position.set(-0.105 + i * 0.016, 0.13, 0.121)
    radio.add(bar)
  }
  const dial = new T.Mesh(new T.CylinderGeometry(0.028, 0.03, 0.024, 16), metal)
  dial.rotation.x = Math.PI / 2
  dial.position.set(0.1, 0.1, 0.122)
  radio.add(dial)
  const dialCap = new T.Mesh(new T.CylinderGeometry(0.017, 0.017, 0.006, 12), metalDark)
  dialCap.rotation.x = Math.PI / 2
  dialCap.position.set(0.1, 0.1, 0.136)
  radio.add(dialCap)
  const smallKnob = new T.Mesh(new T.CylinderGeometry(0.015, 0.017, 0.02, 12), metalDark)
  smallKnob.rotation.x = Math.PI / 2
  smallKnob.position.set(0.17, 0.1, 0.12)
  radio.add(smallKnob)
  const radioLed = new T.Mesh(new T.SphereGeometry(0.011, 8, 6), led)
  radioLed.position.set(0.175, 0.16, 0.12)
  radio.add(radioLed)
  const radioAerial = new T.Group()
  radioAerial.position.set(0.18, 0.235, -0.06)
  radioAerial.rotation.z = -0.22
  radioAerial.rotation.x = -0.12
  const aerialBase = new T.Mesh(new T.CylinderGeometry(0.014, 0.016, 0.03, 10), metalDark)
  aerialBase.position.y = 0.015
  const aerialLower = new T.Mesh(new T.CylinderGeometry(0.007, 0.008, 0.22, 8), antenna)
  aerialLower.position.y = 0.14
  const aerialUpper = new T.Mesh(new T.CylinderGeometry(0.0045, 0.006, 0.22, 8), antenna)
  aerialUpper.position.y = 0.36
  const aerialTip = new T.Mesh(new T.SphereGeometry(0.011, 8, 6), metal)
  aerialTip.position.y = 0.475
  radioAerial.add(aerialBase, aerialLower, aerialUpper, aerialTip)
  radio.add(radioAerial)
  const radioCrateGroup = crate(radioCrate.w, radioCrate.h, radioCrate.d)
  place(radioCrateGroup, radioCrate.x, radioCrate.z, 0)
  place(radio, radioCrate.x, radioCrate.z, radioCrate.h)
  shadow(radio)

  // CRT on the south-east crate.
  const crt = new T.Group()
  const cb = createModelBuilder()
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    cb.box(metalDark, [0.085, 0.036, 0.085], [sx * 0.21, 0.018, sz * 0.13])
  }
  cb.add(plastic, new RoundedBoxGeometry(0.62, 0.44, 0.44, 3, 0.045), { position: [0, 0.24, 0] })
  cb.add(plastic, new RoundedBoxGeometry(0.46, 0.33, 0.28, 3, 0.05), { position: [0, 0.26, -0.3] })
  for (let i = -2; i <= 2; i++) cb.box(grille, [0.22, 0.008, 0.012], [0, 0.463, -0.13 + i * 0.038])
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
    cb.box(grille, [0.012, 0.012, 0.11], [side * 0.312, 0.15 + i * 0.035, -0.04])
  }
  cb.add(plasticLight, new RoundedBoxGeometry(0.54, 0.38, 0.05, 3, 0.045), { position: [-0.015, 0.25, 0.218] })
  cb.add(grille, new RoundedBoxGeometry(0.47, 0.31, 0.02, 2, 0.035), { position: [-0.04, 0.25, 0.242] })
  cb.box(panel, [0.068, 0.31, 0.018], [0.255, 0.25, 0.226])
  cb.box(paperLabel, [0.09, 0.026, 0.006], [0.095, 0.074, 0.246])
  for (const y of [0.27, 0.225]) cb.box(panel, [0.036, 0.014, 0.012], [0.255, y, 0.239])
  crt.add(cb.build({ castShadow: true, receiveShadow: true }))
  const crtScreen = new T.Mesh(new T.PlaneGeometry(0.42, 0.275), screen)
  crtScreen.position.set(-0.035, 0.252, 0.255)
  crt.add(crtScreen)
  for (const y of [0.32, 0.18]) {
    const knob = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.022, 14), metal)
    knob.rotation.x = Math.PI / 2
    knob.position.set(0.255, y, 0.242)
    crt.add(knob)
    const cap = new T.Mesh(new T.CylinderGeometry(0.01, 0.01, 0.006, 10), metalDark)
    cap.rotation.x = Math.PI / 2
    cap.position.set(0.255, y, 0.255)
    crt.add(cap)
  }
  const crtAerial = new T.Group()
  crtAerial.position.set(-0.14, 0.46, -0.22)
  const leftRod = new T.Mesh(new T.CylinderGeometry(0.004, 0.006, 0.42, 6), antenna)
  leftRod.position.set(-0.07, 0.19, 0)
  leftRod.rotation.z = 0.38
  leftRod.rotation.x = -0.18
  const rightRod = new T.Mesh(new T.CylinderGeometry(0.004, 0.006, 0.36, 6), antenna)
  rightRod.position.set(0.075, 0.16, 0)
  rightRod.rotation.z = -0.34
  rightRod.rotation.x = -0.12
  const aerialFoot = new T.Mesh(new T.SphereGeometry(0.04, 10, 6), metalDark)
  crtAerial.add(leftRod, rightRod, aerialFoot)
  crt.add(crtAerial)
  const crtLight = new T.PointLight(0x9fc8ad, 0, 3.6, 1.8)
  crtLight.position.set(-0.035, 0.3, 0.46)
  crt.add(crtLight)
  const crtCrateGroup = crate(crtCrate.w, crtCrate.h, crtCrate.d)
  place(crtCrateGroup, crtCrate.x, crtCrate.z, 0)
  place(crt, crtCrate.x, crtCrate.z, crtCrate.h)
  shadow(crt)
  const tuner = new Tuner()
  const showDial = !options.stage ? dialDisplay(radio, 0.14, 0.044, 0.08, 0.16, 0.122) : undefined
  const showSymbol = !options.stage ? dialDisplay(crt, 0.25, 0.23, -0.035, 0.252, 0.257) : undefined

  const stageVisitor = options.stage ? stageNpc(options.stage.id) : undefined
  const spots: Spot[] = options.stage ? [
    ...options.stage.actions.map(item => ({
      ...item, kind: 'device' as const, label: stageLabels[item.id], radius: 2.4,
    })),
    ...(stageVisitor ? [{
      id: stageVisitor.id, kind: 'npc' as const, label: 'talkSurvivor' as const,
      x: stageVisitor.x, y: 1.35, z: stageVisitor.z, radius: stageVisitor.radius,
    }] : []),
    {
      id: STAGE_RETURN_ID, kind: 'exit' as const, label: 'useRealityExit' as const,
      x: STAGE_RETURN.x, y: STAGE_RETURN.y, z: STAGE_RETURN.z, radius: STAGE_RETURN.radius,
    },
  ] : [
    {
      id: 'radio',
      kind: 'radio',
      label: 'useRadio',
      x: radioCrate.x,
      y: radioCrate.h + 0.14,
      z: radioCrate.z,
      radius: 2.3,
    },
    {
      id: 'crt',
      kind: 'crt',
      label: 'useCrt',
      x: crtCrate.x,
      y: crtCrate.h + 0.22,
      z: crtCrate.z,
      radius: 2.4,
    },
    ...level0Switches.map((item): Spot => {
      const point = wallPlatePoint(item.x, item.y, item.z, item.axis)
      return {
        id: item.id,
        kind: item.faulty ? 'device' : 'switch',
        label: item.id === STOP ? 'useStop' : 'useSwitch',
        x: point.x,
        y: point.y,
        z: point.z,
        radius: 2.1,
        cell: item.cell,
        faulty: item.faulty,
      }
    }),
    ...LEVEL0_LORE.map((item): Spot => ({
      id: loreInteractId(item.id),
      kind: 'lore',
      label: item.label,
      x: item.x,
      y: item.y,
      z: item.z,
      radius: item.radius,
    })),
    {
      id: REALITY_EXIT_ID,
      kind: 'exit',
      label: 'useRealityExit',
      x: REALITY_EXIT.x,
      y: REALITY_EXIT.y,
      z: REALITY_EXIT.z,
      radius: REALITY_EXIT.radius,
    },
  ]
  if (options.voice) spots.push({
    id: VOICE, kind: 'voice', label: 'useVoice', x: options.voice.x, y: 1.35,
    z: options.voice.z, radius: 2.2,
  })
  const state: Record<string, boolean> = { radio: false, crt: false }
  const circuits = new Map<string, boolean>()

  function circuitOn(cell: [number, number]) {
    return circuits.get(`${cell[0]},${cell[1]}`) !== false
  }
  type DynamicCrt = {
    spot: Spot
    group: T.Group
    light: T.PointLight
    base: { x: number; y: number; z: number }
  }
  const dynamicCrts = new Map<InteractId, DynamicCrt>()

  function target(
    eye: T.Vector3,
    look: T.Vector3,
    canSee?: (x: number, z: number) => boolean,
  ): InteractId | undefined {
    let best: { id: InteractId; score: number } | undefined
    for (const spot of [...spots, ...[...dynamicCrts.values()].map(item => item.spot)]) {
      if (spot.id === VOICE || spot.id === STORY_CRT) {
        if (Math.round(eye.x / CELL) !== Math.round(spot.x / CELL) ||
            Math.round(eye.z / CELL) !== Math.round(spot.z / CELL)) continue
      }
      const dx = spot.x - eye.x
      const dy = spot.y - eye.y
      const dz = spot.z - eye.z
      const distance = Math.hypot(dx, dy, dz)
      if (distance > spot.radius || distance < 0.05) continue
      const dot = (dx * look.x + dy * look.y + dz * look.z) / distance
      if (dot < 0.55) continue
      if (canSee && !canSee(spot.x, spot.z)) continue
      const score = dot - distance * 0.06
      if (!best || score > best.score) best = { id: spot.id, score }
    }
    return best?.id
  }

  function use(id: InteractId): InteractResult {
    const spot = spots.find(item => item.id === id) ?? dynamicCrts.get(id)?.spot
    if (!spot) throw new Error(`Unknown interactable: ${id}`)
    if (spot.kind === 'voice') {
      const known = state[id]
      state[id] = true
      return { id, kind: 'voice', on: true, cue: 'signal', message: known ? 'signalAlready' : 'signalVoice',
        x: spot.x, y: spot.y, z: spot.z }
    }
    if (spot.kind === 'lore') {
      const known = state[id] === true
      state[id] = true
      return { id, kind: 'lore', on: true, cue: known ? 'click' : 'signal',
        message: known ? 'loreAlready' : 'loreFound', x: spot.x, y: spot.y, z: spot.z }
    }
    if (spot.kind === 'exit') {
      const ready = TRUTH_LORE_IDS.every(loreId => state[loreInteractId(loreId)] === true)
      return { id, kind: 'exit', on: ready, cue: 'click',
        message: ready ? 'realityExit' : 'realityLocked', x: spot.x, y: spot.y, z: spot.z }
    }
    if (spot.kind === 'npc') {
      return { id, kind: 'npc', on: true, cue: 'click', message: 'talkSurvivor',
        x: spot.x, y: spot.y, z: spot.z }
    }
    if (spot.kind === 'device') {
      state[id] = false
      return {
        id,
        kind: 'device',
        on: false,
        cue: 'fault',
        message: 'deviceFault',
        x: spot.x,
        y: spot.y,
        z: spot.z,
      }
    }
    if (spot.kind === 'switch') {
      const cell = spot.cell!
      const key = `${cell[0]},${cell[1]}`
      const on = !(circuits.get(key) !== false)
      circuits.set(key, on)
      state[id] = on
      return {
        id,
        kind: 'switch',
        on,
        cue: 'click',
        message: on ? 'lightOn' : 'lightOff',
        x: spot.x,
        y: spot.y,
        z: spot.z,
        cell,
      }
    }
    if (id === STORY_CRT && !state[id]) {
      return { id, kind: 'crt', on: false, cue: 'click', message: 'signalAlready',
        x: spot.x, y: spot.y, z: spot.z }
    }
    const on = spot.kind === 'radio' ? tuner.press(state[id]) : !state[id]
    state[id] = on
    if (spot.kind === 'radio') {
      led.emissiveIntensity = on ? 1.2 : 0.08
      return {
        id,
        kind: 'radio',
        on,
        cue: on ? 'tune' : 'click',
        message: on ? 'radioOn' : 'radioOff',
        x: spot.x,
        y: spot.y,
        z: spot.z,
      }
    }
    const dynamic = dynamicCrts.get(id)
    if (dynamic) {
      dynamic.light.intensity = on ? 0.55 : 0
      options.setCrtPower?.(dynamic.base.x, dynamic.base.y, dynamic.base.z, on)
    } else {
      crtLight.intensity = on ? 0.6 : 0
      screen.emissiveIntensity = on ? 0.9 : 0
    }
    return {
      id,
      kind: 'crt',
      on,
      cue: on ? 'signal' : 'click',
      message: on ? 'crtOn' : 'crtOff',
      x: spot.x,
      y: spot.y,
      z: spot.z,
    }
  }

  function activateFarCrt(request: FarCrtRequest) {
    deactivateFarCrt(request.id)
    const group = new T.Group()
    group.position.set(request.x, request.y, request.z)
    group.rotation.set(request.tiltX ?? 0, request.yaw, request.tiltZ ?? 0, 'YXZ')
    const light = new T.PointLight(0x9fc8ad, 0.55, 3.6, 1.8)
    light.position.set(0, 0.9, 0.5)
    group.add(light)
    scene.add(group)
    const spot: Spot = {
      id: request.id,
      kind: 'crt',
      label: request.id === STORY_CRT ? 'useSignalTv' : 'useCrt',
      x: request.x,
      y: request.y + 0.78,
      z: request.z,
      radius: 2.4,
    }
    const base = { x: request.x, y: request.y, z: request.z }
    dynamicCrts.set(request.id, { spot, group, light, base })
    options.setCrtPower?.(request.x, request.y, request.z, true)
    state[request.id] = true
  }

  function deactivateFarCrt(id?: InteractId) {
    for (const [key, item] of [...dynamicCrts]) {
      if (id !== undefined && key !== id) continue
      scene.remove(item.group)
      options.setCrtPower?.(item.base.x, item.base.y, item.base.z, false)
      delete state[key]
      dynamicCrts.delete(key)
    }
  }

  function hint(id: InteractId): CopyKey | undefined {
    if (id === 'radio' && state.radio && tuner.unlocked) return tuner.canTune ? 'tuneRadio' : 'tuneOff'
    return (spots.find(item => item.id === id) ?? dynamicCrts.get(id)?.spot)?.label
  }

  function position(id: InteractId) {
    const spot = spots.find(item => item.id === id) ?? dynamicCrts.get(id)?.spot
    return spot ? { x: spot.x, y: spot.y, z: spot.z } : undefined
  }

  function isOn(id: InteractId) {
    const spot = spots.find(item => item.id === id)
    if (spot?.kind === 'switch' && spot.cell) return circuitOn(spot.cell)
    return state[id] === true
  }

  function reset(): Array<[number, number]> {
    const dark = new Map<string, [number, number]>()
    for (const spot of spots) {
      if (spot.kind === 'device') continue
      if (spot.kind !== 'switch' || !spot.cell) continue
      if (!circuitOn(spot.cell)) dark.set(`${spot.cell[0]},${spot.cell[1]}`, [...spot.cell])
      state[spot.id] = true
    }
    circuits.clear()
    tuner.reset()
    deactivateFarCrt()
    state[VOICE] = false
    state.radio = false
    state.crt = false
    for (const spot of spots) {
      if (spot.kind === 'lore') state[spot.id] = false
    }
    led.emissiveIntensity = 0.08
    crtLight.intensity = 0
    screen.emissiveIntensity = 0
    return [...dark.values()]
  }

  function update(time: number) {
    const reduced = reducedFlashes()
    showDial?.(tuner.dial ? tuner.dial.frequency + ' ' + tuner.dial.symbol : undefined)
    showSymbol?.(state.crt ? tuner.symbol : undefined)
    if (screenMap && !reduced) {
      screenMap.offset.y = (time * 0.37) % 1
      screenMap.offset.x = Math.sin(time * 1.9) * 0.025
    }
    if (state.radio) {
      led.emissiveIntensity = reduced ? 0.95 : 0.9 + Math.sin(time * 7.3) * 0.25
    }
    if (state.crt) {
      crtLight.intensity = reduced ? 0.52 : 0.52 + Math.sin(time * 19.7) * 0.08
      screen.emissiveIntensity = reduced
        ? 0.82
        : 0.82 + Math.sin(time * 23.1) * 0.16 + Math.sin(time * 5.3) * 0.08
    }
    for (const item of dynamicCrts.values()) {
      if (state[item.spot.id]) {
        item.light.intensity = reduced ? 0.48 : 0.48 + Math.sin(time * 19.7) * 0.08
      } else {
        item.light.intensity = 0
      }
    }
  }

  // One switch per circuit, even when two plates share it.
  function darkSwitches() {
    const ids = new Map<string, string>()
    for (const spot of spots) {
      if (spot.kind === 'switch' && spot.cell && !circuitOn(spot.cell)) ids.set(spot.cell.join(','), spot.id)
    }
    return [...ids.values()]
  }

  return {
    tuner,
    darkSwitches,
    target,
    hint,
    position,
    use,
    reset,
    update,
    activateFarCrt,
    deactivateFarCrt,
    isOn,
  }
}

export type Level0Interactables = ReturnType<typeof buildLevel0Interactables>
