import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import type { Mixer } from '../app/audio'
import { Motion, PLAYER_RADIUS, dt } from '../shared/motion'
import { spatial } from '../shared/audio'
import { CELL, dampSpot, gateClear, level0Spawn, noclip, northCell, shiftGate, shiftWalls } from './plan'
import { BEING_RADIUS } from './being'
import { setTextureAnisotropyLimit } from './quality'
import { level0Ladder, loadChairModels } from './models'
import { level0Wing, level0World } from './layout'
import { buildLevel0 } from './scene'
import { loadLevel0Furniture } from './furniture'
import { Level0Ambience } from './ambience'
import { buildLevel0Interactables } from './interact'
import { StandeeVoice, loadStandeeModel } from './standee'
import { t, tFormat } from '../app/i18n'
import { reducedFlashes, soundCaptions } from '../app/comfort'
import { saveBestRun } from '../app/record'
import { soundArrow } from '../app/sound-captions'
import { createSoundCaptionView } from '../app/sound-caption-view'
import { haptic } from '../app/telegram'
import { enterImmersive } from '../app/immersive'
import { askLandscape, bindLandscapeResume, bindLeave, clearLandscapeAsk, isPortraitTouch, markPlayed, setMenuMode, type MenuMode } from '../app/menu'
import { mark } from '../app/ready'
import { fitRenderer, FrameBudget, initialQuality, profiles, qualityPreference, type Quality } from '../app/view'
import { lookSensitivity } from '../app/look'
import { touchControls } from '../app/touch'
import { createLevel0Metrics } from './metrics'
import { Level0Encounters, crtInteractId, type EncounterEvent } from './encounters'
import { surfaceAt } from './surface'
import { createLevel0Nav } from './nav'
import { isGeneratedRoomVisible } from './visibility'
import { Level0Run, doorRefusal, formatRunTime, objectiveChecklist } from './run'

const canvas = document.querySelector('canvas')!
const menu = document.querySelector('main')!
const play = menu.querySelector<HTMLButtonElement>('#play')!
const status = document.querySelector('#error')!
const aim = document.querySelector<HTMLElement>('#aim')!
const hint = document.querySelector<HTMLElement>('#hint')!
const notice = document.querySelector<HTMLElement>('#notice')!
const caption = document.querySelector<HTMLElement>('#caption')!
const soundCaption = document.querySelector<HTMLElement>('#sound-caption')!
const soundCaptionView = createSoundCaptionView(soundCaption)
const objective = document.querySelector<HTMLElement>('#objective')!
const objectiveStepElements = [...document.querySelectorAll<HTMLElement>('#objective-steps li')]
const debug = document.querySelector('pre')!
const statTime = document.querySelector<HTMLElement>('#stat-time')!
const statRooms = document.querySelector<HTMLElement>('#stat-rooms')!
const statEvents = document.querySelector<HTMLElement>('#stat-events')!
const statBest = document.querySelector<HTMLElement>('#stat-best')!
const recordNote = document.querySelector<HTMLElement>('#record-note')!

function lookDir(pitch: number, yaw: number) {
  return new T.Vector3(0, 0, -1).applyEuler(new T.Euler(pitch, yaw, 0, 'YXZ'))
}

function lookingAtGate(eye: T.Vector3, pitch: number, yaw: number) {
  const look = lookDir(pitch, yaw)
  const to = new T.Vector3(shiftGate.x - eye.x, shiftGate.y - eye.y, shiftGate.z - eye.z)
  const distance = to.length()
  if (distance < 0.4 || distance > 14) return false
  to.multiplyScalar(1 / distance)
  return look.dot(to) > 0.42
}

function nearNoclip(feet: T.Vector3, pitch: number, yaw: number) {
  const dx = feet.x - noclip.trigger.x
  const dz = feet.z - noclip.trigger.z
  if (Math.hypot(dx, dz) > noclip.trigger.radius) return false
  const look = lookDir(pitch, yaw)
  // Panel faces +Z (into the room). Player should look roughly toward -Z.
  return look.z < -0.35
}

export type Level0Controller = {
  requestStart(mode: 'touch' | 'mouse', gestureUsed?: boolean): void
  pause(): void
  back(): boolean
  setActive(active: boolean): void
  resize(): void
}

export type Level0Runtime = {
  telegram: boolean
  context?: WebGL2RenderingContext
  immersive?: () => void
  onMode?: (mode: MenuMode | 'playing') => void
  active?: boolean
  quality?: Quality
  onController?: (controller: Level0Controller) => void
}

/** Level 0 playable slice. */
export async function level0Main(audio: Mixer, runtime?: Level0Runtime): Promise<Level0Controller> {
  const params = new URLSearchParams(location.search)
  const telegram = runtime?.telegram ?? false
  let quality = runtime?.quality ?? initialQuality(telegram, document.documentElement.classList.contains('touch'))
  const capture = params.has('splashShot') || params.has('shot') || params.has('being')
  const budget = !capture && qualityPreference() === 'auto' ? new FrameBudget() : undefined
  const deferChairs = telegram && quality !== 'high' && !capture
  setTextureAnisotropyLimit(profiles[quality].anisotropy)
  let hostActive = runtime?.active ?? true
  let contextLost = false
  let frameId: number | undefined
  let pendingLock = false
  let dragMode = false
  let edgeLookX = 0
  let edgeLookY = 0
  function setFreeLook(on: boolean) {
    canvas.classList.toggle('free-look', on)
    if (!on) edgeLookX = edgeLookY = 0
  }
  const active = () => hostActive && !document.hidden && !contextLost
  function scheduleFrame() {
    if (active() && frameId === undefined) frameId = requestAnimationFrame(frame)
  }

  function setMode(mode: MenuMode) {
    setMenuMode(mode)
    runtime?.onMode?.(mode)
  }

  const furniturePromise = loadLevel0Furniture().catch(err => {
    console.warn('Level 0 furniture models unavailable', err)
    return undefined
  })
  const standeePromise = loadStandeeModel().catch(err => {
    console.warn('Caveman cutout unavailable, keeping cardboard greeter', err)
  })
  await RAPIER.init()
  mark('physics')
  const sim = new Motion(level0World)
  sim.addLadder(level0Ladder)
  for (const solid of shiftWalls) sim.setSolid(solid, false)

  const scene = new T.Scene()
  const [furniture] = await Promise.all([furniturePromise, standeePromise])
  const metrics = createLevel0Metrics()
  const {
    shiftMeshes,
    pulse,
    entity,
    stream,
    standees,
    shadows,
    setShadowSize,
    assetsReady,
    setBlackout,
    alterCell,
    resetAlterations,
    lampEnvironment,
    setCrtPower,
    resetCrtPower,
  } = buildLevel0(scene, sim, furniture, metrics, deferChairs)
  const interact = buildLevel0Interactables(scene, { setCrtPower })
  const ambience = new Level0Ambience(audio)
  const standeeVoice = new StandeeVoice({
    play: (greeting, volume, spot) => audio.speak(
      greeting.code,
      volume,
      { x: spot.x, y: 1.35, z: spot.z },
    ),
    stop: () => audio.stopSpeech(),
  })

  const renderer = new T.WebGLRenderer({ canvas, context: runtime?.context, antialias: quality === 'high' })
  const antialias = renderer.getContext().getContextAttributes()?.antialias
  function configureShadows() {
    const size = profiles[quality].shadowSize
    setShadowSize(size)
    renderer.shadowMap.enabled = size > 0
    renderer.shadowMap.type = T.PCFShadowMap
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate = size > 0
  }
  configureShadows()
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  const camera = new T.PerspectiveCamera(72, 1, 0.04, 60)

  for (let i = 0; i < 3 && !sim.grounded; i++)
    sim.step({ forward: 0, right: 0, yaw: 0, sprint: false, jump: false })

  const keys = new Set<string>()
  let yaw = 0,
    pitch = -0.05,
    playing = false,
    jump = false,
    started = false,
    redraw = true
  let previousTime = performance.now(),
    lag = 0,
    time = 0,
    until = 0,
    nextBreath = 0,
    nextShadow = 0,
    nextTelemetry = 0,
    nextRadioNoise = 0
  let seenLandmark = false,
    visitedNorth = false,
    sealed = false,
    away = 0,
    noclipCool = 0,
    nextAwayHint = 0,
    nextRadioCaption = 0,
    over = false
  let wasChasing = false
  const prev = new T.Vector3().copy(sim.position)
  const curr = prev.clone()
  stream(curr.x, curr.z)
  let markedFrame = false
  let resolveFirstFrame!: () => void
  const firstFrame = new Promise<void>(resolve => { resolveFirstFrame = resolve })
  let playerSpeed = 0
  let playerVx = 0
  let playerVz = 0
  let playerJumped = false
  let playerSprinting = false
  let exposure = 1.15
  let exposureTarget = 1.15
  let activeEncounter: EncounterEvent | undefined
  const run = new Level0Run()
  const sightNav = createLevel0Nav(level0Wing.cells, level0Wing.links)
  const frustum = new T.Frustum()
  const projectionScreen = new T.Matrix4()
  const roomPoint = new T.Vector3()

  function syncCamera(eye: T.Vector3) {
    camera.position.copy(eye)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
    projectionScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(projectionScreen)
  }

  function isVisiblePoint(x: number, z: number) {
    const dx = x - curr.x
    const dz = z - curr.z
    const distance = Math.hypot(dx, dz)
    if (distance < 0.8) return true
    const look = lookDir(pitch, yaw)
    const dot = (dx * look.x + dz * look.z) / distance
    if (dot < 0.25) return false
    return sightNav.hasSight({ x: curr.x, z: curr.z }, { x, z }, sealed)
  }

  /** Conservative check for altered rooms: frustum, real lamp shells and sight lines. */
  function isRoomVisible(ix: number, iz: number) {
    return isGeneratedRoomVisible(ix, iz, {
      frustum,
      hasSight: (x, z) => sightNav.hasSight({ x: curr.x, z: curr.z }, { x, z }, sealed),
      inView: (x, y, z) => {
        roomPoint.set(x, y, z).project(camera)
        return (
          roomPoint.z >= -1 && roomPoint.z <= 1 &&
          Math.abs(roomPoint.x) <= 1 && Math.abs(roomPoint.y) <= 1
        )
      },
    })
  }

  const encounters = new Level0Encounters({
    reachable: (x, z) => entity.canReach(x, z, sealed),
    visible: isVisiblePoint,
    roomVisible: isRoomVisible,
  })

  function canSeeInteract(x: number, z: number) {
    return sightNav.hasSight({ x: curr.x, z: curr.z }, { x, z }, sealed)
  }

  function cleanupEncounter(event: EncounterEvent | undefined) {
    if (!event) return
    if (event.kind === 'blackout') setBlackout(event.cells, false, curr.x, curr.z)
    else if (event.kind === 'crt') interact.deactivateFarCrt(crtInteractId(event.id))
  }

  function startEncounter(event: EncounterEvent, eye: T.Vector3) {
    if (event.kind === 'investigate') {
      if (!entity.investigate(event.x, event.z, time, sealed)) {
        encounters.dismiss(time)
        return false
      }
      const { gain, pan } = spatial(eye, yaw, { x: event.x, y: 1.5, z: event.z })
      if (gain > 0.01) audio.distant('scrape', 1.15 * gain, pan)
    } else if (event.kind === 'changed') {
      if (isRoomVisible(event.cell[0], event.cell[1])) {
        encounters.dismiss(time)
        return false
      }
      alterCell(event.cell[0], event.cell[1], curr.x, curr.z)
      const { gain, pan } = spatial(eye, yaw, {
        x: event.cell[0] * CELL,
        y: 1.5,
        z: event.cell[1] * CELL,
      })
      if (gain > 0.01) audio.distant('whisper', 0.75 * gain, pan)
      tell(t('roomChanged'), 2.8)
    } else if (event.kind === 'blackout') {
      setBlackout(event.cells, true, curr.x, curr.z)
      const { gain, pan } = spatial(eye, yaw, {
        x: event.cell[0] * CELL,
        y: 2.4,
        z: event.cell[1] * CELL,
      })
      if (gain > 0.01) audio.distant('buzz', 1.1 * gain, pan)
    } else {
      const id = crtInteractId(event.id)
      interact.activateFarCrt({
        id,
        x: event.x,
        y: event.y,
        z: event.z,
        yaw: event.yaw,
        tiltX: event.tiltX,
        tiltZ: event.tiltZ,
      })
      audio.cue('signal', 0.2, 0.62, { x: event.x, y: event.y + 0.8, z: event.z })
    }
    return true
  }
  const portrait = matchMedia('(orientation: portrait)')

  let pendingResize = false
  function resize() {
    pendingResize = redraw = true
    scheduleFrame()
  }

  function applyResize() {
    pendingResize = false
    const fit = fitRenderer(renderer, camera, quality, telegram)
    const search = new URLSearchParams(location.search)
    const shotScale = Number(search.get('shotScale'))
    // Capture-only override: render loader art above the gameplay pixel budget.
    if (search.has('splashShot') && Number.isFinite(shotScale) && shotScale > 0) {
      renderer.setPixelRatio(Math.min(4, shotScale))
      renderer.setSize(fit.width, fit.height, false)
    }
    if (search.has('telemetry')) {
      console.info('[backrooms] drawing-buffer', renderer.getDrawingBufferSize(new T.Vector2()).toArray().join('x'))
    }
  }
  applyResize()
  window.addEventListener('resize', resize)
  window.visualViewport?.addEventListener('resize', resize)

  // Dev: ?splashShot=<name> frames, ?being=1 stands in the wing looking at the entity.
  const telemetry = params.has('telemetry')
  function snapshot() {
    return {
      ...metrics.snapshot(), quality, active: active(), playing, antialias,
      bufferWidth: canvas.width, bufferHeight: canvas.height, shadowSize: profiles[quality].shadowSize,
      controls: !playing ? 'menu' : touch.active ? 'touch' : dragMode ? 'drag' : 'locked',
    }
  }
  Object.assign(window, { __level0Metrics: snapshot })
  const splashShot = params.has('splashShot')
  const beingShot = params.has('being')
  const chairShot = params.get('shot') === 'chair'
  const shotManual = chairShot && params.has('capture')
  let shotStart = performance.now()
  let shotCut = false

  type SplashPose = {
    name: string
    x: number
    z: number
    yaw: number
    pitch: number
    setup?: () => void
  }
  const splashExtras: T.Object3D[] = []
  let splashFlicker: { light: T.PointLight; base: number } | undefined
  function clearSplashExtras() {
    for (const extra of splashExtras.splice(0)) extra.removeFromParent()
    splashFlicker = undefined
  }
  function splashLight(
    color: number,
    intensity: number,
    distance: number,
    x: number,
    y: number,
    z: number,
  ) {
    const light = new T.PointLight(color, intensity, distance, 1.6)
    light.position.set(x, y, z)
    scene.add(light)
    splashExtras.push(light)
    return light
  }

  const splashPresets: SplashPose[] = [
    {
      // Symmetrical dark doorway with the mirrored STOP sign, lamp above.
      name: 'doorway',
      x: 0.22,
      z: 6.62,
      yaw: Math.PI,
      pitch: 0,
      setup() {
        const light = splashLight(0xffecb4, 1.45, 8.5, 0.25, 2.3, 9.35)
        splashFlicker = { light, base: light.intensity }
      },
    },
    {
      // Movie armchair under the ceiling panels, three-quarter front view.
      name: 'armchair',
      x: 7.2,
      z: 7.55,
      yaw: 1.0,
      pitch: -0.15,
      setup() {
        splashLight(0xffefc0, 0.95, 7, 5.05, 2.45, 5.6)
      },
    },
    {
      // Ladder up to the dark ceiling niche in the start room.
      name: 'ladder',
      x: 1.75,
      z: -0.9,
      yaw: Math.PI,
      pitch: 0.11,
      setup() {
        splashLight(0xfff0c4, 0.75, 6, 1.75, 2.2, 1.45)
      },
    },
    {
      // Colonnade of fluorescents receding into the procedural wing.
      name: 'depth',
      x: 16.2,
      z: 5.4,
      yaw: 0,
      pitch: -0.02,
    },
  ]
  const titlePose: SplashPose = {
    // Title screen: show depth and fluorescents, not the spawn wall corner.
    name: 'title',
    x: 0.12,
    z: -1.05,
    yaw: level0Spawn.yaw,
    pitch: -0.04,
  }

  function findSplashShot(indexOrName: number | string) {
    if (typeof indexOrName === 'string') return splashPresets.find(s => s.name === indexOrName)
    return splashPresets[indexOrName]
  }

  function poseAt(shot: SplashPose) {
    clearSplashExtras()
    sim.warp({ x: shot.x, y: 0, z: shot.z })
    prev.copy(sim.position)
    curr.copy(sim.position)
    yaw = shot.yaw
    pitch = shot.pitch
    if (splashShot) {
      // Build the whole streamed neighbourhood now so shots are stable.
      for (let i = 0; i < 90; i++) stream(shot.x, shot.z)
      shadows(shot.x, shot.z)
      renderer.shadowMap.needsUpdate = true
      shot.setup?.()
    }
    redraw = true
  }

  // Title screen: show depth and fluorescents, not the spawn wall corner.
  if (!splashShot && !chairShot) poseAt(titlePose)

  function applyChairShot(t: number) {
    const lerp = (a: number, b: number, k: number) => a + (b - a) * k
    const ease = (k: number) => k * k * (3 - 2 * k)
    let x = 0.15
    let z = 5.58
    let yaw = -Math.PI / 2
    let pitch = -0.045
    if (t < 8) {
      if (t <= 4) {
        const k = ease(t / 4)
        x = lerp(0.15, 0.8, k)
        z = lerp(5.58, 5.45, k)
        yaw = lerp(-Math.PI / 2 - 0.05, -Math.PI / 2, k)
      } else {
        const k = ease(Math.min(1, (t - 4) / 3))
        x = 0.8
        z = lerp(5.45, 4.95, k)
      }
    } else {
      // Hard cut: diagonal view into the procedural wing, far panels in frame.
      x = 19.7
      z = 4.2
      const dx = 22.8 - x
      const dz = 8.0 - z
      yaw = Math.atan2(-dx, -dz)
      pitch = -0.06
    }
    camera.position.set(x, 1.65, z)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
  }

  if (chairShot) {
    document.documentElement.classList.add('shot')
    entity.body.visible = false
    menu.hidden = true
    aim.hidden = true
    notice.hidden = true
    document.querySelector<HTMLElement>('#touch-controls')!.hidden = true
    applyChairShot(0)
    Object.assign(window, {
      __shotReady: true,
      __shotDuration: 12,
      __shotSeek(t: number, type = 'image/png') {
        applyChairShot(t)
        pulse(t)
        renderer.render(scene, camera)
        return canvas.toDataURL(type, 0.94)
      },
      __shotPlay() {
        shotStart = performance.now()
        shotCut = false
      },
      __shotView(x: number, z: number, yaw: number, pitch: number) {
        camera.position.set(x, 1.65, z)
        camera.rotation.set(pitch, yaw, 0, 'YXZ')
        pulse(0)
        renderer.render(scene, camera)
        return canvas.toDataURL('image/png')
      },
    })
  }

  if (params.has('explore')) {
    Object.assign(window, {
      __exploreGo(x: number, z: number, viewYaw: number, viewPitch = -0.05) {
        sim.warp({ x, y: 0, z })
        prev.copy(sim.position)
        curr.copy(sim.position)
        yaw = viewYaw
        pitch = viewPitch
        entity.body.visible = false
        playing = true
        started = true
        menu.hidden = true
        aim.hidden = true
        redraw = true
        scheduleFrame()
        return true
      },
    })
  }

  if (beingShot) {
    Object.assign(window, {
      __beingReady: () => entity.body.userData.dressed === true,
      __beingGo() {
        const p = entity.body.position
        sim.warp({ x: p.x - 11, y: 0, z: p.z + 0.2 })
        prev.copy(sim.position)
        curr.copy(sim.position)
        yaw = -Math.PI / 2
        pitch = -0.02
        playing = true
        started = true
        menu.hidden = true
        aim.hidden = true
        audio.play(true)
        redraw = true
        scheduleFrame()
        return true
      },
    })
  }

  function applySplashLoop(t: number) {
    const base = splashPresets.find(shot => shot.name === 'doorway')!
    const phase = (t / 5) * Math.PI * 2
    const x = base.x + Math.sin(phase) * 0.03
    const z = base.z + Math.sin(phase) * 0.11
    const yawNow = base.yaw + Math.sin(phase) * 0.01
    const pitchNow = base.pitch + Math.sin(phase) * 0.004
    camera.position.set(x, sim.position.y + sim.eyeOffset, z)
    camera.rotation.set(pitchNow, yawNow, 0, 'YXZ')
    if (splashFlicker) {
      splashFlicker.light.intensity = splashFlicker.base *
        (1 + 0.055 * Math.sin(phase * 3) + 0.028 * Math.sin(phase * 7))
    }
  }

  if (splashShot) {
    entity.body.visible = false
    Object.assign(window, {
      __splashReady: false,
      __splashGo(indexOrName: number | string) {
        const shot = findSplashShot(indexOrName)
        if (!shot) return false
        poseAt(shot)
        playing = true
        started = true
        menu.hidden = true
        aim.hidden = true
        return true
      },
      async __splashPng() {
        redraw = true
        await new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())))
        return canvas.toDataURL('image/png')
      },
      __splashSeek(t: number, type = 'image/png', quality = 0.94) {
        applySplashLoop(t)
        pulse(0)
        renderer.render(scene, camera)
        return canvas.toDataURL(type, quality)
      },
    })
    assetsReady.finally(() => {
      Object.assign(window, { __splashReady: true })
    })
  }

  function tell(message: string, seconds = 1.5) {
    notice.textContent = message
    until = time + seconds
  }



  function useNearby() {
    if (!playing || over) return
    const eye = new T.Vector3().copy(sim.position)
    eye.y += sim.eyeOffset
    const target = interact.target(eye, lookDir(pitch, yaw), canSeeInteract)
    if (!target) return
    const result = interact.use(target)
    haptic(result.cue === 'fault' ? 'warning' : 'light')
    if (result.cell) setBlackout([result.cell], !result.on, curr.x, curr.z)
    if (result.cue === 'fault') {
      audio.cue('click', 0.14, 1.1, { x: result.x, y: result.y, z: result.z })
      audio.cue('deny', 0.12, 1.55, { x: result.x, y: result.y, z: result.z })
    } else {
      audio.cue(
        result.cue,
        result.cue === 'tune' ? 0.2 : 0.16,
        result.cue === 'tune' ? 0.68 : 0.92,
        { x: result.x, y: result.y, z: result.z },
      )
    }
    if (result.kind === 'crt' && result.id !== 'crt' && !result.on) {
      const ended = encounters.dismiss(time)
      if (ended) cleanupEncounter(ended)
      activeEncounter = undefined
    }
    tell(t(result.message), 2.4)
  }

  function look(dx: number, dy: number) {
    const scale = lookSensitivity() * 0.002
    yaw -= dx * scale
    pitch = T.MathUtils.clamp(pitch - dy * scale, -1.45, 1.45)
  }

  function pause() {
    pendingLock = false
    clearLandscapeAsk(false)
    setFreeLook(false)
    if (!playing || over) return
    redraw = true
    playing = false
    standeeVoice.silence()
    caption.hidden = true
    soundCaptionView.clear()
    audio.play(false)
    keys.clear()
    jump = false
    playerSpeed = 0
    playerVx = 0
    playerVz = 0
    playerJumped = false
    playerSprinting = false
    if (touch.active) touch.hide()
    menu.hidden = false
    aim.hidden = true
    setMode('pause')
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }

  function gameOver() {
    if (over) return
    over = true
    playing = false
    redraw = true
    keys.clear()
    jump = false
    standeeVoice.silence()
    caption.hidden = true
    soundCaptionView.clear()
    haptic('error')
    audio.cueDefeat('deny', 0.55, 0.62)
    audio.cueDefeat('fold', 0.35, 0.5)
    ambience.cut(time + 8)
    audio.play(false, 1400)
    setFreeLook(false)
    if (touch.active) touch.hide()
    menu.hidden = false
    aim.hidden = true
    setMode('over')
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }

  function finishRun() {
    if (over) return
    over = true
    playing = false
    redraw = true
    keys.clear()
    jump = false
    playerSpeed = 0
    playerVx = 0
    playerVz = 0
    playerJumped = false
    playerSprinting = false
    standeeVoice.silence()
    caption.hidden = true
    aim.classList.remove('valid')
    const ended = encounters.reset(time)
    cleanupEncounter(ended ?? activeEncounter)
    activeEncounter = undefined
    const stats = run.finish()
    statTime.textContent = formatRunTime(stats.elapsed)
    statRooms.textContent = String(stats.rooms)
    statEvents.textContent = String(stats.events)
    const { best, isRecord } = saveBestRun(stats)
    statBest.textContent = formatRunTime(best.elapsed)
    recordNote.hidden = false
    recordNote.textContent = isRecord
      ? t('newRecord')
      : tFormat('bestRunNote', {
          time: formatRunTime(best.elapsed),
          rooms: best.rooms,
          events: best.events,
        })
    soundCaptionView.clear()
    haptic('success')
    audio.cue('signal', 0.26, 0.46, {
      x: noclip.trigger.x,
      y: 1.2,
      z: noclip.trigger.z,
    })
    audio.cue('fold', 0.24, 0.6)
    audio.play(false, 900)
    setFreeLook(false)
    if (touch.active) touch.hide()
    menu.hidden = false
    aim.hidden = true
    setMode('complete')
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }

  function restartRun() {
    over = false
    run.reset()
    sealed = false
    playerSpeed = 0
    playerVx = 0
    playerVz = 0
    playerJumped = false
    playerSprinting = false
    seenLandmark = false
    visitedNorth = false
    away = 0
    noclipCool = 0
    nextAwayHint = 0
    nextRadioCaption = 0
    soundCaptionView.clear()
    wasChasing = false
    nextBreath = 0
    nextShadow = 0
    nextTelemetry = 0
    nextRadioNoise = 0
    for (const solid of shiftWalls) sim.setSolid(solid, false)
    for (const mesh of shiftMeshes) mesh.visible = false
    const endedEncounter = encounters.reset(time)
    cleanupEncounter(endedEncounter ?? activeEncounter)
    activeEncounter = undefined
    entity.reset()
    const resetSwitches = interact.reset()
    for (const cell of resetSwitches) setBlackout([cell], false, curr.x, curr.z)
    resetAlterations(curr.x, curr.z)
    resetCrtPower()
    standeeVoice.reset()
    caption.hidden = true
    aim.classList.remove('valid')
    ambience.reset()
    sim.warp(level0Spawn)
    prev.copy(sim.position)
    curr.copy(sim.position)
    yaw = level0Spawn.yaw
    pitch = -0.05
    setMode('title')
  }

  function returnToTitle() {
    redraw = true
    scheduleFrame()
    playing = false
    started = false
    setFreeLook(false)
    restartRun()
    audio.toTitle()
    menu.hidden = false
    aim.hidden = true
    if (touch.active) touch.hide()
  }

  const touch = touchControls({
    look,
    use: () => useNearby(),
    jump: () => {
      jump = true
    },
    crouch: () => {},
    sound: () => document.querySelector<HTMLInputElement>('#sound-toggle')!.click(),
    pause,
  })

  portrait.addEventListener('change', () => {
    if (portrait.matches && touch.active) pause()
  })

  function lockError() {
    if (!pendingLock || !active()) return
    pendingLock = false
    if (telegram) {
      dragMode = true
      startPlaying()
    } else {
      audio.play(false)
      status.textContent = t('lockError')
    }
  }

  function beginTouchPlay() {
    if (!active() || menu.hidden) return
    touch.show()
    startPlaying()
  }
  bindLandscapeResume(beginTouchPlay)
  bindLeave(returnToTitle)

  function requestStart(mode: 'touch' | 'mouse', gestureUsed = false) {
    if (!active() || playing || pendingLock) return
    status.textContent = ''
    dragMode = false
    if (!gestureUsed) audio.unlock()
    if (mode === 'touch') {
      if (!gestureUsed) (runtime?.immersive ?? enterImmersive)()
      if (isPortraitTouch()) askLandscape(menu.dataset.mode !== 'pause')
      else beginTouchPlay()
      return
    }
    pendingLock = true
    // A cold Mini App load has already consumed the original click.
    if (telegram && gestureUsed) return lockError()
    try {
      canvas.requestPointerLock()?.catch(lockError)
    } catch {
      lockError()
    }
  }
  if (!runtime) play.onclick = () => requestStart(document.documentElement.classList.contains('touch') ? 'touch' : 'mouse')

  document.addEventListener('pointerlockerror', lockError)
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas) {
      if (!pendingLock || !active()) return document.exitPointerLock()
      pendingLock = false
      dragMode = false
      startPlaying()
    } else if (!over && !dragMode && !touch.active) pause()
  })

  function startPlaying() {
    const retry = over
    if (over) restartRun()
    playing = true
    setFreeLook(dragMode && !touch.active)
    scheduleFrame()
    runtime?.onMode?.('playing')
    audio.play(true)
    if (!started) {
      started = true
      // Leave the title camera pose; put the player at the real spawn.
      sim.warp(level0Spawn)
      prev.copy(sim.position)
      curr.copy(sim.position)
      yaw = level0Spawn.yaw
      pitch = -0.05
      encounters.reset(time)
      audio.cue('draw', 0.22)
      tell(t('intro'), 3.2)
    } else if (retry) {
      audio.cue('draw', 0.18)
      tell(t('intro'), 2.4)
    }
    run.visit(curr.x, curr.z)
    previousTime = performance.now()
    markPlayed()
    menu.hidden = true
    aim.hidden = false
    status.textContent = ''
    play.querySelector('span')!.textContent = t('resume')
  }

  function back() {
    if (document.documentElement.classList.contains('need-rotate')) clearLandscapeAsk()
    else if (playing || pendingLock) pause()
    else if (started) returnToTitle()
    else return false
    return true
  }

  function refreshActivity() {
    if (!active()) {
      pause()
      if (frameId !== undefined) cancelAnimationFrame(frameId)
      frameId = undefined
    } else {
      previousTime = performance.now()
      resize()
    }
  }
  function setActive(value: boolean) {
    hostActive = value
    refreshActivity()
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    contextLost = true
    refreshActivity()
    status.textContent = t('webglLost')
  })
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false
    configureShadows()
    nextShadow = 0
    status.textContent = ''
    refreshActivity()
  })
  window.addEventListener('blur', pause)
  document.addEventListener('visibilitychange', refreshActivity)
  window.addEventListener('mousemove', e => {
    if (playing && document.pointerLockElement === canvas) look(e.movementX, e.movementY)
  })
  canvas.addEventListener('pointermove', e => {
    if (!playing || !dragMode || e.pointerType === 'touch') return
    look(e.movementX, e.movementY)
    const rect = canvas.getBoundingClientRect()
    const margin = Math.min(72, Math.min(rect.width, rect.height) * 0.2)
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    edgeLookX = x < margin ? x / margin - 1 : x > rect.width - margin ? (x - (rect.width - margin)) / margin : 0
    edgeLookY = y < margin ? y / margin - 1 : y > rect.height - margin ? (y - (rect.height - margin)) / margin : 0
  })
  canvas.addEventListener('pointerleave', () => {
    edgeLookX = edgeLookY = 0
  })
  window.addEventListener('keydown', e => {
    if (e.code === 'F3' && !play.disabled) {
      e.preventDefault()
      if (!e.repeat) {
        redraw = true
        scheduleFrame()
        debug.hidden = !debug.hidden
      }
    }
    if (!playing) return
    if (e.code === 'Escape') {
      pause()
      return
    }
    if (e.code === 'KeyE' && !e.repeat) {
      useNearby()
      return
    }
    keys.add(e.code)
    if (e.code === 'Space' && !e.repeat) jump = true
  })
  window.addEventListener('keyup', e => keys.delete(e.code))
  document.addEventListener('contextmenu', e => e.preventDefault())

  const down = (key: string) => Number(keys.has(key))

  let renderedPlay = false
  let objectiveShown = ''
  function renderObjective() {
    const items = objectiveChecklist(
      seenLandmark,
      visitedNorth,
      sealed,
      interact.isOn('radio'),
      interact.isOn('crt'),
    )
    objectiveStepElements.forEach((element, index) => {
      const item = items[index]
      if (!item) return
      element.classList.toggle('done', item.done)
      element.classList.toggle('current', item.current)
      if (item.current) element.setAttribute('aria-current', 'step')
      else element.removeAttribute('aria-current')
    })
    objective.hidden = false
  }
  function frame(now: number) {
    frameId = undefined
    if (!active()) return
    if (playing || !started || chairShot) scheduleFrame()
    if (!playing && started && !redraw && !chairShot) return
    const elapsed = Math.max(0, now - previousTime)
    if (!playing && !redraw && !capture && elapsed < 1000 / profiles[quality].menuFps - 1) return
    previousTime = now
    if (playing && budget) {
      const next = budget.sample(elapsed, quality)
      if (next !== quality) {
        quality = next
        setTextureAnisotropyLimit(profiles[next].anisotropy)
        configureShadows()
        nextShadow = 0
        pendingResize = true
        mark('quality-' + next)
        if (time >= until) {
          tell(t(next === 'low' ? 'qualityReducedLow' : 'qualityReducedBalanced'), 2.8)
        }
      }
    }
    if (pendingResize) applyResize()
    stream(curr.x, curr.z)
    if (chairShot) {
      if (shotManual) return
      const t = Math.min(12, Math.max(0, (now - shotStart) / 1000))
      applyChairShot(t)
      pulse(t)
      if (t >= 8 && !shotCut) {
        shotCut = true
        audio.cue('soft2', 0.2, 0.9)
      }
      renderer.render(scene, camera)
      return
    }
    redraw = false
    const forward = down('KeyW') - down('KeyS') + touch.motion.forward
    const right = down('KeyD') - down('KeyA') + touch.motion.right
    const sprint = touch.motion.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight')
    const crouch = keys.has('KeyC') || keys.has('ControlLeft') || keys.has('ControlRight') || touch.motion.crouch
    playerJumped = false
    playerSprinting = false
    if (!playing && !started) time += Math.min(0.05, elapsed / 1000)
    if (playing) {
      const frameSeconds = Math.min(0.05, elapsed / 1000)
      if (dragMode && (edgeLookX || edgeLookY)) {
        const edgeScale = lookSensitivity()
        yaw -= edgeLookX * 2.2 * edgeScale * frameSeconds
        pitch = T.MathUtils.clamp(pitch - edgeLookY * 1.5 * edgeScale * frameSeconds, -1.45, 1.45)
      }
      lag += Math.min(0.1, elapsed / 1000)
      while (lag >= dt) {
        prev.copy(curr)
        const prevFeetY = sim.feetY
        const events = sim.step({ forward, right, yaw, jump, sprint, crouch })
        jump = false
        curr.copy(sim.position)
        const currFeetY = sim.feetY
        playerVx = (curr.x - prev.x) / dt
        playerVz = (curr.z - prev.z) / dt
        playerSpeed = Math.hypot(playerVx, playerVz)
        if (events.jumped) playerJumped = true
        if (events.sprinting) playerSprinting = true
        ambience.travel(
          { x: prev.x, y: prevFeetY, z: prev.z },
          { x: curr.x, y: currFeetY, z: curr.z },
          sim.grounded,
          events,
        )

        if (Math.hypot(curr.x - dampSpot.x, curr.z - dampSpot.z) < 1.35) seenLandmark = true
        if (Math.hypot(curr.x - northCell.x, curr.z - northCell.z) < CELL * 0.42) visitedNorth = true

        if (!sealed && seenLandmark && visitedNorth) {
          const eye = curr.clone()
          eye.y += sim.eyeOffset
          if (lookingAtGate(eye, pitch, yaw)) {
            away = 0
            if (time >= nextAwayHint) {
              tell(t('turnAway'), 2.2)
              nextAwayHint = time + 4
            }
          } else {
            away += dt
            const doorwayClear = gateClear([
              { x: curr.x, z: curr.z, radius: PLAYER_RADIUS },
              {
                x: entity.body.position.x,
                z: entity.body.position.z,
                radius: BEING_RADIUS,
              },
            ])
            if (away > 0.45 && doorwayClear) {
              sealed = true
              for (const solid of shiftWalls) sim.setSolid(solid, true)
              for (const mesh of shiftMeshes) mesh.visible = true
              audio.cue('seal', 0.4, 0.92)
              haptic('success')
              tell(t('loopSeal'), 3)
            }
          }
        }

        if (noclipCool > 0) noclipCool -= dt
        else if (nearNoclip(curr, pitch, yaw) && (forward > 0.15 || touch.motion.forward > 0.15)) {
          if (run.exitReady) {
            finishRun()
            lag = 0
            break
          }
          sim.warp(noclip.exit)
          curr.copy(sim.position)
          prev.copy(curr)
          playerSpeed = 0
          playerVx = 0
          playerVz = 0
          playerJumped = false
          playerSprinting = false
          yaw = noclip.exit.yaw
          pitch = -0.05
          noclipCool = 1.4
          ambience.cut(time + 0.7)
          audio.cue('cross', 0.48, 0.88)
          audio.cue('fold', 0.22, 1.1)
          haptic('warning')
          tell(t(doorRefusal(
            seenLandmark,
            visitedNorth,
            sealed,
            interact.isOn('radio'),
            interact.isOn('crt'),
          )), 3.2)
        }

        lag -= dt
        time += dt
        run.tick(dt)
      }
      if (!over) {
      run.visit(curr.x, curr.z)
      if (run.update(sealed, interact.isOn('radio'), interact.isOn('crt'))) {
        audio.cue('signal', 0.28, 0.46, {
          x: noclip.trigger.x,
          y: 1.3,
          z: noclip.trigger.z,
        })
        audio.distant('buzz', 0.65, 0)
        entity.investigate(noclip.trigger.x, noclip.trigger.z, time, sealed)
        haptic('heavy')
        tell(t('exitReady'), 4.2)
      }
      const objectiveKey = [
        seenLandmark,
        visitedNorth,
        sealed,
        interact.isOn('radio'),
        interact.isOn('crt'),
        run.exitReady,
      ].map(Number).join('')
      if (objectiveShown !== objectiveKey) {
        objectiveShown = objectiveKey
        renderObjective()
      }
      const eye = prev.clone().lerp(curr, lag / dt)
      eye.y += sim.eyeOffset
      syncCamera(eye)
      const encounterTick = encounters.update(time, { x: curr.x, z: curr.z })
      if (encounterTick.ended) cleanupEncounter(encounterTick.ended)
      let encounterStarted = false
      if (encounterTick.started) encounterStarted = startEncounter(encounterTick.started, eye)
      if (encounterStarted && encounterTick.started) run.recordEvent()
      activeEncounter = encounterTick.started && !encounterStarted ? undefined : encounterTick.active
      const canSee = (ax: number, az: number, bx: number, bz: number) =>
        sightNav.hasSight({ x: ax, z: az }, { x: bx, z: bz }, sealed)
      const { lamps, locallyLit } = lampEnvironment(eye.x, eye.z, canSee)
      const wet = surfaceAt(curr.x, curr.z) === 'wet'
      const exitPulse = run.exitReady && !reducedFlashes() ? 0.045 + Math.sin(time * 7.3) * 0.02 : 0
      exposureTarget = 1.15 + (locallyLit ? 0 : 0.08) + (wet ? 0.015 : 0) + exitPulse
      if (activeEncounter?.kind === 'crt') {
        const id = crtInteractId(activeEncounter.id)
        if (interact.isOn(id)) {
          const occluded = !sightNav.hasSight(
            { x: curr.x, z: curr.z },
            { x: activeEncounter.x, z: activeEncounter.z },
            sealed,
          )
          audio.loop('far-crt', 'signal', 0.16, 0.55, {
            x: activeEncounter.x,
            y: activeEncounter.y + 0.8,
            z: activeEncounter.z,
          }, 0, occluded)
        }
      }
      if (interact.isOn('crt')) {
        const crtPos = interact.position('crt')
        if (crtPos) {
          const occluded = !sightNav.hasSight(
            { x: curr.x, z: curr.z },
            { x: crtPos.x, z: crtPos.z },
            sealed,
          )
          audio.loop('core-crt', 'signal', 0.075, 0.68, crtPos, 0, occluded)
        }
      }
      if (interact.isOn('radio')) {
        const radioPos = interact.position('radio')
        if (radioPos) {
          const occluded = !sightNav.hasSight(
            { x: curr.x, z: curr.z },
            { x: radioPos.x, z: radioPos.z },
            sealed,
          )
          audio.loop('radio-noise', 'tune', 0.11, 0.64, radioPos, 0, occluded)
        }
      }
      ambience.hum(eye, yaw, time, { lamps, wet, dark: !locallyLit })
      const activeStandees = standees()
      const voiceState = standeeVoice.update(
        { x: curr.x, z: curr.z },
        activeStandees,
        time,
        audio.audible,
        {
          volume: audio.speechVolume,
          visible: spot => sightNav.hasSight(
            { x: curr.x, z: curr.z },
            { x: spot.x, z: spot.z },
            sealed,
          ),
        },
      )
      if (voiceState.spot) {
        audio.cue('tune', 0.13, 0.48, { x: voiceState.spot.x, y: 1.35, z: voiceState.spot.z })
      }
      const nextCaption = voiceState.caption
      if (caption.hidden !== !nextCaption) caption.hidden = !nextCaption
      if (nextCaption && caption.textContent !== nextCaption) caption.textContent = nextCaption
      ambience.distant(eye, yaw, time, activeStandees)
      }
    }
    if (!playing) exposureTarget = 1.15
    const alpha = playing ? lag / dt : 1
    const eye = prev.clone().lerp(curr, alpha)
    eye.y += sim.eyeOffset
    camera.position.copy(eye)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    if (playing) {
      const look = lookDir(pitch, yaw)
      const frameDt = Math.min(0.05, elapsed / 1000)
      if (time >= nextRadioNoise) {
        if (interact.isOn('radio')) {
          const radioPos = interact.position('radio')
          if (radioPos) {
            const distance = Math.hypot(
              entity.body.position.x - radioPos.x,
              entity.body.position.z - radioPos.z,
            )
            if (distance <= 15) entity.investigate(radioPos.x, radioPos.z, time, sealed)
            if (soundCaptions() && time >= nextRadioCaption) {
              soundCaptionView.show(
                `${t('soundRadio')} ${soundArrow(radioPos.x - curr.x, radioPos.z - curr.z, yaw)}`,
                1.4,
                time,
              )
              nextRadioCaption = time + 5
            }
          }
        }
        nextRadioNoise = time + 1.4
      }
      const entityState = entity.update(eye, look, frameDt, time, {
        player: {
          x: curr.x,
          z: curr.z,
          vx: playerVx,
          vz: playerVz,
          speed: playerSpeed,
          sprinting: playerSprinting,
          jumped: playerJumped,
          crouched: sim.crouched,
          sealed,
        },
      })
      const entityDist = entityState.dist
      if (entityState.chasing) exposureTarget += 0.035
      if (entityState.chasing && !wasChasing && !entityState.caught) haptic('medium')
      wasChasing = entityState.chasing
      if (entityState.caught) {
        gameOver()
      } else {
        const beingPos = {
          x: entity.body.position.x,
          y: 1.45,
          z: entity.body.position.z,
        }
        const beingOccluded = !sightNav.hasSight(
          { x: curr.x, z: curr.z },
          { x: beingPos.x, z: beingPos.z },
          sealed,
        )
        const beingArrow = soundArrow(beingPos.x - curr.x, beingPos.z - curr.z, yaw)
        if (entityState.chasing && entityDist < 20 && soundCaptions()) {
          soundCaptionView.show(`${t('soundChasing')} ${beingArrow}`, 0.4, time)
        }
        if (entityState.cue === 'blink') audio.cue('fold', 0.18, 0.72)
        else if (entityState.cue === 'step') {
          audio.beingStep(
            beingPos,
            entityState.chasing ? 1 : 0.65,
            entityState.chasing,
            beingOccluded,
          )
          if (entityDist < 18 && soundCaptions()) {
            soundCaptionView.show(`${t('soundSteps')} ${beingArrow}`, 1.25, time)
          }
        } else if (entityState.cue === 'whisper' || entityState.cue === 'chase') {
          audio.cue(
            'deny',
            entityState.cue === 'chase' ? 0.28 : 0.14,
            entityState.cue === 'chase' ? 0.58 : 0.48,
            beingPos,
            0,
            beingOccluded,
          )
        }
        if (time >= nextBreath && entityDist < 11) {
          audio.breath(beingPos, entityState.chasing ? 1 : 0.65, beingOccluded)
          nextBreath = time + (entityState.chasing ? 1.15 : 2.4 + Math.random() * 1.3)
        }
      }
      const noclipDist = Math.hypot(curr.x - noclip.trigger.x, curr.z - noclip.trigger.z)
      const wingDist = Math.hypot(curr.x - level0Wing.entity.homeX, curr.z - level0Wing.entity.homeZ)
      let stress = 0
      if (sealed) stress += 0.4
      if (noclipDist < 6.5) stress += 0.45 * (1 - noclipDist / 6.5)
      if (wingDist < 16) stress += 0.18 * (1 - wingDist / 16)
      if (entityState.chasing) stress += 0.72 * (1 - Math.min(1, entityDist / 12)) + 0.12
      else if (entityState.state === 'investigate' || entityState.state === 'search') {
        stress += 0.3 * (1 - Math.min(1, entityDist / 16))
      } else if (entityDist < 12) stress += 0.42 * (1 - entityDist / 12)
      if (keys.has('ShiftLeft') || keys.has('ShiftRight')) stress += 0.1
      ambience.pulse(time, Math.min(1, stress))
      if (!debug.hidden) {
        const perf = metrics.snapshot()
        debug.textContent = [
          'WORLD   Level 0',
          `POS     ${curr.x.toFixed(2)}  ${curr.y.toFixed(2)}  ${curr.z.toFixed(2)}`,
          `LOOP    ${seenLandmark ? 'stain' : '-'} ${visitedNorth ? 'north' : '-'} ${sealed ? 'sealed' : 'open'}`,
          `CLIP    cool ${noclipCool.toFixed(2)}  ladder ${sim.onLadder ? 'climb' : 'off'}  crouch ${sim.crouched ? 'on' : 'off'}`,
          `BEING   ${entityState.state} ${entity.body.position.x.toFixed(1)} ${entity.body.position.z.toFixed(1)} dist ${entityDist.toFixed(2)}`,
          `EVENT   ${activeEncounter ? activeEncounter.kind : 'quiet'}`,
          `YAW     ${yaw.toFixed(2)}`,
          `PERF    frame ${perf.frame.avgMs.toFixed(1)} p95 ${perf.frame.p95Ms.toFixed(1)} calls ${perf.render.calls} tris ${perf.render.triangles}`,
          `STREAM  build ${perf.stream.lastBuildMs.toFixed(1)} furn ${perf.stream.lastFurnitureMs.toFixed(1)} nav ${perf.nav.lastMs.toFixed(2)} loaded ${perf.loaded.chunks}/${perf.loaded.furniture}/${perf.loaded.lamps}`,
        ].join('\n')
      }
    }
    pulse(time)
    interact.update(time)
    let focused: ReturnType<typeof interact.target>
    if (playing && !over) {
      const eyeNow = new T.Vector3().copy(sim.position)
      eyeNow.y += sim.eyeOffset
      focused = interact.target(eyeNow, lookDir(pitch, yaw), canSeeInteract)
    }
    aim.classList.toggle('valid', Boolean(focused))
    touch.setUseReady(Boolean(focused))
    const prompt = focused ? t(interact.hint(focused) ?? 'use') : ''
    if (prompt && prompt !== hint.textContent) hint.textContent = prompt
    if (hint.hidden !== !prompt) hint.hidden = !prompt
    if (time >= until) {
      if (!notice.hidden) notice.hidden = true
    } else if (notice.hidden) {
      notice.hidden = false
    }
    soundCaptionView.render(time, playing && !over && soundCaptions())
    if (renderer.shadowMap.enabled && time >= nextShadow) {
      const sx = playing ? curr.x : camera.position.x
      const sz = playing ? curr.z : camera.position.z
      shadows(sx, sz)
      renderer.shadowMap.needsUpdate = true
      nextShadow = time + (playing ? profiles[quality].shadowInterval : 0.5)
    }
    const exposureRate = reducedFlashes() ? 0.8 : 2.8
    const exposureStep = 1 - Math.exp(-exposureRate * Math.min(0.05, elapsed / 1000))
    exposure += (exposureTarget - exposure) * exposureStep
    renderer.toneMappingExposure = exposure
    renderer.render(scene, camera)
    metrics.recordFrame(elapsed, {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
    })
    if (telemetry && playing && time >= nextTelemetry) {
      console.info('[backrooms] metrics', snapshot())
      nextTelemetry = time + 5
    }
    if (playing && !renderedPlay) {
      renderedPlay = true
      mark('first-play-frame')
      if (deferChairs) void loadChairModels(scene).then(() => { nextShadow = 0 })
    }
    if (!markedFrame) {
      markedFrame = true
      mark('first-frame')
      resolveFirstFrame()
    }
  }
  const controller = { requestStart, pause, back, setActive, resize }
  runtime?.onController?.(controller)
  scheduleFrame()
  await Promise.all([firstFrame, assetsReady])
  return controller
}
