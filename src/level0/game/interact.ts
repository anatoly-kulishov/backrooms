import * as T from 'three'
import type { Solid } from '../../shared/types'
import { applyRoomDarkness } from '../render/room-dark'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { CopyKey } from '../../app/content/i18n'
import { reducedFlashes } from '../../app/ui/comfort'
import { crtCrate, currentLevel0Switches, radioCrate, wallPlatePoint } from '../render/props'
import { dialDisplay, Tuner } from '../world/tuning'
import { CELL } from '../world/plan'
import { MODEL_ANISOTROPY, tuneTexture } from '../../engine/render/materials'
import { REALITY_EXIT_ID, TRUTH_LORE_IDS, currentLevel0Lore, currentRealityExit, loreInteractId } from '../render/lore'
import { createModelBuilder } from '../render/model-builder'
import { placeProp } from '../render/prop-models'

export const STORY_CRT = 'story-crt'
export const VOICE = 'story-voice'
export const STOP = 'switch-stop'

export type InteractId = string
export type InteractCue = 'tune' | 'click' | 'signal' | 'fault'
export type InteractKind = 'device' | 'radio' | 'crt' | 'switch' | 'voice' | 'lore' | 'almond' | 'exit'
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

/** The streamed CRT includes its crate. Reuse the baked triangles without
 * changing the shared instancing geometry, and map snow onto the convex tube.
 */
function startRoomCrt(source: T.BufferGeometry, screen: T.MeshStandardMaterial) {
  const geometry = new T.BufferGeometry()
  for (const key of ['position', 'normal', 'color']) geometry.setAttribute(key, source.getAttribute(key))
  const position = source.getAttribute('position')
  const glow = source.getAttribute('aGlow')
  const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2)
  // The baked GLB stores contiguous, non-indexed material primitives.
  let start = 0
  for (let i = 0; i < position.count; i++) {
    if (glow.getX(i) !== glow.getX(start)) {
      geometry.addGroup(start, i - start, glow.getX(start))
      start = i
    }
    if (glow.getX(i)) uv.setXY(i, 0.5 + position.getX(i) / 0.455, 0.5 + (position.getY(i) - 0.78) / 0.306)
  }
  geometry.addGroup(start, position.count - start, glow.getX(start))
  geometry.setAttribute('uv', uv)
  const body = applyRoomDarkness(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 }))
  const model = new T.Mesh(geometry, [body, screen])
  model.name = 'start-room-crt'
  model.scale.set(crtCrate.w / 0.84, crtCrate.h / 0.44, crtCrate.d / 0.56)
  return model
}

let decoyMaterials: { glass: T.MeshStandardMaterial; label: T.MeshStandardMaterial; cap: T.MeshStandardMaterial } | undefined

/** Free-standing almond bottle with its base on the floor, used as a Survival decoy. */
export function createAlmondBottle() {
  if (!decoyMaterials) {
    const glass = new T.MeshStandardMaterial({
      color: '#8fb69b', roughness: 0.2, metalness: 0.05, transparent: true, opacity: 0.84,
    })
    const label = new T.MeshStandardMaterial({ color: '#c9c0a4', roughness: 0.9, metalness: 0 })
    const cap = new T.MeshStandardMaterial({ color: '#35342e', roughness: 0.52, metalness: 0.4 })
    for (const material of [glass, label, cap]) applyRoomDarkness(material)
    decoyMaterials = { glass, label, cap }
  }
  const group = new T.Group()
  const bottle = new T.Mesh(new T.CylinderGeometry(0.062, 0.066, 0.24, 16), decoyMaterials.glass)
  bottle.position.y = 0.12
  const label = new T.Mesh(new T.BoxGeometry(0.132, 0.11, 0.132), decoyMaterials.label)
  label.position.y = 0.12
  const cap = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.035, 12), decoyMaterials.cap)
  cap.position.y = 0.255
  group.add(bottle, label, cap)
  group.traverse(object => {
    if (!(object instanceof T.Mesh)) return
    object.castShadow = true
    object.receiveShadow = true
  })
  return group
}

export type InteractOptions = {
  crtModel?: T.BufferGeometry
  voice?: { x: number; z: number }
  /** Forward the powered state to the instanced furniture screen shader. */
  setCrtPower?: (x: number, y: number, z: number, on: boolean) => void
  addSolid?: (solid: Solid) => number
  removeSolid?: (handle: number) => void
}

/** Only the start-room pair has authored models. Keep the existing live
 * materials so a late download doesn't reset either device's power state. */
async function loadDevice(
  kind: 'radio' | 'crt',
  group: T.Group,
  activeMaterial: T.MeshStandardMaterial,
  fallback: T.Object3D[],
) {
  const model = await placeProp(group, `/artwork/level0/devices/${kind}.glb`)
  if (!model) return false
  let connected = false
  model.traverse(part => {
    if (!(part instanceof T.Mesh)) return
    if (part.material.name === 'screen') {
      part.material = activeMaterial
      connected = true
    } else {
      applyRoomDarkness(part.material)
    }
  })
  if (!connected) {
    model.removeFromParent()
    return false
  }
  for (const placeholder of fallback) {
    placeholder.removeFromParent()
    placeholder.traverse(part => {
      if (!(part instanceof T.Mesh)) return
      if (!part.userData.sharedGeometry) part.geometry.dispose()
      // The streamed CRT wrapper owns its body, but shares the screen and
      // buffer attributes. The other materials are reused by generated props.
      if (part.userData.sharedGeometry) part.material[0].dispose()
    })
  }
  return true
}

/** Two inspectable props in the start room: a portable radio and a CRT. */
export function buildLevel0Interactables(scene: T.Scene, options: InteractOptions = {}) {
  const switches = currentLevel0Switches()
  const loreEntries = currentLevel0Lore()
  const realityExit = currentRealityExit()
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
  const almondGlass = new T.MeshStandardMaterial({
    color: '#8fb69b',
    roughness: 0.2,
    metalness: 0.05,
    transparent: true,
    opacity: 0.84,
  })
  for (const material of [wood, woodDark, plastic, metal, grille, antenna, woodLight, metalDark, panel, plasticLight, paperLabel, almondGlass]) {
    applyRoomDarkness(material)
  }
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
    scene.add(group)
  }

  function createRadio(ledMaterial: T.MeshStandardMaterial) {
    const group = new T.Group()
    group.add(crate(radioCrate.w, radioCrate.h, radioCrate.d))
    const radio = new T.Group()
    radio.position.y = radioCrate.h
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
    const radioLed = new T.Mesh(new T.SphereGeometry(0.011, 8, 6), ledMaterial)
    radioLed.position.set(0.175, 0.16, 0.12)
    radioLed.userData.ownedMaterial = true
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
    group.add(radio)
    return { group, unit: radio }
  }

  function createCrt(screenMat: T.MeshStandardMaterial, withLight = true) {
    const group = new T.Group()
    let screenCenter: T.Vector3
    if (options.crtModel) {
      const model = startRoomCrt(options.crtModel, screenMat)
      model.userData.sharedGeometry = true
      model.traverse(object => {
        if (object instanceof T.Mesh) object.userData.ownedMaterial = true
      })
      group.add(model)
      // Keep the tuner just in front of the highest point of the curved glass.
      screenCenter = new T.Vector3(0, 0.78, 0.227).multiply(model.scale)
    } else {
      group.add(crate(crtCrate.w, crtCrate.h, crtCrate.d))
      const shell = new T.Mesh(new RoundedBoxGeometry(0.62, 0.46, 0.48, 3, 0.045), plastic)
      shell.position.y = crtCrate.h + 0.23
      const bezel = new T.Mesh(new RoundedBoxGeometry(0.49, 0.33, 0.04, 2, 0.018), plasticLight)
      bezel.position.set(0, shell.position.y, 0.233)
      const face = new T.Mesh(new T.PlaneGeometry(0.42, 0.275), screenMat)
      face.position.set(0, shell.position.y, 0.255)
      face.userData.ownedMaterial = true
      group.add(shell, bezel, face)
      screenCenter = face.position.clone()
      screenCenter.z += 0.002
    }
    // Generated stations must not add or remove PointLights: every light count
    // change recompiles the whole level's materials and causes traversal hitches.
    const light = withLight ? new T.PointLight(0x9fc8ad, 0, 3.6, 1.8) : undefined
    if (light) {
      light.position.copy(screenCenter)
      light.position.z += 0.2
      group.add(light)
    }
    return { group, light, screenCenter }
  }

  // Radio on the south-west crate.
  const madeRadio = createRadio(led)
  const radioCrateGroup = madeRadio.group
  const radio = madeRadio.unit
  place(radioCrateGroup, radioCrate.x, radioCrate.z, 0)
  place(radio, radioCrate.x, radioCrate.z, radioCrate.h)
  shadow(radioCrateGroup)

  // CRT on the south-east crate.
  const madeCrt = createCrt(screen)
  const crt = madeCrt.group
  const crtLight = madeCrt.light!
  const screenCenter = madeCrt.screenCenter
  place(crt, crtCrate.x, crtCrate.z, 0)
  shadow(crt)
  const tuner = new Tuner()
  const symbolAnchor = new T.Group()
  symbolAnchor.position.copy(screenCenter)
  const deviceLoads: Array<Promise<unknown>> = []
  deviceLoads.push(loadDevice('radio', radioCrateGroup, led, [...radioCrateGroup.children, ...radio.children]))
  deviceLoads.push(loadDevice('crt', crt, screen, crt.children.filter(child => child !== crtLight)).then(loaded => {
    if (!loaded) return
    // Match the convex glass even when streamed furniture was unavailable.
    symbolAnchor.position.set(0, 0.851, 0.235)
    crtLight.position.copy(symbolAnchor.position)
    crtLight.position.z += 0.2
  }))
  crt.add(symbolAnchor)
  const showDial = dialDisplay(radio, 0.14, 0.044, 0.08, 0.16, 0.122)
  const showSymbol = dialDisplay(symbolAnchor, 0.25, 0.23, 0, 0, 0)

  const spots: Spot[] = [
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
      y: screenCenter.y,
      z: crtCrate.z,
      radius: 2.4,
    },
    ...switches.map((item): Spot => {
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
    ...loreEntries.map((item): Spot => ({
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
      x: realityExit.x,
      y: realityExit.y,
      z: realityExit.z,
      radius: realityExit.radius,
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
  type DynamicStation = {
    spot: Spot
    group: T.Group
    kind: 'radio' | 'crt'
    light?: T.PointLight
    screen?: T.MeshStandardMaterial
    led?: T.MeshStandardMaterial
    solid?: number
  }
  const dynamicStations = new Map<InteractId, DynamicStation>()
  type DynamicPickup = { spot: Spot; group: T.Group; solid?: number }
  const dynamicPickups = new Map<InteractId, DynamicPickup>()

  function findSpot(id: InteractId) {
    return spots.find(item => item.id === id) ?? dynamicCrts.get(id)?.spot
      ?? dynamicStations.get(id)?.spot ?? dynamicPickups.get(id)?.spot
  }

  function target(
    eye: T.Vector3,
    look: T.Vector3,
    canSee?: (x: number, z: number) => boolean,
  ): InteractId | undefined {
    let best: { id: InteractId; score: number } | undefined
    for (const spot of [
      ...spots,
      ...[...dynamicCrts.values()].map(item => item.spot),
      ...[...dynamicStations.values()].map(item => item.spot),
      ...[...dynamicPickups.values()].map(item => item.spot),
    ]) {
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
    const spot = findSpot(id)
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
    if (spot.kind === 'almond') {
      state[id] = true
      return { id, kind: 'almond', on: false, cue: 'signal', message: 'almondCalm',
        x: spot.x, y: spot.y, z: spot.z }
    }
    if (spot.kind === 'exit') {
      const ready = TRUTH_LORE_IDS.every(loreId => state[loreInteractId(loreId)] === true)
      return { id, kind: 'exit', on: ready, cue: 'click',
        message: ready ? 'realityExit' : 'realityLocked', x: spot.x, y: spot.y, z: spot.z }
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
    const station = dynamicStations.get(id)
    if (station) {
      const nextOn = !state[id]
      state[id] = nextOn
      if (station.kind === 'radio') {
        if (station.led) station.led.emissiveIntensity = nextOn ? 1.2 : 0.08
        return {
          id, kind: 'radio', on: nextOn, cue: nextOn ? 'tune' : 'click',
          message: nextOn ? 'radioOn' : 'radioOff', x: spot.x, y: spot.y, z: spot.z,
        }
      }
      if (station.light) station.light.intensity = nextOn ? 0.55 : 0
      if (station.screen) station.screen.emissiveIntensity = nextOn ? 0.9 : 0
      return {
        id, kind: 'crt', on: nextOn, cue: nextOn ? 'signal' : 'click',
        message: nextOn ? 'crtOn' : 'crtOff', x: spot.x, y: spot.y, z: spot.z,
      }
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

  function activateGeneratedStation(request: {
    id: InteractId
    kind: 'radio' | 'crt'
    x: number
    y: number
    z: number
    yaw: number
  }) {
    if (dynamicStations.has(request.id)) return true
    let group: T.Group
    let spot: Spot
    let light: T.PointLight | undefined
    let screen: T.MeshStandardMaterial | undefined
    let ledMaterial: T.MeshStandardMaterial | undefined
    if (request.kind === 'radio') {
      const ownLed = led.clone()
      ownLed.userData = { ...ownLed.userData, ownedMaterial: true }
      ownLed.emissiveIntensity = 0.08
      ledMaterial = ownLed
      const made = createRadio(ownLed)
      group = made.group
      spot = {
        id: request.id, kind: 'radio', label: 'useRadio',
        x: request.x, y: request.y + radioCrate.h + 0.2, z: request.z, radius: 2.4,
      }
    } else {
      screen = screenMaterial(0)
      screen.userData = { ...screen.userData, ownedMaterial: true }
      const made = createCrt(screen, false)
      group = made.group
      light = made.light
      spot = {
        id: request.id, kind: 'crt', label: 'useCrt',
        x: request.x, y: request.y + made.screenCenter.y, z: request.z, radius: 2.5,
      }
    }
    group.position.set(request.x, request.y, request.z)
    group.rotation.y = request.yaw
    group.traverse(object => {
      if (!(object instanceof T.Mesh)) return
      object.castShadow = true
      object.receiveShadow = true
    })
    shadow(group)
    scene.add(group)
    let solid: number | undefined
    const halfW = (request.kind === 'radio' ? radioCrate.w : 0.8) / 2
    const halfD = (request.kind === 'radio' ? radioCrate.d : 0.58) / 2
    const c = Math.abs(Math.cos(request.yaw))
    const s = Math.abs(Math.sin(request.yaw))
    if (options.addSolid) {
      solid = options.addSolid([
        request.x,
        (request.kind === 'radio' ? 0.42 : 0.5),
        request.z,
        halfW * 2 * c + halfD * 2 * s,
        request.kind === 'radio' ? 0.84 : 1,
        halfW * 2 * s + halfD * 2 * c,
        'prop',
      ])
    }
    const station: DynamicStation = { spot, group, kind: request.kind, light, screen, led: ledMaterial, solid }
    dynamicStations.set(request.id, station)
    state[request.id] = false
    return true
  }

  function deactivateGeneratedStation(id?: InteractId) {
    for (const [key, item] of [...dynamicStations]) {
      if (id !== undefined && key !== id) continue
      scene.remove(item.group)
      const owned = new Set<T.Material>()
      item.group.traverse(object => {
        if (!(object instanceof T.Mesh)) return
        if (!object.userData.sharedGeometry) object.geometry.dispose()
        if (object.userData.ownedMaterial && !Array.isArray(object.material)) owned.add(object.material)
      })
      for (const material of owned) material.dispose()
      if (item.solid !== undefined && options.removeSolid) options.removeSolid(item.solid)
      delete state[key]
      dynamicStations.delete(key)
    }
  }

  function hasGeneratedStation(id: InteractId) {
    return dynamicStations.has(id)
  }

  /** A takeaway bottle of almond water found in a generated room. */
  function activateGeneratedAlmond(request: {
    id: InteractId
    x: number
    y: number
    z: number
    yaw: number
  }) {
    if (dynamicPickups.has(request.id)) return true
    const group = new T.Group()
    group.add(crate(0.42, 0.42, 0.36))
    const bottle = new T.Mesh(new T.CylinderGeometry(0.062, 0.066, 0.24, 16), almondGlass)
    bottle.position.y = 0.54
    const label = new T.Mesh(new T.BoxGeometry(0.132, 0.11, 0.132), paperLabel)
    label.position.y = 0.54
    const cap = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.035, 12), metalDark)
    cap.position.y = 0.675
    group.add(bottle, label, cap)
    group.position.set(request.x, request.y, request.z)
    group.rotation.y = request.yaw
    group.traverse(object => {
      if (!(object instanceof T.Mesh)) return
      object.castShadow = true
      object.receiveShadow = true
    })
    scene.add(group)
    let solid: number | undefined
    if (options.addSolid) {
      const c = Math.abs(Math.cos(request.yaw))
      const s = Math.abs(Math.sin(request.yaw))
      solid = options.addSolid([
        request.x, 0.21, request.z,
        0.42 * c + 0.36 * s, 0.42, 0.42 * s + 0.36 * c, 'prop',
      ])
    }
    const spot: Spot = {
      id: request.id, kind: 'almond', label: 'takeAlmond',
      x: request.x, y: request.y + 0.58, z: request.z, radius: 2,
    }
    dynamicPickups.set(request.id, { spot, group, solid })
    state[request.id] = false
    return true
  }

  function deactivateGeneratedAlmond(id?: InteractId) {
    for (const [key, item] of [...dynamicPickups]) {
      if (id !== undefined && key !== id) continue
      scene.remove(item.group)
      item.group.traverse(object => {
        if (object instanceof T.Mesh) object.geometry.dispose()
      })
      if (item.solid !== undefined && options.removeSolid) options.removeSolid(item.solid)
      delete state[key]
      dynamicPickups.delete(key)
    }
  }

  function hint(id: InteractId): CopyKey | undefined {
    if (id === 'radio' && state.radio && tuner.unlocked) return tuner.canTune ? 'tuneRadio' : 'tuneOff'
    return findSpot(id)?.label
  }

  function position(id: InteractId) {
    const spot = findSpot(id)
    return spot ? { x: spot.x, y: spot.y, z: spot.z } : undefined
  }

  function isOn(id: InteractId) {
    const spot = spots.find(item => item.id === id)
    if (spot?.kind === 'switch' && spot.cell) return circuitOn(spot.cell)
    return state[id] === true
  }

  /** True when the cell's switch circuit is off. Cells without a switch stay lit. */
  function isDark(ix: number, iz: number) {
    return !circuitOn([ix, iz])
  }

  function isExit(id: InteractId) {
    return findSpot(id)?.kind === 'exit'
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
    deactivateGeneratedStation()
    deactivateGeneratedAlmond()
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
    for (const item of dynamicStations.values()) {
      if (!state[item.spot.id]) continue
      if (item.light) item.light.intensity = reduced ? 0.48 : 0.48 + Math.sin(time * 19.7) * 0.08
      if (item.screen) item.screen.emissiveIntensity = reduced ? 0.82 : 0.82 + Math.sin(time * 23.1) * 0.12
      if (item.led) item.led.emissiveIntensity = reduced ? 0.95 : 0.9 + Math.sin(time * 7.3) * 0.22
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
    ready: Promise.all(deviceLoads).then(() => undefined),
    darkSwitches,
    target,
    hint,
    position,
    use,
    reset,
    update,
    activateFarCrt,
    deactivateFarCrt,
    activateGeneratedStation,
    deactivateGeneratedStation,
    activateGeneratedAlmond,
    deactivateGeneratedAlmond,
    hasGeneratedStation,
    isOn,
    isDark,
    isExit,
  }
}
