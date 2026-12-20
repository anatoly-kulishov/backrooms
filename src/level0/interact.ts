import * as T from 'three'
import type { CopyKey } from '../app/i18n'
import { reducedFlashes } from '../app/comfort'
import { crtCrate, level0Switches, radioCrate, wallPlatePoint } from './props'
import type { StagePlan } from './stage-plan'
import { stageLabels } from './stage-run'
import { dialDisplay, Tuner } from './tuning'
import { CELL } from './plan'
import { MODEL_ANISOTROPY, tuneTexture } from './quality'
import { LEVEL0_LORE, REALITY_EXIT, REALITY_EXIT_ID, TRUTH_LORE_IDS, loreInteractId } from './lore'
import { stageNpc } from './visitors'
import { STAGE_RETURN, STAGE_RETURN_ID } from './stage-return'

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
    const group = new T.Group()
    const body = new T.Mesh(new T.BoxGeometry(w, h, d), wood)
    body.position.y = h / 2
    group.add(body)
    for (const y of [0.09, h - 0.09]) {
      for (const side of [-1, 1]) {
        const strip = new T.Mesh(new T.BoxGeometry(w + 0.015, 0.055, 0.025), woodDark)
        strip.position.set(0, y, side * (d / 2 + 0.006))
        group.add(strip)
      }
    }
    for (const side of [-1, 1]) {
      for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) {
        const slat = new T.Mesh(new T.BoxGeometry(0.025, h, 0.05), woodDark)
        slat.position.set(side * (w / 2 + 0.006), h / 2, z)
        group.add(slat)
      }
    }
    return shadow(group)
  }

  function place(group: T.Group, x: number, z: number, y: number) {
    group.position.set(x, y, z)
    group.rotation.y = Math.atan2(-x, -z)
    if (!options.stage) scene.add(group)
  }

  // Radio on the south-west crate.
  const radio = new T.Group()
  const radioBody = new T.Mesh(new T.BoxGeometry(0.42, 0.21, 0.2), plastic)
  radioBody.position.y = 0.105
  radio.add(radioBody)
  const radioGrille = new T.Mesh(new T.CircleGeometry(0.065, 18), grille)
  radioGrille.position.set(-0.09, 0.11, 0.102)
  radio.add(radioGrille)
  const radioGrilleRing = new T.Mesh(new T.TorusGeometry(0.066, 0.007, 6, 20), metal)
  radioGrilleRing.position.set(-0.09, 0.11, 0.104)
  radio.add(radioGrilleRing)
  for (let i = -3; i <= 3; i++) {
    const bar = new T.Mesh(new T.BoxGeometry(0.1, 0.006, 0.004), metal)
    bar.position.set(-0.09, 0.11 + i * 0.014, 0.106)
    radio.add(bar)
  }
  const dial = new T.Mesh(new T.CylinderGeometry(0.028, 0.028, 0.02, 14), metal)
  dial.rotation.x = Math.PI / 2
  dial.position.set(0.11, 0.135, 0.105)
  radio.add(dial)
  const radioLed = new T.Mesh(new T.SphereGeometry(0.012, 8, 6), led)
  radioLed.position.set(0.175, 0.055, 0.105)
  radio.add(radioLed)
  const radioAerial = new T.Mesh(new T.CylinderGeometry(0.006, 0.008, 0.52, 6), antenna)
  radioAerial.position.set(0.18, 0.42, -0.04)
  radioAerial.rotation.z = -0.22
  radioAerial.rotation.x = -0.12
  radio.add(radioAerial)
  const radioCrateGroup = crate(radioCrate.w, radioCrate.h, radioCrate.d)
  place(radioCrateGroup, radioCrate.x, radioCrate.z, 0)
  place(radio, radioCrate.x, radioCrate.z, radioCrate.h)
  shadow(radio)

  // CRT on the south-east crate.
  const crt = new T.Group()
  const crtBody = new T.Mesh(new T.BoxGeometry(0.62, 0.44, 0.44), plastic)
  crtBody.position.y = 0.22
  crt.add(crtBody)
  const crtBack = new T.Mesh(new T.BoxGeometry(0.42, 0.3, 0.22), plastic)
  crtBack.position.set(0, 0.24, -0.3)
  crt.add(crtBack)
  const crtBezel = new T.Mesh(new T.BoxGeometry(0.5, 0.34, 0.025), grille)
  crtBezel.position.set(-0.02, 0.24, 0.226)
  crt.add(crtBezel)
  const crtScreen = new T.Mesh(new T.PlaneGeometry(0.4, 0.27), screen)
  crtScreen.position.set(-0.02, 0.245, 0.241)
  crt.add(crtScreen)
  for (const y of [0.32, 0.18]) {
    const knob = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 0.018, 12), metal)
    knob.rotation.x = Math.PI / 2
    knob.position.set(0.255, y, 0.232)
    crt.add(knob)
  }
  const crtLight = new T.PointLight(0x9fc8ad, 0, 3.6, 1.8)
  crtLight.position.set(-0.02, 0.3, 0.46)
  crt.add(crtLight)
  const crtCrateGroup = crate(crtCrate.w, crtCrate.h, crtCrate.d)
  place(crtCrateGroup, crtCrate.x, crtCrate.z, 0)
  place(crt, crtCrate.x, crtCrate.z, crtCrate.h)
  shadow(crt)
  const tuner = new Tuner()
  const showDial = !options.stage ? dialDisplay(radio, 0.16, 0.048, 0.067, 0.055, 0.102) : undefined
  const showSymbol = !options.stage ? dialDisplay(crt, 0.25, 0.23, -0.02, 0.245, 0.243) : undefined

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
