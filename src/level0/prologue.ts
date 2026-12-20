import * as T from 'three'
import type { Mixer } from '../app/audio'
import { reducedFlashes } from '../app/comfort'
import type { CameraSway } from '../app/found-footage'

export type PrologueInput = {
  dt: number
  forward: number
  right: number
  sprint: boolean
  yaw: number
  pitch: number
  time: number
  sway: CameraSway
}

export type PrologueResult = { done: boolean; falling: boolean }

const ROOM = { minX: -3.55, maxX: 3.55, minZ: -11.3, maxZ: 4.45, eye: 1.62, doorHalf: 0.58 }
const FALL_TIME = 1.55
const OBSTACLES: ReadonlyArray<{ x: number; z: number; hw: number; hd: number }> = [
  // Desk at the start, stock shelves along both walls, a pallet near the door.
  { x: 2.6, z: 3.0, hw: 0.78, hd: 0.47 },
  { x: -3.15, z: -4.25, hw: 0.62, hd: 2.35 },
  { x: 3.15, z: -5.15, hw: 0.62, hd: 1.95 },
  { x: 1.45, z: -7.45, hw: 0.48, hd: 0.45 },
  { x: -1.35, z: -7.75, hw: 0.42, hd: 0.4 },
]

function makeExitTexture() {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 144
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.fillStyle = '#0b2817'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = '#91ffc0'
  ctx.lineWidth = 10
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16)
  ctx.fillStyle = '#c8ffdf'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 92px "Arial Narrow", Arial, sans-serif'
  ctx.fillText('EXIT', canvas.width / 2, canvas.height / 2 + 4)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

/** Short real-world stockroom before the first noclip. Pure meshes, no new assets. */
export function createPrologue(audio: Mixer) {
  const scene = new T.Scene()
  scene.background = new T.Color('#0c0e10')
  scene.fog = new T.FogExp2(0x0c0e10, 0.026)
  scene.add(new T.AmbientLight(0xdde7ff, 0.5))

  const concrete = new T.MeshStandardMaterial({ color: '#777b7b', roughness: 0.93, metalness: 0.02 })
  const wallMat = new T.MeshStandardMaterial({ color: '#959b99', roughness: 0.9, metalness: 0.02 })
  const wallDark = new T.MeshStandardMaterial({ color: '#737a7a', roughness: 0.86, metalness: 0.04 })
  const ceilingMat = new T.MeshStandardMaterial({ color: '#b3b4ac', roughness: 0.9, metalness: 0 })
  const panel = new T.MeshStandardMaterial({ color: '#d7dde2', emissive: '#cfdcff', emissiveIntensity: 1.55, roughness: 0.4 })
  const shelfMat = new T.MeshStandardMaterial({ color: '#3e4446', roughness: 0.58, metalness: 0.45 })
  const cardA = new T.MeshStandardMaterial({ color: '#8d744d', roughness: 0.95, metalness: 0 })
  const cardB = new T.MeshStandardMaterial({ color: '#77613f', roughness: 0.96, metalness: 0 })
  const cardC = new T.MeshStandardMaterial({ color: '#a08a62', roughness: 0.94, metalness: 0 })
  const deskMat = new T.MeshStandardMaterial({ color: '#66503a', roughness: 0.82, metalness: 0.02 })
  const plastic = new T.MeshStandardMaterial({ color: '#25282a', roughness: 0.62, metalness: 0.06 })
  const metal = new T.MeshStandardMaterial({ color: '#7b8386', roughness: 0.48, metalness: 0.55 })
  const screenMat = new T.MeshStandardMaterial({ color: '#07120c', emissive: '#5fae82', emissiveIntensity: 0.55, roughness: 0.3 })
  const yellowWall = new T.MeshStandardMaterial({ color: '#d8c267', roughness: 0.92, metalness: 0, emissive: '#b9982b', emissiveIntensity: 0.32 })
  const yellowFloor = new T.MeshStandardMaterial({ color: '#8f7e45', roughness: 0.97, metalness: 0, emissive: '#80681c', emissiveIntensity: 0.2 })

  const addBox = (
    w: number, h: number, d: number, mat: T.Material, x: number, y: number, z: number,
  ) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
    mesh.position.set(x, y, z)
    scene.add(mesh)
    return mesh
  }

  // Shell. The front wall has a service door hole the player can pass through.
  addBox(8.3, 0.2, 14.4, concrete, 0, -0.1, -2.0)
  addBox(8.3, 0.14, 14.4, ceilingMat, 0, 3.06, -2.0)
  addBox(0.18, 3.2, 14.4, wallMat, -4.1, 1.5, -2.0)
  addBox(0.18, 3.2, 14.4, wallMat, 4.1, 1.5, -2.0)
  addBox(8.3, 3.2, 0.18, wallMat, 0, 1.5, 5.05)
  // Front wall around the door opening (x -0.85..0.85, height 2.15).
  addBox(3.25, 3.2, 0.18, wallDark, -2.475, 1.5, -8.95)
  addBox(3.25, 3.2, 0.18, wallDark, 2.475, 1.5, -8.95)
  addBox(1.7, 1.05, 0.18, wallDark, 0, 2.675, -8.95)

  // The yellow room beyond the door hints at where the fall leads.
  addBox(8.3, 0.2, 7.5, yellowFloor, 0, -0.35, -12.6)
  addBox(8.3, 3.4, 0.18, yellowWall, 0, 1.35, -16.2)
  addBox(0.18, 3.4, 7.5, yellowWall, -4.1, 1.35, -12.6)
  addBox(0.18, 3.4, 7.5, yellowWall, 4.1, 1.35, -12.6)
  const yellowLight = new T.PointLight(0xffe083, 2.2, 12, 1.5)
  yellowLight.position.set(0, 1.9, -11.6)
  scene.add(yellowLight)

  // Service door, EXIT sign and wall seams.
  const doorMat = new T.MeshStandardMaterial({ color: '#5a6468', roughness: 0.54, metalness: 0.38 })
  addBox(0.82, 2.12, 0.08, doorMat, -0.43, 1.06, -9.0)
  addBox(0.82, 2.12, 0.08, doorMat, 0.43, 1.06, -9.0)
  addBox(0.07, 0.12, 0.06, metal, -0.23, 1.08, -8.93)
  addBox(0.07, 0.12, 0.06, metal, 0.23, 1.08, -8.93)
  addBox(1.82, 0.06, 0.1, metal, 0, 2.16, -8.94)
  const exitTexture = makeExitTexture()
  const exitMat = new T.MeshStandardMaterial({
    ...(exitTexture ? { map: exitTexture } : {}),
    color: '#ffffff',
    emissive: '#7bffb2',
    emissiveMap: exitTexture ?? null,
    emissiveIntensity: 1.2,
    roughness: 0.6,
  })
  const exitSign = new T.Mesh(new T.PlaneGeometry(0.74, 0.28), exitMat)
  exitSign.position.set(0, 2.38, -8.84)
  scene.add(exitSign)
  const exitLight = new T.PointLight(0x76ffb0, 0.75, 4.2, 1.8)
  exitLight.position.set(0, 2.15, -8.2)
  scene.add(exitLight)

  // A torn panel on the right wall shows yellow wallpaper behind the store.
  addBox(0.06, 1.55, 0.7, new T.MeshStandardMaterial({ color: '#161514', roughness: 1 }), 3.99, 1.42, -7.7)
  const peeking = new T.Mesh(new T.PlaneGeometry(0.56, 1.32), yellowWall)
  peeking.position.set(3.965, 1.42, -7.7)
  peeking.rotation.y = -Math.PI / 2
  scene.add(peeking)

  // Overhead fixtures.
  const fixtures: Array<{ light: T.PointLight; panel: T.Mesh; base: number }> = []
  for (const z of [2.4, -2.2, -6.6]) {
    const panelMesh = addBox(2.15, 0.06, 0.34, panel, 0, 2.97, z)
    const light = new T.PointLight(0xdde7ff, z === -6.6 ? 1.05 : 1.25, 9.2, 1.6)
    light.position.set(0, 2.62, z)
    scene.add(light)
    fixtures.push({ light, panel: panelMesh, base: light.intensity })
  }

  // Metal shelving with boxes.
  const addShelf = (x: number, z: number, depth: number, yaw = 0) => {
    const group = new T.Group()
    group.position.set(x, 0, z)
    group.rotation.y = yaw
    for (const y of [0.35, 1.15, 1.95]) {
      const board = new T.Mesh(new T.BoxGeometry(0.78, 0.06, depth), shelfMat)
      board.position.y = y
      group.add(board)
    }
    for (const px of [-0.35, 0.35]) {
      for (const pz of [-depth / 2 + 0.06, depth / 2 - 0.06]) {
        const post = new T.Mesh(new T.BoxGeometry(0.06, 2.3, 0.06), shelfMat)
        post.position.set(px, 1.15, pz)
        group.add(post)
      }
    }
    scene.add(group)
  }
  addShelf(-3.15, -4.25, 4.7)
  addShelf(3.15, -5.15, 3.9)

  // Deterministic box stacks on shelves and floor.
  const boxMats = [cardA, cardB, cardC]
  let seed = 7
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const addBoxStack = (x: number, y: number, z: number, count: number, spread = 0.22) => {
    for (let i = 0; i < count; i++) {
      const w = 0.48 + rand() * 0.22
      const h = 0.32 + rand() * 0.16
      const d = 0.42 + rand() * 0.18
      const mesh = addBox(w, h, d, boxMats[Math.floor(rand() * boxMats.length)], x + (rand() - 0.5) * spread, y + h / 2 + i * 0.36, z + (rand() - 0.5) * spread * 1.4)
      mesh.rotation.y = (rand() - 0.5) * 0.25
    }
  }
  for (const z of [-6.0, -4.9, -3.8, -2.7]) addBoxStack(-3.15, 1.18, z, 1)
  for (const z of [-6.2, -5.1, -4.0]) addBoxStack(3.15, 1.18, z, 1)
  for (const z of [-6.4, -4.6, -2.9]) addBoxStack(-3.15, 0.38, z, 2)
  for (const z of [-5.8, -3.9]) addBoxStack(3.15, 0.38, z, 1)
  addBoxStack(1.45, 0, -7.45, 2, 0.0)
  addBoxStack(-1.35, 0, -7.75, 1, 0.0)
  addBoxStack(-2.8, 0, 2.4, 2, 0.05)
  addBoxStack(1.2, 0, 4.6, 2, 0.08)

  // Desk, CRT, keyboard and a clipboard at the start.
  addBox(1.55, 0.08, 0.86, deskMat, 2.6, 0.82, 3.0)
  addBox(0.08, 0.8, 0.76, deskMat, 1.88, 0.4, 3.0)
  addBox(0.08, 0.8, 0.76, deskMat, 3.32, 0.4, 3.0)
  addBox(0.5, 0.38, 0.36, plastic, 2.55, 1.05, 2.86)
  addBox(0.42, 0.3, 0.02, screenMat, 2.55, 1.05, 3.045)
  addBox(0.48, 0.05, 0.18, plastic, 2.55, 0.89, 3.24)
  addBox(0.32, 0.02, 0.24, new T.MeshStandardMaterial({ color: '#d1c7aa', roughness: 0.95 }), 3.1, 0.875, 2.86).rotation.y = 0.2

  // A pallet and a hand truck near the exit add real-world depth.
  addBox(1.05, 0.08, 0.75, deskMat, 1.45, 0.06, -7.45)
  addBox(1.05, 0.08, 0.75, deskMat, -1.35, 0.06, -7.75)
  addBox(0.52, 0.42, 0.42, cardA, 2.1, 0.21, -8.0)
  addBox(0.52, 0.42, 0.42, cardB, 2.1, 0.63, -8.0)
  addBox(0.48, 0.38, 0.38, cardC, 2.1, 0.19, -8.44)

  // Wall clock and safety poster.
  addBox(0.62, 0.42, 0.04, wallDark, -4.0, 2.35, 2.0)
  addBox(0.52, 0.32, 0.045, new T.MeshStandardMaterial({ color: '#c4c0ad', roughness: 0.9 }), -4.0, 2.35, 2.01)
  addBox(0.58, 0.78, 0.04, wallDark, 4.0, 1.72, 1.2)
  addBox(0.5, 0.7, 0.045, new T.MeshStandardMaterial({ color: '#cac6b4', roughness: 0.9 }), 4.0, 1.72, 1.21)

  // Local state.
  let x = 0
  let z = 3.85
  let stride = 0
  let stepIndex = 0
  let falling = 0
  let doorCue = false
  let fallCue = false

  function blocked(nx: number, nz: number) {
    if (nx < ROOM.minX || nx > ROOM.maxX) return true
    if (nz > ROOM.maxZ || nz < ROOM.minZ) return true
    // The front wall blocks everyone except the service door opening.
    if (nz < -8.45 && nz > -9.55 && Math.abs(nx) > ROOM.doorHalf) return true
    for (const item of OBSTACLES) {
      if (Math.abs(nx - item.x) < item.hw + 0.28 && Math.abs(nz - item.z) < item.hd + 0.28) return true
    }
    return false
  }

  function reset() {
    x = 0
    z = 3.85
    stride = 0
    stepIndex = 0
    falling = 0
    doorCue = false
    fallCue = false
  }

  function update(camera: T.PerspectiveCamera, input: PrologueInput): PrologueResult {
    const { dt, time } = input
    const flicker = !reducedFlashes() && Math.sin(time * 19.3) * Math.sin(time * 7.1) > 0.72
    for (const [index, fixture] of fixtures.entries()) {
      const flickering = index === fixtures.length - 1 && flicker
      fixture.light.intensity = fixture.base * (flickering ? 0.35 : 1)
      ;(fixture.panel.material as T.MeshStandardMaterial).emissiveIntensity = flickering ? 0.5 : 1.55
    }
    exitLight.intensity = 0.72 + Math.sin(time * 2.4) * 0.08

    if (falling > 0) {
      falling += dt
      const k = Math.min(1, falling / FALL_TIME)
      const drop = k * k * 5.4
      camera.position.set(x, ROOM.eye - drop, z)
      camera.rotation.set(input.pitch - k * 0.42, input.yaw + k * 0.12, k * 0.38, 'YXZ')
      return { done: falling >= FALL_TIME, falling: true }
    }

    const mx = (-Math.sin(input.yaw) * input.forward + Math.cos(input.yaw) * input.right)
    const mz = (-Math.cos(input.yaw) * input.forward - Math.sin(input.yaw) * input.right)
    const len = Math.hypot(mx, mz)
    const moving = len > 0.01
    if (moving) {
      const speed = input.sprint ? 4.35 : 2.65
      const step = speed * dt / len
      const nx = x + mx * step
      const nz = z + mz * step
      if (!blocked(nx, z)) x = nx
      if (!blocked(x, nz)) z = nz
      stride += Math.hypot(mx, mz) * step
      if (stride >= 1.15) {
        stride %= 1.15
        audio.cue(`stone${stepIndex % 4}` as 'stone0', input.sprint ? 0.18 : 0.12, 0.94)
        stepIndex++
      }
    }

    if (!doorCue && z < -8.75) {
      doorCue = true
      audio.cue('click', 0.16, 0.72)
    }
    if (!fallCue && z < -9.62) {
      fallCue = true
      falling = 0.001
      audio.cue('cross', 0.48, 0.82)
      audio.cue('fold', 0.22, 0.7)
      return update(camera, { ...input, dt: 0 })
    }

    const bob = moving ? Math.sin(stride / 1.15 * Math.PI * 2) * 0.025 : 0
    camera.position.set(x, ROOM.eye + bob, z)
    camera.rotation.set(
      input.pitch + input.sway.pitch,
      input.yaw + input.sway.yaw,
      input.sway.roll,
      'YXZ',
    )
    return { done: false, falling: false }
  }

  return { scene, update, reset }
}
