import * as T from 'three'
import type { CopyKey } from '../app/i18n'
import { crtCrate, radioCrate } from './props'

export type InteractId = 'radio' | 'crt'
export type InteractCue = 'tune' | 'click' | 'signal'
export type InteractResult = {
  id: InteractId
  on: boolean
  cue: InteractCue
  message: CopyKey
  x: number
  y: number
  z: number
}

type Spot = {
  id: InteractId
  x: number
  y: number
  z: number
  radius: number
}

/** Two inspectable props in the start room: a portable radio and a CRT. */
export function buildLevel0Interactables(scene: T.Scene) {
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
  const screen = new T.MeshStandardMaterial({
    color: '#0b100d',
    emissive: '#7fa68a',
    emissiveIntensity: 0,
    roughness: 0.25,
    metalness: 0.08,
  })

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
    scene.add(group)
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
  radioLed.position.set(0.11, 0.055, 0.105)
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

  const spots: Spot[] = [
    {
      id: 'radio',
      x: radioCrate.x,
      y: radioCrate.h + 0.14,
      z: radioCrate.z,
      radius: 2.3,
    },
    {
      id: 'crt',
      x: crtCrate.x,
      y: crtCrate.h + 0.22,
      z: crtCrate.z,
      radius: 2.4,
    },
  ]
  const state: Record<InteractId, boolean> = { radio: false, crt: false }

  function target(eye: T.Vector3, look: T.Vector3): InteractId | undefined {
    let best: { id: InteractId; score: number } | undefined
    for (const spot of spots) {
      const dx = spot.x - eye.x
      const dy = spot.y - eye.y
      const dz = spot.z - eye.z
      const distance = Math.hypot(dx, dy, dz)
      if (distance > spot.radius || distance < 0.05) continue
      const dot = (dx * look.x + dy * look.y + dz * look.z) / distance
      if (dot < 0.55) continue
      const score = dot - distance * 0.06
      if (!best || score > best.score) best = { id: spot.id, score }
    }
    return best?.id
  }

  function use(id: InteractId): InteractResult {
    const on = !state[id]
    state[id] = on
    const spot = spots.find(item => item.id === id)!
    if (id === 'radio') {
      led.emissiveIntensity = on ? 1.2 : 0.08
      return {
        id,
        on,
        cue: on ? 'tune' : 'click',
        message: on ? 'radioOn' : 'radioOff',
        x: spot.x,
        y: spot.y,
        z: spot.z,
      }
    }
    crtLight.intensity = on ? 0.6 : 0
    screen.emissiveIntensity = on ? 0.9 : 0
    return {
      id,
      on,
      cue: on ? 'signal' : 'click',
      message: on ? 'crtOn' : 'crtOff',
      x: spot.x,
      y: spot.y,
      z: spot.z,
    }
  }

  function reset() {
    state.radio = false
    state.crt = false
    led.emissiveIntensity = 0.08
    crtLight.intensity = 0
    screen.emissiveIntensity = 0
  }

  function update(time: number) {
    if (state.radio) {
      led.emissiveIntensity = 0.9 + Math.sin(time * 7.3) * 0.25
    }
    if (state.crt) {
      crtLight.intensity = 0.52 + Math.sin(time * 19.7) * 0.08
      screen.emissiveIntensity = 0.82 + Math.sin(time * 23.1) * 0.16 + Math.sin(time * 5.3) * 0.08
    }
  }

  return { target, use, reset, update }
}

export type Level0Interactables = ReturnType<typeof buildLevel0Interactables>
