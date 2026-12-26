import * as T from 'three'
import type { DistantSound, Mixer } from '../app/audio/audio'
import { Motion, PLAYER_RADIUS, dt, initPhysics } from '../engine/physics/character'
import { spatial } from '../shared/audio'
import { travelToSurvival } from '../app/campaign/survival'
import { CELL, cells as coreCells, coreCell, dampSpot, gateClear, level0Spawn, noclip, shiftGate, shiftWalls } from './world/plan'
import { currentVentLadders } from './render/set-piece-solids'
import { BEING_RADIUS } from './game/being'
import { applyEnvironment, setNormalMapsEnabled, setTextureAnisotropyLimit } from '../engine/render/materials'
import { createPostFX } from '../engine/render/post'
import { configureShadowMap, createGameCamera, createRenderer } from '../engine/render/renderer'
import { configureKtx2 } from '../engine/render/textures'
import { KeyState } from '../engine/input/keyboard'
import { ActionBuffer } from '../engine/input/buffer'
import { generatedNoclipHit, screenNoclipHit } from './game/noclip'
import { loadChairModels } from './render/models'
import { currentLayout } from './world/layout'
import { levelDefinition } from './world/level-definitions'
import { loadLevel0Furniture, simplifyFurnitureLod, triangleCount } from './render/furniture'
import { Level0Ambience } from './game/ambience'
import { buildLevel0Interactables, createAlmondBottle, STOP, STORY_CRT, VOICE } from './game/interact'
import { generatedExtrasInCell } from './render/generated-extras'
import { StandeeVoice, standeeInCell } from './render/standee'
import { getLang, t, tFormat, type CopyKey } from '../app/content/i18n'
import { cameraShake, cameraSwayEnabled, crouchToggleEnabled, filmGrain, foundFootageEnabled, fpsCounterEnabled, introEnabled, practiceMode, reducedFlashes, soundCaptions } from '../app/ui/comfort'
import { camcorderState, formatTimecode, handheldSway, tapeJitter } from '../app/ui/found-footage'
import { hasEscaped } from '../app/campaign/record'
import { campaignSelection, readCampaignProgress, rememberCampaignProgress, clearCampaignProgress, newSeed, travelToLevel } from '../app/campaign/campaign'
import { renderRunHUD, renderRunResult, onExportReport, runTime } from '../app/ui/run-view'
import { setMapRenderer, setMapStateProvider } from '../app/ui/map-view'
import { buildLevelMapSvg } from './game/level-map'
import { isSurvival, leaveSurvival, markSurvivalTip, readSurvivalBest, survivalTipSeen } from '../app/campaign/survival'
import {
  SURVIVAL_ALMOND_CAP,
  SURVIVAL_BADGE_ROOMS,
  SURVIVAL_BADGE_SECONDS,
  SURVIVAL_DECOY_SECONDS,
  addAlmondWater,
  initialSurvivalBreath,
  spendAlmondWater,
  stepSurvivalBreath,
  survivalClearPoint,
  survivalDecayDim,
  survivalDecayFog,
  survivalDecayStage,
  survivalDoorDestination,
  survivalHuntScale,
  survivalPickupRegrows,
  survivalPressure,
  survivalRest,
  survivalSpawn,
} from './game/survival'
import { createDustMotes, createDustPuffs } from './render/dust'
import { CameraShake, HIT_TRAUMA } from './game/camera-shake'
import { VentFeedback, inVentInterior } from './game/vent-feedback'
import type { RunResult, RunLogEvent } from '../shared/run-report'
import { configureWorld, GENERATOR_VERSION } from './world/world'
import { depthStage, level0Depth } from './world/depth'
import { corridorLow, furnitureTypes, storyCrtItem } from './world/procedural'
import { fogDensity, INVERTED_FOG_COLOR, LEVEL0_FOG_COLOR, localTightness } from './game/atmosphere'
import { currentLevel0Switches } from './render/props'
import { soundArrow } from '../app/audio/sound-captions'
import { createSoundCaptionView } from '../app/ui/sound-caption-view'
import { haptic } from '../app/boot/telegram'
import { enterImmersive } from '../app/ui/immersive'
import { askLandscape, bindLandscapeResume, bindLeave, clearLandscapeAsk, isPortraitTouch, markPlayed, setMenuMode, setPauseTime, type MenuMode } from '../app/ui/menu'
import { mark } from '../app/boot/ready'
import { fitRenderer, FrameBudget, initialQuality, profiles, qualityPreference, urlResolutionScale, type Quality } from '../engine/render/quality'
import { fieldOfViewSetting, invertLookY, lookSensitivity } from '../app/ui/look'
import { bindActionCode, keyActionForCode, keyLabel, loadKeyBindings, type KeyAction, rememberKeyLabel } from '../app/ui/keybindings'
import { touchControls } from '../app/ui/touch'
import { createLevel0Metrics } from './game/metrics'
import { Level0Encounters, crtInteractId, type EncounterEvent } from './game/encounters'
import { surfaceAt } from './render/surface'
import { createLevel0Nav } from './game/nav'
import { farAmbushCandidates, farTier, type FarTier } from './render/far'
import { resolveWaypoint, waypointHiddenByRange, type Waypoint } from './game/waypoint'
import { REALITY_EXIT_ID, TRUTH_LORE_IDS, currentLevel0Lore, currentRealityExit, loreByInteractId, loreInteractId, realExitProgress } from './render/lore'
import { devModeEnabled, registerDevApi, type DevApi, type DevSnapshot, type DevSpot } from '../app/boot/dev-mode'
import { createPrologue, preloadPrologueModels } from './render/prologue'
import { HOUND_DUCT_CLEAR_SECONDS, HOUND_SPAWN_SECONDS, HOUND_SUMMON_SECONDS, HOUND_WARN_SECONDS, SurvivalHound, survivalDuctZone, survivalHoundTarget, survivalVentSafe } from './game/survival-hound'
import type { PresenceCue } from './game/presences'
import { isGeneratedRoomVisible } from './render/visibility'
import { Level0Run, doorRefusal, canExitLevel, runMode } from './game/run'

const canvas = document.querySelector('canvas')!
const menu = document.querySelector('main')!
const play = menu.querySelector<HTMLButtonElement>('#play')!
const status = document.querySelector('#error')!
const aim = document.querySelector<HTMLElement>('#aim')!
const hint = document.querySelector<HTMLElement>('#hint')!
const notice = document.querySelector<HTMLElement>('#notice')!
const caption = document.querySelector<HTMLElement>('#caption')!
const objective = document.querySelector<HTMLElement>('#objective')!
const survivalHud = document.querySelector<HTMLElement>('#survival-hud')!
const practiceBadge = document.querySelector<HTMLElement>('#practice-badge')!
const survivalTime = document.querySelector<HTMLElement>('#survival-time')!
const survivalBestValue = document.querySelector<HTMLElement>('#survival-best-value')!
const survivalBestRow = document.querySelector<HTMLElement>('.survival-best')!
const survivalStatus = document.querySelector<HTMLElement>('#survival-status')!
const survivalGoal = document.querySelector<HTMLElement>('#survival-goal')!
const survivalWater = document.querySelector<HTMLElement>('#survival-water')!
const survivalWaterCount = document.querySelector<HTMLElement>('#survival-water-count')!
const touchDrop = document.querySelector<HTMLButtonElement>('#touch-controls [data-action="drop"]')
const objectiveWaypoint = document.querySelector<HTMLElement>('#objective-waypoint')!
const waypointArrow = objectiveWaypoint.querySelector<SVGElement>('svg')!
const waypointDistance = document.querySelector<HTMLElement>('#waypoint-distance')!
const waypointLabel = document.querySelector<HTMLElement>('#waypoint-label')!
const soundCaption = document.querySelector<HTMLElement>('#sound-caption')!
const soundCaptionView = createSoundCaptionView(soundCaption)
const threatCaptionView = createSoundCaptionView(document.querySelector<HTMLElement>('#threat-caption')!)
const debug = document.querySelector('pre')!
const fpsMeter = document.querySelector<HTMLElement>('#fps-meter')!
const camcorder = document.querySelector<HTMLElement>('#camcorder')!
const camcorderTime = document.querySelector<HTMLElement>('#camcorder-time')!
const camcorderBattery = document.querySelector<HTMLElement>('#camcorder-battery i')!
const photoHud = document.querySelector<HTMLElement>('#photo-hud')!
const photoStatus = document.querySelector<HTMLElement>('#photo-status')!
const photoSave = document.querySelector<HTMLButtonElement>('#photo-save')!
const photoGrid = document.querySelector<HTMLButtonElement>('#photo-grid')!
const photoExit = document.querySelector<HTMLButtonElement>('#photo-exit')!
const photoMoveButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-photo-move]')]
const SURVIVAL_DISTANT: readonly DistantSound[] = ['knock', 'door', 'scrape', 'whisper']
const ALLOY_CUES = ['alloy0', 'alloy1', 'alloy2', 'alloy3'] as const

const LOOK_EULER = new T.Euler()
const LOOK_DIR = new T.Vector3(0, 0, -1)

/** Shared scratch direction; copy it if it must outlive the next call. */
function lookDir(pitch: number, yaw: number) {
  return LOOK_DIR.set(0, 0, -1).applyEuler(LOOK_EULER.set(pitch, yaw, 0, 'YXZ'))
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

export type Level0LoadStage = 'physics' | 'scene' | 'frame' | 'ready'

export type Level0Runtime = {
  telegram: boolean
  context?: WebGL2RenderingContext
  immersive?: () => void
  onMode?: (mode: MenuMode | 'playing') => void
  onLoadStage?: (stage: Level0LoadStage) => void
  active?: boolean
  quality?: Quality
  onController?: (controller: Level0Controller) => void
}

/** Level 0 playable slice. */
export async function level0Main(audio: Mixer, runtime?: Level0Runtime): Promise<Level0Controller> {
  const params = new URLSearchParams(location.search)
  const survival = isSurvival(params)
  const telegram = runtime?.telegram ?? false
  let quality = runtime?.quality ?? initialQuality(telegram, document.documentElement.classList.contains('touch'))
  const mode = runMode(params)
  const capture = mode.capture
  // Title and loading loops can bake the same film/VHS pass the game uses.
  const splashFilm = params.has('splashShot') && params.has('film')
  const saveResults = mode.persist
  const persist = saveResults && !survival
  const selection = campaignSelection()
  const saved = !survival && selection.resume ? readCampaignProgress(selection.levelId) : undefined
  let pendingRestore = !survival && saved?.version === GENERATOR_VERSION &&
    (selection.seed === undefined || saved.seed === selection.seed) ? saved : undefined
  const world = configureWorld(survival ? 'level0' : selection.levelId, pendingRestore?.seed ?? selection.seed ?? (capture ? 42 : newSeed()))
  const survivalStart = survival ? survivalSpawn(world.seed) : undefined
  const spawn = survivalStart ?? level0Spawn
  const exit = noclip.trigger
  const wing = currentLayout().wing
  const budget = !capture && qualityPreference() === 'auto' ? new FrameBudget() : undefined
  // Chairs and props load under the loading overlay so gameplay never parses a GLB mid-step.
  const deferChairs = false
  setTextureAnisotropyLimit(profiles[quality].anisotropy)
  setNormalMapsEnabled(profiles[quality].normalMaps)
  let resolutionScale = urlResolutionScale()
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

  const furniturePromise = loadLevel0Furniture(undefined, { deferLod: true }).catch(err => {
    console.warn('Level 0 furniture models unavailable', err)
    return undefined
  })
  await initPhysics()
  mark('physics')
  runtime?.onLoadStage?.('physics')
  const sim = new Motion(currentLayout().motion, survival ? spawn : undefined)
  for (const ladder of currentVentLadders()) sim.addLadder(ladder)
  for (const solid of shiftWalls) sim.setSolid(solid, false)

  const scene = new T.Scene()
  const baseExposure = 1.08
  const renderer = createRenderer(canvas, quality, { context: runtime?.context, exposure: baseExposure })
  configureKtx2(renderer)
  const antialias = renderer.getContext().getContextAttributes()?.antialias
  const furniture = await furniturePromise
  const metrics = createLevel0Metrics()
  const definition = levelDefinition(world.levelId)
  const built = await definition.build({
    scene, sim, metrics, furniture, deferChairs, ambientPresences: true, quality,
  })
  const {
    shiftMeshes,
    pulse,
    entity,
    stream,
    standees,
    shadows,
    setShadowSize,
    setShadowStrength,
    setFurnitureLod,
    setBlackoutDim,
    assetsReady,
    setBlackout,
    dimmedOut,
    alterCell,
    resetAlterations,
    lampEnvironment,
    setCrtPower,
    resetCrtPower,
  } = built
  const updatePresences: (
    px: number, pz: number, lookX: number, lookZ: number, time?: number, noise?: number,
    sight?: (ax: number, az: number, bx: number, bz: number) => boolean,
  ) => PresenceCue[] = 'updatePresences' in built ? built.updatePresences : () => []
  const resetPresences = 'resetPresences' in built ? built.resetPresences : () => {}
  let devGod = false
  let devBeingOff = false
  let devEntityState = 'roam'
  const beingDormant = () => practiceMode() || devBeingOff
  let beingWasDormant = beingDormant()
  entity.setDormant(beingWasDormant)
  function survivalBeingPoint() {
    const cx = Math.round(spawn.x / CELL)
    const cz = Math.round(spawn.z / CELL)
    const nav = createLevel0Nav(wing.cells, wing.links, { allowCell: (x, z) => !corridorLow(x, z) })
    for (let attempt = 0; attempt < 48; attempt++) {
      const angle = Math.random() * Math.PI * 2
      const distance = 3 + Math.random() * 3.5
      const dx = Math.round(Math.cos(angle) * distance)
      const dz = Math.round(Math.sin(angle) * distance)
      if (dx === 0 && dz === 0) continue
      const ix = cx + dx
      const iz = cz + dz
      if (coreCell(ix, iz) || corridorLow(ix, iz)) continue
      const point = survivalClearPoint(ix, iz, { roomsOnly: false, margin: 0.8 })
      if (point && nav.routeExists([ix, iz], [cx, cz], false, true, 96)) return point
    }
    return { x: (cx + 3) * CELL, z: (cz + 2) * CELL }
  }
  function placeSurvivalBeing() {
    if (!survival || beingDormant()) return
    const spot = survivalBeingPoint()
    entity.place(spot.x, spot.z, Math.random() * Math.PI * 2)
  }
  placeSurvivalBeing()
  const voice = standeeInCell(...world.greeter)
  const screen = storyCrtItem()
  let inverted = false
  let survivalStage = 0
  let almondWater = 0
  const decoyBottles: Array<{ group: T.Group; until: number }> = []
  let survivalBreath = initialSurvivalBreath()
  let survivalStatusShown = ''
  let survivalStartTipArmed = false
  let survivalDuctTipQueued = false
  const pendingTips: Array<{ key: CopyKey; at: number }> = []
  const ghost = new T.LineSegments(
    new T.EdgesGeometry(new T.BoxGeometry(0.76, 0.56, 0.52)),
    new T.LineBasicMaterial({ color: 0x80eaff, transparent: true, opacity: 0.68 }),
  )
  ghost.visible = false
  if (!survival) scene.add(ghost)

  function setInverted(value: boolean) {
    inverted = value
    if (scene.fog instanceof T.FogExp2) {
      scene.fog.color.set(value ? INVERTED_FOG_COLOR : LEVEL0_FOG_COLOR)
      scene.fog.density = fogDensity(tightness, value) + (survival ? survivalDecayFog(survivalStage) : 0)
    }
  }
  const interact = buildLevel0Interactables(scene, {
    setCrtPower,
    // Survival has no signals, so the campaign voice recorder is not offered.
    voice: survival ? undefined : voice,
    crtModel: furniture?.crt.full,
    addSolid: solid => sim.addSolid(solid),
    removeSolid: handle => sim.removeSolid(handle),
  })
  const generatedStations = new Set<string>()
  const generatedPickups = new Set<string>()
  const collectedPickups = new Set<string>()
  const pickupTakenAt = new Map<string, number>()
  let generatedStationCell = ''
  function resetGeneratedStations() {
    generatedStations.clear()
    generatedPickups.clear()
    collectedPickups.clear()
    pickupTakenAt.clear()
    generatedStationCell = ''
  }
  function syncGeneratedStations(px: number, pz: number) {
    const cx = Math.round(px / CELL)
    const cz = Math.round(pz / CELL)
    const cellKey = `${cx},${cz}`
    if (cellKey === generatedStationCell) return
    generatedStationCell = cellKey
    const wanted = new Set<string>()
    const wantedPickups = new Set<string>()
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const ix = cx + dx
        const iz = cz + dz
        for (const extra of generatedExtrasInCell(ix, iz)) {
          if (extra.kind === 'armchair') continue
          const id = `generated-${extra.kind}-${ix},${iz}`
          if (extra.kind === 'almond') {
            if (collectedPickups.has(id)) {
              const takenAt = pickupTakenAt.get(id)
              if (!survival || takenAt === undefined || !survivalPickupRegrows(takenAt, time)) continue
              collectedPickups.delete(id)
              pickupTakenAt.delete(id)
            }
            wantedPickups.add(id)
            if (generatedPickups.has(id)) continue
            if (interact.activateGeneratedAlmond({ id, x: extra.x, y: 0, z: extra.z, yaw: extra.yaw })) {
              generatedPickups.add(id)
            }
            continue
          }
          wanted.add(id)
          if (interact.hasGeneratedStation(id)) continue
          if (interact.activateGeneratedStation({
            id,
            kind: extra.kind,
            x: extra.x,
            y: 0,
            z: extra.z,
            yaw: extra.yaw,
          })) generatedStations.add(id)
        }
      }
    }
    for (const id of [...generatedStations]) {
      if (wanted.has(id) && interact.hasGeneratedStation(id)) continue
      if (wanted.has(id)) {
        generatedStations.delete(id)
        continue
      }
      interact.deactivateGeneratedStation(id)
      generatedStations.delete(id)
    }
    for (const id of [...generatedPickups]) {
      if (wantedPickups.has(id)) continue
      interact.deactivateGeneratedAlmond(id)
      generatedPickups.delete(id)
    }
  }
  const activateScreen = () => survival ? false : interact.activateFarCrt({ id: STORY_CRT, ...screen })
  activateScreen()
  const ambience = new Level0Ambience(audio)
  const standeeVoice = new StandeeVoice({
    play: (greeting, volume, spot) => audio.speak(
      greeting.code,
      volume,
      { x: spot.x, y: 1.35, z: spot.z },
    ),
    stop: () => audio.stopSpeech(),
  })

  setShadowSize(configureShadowMap(renderer, profiles[quality].shadowSize))
  const envBase = 0.38
  const environment = profiles[quality].environment ? applyEnvironment(renderer, scene, envBase) : undefined
  const dust = createDustMotes(quality === 'minimal' ? 90 : 220)
  const dustPuffs = createDustPuffs(quality === 'minimal' ? 16 : 32)
  scene.add(dust.points, dustPuffs.points)
  const ventFeedback = new VentFeedback()
  const cameraShakeState = new CameraShake()
  let blackoutDim = 0
  let sightingDim = 0
  let sightingUntil = 0
  let hintDim = 0
  let hintUntil = 0
  let firstSighting = false
  const lightDim = () => Math.max(blackoutDim, sightingDim, hintDim)
  const envIntensity = (next: Quality) =>
    !profiles[next].environment ? 0 : envBase * (next === 'balanced' ? 0.75 : 1)
      * (1 - Math.max(0.55 * blackoutDim, 0.7 * lightDim()))
      * (1 - (survival ? survivalDecayDim(survivalStage) : 0))
  const setEnvironmentQuality = (next: Quality) => {
    environment?.setEnabled(profiles[next].environment)
    environment?.setIntensity(envIntensity(next))
  }
  const camera = createGameCamera()
  let tightness = 0
  let fovBase = fieldOfViewSetting()
  camera.fov = fovBase
  camera.updateProjectionMatrix()
  const syncFieldOfView = () => {
    const next = fieldOfViewSetting()
    if (Math.abs(fovBase - next) < 0.001) return
    fovBase = next
    camera.fov = next - tightness * 5.5
    camera.updateProjectionMatrix()
  }
  syncFieldOfView()
  const wantsPost = splashFilm || (!capture && profiles[quality].post)
  let post = wantsPost ? createPostFX(renderer, scene, camera, { bloom: !splashFilm && quality === 'high' }) : undefined
  runtime?.onLoadStage?.('scene')
  built.prewarmChunks(spawn.x, spawn.z)
  syncGeneratedStations(spawn.x, spawn.z)

  for (let i = 0; i < 3 && !sim.grounded; i++)
    sim.step({ forward: 0, right: 0, yaw: 0, sprint: false, jump: false })

  loadKeyBindings()
  const keys = new KeyState()
  let yaw = 0,
    pitch = -0.05,
    playing = false,
    jump = false,
    started = false,
    redraw = true,
    photoActive = false,
    photoYaw = 0,
    photoPitch = 0,
    photoFov = 72,
    photoDragId = -1,
    photoLastX = 0,
    photoLastY = 0,
    photoShadowAt = 0
  const photoPos = new T.Vector3()
  const photoTouch = { forward: 0, back: 0, left: 0, right: 0, up: 0, down: 0, zoomIn: 0, zoomOut: 0 }
  const photoTouchHeld = new Map<number, string>()
  let previousTime = performance.now(),
    lag = 0,
    time = 0,
    until = 0,
    voiceCaption = '',
    nextBreath = 0,
    nextShadow = 0,
    nextShadowIdle = 0,
    nextTelemetry = 0,
    nextRadioNoise = 0
  let nextFarHint = 0, nextFarHunt = 0
  let shadowX = Number.NaN, shadowZ = Number.NaN
  let nextSurvivalHaunt = 0, nextSurvivalTension = 0
  let lastFarTier: FarTier = 0
  let calmUntil = 0, lastCamcorderSecond = -1, hurtUntil = 0
  let prologueActive = false
  let prologue: ReturnType<typeof createPrologue> | undefined
  const root = document.documentElement
  root.classList.toggle('survival-mode', survival)
  let practiceUsed = practiceMode()
  const practiceActive = () => {
    if (practiceMode()) practiceUsed = true
    return practiceUsed
  }
  function syncPracticeUi() {
    const activePractice = practiceMode()
    if (activePractice) practiceUsed = true
    root.classList.toggle('practice-mode', activePractice)
    if (practiceBadge.hidden === activePractice) practiceBadge.hidden = !activePractice
  }
  syncPracticeUi()
  document.addEventListener('backrooms:comfort', () => {
    syncPracticeUi()
    syncBeing(time)
  })
  let survivalHudSecond = -1
  let survivalBest = readSurvivalBest()?.elapsed
  let survivalDoorCount = 0
  const survivalHound = new SurvivalHound()
  let survivalCampTime = 0
  let survivalCampWarned = false
  let survivalSummonAt = 0
  let survivalDuctAbsent = 0
  let nextHoundCue = 0
  let seenLandmark = false,
    sealed = false,
    noclipCool = 0,
    nextAwayHint = 0,
    nextRadioCaption = 0,
    over = false
  let introHintArmed = false
  let introHintElapsed = 0
  let wasChasing = false
  const prev = new T.Vector3().copy(sim.position)
  const interactEye = new T.Vector3()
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
  let cameraRoll = 0
  let bobPhase = 0
  let bobAmount = 0
  let landingDip = 0
  let wasGrounded = sim.grounded
  let crouchLatched = false
  const jumpBuffer = new ActionBuffer()
  const useBuffer = new ActionBuffer()
  let lookBackBlend = 0
  let lookBackTurn = 0
  let leanDistance = 0
  let leanX = 0
  let leanZ = 0
  let exposure = baseExposure
  let exposureTarget = baseExposure
  let activeEncounter: EncounterEvent | undefined
  const run = new Level0Run(world.levelId, survival)
  const mapExplored = new Set<string>(['0,0', ...(pendingRestore?.rooms ?? [])])
  let checkpoint = 'spawn'
  let report: RunResult | undefined
  let seenEvent: number | undefined
  let nextScreenCaption = 0
  let nextVoiceCaption = 0
  let firstPlay = !hasEscaped()
  const hud = () => run.hud(world, sealed, interact.isOn('radio'), interact.isOn('crt'))
  const gameEvents: Array<{ at: number; event: string; cell: [number, number] }> = []
  function trace(event: string) {
    if (gameEvents.length >= 512) gameEvents.shift()
    gameEvents.push({ at: run.seconds, event, cell: [Math.round(curr.x / CELL), Math.round(curr.z / CELL)] })
  }
  onExportReport(() => {
    const result = report ?? (started ? run.report(world, hud(), 'paused') : undefined)
    if (result) return { ...result, gameEvents, performance: snapshot() }
  })
  const sightNav = createLevel0Nav(wing.cells, wing.links)

  function syncBeing(time: number) {
    const dormant = beingDormant()
    if (dormant === beingWasDormant) return
    beingWasDormant = dormant
    if (dormant) {
      entity.setDormant(true)
      return
    }
    const hidden = { x: wing.entity.homeX, z: wing.entity.homeZ }
    entity.setDormant(false, hidden)
    if (run.phase !== 'rest') entity.investigate(curr.x, curr.z, time, sealed)
    audio.cue('shut', 0.55, 0.72, { x: curr.x, y: 1.45, z: curr.z })
    audio.cue('fold', 0.3, 0.62, { x: hidden.x, y: 1.4, z: hidden.z })
    haptic('heavy')
  }

  const frustum = new T.Frustum()
  const projectionScreen = new T.Matrix4()
  const roomPoint = new T.Vector3()

  function syncCamera(eye: T.Vector3) {
    camera.position.copy(eye)
    camera.rotation.set(pitch, viewYaw(), 0, 'YXZ')
    camera.updateMatrixWorld()
    projectionScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(projectionScreen)
  }

  function isVisiblePoint(x: number, z: number) {
    const dx = x - curr.x
    const dz = z - curr.z
    const distance = Math.hypot(dx, dz)
    if (distance < 0.8) return true
    const look = lookDir(pitch, viewYaw())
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
    seed: world.seed,
    coreBlackouts: true,
    reserved: (ix, iz) => world.storyIndex(ix, iz) !== undefined,
    reachable: (x, z) => entity.canReach(x, z, sealed),
    visible: isVisiblePoint,
    roomVisible: isRoomVisible,
    ...(survival ? { firstDelay: 8 } : {}),
  })

  function gateVisible(x: number, z: number, width: number, depth: number) {
    const box = new T.Box3(
      new T.Vector3(x - width / 2, 0, z - depth / 2),
      new T.Vector3(x + width / 2, 2.5, z + depth / 2),
    )
    if (!frustum.intersectsBox(box)) return false
    const sx = Math.sign(curr.x - x)
    const sz = Math.sign(curr.z - z)
    for (const fraction of [-0.46, 0, 0.46]) {
      const px = x + (width > depth ? fraction * width : sx * (width / 2 + 0.03))
      const pz = z + (width > depth ? sz * (depth / 2 + 0.03) : fraction * depth)
      if (sightNav.hasSight(curr, { x: px, z: pz }, sealed)) return true
    }
    return false
  }

  function canSeeInteract(x: number, z: number) {
    return sightNav.hasSight({ x: curr.x, z: curr.z }, { x, z }, sealed)
  }

  function occupants() {
    return [
      { x: curr.x, z: curr.z, radius: PLAYER_RADIUS },
      { x: entity.body.position.x, z: entity.body.position.z, radius: BEING_RADIUS },
    ]
  }

  function applySeal() {
    sealed = true
    for (const solid of shiftWalls) sim.setSolid(solid, true)
    for (const mesh of shiftMeshes) mesh.visible = true
    setBlackout([[1, 1]], true, curr.x, curr.z)
  }

  /** The entry hall spans cells (0,0) and (1,0), so its switches darken both. */
  function blackoutCells(cell: readonly [number, number]): readonly (readonly [number, number])[] {
    return cell[0] === 0 && cell[1] === 0 ? [[0, 0], [1, 0]] : [cell]
  }

  function saveProgress() {
    if (!persist || practiceActive() || over || !started) return
    const { levelId, seed, version } = world
    rememberCampaignProgress({
      levelId, seed, version, ...run.saveStats(), checkpoint, sealed,
      state: [interact.tuner.station],
      changes: encounters.changes(), signals: [...run.signals], switches: interact.darkSwitches(),
      radio: interact.isOn('radio'), crt: interact.isOn('crt'),
    })
  }

  function clearIntroHint() {
    hintDim = 0
    hintUntil = 0
  }

  function updateSurvivalHud(force = false) {
    if (!survival) return
    const seconds = Math.floor(run.seconds)
    if (force || seconds !== survivalHudSecond) {
      survivalHudSecond = seconds
      survivalTime.textContent = runTime(seconds)
      const rooms = run.snapshot().rooms
      const goal = seconds < SURVIVAL_BADGE_SECONDS[0]
        ? tFormat('survivalGoalTime', { time: runTime(SURVIVAL_BADGE_SECONDS[0]) })
        : seconds < SURVIVAL_BADGE_SECONDS[1]
          ? tFormat('survivalGoalTime', { time: runTime(SURVIVAL_BADGE_SECONDS[1]) })
          : rooms < SURVIVAL_BADGE_ROOMS
            ? tFormat('survivalGoalRooms', { count: rooms, target: SURVIVAL_BADGE_ROOMS })
            : t('survivalGoalDone')
      if (survivalGoal.textContent !== goal) survivalGoal.textContent = goal
    }
    const hasBest = survivalBest !== undefined
    if (survivalBestRow.hidden === hasBest) survivalBestRow.hidden = !hasBest
    if (survivalBest !== undefined) {
      const bestText = runTime(survivalBest)
      if (survivalBestValue.textContent !== bestText) survivalBestValue.textContent = bestText
    }
    const waterVisible = almondWater > 0
    if (survivalWater.hidden === waterVisible) survivalWater.hidden = !waterVisible
    const count = String(almondWater)
    if (survivalWaterCount.textContent !== count) survivalWaterCount.textContent = count
    if (touchDrop) touchDrop.hidden = !waterVisible
  }

  function updateSurvivalStatus(chasing: boolean, state: string, dist: number) {
    if (!survival) return
    let text = ''
    if (chasing) text = t('survivalStatusChased')
    else if (survivalBreath.holding) text = t('survivalStatusBreath')
    else if (run.protection) text = t('survivalStatusHidden')
    else if ((state === 'investigate' || state === 'search' || state === 'listen') && dist < 20) {
      text = t('survivalStatusSearching')
    } else if (time < calmUntil) text = t('survivalStatusCalm')
    if (text === survivalStatusShown) return
    survivalStatusShown = text
    survivalStatus.hidden = text === ''
    survivalStatus.textContent = text
  }

  function queueSurvivalTip(key: CopyKey, at = time + 0.1) {
    const last = pendingTips[pendingTips.length - 1]
    pendingTips.push({ key, at: last ? Math.max(at, last.at + 4.8) : at })
  }

  function clearDecoys() {
    for (const item of decoyBottles.splice(0)) {
      scene.remove(item.group)
      item.group.traverse(object => { if (object instanceof T.Mesh) object.geometry.dispose() })
    }
  }

  function dropAlmondDecoy() {
    if (!survival || !playing || over || prologueActive || almondWater <= 0) return
    const look = lookDir(pitch, viewYaw())
    const len = Math.hypot(look.x, look.z) || 1
    let px = curr.x + (look.x / len) * 0.85
    let pz = curr.z + (look.z / len) * 0.85
    if (!sightNav.pointFree(px, pz, sealed)) {
      px = curr.x
      pz = curr.z
    }
    if (!entity.canReach(px, pz, sealed)) {
      tell(t('decoyUnreachable'), 2.2)
      return
    }
    almondWater = spendAlmondWater(almondWater)
    const group = createAlmondBottle()
    group.position.set(px, 0, pz)
    group.rotation.y = Math.random() * Math.PI * 2
    scene.add(group)
    decoyBottles.push({ group, until: time + SURVIVAL_DECOY_SECONDS })
    const lured = entity.lure(px, pz, time, sealed)
    trace(lured ? 'decoy' : 'decoy-missed')
    const spot = { x: px, y: 0.2, z: pz }
    const { pan, gain } = spatial({ x: curr.x, y: 1.3, z: curr.z }, viewYaw(), spot)
    audio.cue('click', 0.22, 0.68, spot)
    audio.distant('knock', 0.7, pan)
    if (gain > 0.01) audio.cue('stone0', 0.3, 1.05, undefined, pan)
    haptic('light')
    tell(t('decoyPlaced'), 3)
    updateSurvivalHud(true)
  }

  function resetCameraMotion() {
    cameraRoll = 0
    bobPhase = 0
    bobAmount = 0
    landingDip = 0
    cameraShakeState.reset()
    ventFeedback.reset()
    lookBackBlend = 0
    lookBackTurn = 0
    leanDistance = 0
    leanX = 0
    leanZ = 0
    tightness = 0
    if (Math.abs(camera.fov - fovBase) > 0.001) {
      camera.fov = fovBase
      camera.updateProjectionMatrix()
    }
    wasGrounded = sim.grounded
  }

  function respawn() {
    setInverted(false)
    resetCameraMotion()
    if ('resetBeingLights' in built) built.resetBeingLights()
    clearIntroHint()
    survivalHud.hidden = true
    const [ix, iz] = checkpoint === 'screen' ? world.storyCrt : world.greeter
    const stopSite = world.locations.site('stop')
    const spot = checkpoint === 'stop' ? { x: stopSite.x, y: 0, z: stopSite.z - 1.65, yaw: Math.PI } :
      checkpoint === 'screen' || checkpoint === 'voice' ? { x: ix * CELL, y: 0, z: iz * CELL, yaw: 0 } : spawn
    // stream() installs the current chunk's floor and colliders synchronously.
    stream(spot.x, spot.z)
    sim.warp(spot)
    prev.copy(sim.position)
    curr.copy(sim.position)
    yaw = spot.yaw
    pitch = -0.05
    playerSpeed = playerVx = playerVz = lag = 0
    playerJumped = playerSprinting = wasChasing = jump = false
    keys.clear()
    crouchLatched = false
    jumpBuffer.clear()
    useBuffer.clear()
    standeeVoice.silence()
    soundCaptionView.clear()
    threatCaptionView.clear()
    cleanupEncounter(encounters.reset(time, true))
    activeEncounter = seenEvent = undefined
    blackoutDim = 0
    sightingDim = 0
    sightingUntil = 0
    setBlackoutDim(0)
    environment?.setIntensity(envIntensity(quality))
    beingWasDormant = beingDormant()
    entity.setDormant(beingWasDormant)
    entity.reset()
    placeSurvivalBeing()
    lastFarTier = 0
    nextFarHint = 0
    nextFarHunt = 0
    nextSurvivalHaunt = 0
    nextSurvivalTension = 0
    calmUntil = 0
    survivalStage = 0
    survivalBreath = initialSurvivalBreath()
    survivalStatusShown = ''
    survivalStatus.hidden = true
    hideWaypoint()
  }

  function restoreProgress(progress: NonNullable<typeof saved>) {
    run.loadStats(progress)
    for (const key of progress.rooms ?? []) mapExplored.add(key)
    checkpoint = progress.checkpoint
    if (progress.radio) interact.use('radio')
    if (progress.crt) interact.use('crt')
    for (const id of progress.lore ?? []) interact.use(loreInteractId(id))
    if (run.signals.includes('voice') && voice) interact.use(VOICE)
    if (run.signals.includes('screen')) interact.use(STORY_CRT)
    if (run.signals.length === 3) interact.tuner.unlock(world.seed, progress.state?.[0])
    encounters.restoreChanges(progress.changes ?? [])
    for (const [ix, iz] of encounters.changes()) alterCell(ix, iz, curr.x, curr.z)
    for (const item of currentLevel0Switches()) {
      if (!item.faulty && progress.switches?.includes(item.id) && interact.isOn(item.id)) {
        interact.use(item.id)
        setBlackout(blackoutCells(item.cell), true, curr.x, curr.z)
      }
    }
    if (progress.sealed && run.signals.length >= 2) {
      applySeal()
      run.note('loopSeal')
    }
    respawn()
    run.update(sealed, interact.isOn('radio'), interact.isOn('crt'))
    trace('resume')
    tell(t(nextGuide()), 4)
  }

  function closeRun(outcome: RunResult['outcome'], realExit = false) {
    clearIntroHint()
    introHintArmed = false
    trace(outcome)
    const endedEncounter = encounters.reset(time) ?? activeEncounter
    if (endedEncounter && seenEvent === endedEncounter.id) {
      run.recordEvent(endedEncounter.kind === 'changed' || endedEncounter.kind === 'blackout')
    }
    cleanupEncounter(endedEncounter)
    activeEncounter = seenEvent = undefined
    blackoutDim = 0
    sightingDim = 0
    sightingUntil = 0
    setBlackoutDim(0)
    survivalHud.hidden = true
    survivalStatus.hidden = true
    if (touchDrop) touchDrop.hidden = true
    clearDecoys()
    survivalStage = 0
    survivalBreath = initialSurvivalBreath()
    environment?.setIntensity(envIntensity(quality))
    run.finish()
    report = run.report(world, hud(), outcome, realExit)
    renderRunResult(report, saveResults && !practiceActive())
    if (survival) survivalBest = readSurvivalBest()?.elapsed
  }

  function nextGuide(): RunLogEvent {
    if (run.signals.length >= 2) return run.exitReady ? 'guideReturn' : 'guidePower'
    if (run.signals.includes('voice')) return 'guideScreen'
    return 'guideVoice'
  }

  let waypointShown = ''
  let waypointRoute: {
    key: string
    at: number
    next?: { x: number; z: number }
    distance: number
  } | undefined

  function currentWaypoint(): Waypoint | undefined {
    const point = (spot: { x: number; z: number } | undefined) =>
      spot ? { x: spot.x, z: spot.z } : undefined
    const voice = interact.position(VOICE)
    const radio = point(interact.position('radio'))
    const crt = point(interact.position('crt'))
    return resolveWaypoint({
      signals: run.signals,
      sealed,
      radioOn: interact.isOn('radio'),
      crtOn: interact.isOn('crt'),
      voice: voice ? { x: voice.x, z: voice.z } : { x: world.greeter[0] * CELL, z: world.greeter[1] * CELL },
      screen: { x: screen.x, z: screen.z },
      radio,
      crt,
      exit: { x: noclip.trigger.x, z: noclip.trigger.z },
    })
  }

  function hideWaypoint() {
    waypointRoute = undefined
    if (!waypointShown) return
    waypointShown = ''
    objectiveWaypoint.hidden = true
  }

  /** Show direction and distance along the walkable route to the next objective. */
  function renderWaypoint(cellX: number, cellZ: number) {
    const target = playing && !over ? currentWaypoint() : undefined
    if (!target) {
      hideWaypoint()
      return
    }
    const dx = target.x - curr.x
    const dz = target.z - curr.z
    const straight = Math.hypot(dx, dz)
    if (waypointHiddenByRange(straight, cellX, cellZ)) {
      hideWaypoint()
      return
    }
    const routeKey = `${target.id}:${target.x.toFixed(2)}:${target.z.toFixed(2)}:${sealed ? 1 : 0}`
    if (!waypointRoute || waypointRoute.key !== routeKey || time - waypointRoute.at >= 0.5) {
      const route = sightNav.waypoints({ x: curr.x, z: curr.z }, { x: target.x, z: target.z }, sealed)
      let next: { x: number; z: number } | undefined
      let distance = straight
      if (route?.length) {
        distance = 0
        let px = curr.x
        let pz = curr.z
        for (const point of route) {
          distance += Math.hypot(point.x - px, point.z - pz)
          px = point.x
          pz = point.z
        }
        next = route.find(point => Math.hypot(point.x - curr.x, point.z - curr.z) > 0.75)
          ?? route[route.length - 1]
      }
      waypointRoute = { key: routeKey, at: time, next, distance }
    }
    const aim = waypointRoute.next ?? target
    const aimX = aim.x - curr.x
    const aimZ = aim.z - curr.z
    const view = viewYaw()
    const forward = -aimX * Math.sin(view) - aimZ * Math.cos(view)
    const right = aimX * Math.cos(view) - aimZ * Math.sin(view)
    const bearing = Math.round(Math.atan2(right, forward) * 180 / Math.PI)
    const metres = Math.max(1, Math.round(waypointRoute.distance))
    const label = t(target.label)
    const key = `${target.id}:${bearing}:${metres}:${label}`
    if (key === waypointShown) return
    waypointShown = key
    objectiveWaypoint.hidden = false
    waypointArrow.style.transform = `rotate(${bearing}deg)`
    waypointDistance.textContent = tFormat('distanceMetres', { value: metres })
    waypointLabel.textContent = label
  }

  /** Bring the Being near an isolated player without a cross-map walk. */
  function farHunt(tier: FarTier): boolean {
    if (wasChasing) return false
    const being = entity.body.position
    const distance = Math.hypot(being.x - curr.x, being.z - curr.z)
    if (distance <= 6 * CELL) return entity.investigate(curr.x, curr.z, time, sealed)
    const look = lookDir(pitch, viewYaw())
    const spots = farAmbushCandidates(curr.x, curr.z, look, {
      hidden: (x, z) => !isVisiblePoint(x, z),
      allowed: (ix, iz) => !corridorLow(ix, iz) && world.storyIndex(ix, iz) === undefined,
      ...(survival ? { minRadius: 2, maxRadius: 4 } : {}),
    })
    if (survival) {
      for (let i = spots.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[spots[i], spots[j]] = [spots[j], spots[i]]
      }
    }
    for (const spot of spots) {
      if (!entity.ambush(spot.x, spot.z, curr.x, curr.z, time, sealed)) continue
      audio.distant('whisper', 0.85, 0)
      haptic('warning')
      trace('far-hunt')
      return true
    }
    return entity.investigate(curr.x, curr.z, time, sealed)
  }

  /** Survival-only surprise: the Being silently relocates to an unseen nearby hall. */
  function survivalHaunt(): boolean {
    if (wasChasing || run.protected) return false
    const look = lookDir(pitch, viewYaw())
    const spots = farAmbushCandidates(curr.x, curr.z, look, {
      hidden: (x, z) => !isVisiblePoint(x, z),
      allowed: (ix, iz) => !corridorLow(ix, iz) && world.storyIndex(ix, iz) === undefined,
      minRadius: 2,
      maxRadius: 4,
    })
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[spots[i], spots[j]] = [spots[j], spots[i]]
    }
    for (const spot of spots) {
      if (!entity.ambush(spot.x, spot.z, curr.x, curr.z, time, sealed)) continue
      audio.distant('whisper', 0.72 + Math.random() * 0.2, (Math.random() - 0.5) * 1.4)
      haptic('warning')
      if (soundCaptions()) {
        threatCaptionView.show(`${t('soundHaunt')} ${soundArrow(spot.x - curr.x, spot.z - curr.z, viewYaw())}`, 1.6, time, 3)
      }
      trace('survival-haunt')
      return true
    }
    return false
  }

  function completeEncounter(event: EncounterEvent) {
    if (seenEvent === event.id) {
      if (event.kind === 'changed') encounters.noticeChange(...event.cell)
      run.recordEvent(event.kind === 'changed' || event.kind === 'blackout')
      trace('noticed-' + event.kind)
    }
    seenEvent = undefined
    cleanupEncounter(event)
  }

  function noticeEvent(event: EncounterEvent) {
    if (seenEvent === event.id) return
    const [ix, iz] = event.cell
    const here = (x: number, z: number) => Math.round(curr.x / CELL) === x && Math.round(curr.z / CELL) === z
    const noticed = event.kind === 'blackout' ? event.cells.some(([x, z]) => here(x, z) || isRoomVisible(x, z))
      : event.kind === 'changed' ? here(ix, iz) || isRoomVisible(ix, iz)
      : event.kind === 'crt' && (isVisiblePoint(event.x, event.z)
        || (audio.audible && Math.hypot(curr.x - event.x, curr.z - event.z) < 12))
    if (noticed) {
      seenEvent = event.id
      if (event.kind === 'changed') {
        run.note('roomChanged')
        if (survival) {
          // Noticing the altered room rewards exploration with a quiet window.
          calmUntil = Math.max(calmUntil, time + 20)
          haptic('success')
          tell(t('anomalyCalm'), 3.4)
        } else {
          tell(t('roomChanged'), 2.8)
        }
      }
    }
  }

  function cleanupEncounter(event: EncounterEvent | undefined) {
    if (!event) return
    if (event.kind === 'blackout') setBlackout(event.cells, false, curr.x, curr.z, 'event')
    else if (event.kind === 'crt') interact.deactivateFarCrt(crtInteractId(event.id))
  }

  function startEncounter(event: EncounterEvent, eye: T.Vector3) {
    if (event.kind === 'investigate') {
      if (!entity.investigate(event.x, event.z, time, sealed)) {
        encounters.dismiss(time)
        return false
      }
      const { gain, pan } = spatial(eye, viewYaw(), { x: event.x, y: 1.5, z: event.z })
      if (gain > 0.01 && audio.audible) {
        audio.distant('scrape', 1.15 * gain, pan)
        seenEvent = event.id
      }
    } else if (event.kind === 'changed') {
      if (isRoomVisible(event.cell[0], event.cell[1])) {
        encounters.dismiss(time)
        return false
      }
      alterCell(event.cell[0], event.cell[1], curr.x, curr.z)
      const { gain, pan } = spatial(eye, viewYaw(), {
        x: event.cell[0] * CELL,
        y: 1.5,
        z: event.cell[1] * CELL,
      })
      if (gain > 0.01) audio.distant('whisper', 0.75 * gain, pan)
    } else if (event.kind === 'blackout') {
      setBlackout(event.cells, true, curr.x, curr.z, 'event')
      const { gain, pan } = spatial(eye, viewYaw(), {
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
    trace('encounter-' + event.kind)
    return true
  }
  const portrait = matchMedia('(orientation: portrait)')

  let fpsFrames = 0
  let fpsTime = 0
  let fpsWorst = 0
  let fpsNextUpdate = 0
  function updateFpsMeter(now: number, elapsedMs: number) {
    if (!playing || !fpsCounterEnabled()) {
      if (!fpsMeter.hidden) fpsMeter.hidden = true
      fpsFrames = fpsTime = fpsWorst = fpsNextUpdate = 0
      return
    }
    fpsFrames++
    fpsTime += elapsedMs
    if (elapsedMs > fpsWorst) fpsWorst = elapsedMs
    if (now < fpsNextUpdate) return
    const fps = fpsTime > 0 ? Math.round(fpsFrames * 1000 / fpsTime) : 0
    const avg = fpsFrames ? fpsTime / fpsFrames : 0
    const perf = metrics.snapshot()
    const scale = resolutionScale < 0.999 ? ` · ${resolutionScale.toFixed(2)}x` : ''
    fpsMeter.textContent = `${fps} FPS · ${avg.toFixed(1)}ms · max ${Math.round(fpsWorst)}ms · ${quality}${scale} · ${perf.render.calls} calls`
    fpsMeter.hidden = false
    fpsFrames = fpsTime = fpsWorst = 0
    fpsNextUpdate = now + 250
  }

  let pendingResize = false
  function resize() {
    pendingResize = redraw = true
    scheduleFrame()
  }

  function applyResize() {
    pendingResize = false
    const fit = fitRenderer(renderer, camera, quality, telegram, resolutionScale)
    const search = new URLSearchParams(location.search)
    const shotScale = Number(search.get('shotScale'))
    // Capture-only override: render loader art above the gameplay pixel budget.
    if (search.has('splashShot') && Number.isFinite(shotScale) && shotScale > 0) {
      renderer.setPixelRatio(Math.min(4, shotScale))
      renderer.setSize(fit.width, fit.height, false)
    }
    post?.resize()
    if (search.has('telemetry')) {
      console.info('[backrooms] drawing-buffer', renderer.getDrawingBufferSize(new T.Vector2()).toArray().join('x'))
    }
  }
  applyResize()
  window.addEventListener('resize', resize)
  window.visualViewport?.addEventListener('resize', resize)
  let resizeObserver: ResizeObserver | undefined
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(() => resize())
    try {
      resizeObserver.observe(canvas, { box: 'device-pixel-content-box' as ResizeObserverBoxOptions })
    } catch {
      resizeObserver.observe(canvas)
    }
  }

  // Dev: ?splashShot=<name> frames, ?being=1 stands in the wing looking at the entity.
  const telemetry = params.has('telemetry')
  const gl = renderer.getContext()
  function drainGlErrors() {
    let errors = 0
    for (let i = 0; i < 8; i++) {
      const code = gl.getError()
      if (code === gl.NO_ERROR) break
      errors++
      if (code === gl.OUT_OF_MEMORY) console.warn('[backrooms] WebGL OUT_OF_MEMORY')
    }
    if (errors) metrics.recordGlErrors(errors)
  }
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
  let splashLoopName = 'doorway'
  let prologueShot = false
  let shotPrologue: ReturnType<typeof createPrologue> | undefined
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
      // Exact first playable frame at the Level 0 spawn: loading poster for Survival halls.
      name: 'spawn',
      x: level0Spawn.x,
      z: level0Spawn.z,
      yaw: level0Spawn.yaw,
      pitch: -0.05,
    },
    {
      // Symmetrical dark doorway with the mirrored STOP sign, lamp above.
      name: 'doorway',
      x: 0.18,
      z: 5.85,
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

  // Splash loops only: the Being blinks closer across the spawn room while the level loads.
  const splashBeingFrames: Record<string, readonly { at: number; until: number; x: number; z: number }[]> = {
    spawn: [
      { at: 1.75, until: 1.875, x: 5.42, z: 3.28 },
      { at: 2.375, until: 2.5, x: 5.12, z: 2.95 },
      { at: 3, until: 3.125, x: 4.35, z: 2.55 },
      { at: 3.5, until: 3.875, x: 3.8, z: 2.2 },
    ],
  }
  // Doorway loop, 24 fps: the STOP room light buzzes twice per loop. On the bright
  // spikes of the second flicker a faint figure is outlined in the far dark passage.
  const doorwayFlicker: Record<number, number> = {
    30: 0.65, 31: 0.15, 32: 0.9, 33: 0.25,
    48: 0.45, 49: 0.08, 50: 0.95, 51: 0.12, 52: 0.2, 53: 0.92, 54: 0.5, 55: 0.06, 56: 0.08,
    57: 0.88, 58: 0.25, 59: 0.05, 60: 0.06, 61: 0.95, 62: 0.7, 63: 0.1, 64: 0.07,
    65: 0.9, 66: 0.45, 67: 0.05, 68: 0.07, 69: 1, 70: 0.98, 71: 0.92, 72: 0.35, 73: 0.05,
  }
  const doorwayGhost = { from: 48, until: 72, threshold: 0.8, x: -0.55, z: 12.6 }

  function applySplashLoop(t: number, name = 'doorway') {
    const base = splashPresets.find(shot => shot.name === name) ?? splashPresets.find(shot => shot.name === 'doorway')!
    const phase = (t / 5) * Math.PI * 2
    const x = base.x + Math.sin(phase) * 0.03
    const z = base.z + Math.sin(phase) * 0.11
    const yawNow = base.yaw + Math.sin(phase) * 0.01
    const pitchNow = base.pitch + Math.sin(phase) * 0.004
    camera.position.set(x, sim.position.y + sim.eyeOffset, z)
    camera.rotation.set(pitchNow, yawNow, 0, 'YXZ')
    const frame = Math.round(t * 24)
    if (splashFlicker) {
      const level = doorwayFlicker[frame] ?? 1
      splashFlicker.light.intensity = splashFlicker.base * level *
        (1 + 0.03 * Math.sin(phase * 3) + 0.015 * Math.sin(phase * 7))
    }
    const ghost = name === 'doorway' && frame >= doorwayGhost.from && frame < doorwayGhost.until &&
      (doorwayFlicker[frame] ?? 1) >= doorwayGhost.threshold
    const being = ghost ? doorwayGhost : splashBeingFrames[name]?.find(shot => t >= shot.at && t < shot.until)
    entity.body.visible = Boolean(being)
    if (being) {
      entity.body.position.set(being.x, 0, being.z)
      entity.body.rotation.y = Math.atan2(base.x - being.x, base.z - being.z)
    }
  }

  function applyPrologueSplashLoop(t: number) {
    if (!shotPrologue) return
    const phase = (t / 5) * Math.PI * 2
    shotPrologue.update(camera, {
      dt: 0,
      forward: 0,
      right: 0,
      sprint: false,
      yaw: 0,
      pitch: -0.03 + Math.sin(phase) * 0.0018,
      time: 0,
      sway: {
        yaw: Math.sin(phase) * 0.0038,
        pitch: Math.sin(phase * 2) * 0.0012,
        roll: Math.sin(phase) * 0.0042,
      },
    })
    camera.position.z += Math.sin(phase) * 0.045
  }

  if (splashShot) {
    entity.body.visible = false
    Object.assign(window, {
      __splashReady: false,
      async __splashGo(indexOrName: number | string) {
        if (indexOrName === 'stockroom') {
          shotPrologue ??= createPrologue(audio)
          shotPrologue.reset()
          await shotPrologue.ready
          prologueShot = true
          playing = true
          started = true
          menu.hidden = true
          aim.hidden = true
          return true
        }
        prologueShot = false
        const shot = findSplashShot(indexOrName)
        if (!shot) return false
        splashLoopName = shot.name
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
        if (splashFilm && post) {
          const state = camcorderState(t, false, false, false)
          post.setFilm({
            time: t,
            reduced: false,
            vhs: 1,
            instability: state.instability,
            roll: 0,
            jitter: 0,
            grain: filmGrain() / 100,
            tightness: 0,
          })
        }
        if (prologueShot && shotPrologue) {
          applyPrologueSplashLoop(t)
          if (splashFilm && post) post.render(shotPrologue.scene, camera)
          else renderer.render(shotPrologue.scene, camera)
          return canvas.toDataURL(type, quality)
        }
        applySplashLoop(t, splashLoopName)
        pulse(0)
        if (splashFilm && post) post.render(scene, camera)
        else renderer.render(scene, camera)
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

  /** Bottom subtitle slot: notices take turns with greeter speech instead of stacking. */
  function renderCaption() {
    const visible = Boolean(voiceCaption) && notice.hidden
    if (caption.hidden !== !visible) caption.hidden = !visible
    if (visible && caption.textContent !== voiceCaption) caption.textContent = voiceCaption
  }

  function stationLabel() {
    const dial = interact.tuner.dial
    if (!dial) return ''
    return tFormat('tuneFrequency', { frequency: dial.frequency.toLocaleString(getLang()), symbol: dial.symbol })
  }

  function withUseKey(prompt: string) {
    return document.documentElement.classList.contains('touch') ? prompt : `${keyLabel(bindActionCode('use'))} · ${prompt}`
  }

  function interactionHint(id: string) {
    const action = t(interact.hint(id) ?? 'use')
    if (!interact.tuner.unlocked || !interact.isOn(id)) return withUseKey(action)
    const label = id === 'radio' ? stationLabel() : id === 'crt' ? interact.tuner.symbol : undefined
    return withUseKey(label ? action + ' · ' + label : action)
  }

  function confuseSurvivalDoor() {
    const destination = survivalDoorDestination(world.seed, curr.x, curr.z, survivalDoorCount++)
    stream(destination.x, destination.z)
    sim.warp(destination)
    prev.copy(sim.position)
    curr.copy(sim.position)
    yaw = destination.yaw
    pitch = -0.05
    keys.clear()
    crouchLatched = false
    jumpBuffer.clear()
    useBuffer.clear()
    jump = false
    playerSpeed = playerVx = playerVz = 0
    playerJumped = playerSprinting = false
    noclipCool = 1.4
    ambience.cut(time + 0.7)
    audio.cue('cross', 0.48, 0.88)
    audio.cue('fold', 0.22, 1.1)
    haptic('warning')
    tell(t('doorLoopSurvival'), 3.2)
    trace('door-loop')
  }

  function crossGeneratedNoclip(spot: { exit: { x: number; z: number } }) {
    sim.warp({ x: spot.exit.x, y: 0, z: spot.exit.z })
    prev.copy(sim.position)
    curr.copy(sim.position)
    keys.clear()
    crouchLatched = false
    jumpBuffer.clear()
    useBuffer.clear()
    jump = false
    pitch = -0.05
    noclipCool = 1.4
    ambience.cut(time + 0.7)
    audio.cue('cross', 0.48, 0.88)
    audio.cue('fold', 0.22, 1.1)
    haptic('warning')
    tell(t('noclipDrop'), 3.2)
  }

  function useNearby() {
    if (!playing || over || prologueActive) return
    const eye = new T.Vector3().copy(sim.position)
    eye.y += sim.eyeOffset
    eye.x += leanX
    eye.z += leanZ
    const target = interact.target(eye, lookDir(pitch, viewYaw()), canSeeInteract)
    if (!target) {
      useBuffer.press(time)
      return
    }
    useBuffer.consume()
    if (survival && interact.isExit(target)) {
      confuseSurvivalDoor()
      return
    }
    const almondLore = loreByInteractId(target)
    if (survival && almondWater >= SURVIVAL_ALMOND_CAP
        && (almondLore?.kind === 'almond' || generatedPickups.has(target))) {
      tell(t('almondFull'), 2.4)
      return
    }
    trace('use-' + target)
    const result = interact.use(target)
    // In Survival a powered radio or TV pulls the Being off the chase and pins it to the device.
    const lured = survival && result.on && (result.kind === 'radio' || result.kind === 'crt')
      ? entity.lure(result.x, result.z, time, sealed)
      : false
    if (lured) trace('lure')
    haptic(result.cue === 'fault' ? 'warning' : 'light')
    if (result.cell) setBlackout(blackoutCells(result.cell), !result.on, curr.x, curr.z)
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
    if (result.kind === 'almond') {
      calmUntil = Math.max(calmUntil, time + 30)
      collectedPickups.add(result.id)
      pickupTakenAt.set(result.id, time)
      generatedPickups.delete(result.id)
      interact.deactivateGeneratedAlmond(result.id)
      haptic('success')
      const firstWater = survival && !survivalTipSeen('water')
      if (survival) {
        almondWater = addAlmondWater(almondWater)
        if (firstWater) markSurvivalTip('water')
        updateSurvivalHud(true)
      }
      tell(t(firstWater ? 'tipWater' : 'almondCalm'), 4)
      trace('almond-pickup')
      return
    }
    if (result.kind === 'lore') {
      const item = loreByInteractId(result.id)
      if (item && run.collectLore(item.id)) {
        saveProgress()
        haptic('success')
        if (item.kind === 'almond') {
          calmUntil = time + 30
          const firstWater = survival && !survivalTipSeen('water')
          if (survival) {
            almondWater = addAlmondWater(almondWater)
            if (firstWater) markSurvivalTip('water')
            updateSurvivalHud(true)
          }
          tell(t(firstWater ? 'tipWater' : 'almondCalm'), 4)
        } else if (item.outcome === 'recording') {
          audio.speak('en-US', 0.85, { x: item.x, y: item.y, z: item.z }, true)
          audio.cue('tune', 0.13, 0.52, { x: item.x, y: item.y, z: item.z })
          if (survival) entity.lure(item.x, item.z, time, sealed)
          else entity.investigate(item.x, item.z, time, sealed)
          tell(t(survival ? 'loreVoiceLogPlayedSurvival' : 'loreVoiceLogPlayed'), 5)
        } else if (item.outcome === 'anomaly') {
          run.recordEvent(true)
          entity.investigate(curr.x, curr.z, time, sealed)
          audio.cue('deny', 0.22, 1.15, { x: item.x, y: item.y, z: item.z })
          tell(t('loreAsyncMemoTrap'), 4.5)
          saveProgress()
        } else if (item.outcome === 'calm') {
          calmUntil = Math.max(calmUntil, time + 20)
          audio.cue('soft2', 0.35, 0.86, { x: item.x, y: item.y, z: item.z })
          tell(t('loreMegDirectiveCalm'), 4.5)
        } else {
          tell(tFormat(survival ? 'loreFoundFree' : 'loreFound', { item: t(item.title) }), 4)
        }
        trace('lore-' + item.id)
      } else {
        tell(t(survival ? 'loreAlreadyFree' : 'loreAlready'), 2.2)
      }
      return
    }
    if (result.kind === 'exit') {
      if (result.on) {
        tell(t('realityExit'), 2)
        finishRun(true)
      } else {
        const found = realExitProgress(run.lore)
        tell(tFormat('realityLocked', { count: found, total: TRUTH_LORE_IDS.length }), 4)
        audio.cue('deny', 0.2, 1.05, { x: result.x, y: result.y, z: result.z })
        haptic('warning')
      }
      return
    }
    if (result.id.startsWith('encounter-crt-') && !result.on) {
      const ended = encounters.dismiss(time)
      if (ended) {
        seenEvent = ended.id
        completeEncounter(ended)
      }
      activeEncounter = undefined
    }
    const signal = target === STOP ? 'stop' : target === VOICE ? 'voice' : target === STORY_CRT ? 'screen' : undefined
    if (signal && run.collect(signal)) {
      checkpoint = signal
      if (run.signals.length === 1) run.note(nextGuide())
      if (run.signals.length === 3) {
        interact.tuner.unlock(world.seed)
        run.note('tuneHint', 'start')
      }
      saveProgress()
      haptic('success')
      audio.cue('signal', 0.35, 0.84)
      if (!run.protected) entity.investigate(curr.x, curr.z, time, sealed)
      tell(t(run.signals.length === 3 ? 'tuneHint' : run.signals.length === 2 ? 'signalReady' : 'signalFound'), 3.5)
      return
    }
    if (target === 'radio' || target === 'crt') {
      run.progress()
      if (interact.tuner.matched && interact.isOn('crt') && !run.log.some(entry => entry.event === 'tuneMatched')) {
        run.note('tuneMatched', 'start')
        trace('tune-matched')
        audio.cue('soft2', 0.45, 0.86)
        haptic('success')
        tell(t('tuneMatched'), 5)
      } else {
        tell(lured && wasChasing ? t('lureEscape') : target === 'radio' && interact.tuner.dial ? stationLabel() : t(result.message), 2.4)
      }
      saveProgress()
      return
    }
    if (result.cell) saveProgress()
    tell(t(lured && wasChasing ? 'lureEscape' : result.message), 2.4)
  }

  function look(dx: number, dy: number) {
    const scale = lookSensitivity() * 0.002
    yaw -= dx * scale
    pitch = T.MathUtils.clamp(pitch - (invertLookY() ? -dy : dy) * scale, -1.45, 1.45)
  }

  function pause() {
    pendingLock = false
    clearLandscapeAsk(false)
    setFreeLook(false)
    if (!playing || over) return
    redraw = true
    playing = false
    if (!prologueActive) saveProgress()
    standeeVoice.silence()
    caption.hidden = true
    voiceCaption = ''
    soundCaptionView.clear()
    threatCaptionView.clear()
    audio.play(false)
    keys.clear()
    crouchLatched = false
    jumpBuffer.clear()
    useBuffer.clear()
    jump = false
    playerSpeed = 0
    playerVx = 0
    playerVz = 0
    playerJumped = false
    playerSprinting = false
    if (survival) survivalHud.hidden = true
    if (touch.active) touch.hide()
    menu.hidden = false
    aim.hidden = true
    setPauseTime(prologueActive ? time : run.seconds)
    setMode('pause')
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }

  function gameOver(cause: 'being' | 'hound' = 'being') {
    if (over) return
    over = true
    playing = false
    redraw = true
    keys.clear()
    crouchLatched = false
    jumpBuffer.clear()
    useBuffer.clear()
    jump = false
    root.classList.toggle('over-hound', cause === 'hound')
    survivalHound.reset(scene)
    survivalCampTime = 0
    survivalCampWarned = false
    survivalSummonAt = 0
    survivalDuctAbsent = 0
    nextHoundCue = 0
    standeeVoice.silence()
    caption.hidden = true
    voiceCaption = ''
    soundCaptionView.clear()
    threatCaptionView.clear()
    haptic('error')
    audio.cueDefeat('deny', 0.55, 0.62)
    audio.cueDefeat('fold', 0.35, 0.5)
    ambience.cut(time + 8)
    audio.play(false, 1400)
    setFreeLook(false)
    if (touch.active) touch.hide()
    menu.hidden = false
    aim.hidden = true
    // A terminal capture ends this run. Only the first recovery keeps its checkpoint.
    if (persist && !practiceActive()) clearCampaignProgress(world.levelId)
    closeRun('caught')
    setMode('over')
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }

  function finishRun(realExit = false) {
    if (over) return
    over = true
    playing = false
    redraw = true
    keys.clear()
    crouchLatched = false
    jumpBuffer.clear()
    useBuffer.clear()
    jump = false
    playerSpeed = 0
    playerVx = 0
    playerVz = 0
    playerJumped = false
    playerSprinting = false
    standeeVoice.silence()
    caption.hidden = true
    voiceCaption = ''
    aim.classList.remove('valid')
    closeRun('escaped', realExit)
    firstPlay = false
    soundCaptionView.clear()
    threatCaptionView.clear()
    haptic('success')
    tightness = 0
    if (Math.abs(camera.fov - fovBase) > 0.001) {
      camera.fov = fovBase
      camera.updateProjectionMatrix()
    }
    if (realExit) {
      audio.cue('cross', 0.3, 0.68)
      audio.cue('fold', 0.2, 1.2)
    } else {
      audio.cue('signal', 0.26, 0.46, {
        x: exit.x,
        y: 1.2,
        z: exit.z,
      })
      audio.cue('fold', 0.24, 0.6)
    }
    audio.play(false, 900)
    setFreeLook(false)
    if (touch.active) touch.hide()
    camcorder.hidden = true
    menu.hidden = false
    aim.hidden = true
    setMode('complete')
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }

  function restartRun() {
    practiceUsed = practiceMode()
    over = false
    prologueActive = false
    survivalHud.hidden = true
    root.classList.remove('in-prologue')
    prologue?.reset()
    run.reset()
    mapExplored.clear()
    gameEvents.length = 0
    if (sealed) setBlackout([[1, 1]], false, curr.x, curr.z)
    sealed = false
    playerSpeed = 0
    playerVx = 0
    playerVz = 0
    playerJumped = false
    playerSprinting = false
    seenLandmark = false
    lag = 0
    report = undefined
    checkpoint = 'spawn'
    seenEvent = undefined
    objectiveShown = ''
    waypointShown = ''
    objectiveWaypoint.hidden = true
    lastFarTier = 0
    nextFarHint = 0
    nextFarHunt = 0
    nextSurvivalHaunt = 0
    nextSurvivalTension = 0
    calmUntil = 0
    survivalStage = 0
    almondWater = 0
    clearDecoys()
    survivalBreath = initialSurvivalBreath()
    survivalStatusShown = ''
    survivalStatus.hidden = true
    survivalStatus.textContent = ''
    pendingTips.length = 0
    survivalStartTipArmed = false
    survivalDuctTipQueued = false
    if (touchDrop) touchDrop.hidden = true
    lastCamcorderSecond = -1
    hurtUntil = 0
    nextScreenCaption = nextVoiceCaption = 0
    noclipCool = 0
    survivalDoorCount = 0
    root.classList.remove('over-hound')
    survivalCampTime = 0
    survivalCampWarned = false
    survivalSummonAt = 0
    survivalDuctAbsent = 0
    nextHoundCue = 0
    survivalHound.reset(scene)
    nextAwayHint = 0
    nextRadioCaption = 0
    soundCaptionView.clear()
    threatCaptionView.clear()
    wasChasing = false
    nextBreath = 0
    nextShadow = 0
    nextTelemetry = 0
    nextRadioNoise = 0
    for (const solid of shiftWalls) sim.setSolid(solid, false)
    for (const mesh of shiftMeshes) mesh.visible = false
    clearIntroHint()
    introHintArmed = true
    introHintElapsed = 0
    firstSighting = false
    sightingDim = 0
    sightingUntil = 0
    survivalHud.hidden = true
    survivalHudSecond = -1
    survivalBest = readSurvivalBest()?.elapsed
    const endedEncounter = encounters.reset(time)
    cleanupEncounter(endedEncounter ?? activeEncounter)
    activeEncounter = undefined
    beingWasDormant = beingDormant()
    entity.setDormant(beingWasDormant)
    entity.reset()
    placeSurvivalBeing()
    camcorder.hidden = true
    const resetSwitches = interact.reset()
    resetGeneratedStations()
    for (const cell of resetSwitches) setBlackout(blackoutCells(cell), false, curr.x, curr.z)
    resetAlterations(curr.x, curr.z)
    resetCrtPower()
    resetPresences()
    if ('resetBeingLights' in built) built.resetBeingLights()
    activateScreen()
    standeeVoice.reset()
    caption.hidden = true
    voiceCaption = ''
    aim.classList.remove('valid')
    ambience.reset()
    resetCameraMotion()
    setInverted(false)
    ghost.visible = false
    sim.warp(spawn)
    prev.copy(sim.position)
    curr.copy(sim.position)
    yaw = spawn.yaw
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

  function restartLevel() {
    if (menu.hidden) return
    if (survival) {
      travelToSurvival(true)
      return
    }
    if (persist && !practiceActive()) clearCampaignProgress(world.levelId)
    setFreeLook(false)
    restartRun()
    requestStart(root.classList.contains('touch') ? 'touch' : 'mouse')
  }

  const touch = touchControls({
    look,
    use: () => useNearby(),
    drop: () => dropAlmondDecoy(),
    jump: () => {
      jump = true
      jumpBuffer.press(time)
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
    // A cold load or blocked pointer lock must still start on the first click.
    dragMode = true
    startPlaying()
  }

  function beginTouchPlay() {
    if (!active() || menu.hidden) return
    touch.show()
    startPlaying()
  }
  bindLandscapeResume(beginTouchPlay)
  if (!survival) bindLeave(returnToTitle)
  document.getElementById('restart-level')?.addEventListener('click', restartLevel)

  function requestStart(mode: 'touch' | 'mouse', gestureUsed = false) {
    if (!active() || playing || pendingLock) return
    // Returning to the title reset the scene. Reuse it only for its own saved map.
    if (!survival && !started && document.documentElement.classList.contains('played')) {
      const selected = campaignSelection()
      const progress = selected.resume ? readCampaignProgress(selected.levelId) : undefined
      if (!progress || progress.levelId !== world.levelId || progress.seed !== world.seed) {
        travelToLevel(selected.levelId, selected.seed ?? newSeed(), selected.resume)
        return
      }
      pendingRestore = progress
    }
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
    requestPointerLock()
  }

  function requestPointerLock() {
    // Raw mouse input keeps look speed independent of the OS pointer acceleration.
    try {
      const result = canvas.requestPointerLock({ unadjustedMovement: true })
      if (result) result.catch(error => {
        if (error instanceof DOMException && error.name === 'NotSupportedError' && pendingLock) {
          try {
            canvas.requestPointerLock()?.catch(lockError)
          } catch {
            lockError()
          }
        } else {
          lockError()
        }
      })
    } catch {
      try {
        canvas.requestPointerLock()?.catch(lockError)
      } catch {
        lockError()
      }
    }
  }
  if (!runtime) play.onclick = () => requestStart(document.documentElement.classList.contains('touch') ? 'touch' : 'mouse')
  function syncPhotoTouch() {
    photoTouch.forward = photoTouch.back = photoTouch.left = photoTouch.right = 0
    photoTouch.up = photoTouch.down = photoTouch.zoomIn = photoTouch.zoomOut = 0
    for (const move of photoTouchHeld.values()) {
      if (move in photoTouch) photoTouch[move as keyof typeof photoTouch] = 1
    }
  }

  function releasePhotoTouch(pointerId: number) {
    if (!photoTouchHeld.delete(pointerId)) return
    syncPhotoTouch()
  }

  for (const button of photoMoveButtons) {
    button.addEventListener('pointerdown', e => {
      if (!photoActive || e.button !== 0) return
      e.preventDefault()
      photoTouchHeld.set(e.pointerId, button.dataset.photoMove ?? '')
      button.setPointerCapture?.(e.pointerId)
      syncPhotoTouch()
    })
    const release = (e: PointerEvent) => releasePhotoTouch(e.pointerId)
    button.addEventListener('pointerup', release)
    button.addEventListener('pointercancel', release)
    button.addEventListener('lostpointercapture', release)
  }

  function togglePhotoGrid() {
    const on = !root.classList.contains('photo-grid-on')
    root.classList.toggle('photo-grid-on', on)
    photoGrid.setAttribute('aria-pressed', String(on))
  }

  function enterPhotoMode() {
    if (!started || over || prologueActive || photoActive) return
    if (document.pointerLockElement === canvas) document.exitPointerLock()
    photoActive = true
    photoPos.copy(camera.position)
    photoYaw = yaw
    photoPitch = pitch
    photoFov = camera.fov
    photoDragId = -1
    photoTouchHeld.clear()
    syncPhotoTouch()
    keys.clear()
    crouchLatched = false
    jumpBuffer.clear()
    useBuffer.clear()
    setFreeLook(false)
    menu.hidden = true
    aim.hidden = true
    root.classList.add('photo-mode')
    root.classList.remove('photo-grid-on')
    photoGrid.setAttribute('aria-pressed', 'false')
    photoHud.hidden = false
    photoStatus.textContent = ''
    stream(photoPos.x, photoPos.z)
    shadows(photoPos.x, photoPos.z)
    renderer.shadowMap.needsUpdate = true
    photoShadowAt = performance.now() + 500
    previousTime = performance.now()
    redraw = true
    scheduleFrame()
  }

  function exitPhotoMode() {
    if (!photoActive) return
    photoActive = false
    photoDragId = -1
    photoTouchHeld.clear()
    syncPhotoTouch()
    root.classList.remove('photo-mode')
    root.classList.remove('photo-grid-on')
    photoGrid.setAttribute('aria-pressed', 'false')
    photoHud.hidden = true
    photoStatus.textContent = ''
    keys.clear()
    crouchLatched = false
    jumpBuffer.clear()
    useBuffer.clear()
    camera.fov = fieldOfViewSetting()
    camera.updateProjectionMatrix()
    camera.position.copy(sim.position)
    camera.position.y += sim.eyeOffset
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
    menu.hidden = false
    aim.hidden = true
    if (touch.active) touch.hide()
    setPauseTime(prologueActive ? time : run.seconds)
    setMode('pause')
    redraw = true
    previousTime = performance.now()
    scheduleFrame()
  }

  function savePhotoFrame() {
    camera.position.copy(photoPos)
    camera.rotation.set(photoPitch, photoYaw, 0, 'YXZ')
    camera.fov = photoFov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    syncFilm(foundFootageEnabled())
    if (post) post.render()
    else renderer.render(scene, camera)
    try {
      const anchor = document.createElement('a')
      anchor.href = canvas.toDataURL('image/png')
      anchor.download = `backrooms-photo-${world.levelId}-${Date.now()}.png`
      anchor.click()
      photoStatus.textContent = t('photoSaved')
    } catch {
      photoStatus.textContent = t('photoSaveFailed')
    }
  }

  function updatePhotoCamera(dtPhoto: number, now: number) {
    const forward = actionDown('forward') - actionDown('back') + photoTouch.forward - photoTouch.back
    const right = actionDown('right') - actionDown('left') + photoTouch.right - photoTouch.left
    const up = actionDown('jump') - actionDown('crouch') + photoTouch.up - photoTouch.down
    if (forward || right || up) {
      const speed = (actionDown('sprint') ? 7 : 3.5) * dtPhoto
      const sin = Math.sin(photoYaw)
      const cos = Math.cos(photoYaw)
      photoPos.x += (-sin * forward + cos * right) * speed
      photoPos.z += (-cos * forward - sin * right) * speed
      photoPos.y += up * speed
      const dx = photoPos.x - curr.x
      const dz = photoPos.z - curr.z
      const dist = Math.hypot(dx, dz)
      if (dist > 12) {
        photoPos.x = curr.x + (dx / dist) * 12
        photoPos.z = curr.z + (dz / dist) * 12
      }
      photoPos.y = T.MathUtils.clamp(photoPos.y, 0.3, 4.5)
      redraw = true
    }
    const zoom = photoTouch.zoomIn - photoTouch.zoomOut
    if (zoom) {
      photoFov = T.MathUtils.clamp(photoFov - zoom * 30 * dtPhoto, 40, 100)
      redraw = true
    }
    if (now >= photoShadowAt) {
      photoShadowAt = now + 500
      stream(photoPos.x, photoPos.z)
      shadows(photoPos.x, photoPos.z)
      renderer.shadowMap.needsUpdate = true
    }
  }

  document.getElementById('photo-mode')?.addEventListener('click', enterPhotoMode)
  photoGrid.addEventListener('click', togglePhotoGrid)
  photoSave.addEventListener('click', savePhotoFrame)
  photoExit.addEventListener('click', exitPhotoMode)
  document.getElementById('skip-prologue')?.addEventListener('click', () => {
    if (!prologueActive) return
    finishPrologue(true)
    requestStart(root.classList.contains('touch') ? 'touch' : 'mouse', true)
  })

  document.addEventListener('pointerlockerror', lockError)
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas) {
      if (!pendingLock || !active()) return document.exitPointerLock()
      pendingLock = false
      dragMode = false
      startPlaying()
    } else if (!over && !dragMode && !touch.active) pause()
  })

  function introDone() {
    try { return sessionStorage.getItem('backrooms.introDone') === '1' } catch { return false }
  }
  function markIntroDone() {
    try { sessionStorage.setItem('backrooms.introDone', '1') } catch { /* Optional session storage. */ }
  }
  function shouldPlayPrologue() {
    return !capture && world.levelId === 'level0' && !pendingRestore &&
      !params.has('skipPrologue') && introEnabled() && !introDone() &&
      !root.classList.contains('played') && !over
  }
  function beginPrologue() {
    prologue ??= createPrologue(audio)
    prologue.reset()
    prologueActive = true
    root.classList.add('in-prologue')
    yaw = 0
    pitch = -0.03
    aim.hidden = true
    hint.hidden = true
    objectiveWaypoint.hidden = true
    // Paint the first stockroom frame synchronously so the loading fade reveals
    // the real scene from frame one instead of a stale title image.
    prologue.update(camera, {
      dt: 0, forward: 0, right: 0, sprint: false, yaw, pitch, time: 0,
      sway: { yaw: 0, pitch: 0, roll: 0 },
    })
    syncFilm(foundFootageEnabled(), time)
    if (post) post.render(prologue.scene, camera)
    else renderer.render(prologue.scene, camera)
    tell(t('prologueIntro'), 6)
    trace('prologue')
  }
  function finishPrologue(skipped = false) {
    if (!prologueActive) return
    prologueActive = false
    root.classList.remove('in-prologue')
    markIntroDone()
    sim.warp(spawn)
    prev.copy(sim.position)
    curr.copy(sim.position)
    yaw = spawn.yaw
    pitch = -0.05
    keys.clear()
    crouchLatched = false
    jumpBuffer.clear()
    useBuffer.clear()
    jump = false
    lag = 0
    playerSpeed = playerVx = playerVz = 0
    playerJumped = playerSprinting = wasChasing = false
    tightness = 0
    camera.fov = fovBase
    camera.updateProjectionMatrix()
    encounters.reset(time)
    if (!survival) {
      introHintArmed = true
      introHintElapsed = 0
    }
    audio.play(true)
    if (skipped) audio.cue('click', 0.18, 0.8)
    else {
      audio.cue('cross', 0.42, 0.82)
      audio.cue('fold', 0.24, 0.66)
    }
    haptic(skipped ? 'light' : 'warning')
    if (survival) {
      survivalHud.hidden = false
      objective.hidden = true
      objectiveWaypoint.hidden = true
      updateSurvivalHud(true)
      tell(t('survivalIntro'), 3.2)
    } else tell(t('intro'), 3.2)
    run.visit(curr.x, curr.z)
    if (!run.seconds) saveProgress()
    trace(skipped ? 'start-skipped' : 'start')
    aim.hidden = !playing
    redraw = true
    scheduleFrame()
  }

  let chairsRequested = false
  function requestDeferredChairs() {
    if (!deferChairs || chairsRequested) return
    chairsRequested = true
    void loadChairModels(scene).then(() => { nextShadow = 0 })
  }

  function startPlaying() {
    const retry = over
    if (over) {
      if (persist && !practiceActive()) clearCampaignProgress(world.levelId)
      restartRun()
    }
    playing = true
    requestDeferredChairs()
    setFreeLook(dragMode && !touch.active)
    scheduleFrame()
    runtime?.onMode?.('playing')
    audio.play(true)
    if (!started) {
      started = true
      if (shouldPlayPrologue()) {
        beginPrologue()
      } else {
        // Leave the title camera pose; put the player at the real spawn.
        sim.warp(spawn)
        prev.copy(sim.position)
        curr.copy(sim.position)
        yaw = spawn.yaw
        pitch = -0.05
        encounters.reset(time)
        audio.cue('draw', 0.22)
        if (survival) {
          tell(t('survivalIntro'), 3.4)
        } else {
          tell(t('intro'), 3.2)
        }
        if (pendingRestore) {
          restoreProgress(pendingRestore)
          pendingRestore = undefined
        } else {
          trace(survival ? 'survival-start' : 'start')
          if (!survival) {
            introHintArmed = true
            introHintElapsed = 0
          }
        }
      }
    } else if (retry) {
      audio.cue('draw', 0.18)
      if (survival) tell(t('survivalIntro'), 2.4)
      else tell(t('intro'), 2.4)
    }
    if (!prologueActive) {
      run.visit(curr.x, curr.z)
      if (!run.seconds) saveProgress()
    }
    if (survival) {
      survivalHud.hidden = prologueActive
      objective.hidden = true
      objectiveWaypoint.hidden = true
      updateSurvivalHud(true)
    }
    previousTime = performance.now()
    markPlayed()
    menu.hidden = true
    aim.hidden = prologueActive
    status.textContent = ''
    play.querySelector('span')!.textContent = t('resume')
  }

  function back() {
    if (document.documentElement.classList.contains('need-rotate')) clearLandscapeAsk()
    else if (playing || pendingLock) pause()
    else if (started) {
      if (survival) leaveSurvival()
      else returnToTitle()
    } else return false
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
    metrics.recordContextLost()
    refreshActivity()
    status.textContent = t('webglLost')
  })
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false
    metrics.recordContextRestored()
    setShadowStrength(profiles[quality].shadowSize > 0)
    nextShadow = 0
    status.textContent = ''
    try {
      primeSceneTextures(scene)
      if (renderer.shadowMap.enabled && profiles[quality].shadowSize > 0) {
        shadows(curr.x, curr.z)
        renderer.shadowMap.needsUpdate = true
      }
      warmDrawFromPose({
        x: camera.position.x, y: camera.position.y, z: camera.position.z,
        yaw: camera.rotation.y, pitch: camera.rotation.x,
      }, scene)
    } catch (err) {
      console.warn('Context restore warm-up failed', err)
    }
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
  canvas.addEventListener('pointerdown', e => {
    if (!photoActive) return
    photoDragId = e.pointerId
    photoLastX = e.clientX
    photoLastY = e.clientY
    canvas.setPointerCapture?.(e.pointerId)
    e.preventDefault()
  })
  canvas.addEventListener('pointermove', e => {
    if (!photoActive || e.pointerId !== photoDragId) return
    const scale = lookSensitivity() * 0.0022
    const dx = e.clientX - photoLastX
    const dy = e.clientY - photoLastY
    photoLastX = e.clientX
    photoLastY = e.clientY
    photoYaw -= dx * scale
    photoPitch = T.MathUtils.clamp(photoPitch - (invertLookY() ? -dy : dy) * scale, -1.45, 1.45)
    redraw = true
  })
  const endPhotoDrag = (e: PointerEvent) => {
    if (e.pointerId === photoDragId) photoDragId = -1
  }
  canvas.addEventListener('pointerup', endPhotoDrag)
  canvas.addEventListener('pointercancel', endPhotoDrag)
  canvas.addEventListener('wheel', e => {
    if (!photoActive) return
    e.preventDefault()
    photoFov = T.MathUtils.clamp(photoFov + Math.sign(e.deltaY) * 3, 40, 100)
    redraw = true
  }, { passive: false })
  window.addEventListener('keydown', e => {
    if (e.code === 'F3' && !play.disabled) {
      e.preventDefault()
      if (!e.repeat) {
        redraw = true
        scheduleFrame()
        debug.hidden = !debug.hidden
      }
    }
    if (photoActive) {
      if (e.code === 'Escape') {
        e.preventDefault()
        exitPhotoMode()
        return
      }
      if (e.code === 'Enter' && !e.repeat) {
        e.preventDefault()
        savePhotoFrame()
        return
      }
      if (e.code === 'KeyG' && !e.repeat) {
        e.preventDefault()
        togglePhotoGrid()
        return
      }
      if (e.code === 'Space') e.preventDefault()
      keys.add(e.code)
      return
    }
    if (!playing) return
    if (e.code === 'Escape') {
      pause()
      return
    }
    if (e.code === 'KeyM' && !e.shiftKey && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault()
      pause()
      window.dispatchEvent(new CustomEvent('backrooms:open-map'))
      return
    }
    const action = keyActionForCode(e.code)
    if (action === 'use' && !e.repeat) {
      useNearby()
      return
    }
    if (action === 'drop' && !e.repeat) {
      dropAlmondDecoy()
      return
    }
    if (action === 'crouch' && !e.repeat && crouchToggleEnabled()) crouchLatched = !crouchLatched
    rememberKeyLabel(e.code, e.key)
    keys.add(e.code)
    if (action === 'jump' && !e.repeat) {
      jump = true
      jumpBuffer.press(time)
    }
  })
  window.addEventListener('keyup', e => keys.release(e.code))
  document.addEventListener('contextmenu', e => e.preventDefault())

  const actionDown = (action: KeyAction) => {
    if (keys.has(bindActionCode(action))) return 1
    const bound = bindActionCode(action)
    if (action === 'sprint' && bound === 'ShiftLeft' && keys.has('ShiftRight')) return 1
    if (action === 'crouch' && bound === 'KeyC' && (keys.has('ControlLeft') || keys.has('ControlRight'))) return 1
    return 0
  }

  /** Facing used for view, prompts and audio while Look Back flips the camera. */
  function viewYaw() {
    return yaw + (playing ? lookBackBlend * Math.PI : 0)
  }

  const LEAN_MAX = 0.42
  function updateCameraLean(frameDt: number) {
    const input = playing
      ? ((actionDown('leanRight') || touch.motion.leanRight) ? 1 : 0) -
        ((actionDown('leanLeft') || touch.motion.leanLeft) ? 1 : 0)
      : 0
    const view = viewYaw()
    let target = 0
    if (input !== 0) target = input * sim.leanClearance(input, view, sim.eyeOffset, LEAN_MAX)
    leanDistance += (target - leanDistance) * (1 - Math.exp(-12 * Math.max(0.001, frameDt)))
    if (Math.abs(target - leanDistance) < 0.001) leanDistance = target
    leanX = Math.cos(view) * leanDistance
    leanZ = -Math.sin(view) * leanDistance
  }

  let renderedPlay = false
  let objectiveShown = ''
  function renderObjective() {
    const key = [wasChasing, run.signals.length, run.log.length, run.phase, sealed, interact.isOn('radio'), interact.isOn('crt')].join(':')
    if (key === objectiveShown) return
    objectiveShown = key
    renderRunHUD(hud())
  }

  function reachedExit(forward: number) {
    if (survival) {
      if (noclipCool > 0) noclipCool -= dt
      else if (nearNoclip(curr, pitch, yaw) && (forward > 0.15 || touch.motion.forward > 0.15)) {
        confuseSurvivalDoor()
      } else if (forward > 0.15 || touch.motion.forward > 0.15) {
        const dir = lookDir(pitch, yaw)
        const spot = generatedNoclipHit(curr.x, curr.z, dir.x, dir.z)
        if (spot) {
          keys.clear()
          crouchLatched = false
          jumpBuffer.clear()
          useBuffer.clear()
          playerSpeed = 0
          playerVx = 0
          playerVz = 0
          playerJumped = false
          playerSprinting = false
          crossGeneratedNoclip(spot)
        }
      }
      return false
    }
    if (!seenLandmark && Math.hypot(curr.x - dampSpot.x, curr.z - dampSpot.z) < 1.35) {
      seenLandmark = true
      run.note('stainClue', 'start')
      tell(t(nextGuide()), 4)
    }

    if (!sealed && run.signals.length >= 2) {
      const eye = curr.clone()
      eye.y += sim.eyeOffset
      syncCamera(eye)
      const [, , , width, , depth] = shiftWalls[0]
      const visible = gateVisible(shiftGate.x, shiftGate.z, width, depth)
      if (visible && time >= nextAwayHint && time >= until) {
        tell(t('turnAway'), 2.2)
        nextAwayHint = time + 4
      }
      if (run.canSeal(dt, visible, gateClear(occupants()))) {
        applySeal()
        trace('seal')
        run.progress()
        run.note('loopSeal')
        saveProgress()
        audio.cue('seal', 0.4, 0.92)
        haptic('success')
        tell(t('loopSeal'), 3)
      }
    }

    if (noclipCool > 0) noclipCool -= dt
    else if (nearNoclip(curr, pitch, yaw) && (forward > 0.15 || touch.motion.forward > 0.15)) {
      if (canExitLevel(sealed, interact.isOn('radio'), interact.isOn('crt'))) return true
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
        run.signals.length,
        sealed,
        interact.isOn('radio'),
        interact.isOn('crt'),
      )), 3.2)
    } else if (forward > 0.15 || touch.motion.forward > 0.15) {
      const dir = lookDir(pitch, yaw)
      // Deliberately push into the vibrating screen to revisit the same rooms in reverse.
      const throughScreen = ghost.visible && screenNoclipHit(curr, dir.z)
      const spot = throughScreen || generatedNoclipHit(curr.x, curr.z, dir.x, dir.z)
      if (spot) {
        if (throughScreen) {
          stream(spot.exit.x, spot.exit.z)
          yaw = Math.PI
          setInverted(true)
        }
        playerSpeed = 0
        playerVx = 0
        playerVz = 0
        playerJumped = false
        playerSprinting = false
        crossGeneratedNoclip(spot)
        if (throughScreen) tell(t('inverseDrop'), 3.2)
      }
    }
    return false
  }

  /** First deterministic scare: the whole floor browns out and something moves. */
  function updateIntroHint(frameDt: number) {
    if (survival || !introHintArmed) return
    introHintElapsed += frameDt
    const moved = Math.hypot(curr.x - spawn.x, curr.z - spawn.z)
    if (introHintElapsed < 6.5 && moved < 3.2) return
    introHintArmed = false
    const look = lookDir(pitch, viewYaw())
    hintUntil = time + 2.1
    const spot = { x: curr.x + look.x * 5.5, y: 2.3, z: curr.z + look.z * 5.5 }
    const { gain, pan } = spatial({ x: curr.x, y: 1.6, z: curr.z }, viewYaw(), spot)
    if (gain > 0.01) {
      audio.distant('buzz', Math.max(0.5, 1.15 * gain), pan)
      audio.distant('scrape', 0.75 * gain, pan)
    }
    trace('intro-hint')
  }

  function updateSurvivalHound(frameDt: number) {
    if (!survival || over) return
    const cellX = Math.round(curr.x / CELL)
    const cellZ = Math.round(curr.z / CELL)
    const inDuct = survivalHoundTarget([cellX, cellZ])
    const inVent = survivalVentSafe(curr.x, curr.z, curr.y)
    // The upper tunnel counts dwell only on its raised floor, the same way a
    // low duct starts its timer at the duct cell and not on the ladder climb.
    const inVentTight = inVentInterior(curr.x, sim.feetY, curr.z)
    const inZone = survivalDuctZone([cellX, cellZ]) || inVent
    const inTight = inDuct || inVentTight
    if (inDuct && !survivalDuctTipQueued && !survivalTipSeen('duct')) {
      survivalDuctTipQueued = true
      queueSurvivalTip('tipDuct', time + 0.4)
    }
    if (inZone) survivalDuctAbsent = 0
    else survivalDuctAbsent += frameDt
    const ductCleared = survivalDuctAbsent >= HOUND_DUCT_CLEAR_SECONDS
    // Moving back and forth in the duct is still loitering: dwell accrues at any speed.
    if (inTight) survivalCampTime += frameDt
    else if (ductCleared) survivalCampTime = Math.max(0, survivalCampTime - frameDt * 2)
    if (survivalCampTime <= 0) survivalCampWarned = false
    if (inTight && wasChasing && !survivalHound.active && survivalSummonAt === 0) {
      survivalSummonAt = time + HOUND_SUMMON_SECONDS
      survivalCampWarned = true
      const being = entity.body.position
      const spot = { x: being.x, y: 1.5, z: being.z }
      audio.beingWhistle(spot, 1)
      haptic('warning')
      tell(t('houndSummon'), 2.6)
      if (soundCaptions()) threatCaptionView.show(
        `${t('soundWhistle')} ${soundArrow(being.x - curr.x, being.z - curr.z, viewYaw())}`,
        1.7, time, 3,
      )
      trace('survival-hound-summon')
    }
    if (!inZone && !survivalHound.active && ductCleared) survivalSummonAt = 0
    const summonReady = survivalSummonAt > 0 && time >= survivalSummonAt && inZone
    if (survivalCampTime >= HOUND_WARN_SECONDS && !survivalCampWarned) {
      survivalCampWarned = true
      tell(t(inVent ? 'houndVentWarning' : 'houndWarning'), 3.2)
      audio.distant('knock', 0.72, 0)
      audio.distant('scrape', 0.65, (Math.random() - 0.5) * 0.8)
    }
    if ((survivalCampTime >= HOUND_SPAWN_SECONDS || summonReady) && !survivalHound.active) {
      if (survivalHound.spawn(scene, curr.x, curr.z, time)) {
        survivalSummonAt = 0
        const spot = survivalHound.position
        if (spot) {
          const pos = { x: spot.x, y: 0.9, z: spot.z }
          const { pan } = spatial({ x: curr.x, y: 1.3, z: curr.z }, viewYaw(), pos)
          audio.houndGrowl(pos, 1.08, true)
          audio.cue('stone2', 0.42, 1.32, undefined, pan)
          if (soundCaptions()) threatCaptionView.show(
            `${t('soundHound')} ${soundArrow(pos.x - curr.x, pos.z - curr.z, viewYaw())}`,
            1.8, time, 3,
          )
        }
        tell(t(inVent ? 'houndVentSmoke' : 'houndSmoke'), 3.2)
        haptic('warning')
        nextHoundCue = time + 0.95
        trace('survival-hound-spawn')
      }
    }
    survivalHound.updateDissolve(frameDt, scene)
    if (survivalHound.active) {
      const result = survivalHound.update(frameDt, time, curr.x, curr.z)
      if (ductCleared) {
        survivalHound.dismiss(scene)
        survivalCampTime = 0
        survivalCampWarned = false
        survivalSummonAt = 0
        survivalDuctAbsent = 0
        nextHoundCue = 0
        threatCaptionView.clear()
        tell(t('houndLost'), 2.2)
      } else if (result === 'caught') {
        const spot = survivalHound.position
        if (spot) audio.houndGrowl({ x: spot.x, y: 0.7, z: spot.z }, 1.3, true)
        gameOver('hound')
      } else {
        const spot = survivalHound.position
        if (spot) {
          const pos = { x: spot.x, y: 0.75, z: spot.z }
          const distance = Math.hypot(spot.x - curr.x, spot.z - curr.z)
          const { pan, gain } = spatial({ x: curr.x, y: 1.3, z: curr.z }, viewYaw(), pos)
          const near = Math.min(1, 0.22 + gain * 1.5 + Math.max(0, 1 - distance / 18) * 0.55)
          if (result === 'step') {
            const step = `stone${Math.floor(Math.random() * 4)}` as 'stone0' | 'stone1' | 'stone2' | 'stone3'
            audio.cue(step, 0.38 * near, 1.18 + Math.random() * 0.16, undefined, pan)
          }
          if (time >= nextHoundCue) {
            nextHoundCue = time + 0.85 + Math.random() * 0.55
            const close = near > 0.68 || distance < 5
            audio.houndGrowl(pos, 0.52 + near * 0.9, close)
            if (gain > 0.08 && Math.random() < 0.5) audio.breath(pos, Math.min(0.65, 0.35 + gain), false)
            if (soundCaptions()) threatCaptionView.show(
              `${t('houndNear')} ${soundArrow(spot.x - curr.x, spot.z - curr.z, viewYaw())}`,
              1.1, time, 2,
            )
          }
        }
      }
    }
  }

  function updateEnvironment(frameDt = 1 / 60) {
    run.visit(curr.x, curr.z)
    const pressure = survival ? survivalPressure(run.seconds) : 0
    if (survival) {
      const stage = survivalDecayStage(run.seconds)
      if (stage > survivalStage) {
        survivalStage = stage
        const decayKeys: CopyKey[] = ['survivalDecay1', 'survivalDecay2', 'survivalDecay3', 'survivalDecay4']
        tell(t(decayKeys[Math.min(decayKeys.length - 1, stage - 1)]), 4.2)
        trace('survival-decay-' + stage)
        ambience.cut(time + 0.8)
        audio.distant('buzz', 0.85, 0)
        audio.distant('scrape', 0.65, (Math.random() - 0.5) * 1.2)
        haptic('heavy')
      }
      if (!survivalStartTipArmed) {
        survivalStartTipArmed = true
        if (!survivalTipSeen('breath')) queueSurvivalTip('tipBreath', time + 4.4)
      }
      if (pendingTips.length && time >= pendingTips[0].at && time >= until) {
        const tip = pendingTips.shift()!
        tell(t(tip.key), 4.2)
        if (tip.key === 'tipBreath') markSurvivalTip('breath')
        else if (tip.key === 'tipDuct') markSurvivalTip('duct')
      }
      const canHold = sim.crouched && playerSpeed < 0.35 && sim.grounded && !run.protected
      const breathStep = stepSurvivalBreath(survivalBreath, frameDt, canHold)
      survivalBreath = breathStep.state
      if (breathStep.warn) {
        haptic('light')
        tell(t('breathLow'), 2.4)
        trace('breath-warn')
      }
      if (breathStep.gasp) {
        audio.breath({ x: curr.x, y: 1.5, z: curr.z }, 1.15, false)
        haptic('warning')
        tell(t('breathGasp'), 2.8)
        trace('breath-gasp')
        if (!run.protected) entity.investigate(curr.x, curr.z, time, sealed)
      }
    }
    const announced = survival ? false : run.update(sealed, interact.isOn('radio'), interact.isOn('crt'))
    if (announced) {
      audio.cue('signal', 0.28, 0.46, {
        x: exit.x,
        y: 1.3,
        z: exit.z,
      })
      audio.distant('buzz', 0.65, 0)
      if (run.phase !== 'rest') entity.investigate(exit.x, exit.z, time, sealed)
      haptic('heavy')
      if (!run.log.some(entry => entry.event === 'tuneMatched' && run.seconds - entry.at < 5)) {
        tell(t('exitReady'), 4.2)
      }
    }
    const cellX = Math.round(curr.x / CELL)
    const cellZ = Math.round(curr.z / CELL)
    mapExplored.add(`${cellX},${cellZ}`)
    if (inverted && cellZ >= -2) setInverted(false)
    const depth = inverted ? 1 : level0Depth(cellX, cellZ)
    const tightTarget = Math.min(1, localTightness(curr.x, curr.z, sim.crouched) + depth * 0.16)
    const tightStep = 1 - Math.exp(-3.2 * Math.max(0.001, Math.min(0.1, frameDt)))
    tightness += (tightTarget - tightness) * tightStep
    if (scene.fog instanceof T.FogExp2) {
      scene.fog.density = fogDensity(tightness, inverted) + (survival ? survivalDecayFog(survivalStage) : 0)
    }
    const tier = farTier(cellX, cellZ)
    if (tier > lastFarTier) {
      if (tier > 0) {
        nextFarHint = 0
        nextFarHunt = time + (survival ? 12 * survivalHuntScale(pressure) : tier >= 2 ? 5 : 8)
        trace('far-tier-' + tier)
      }
    }
    lastFarTier = tier
    if (tier > 0) {
      if (!survival && time >= nextFarHint && time >= until) {
        tell(t(tier >= 2 ? 'guideFarHunt' : 'guideFar'), tier >= 2 ? 5 : 4.5)
        nextFarHint = time + (tier >= 2 ? 35 : 55)
      }
      if (!run.protected && !wasChasing && time >= nextFarHunt) {
        const sent = farHunt(tier)
        const delay = survival
          ? Math.max(0.75, ((sent ? (tier >= 2 ? 14 : 20) + Math.random() * 3 : 4) * survivalHuntScale(pressure)))
          : sent ? (tier >= 2 ? 9 + Math.random() * 3 : 14 + Math.random() * 4) : 4
        nextFarHunt = time + delay
      }
    } else if (!survival) {
      const guide = run.hint(nextGuide())
      if (guide) tell(t(guide), 5)
    }
    if (survival) {
      if (nextSurvivalHaunt === 0) nextSurvivalHaunt = time + 16 + Math.random() * 14
      if (!wasChasing && !run.protected && time >= nextSurvivalHaunt) {
        const being = entity.body.position
        const far = Math.hypot(being.x - curr.x, being.z - curr.z)
        const pacing = Math.max(0.5, 1 - 0.3 * Math.min(1.6, pressure))
        nextSurvivalHaunt = time + (18 + Math.random() * 16) * pacing
        if (far > 4 * CELL) survivalHaunt()
      }
      for (let i = decoyBottles.length - 1; i >= 0; i--) {
        if (time < decoyBottles[i].until) continue
        const [item] = decoyBottles.splice(i, 1)
        scene.remove(item.group)
        item.group.traverse(object => { if (object instanceof T.Mesh) object.geometry.dispose() })
      }
      if (nextSurvivalTension === 0) nextSurvivalTension = time + 6 + Math.random() * 8
      if (time >= nextSurvivalTension) {
        nextSurvivalTension = time + (8 + Math.random() * 10) * Math.max(0.55, 1 - 0.2 * Math.min(1.5, pressure))
        const roll = Math.random()
        if (roll < 0.45) {
          const kind = SURVIVAL_DISTANT[Math.floor(Math.random() * SURVIVAL_DISTANT.length)]
          audio.distant(kind, 0.32 + Math.random() * 0.32, (Math.random() - 0.5) * 1.8)
        } else if (roll < 0.75) {
          ambience.cut(time + 0.3 + Math.random() * 0.7)
          if (Math.random() < 0.45) audio.distant('whisper', 0.28 + Math.random() * 0.18, (Math.random() - 0.5) * 1.2)
        } else {
          audio.distant('scrape', 0.28 + Math.random() * 0.24, (Math.random() - 0.5) * 1.5)
        }
      }
      objective.hidden = true
      objectiveWaypoint.hidden = true
      updateSurvivalHud()
    } else {
      renderObjective()
      renderWaypoint(cellX, cellZ)
    }
    const eye = prev.clone().lerp(curr, lag / dt)
    eye.y += sim.eyeOffset
    eye.x += leanX
    eye.z += leanZ
    syncCamera(eye)
    const encounterTick = encounters.update(time, curr, wasChasing || run.protected, pressure)
    if (encounterTick.ended) completeEncounter(encounterTick.ended)
    let encounterStarted = false
    if (encounterTick.started) encounterStarted = startEncounter(encounterTick.started, eye)
    activeEncounter = encounterTick.started && !encounterStarted ? undefined : encounterTick.active
    if (activeEncounter) noticeEvent(activeEncounter)
    const blackoutTarget = dimmedOut(cellX, cellZ) ? 1 : 0
    const blackoutStep = 1 - Math.exp(-2.5 * Math.max(0.001, Math.min(0.1, frameDt)))
    blackoutDim += (blackoutTarget - blackoutDim) * blackoutStep
    const sightingTarget = time < sightingUntil ? 1 : 0
    const sightingRate = sightingTarget > sightingDim ? (reducedFlashes() ? 6 : 26) : 1.3
    const sightingStep = 1 - Math.exp(-sightingRate * Math.max(0.001, Math.min(0.1, frameDt)))
    sightingDim += (sightingTarget - sightingDim) * sightingStep
    const hintTarget = time < hintUntil ? 0.85 : 0
    const hintRate = hintTarget > hintDim ? (reducedFlashes() ? 5 : 16) : 2.2
    const hintStep = 1 - Math.exp(-hintRate * Math.max(0.001, Math.min(0.1, frameDt)))
    hintDim += (hintTarget - hintDim) * hintStep
    setBlackoutDim(lightDim())
    environment?.setIntensity(envIntensity(quality))
    const ix = cellX
    const iz = cellZ
    const changing = activeEncounter?.kind === 'changed' && activeEncounter.cell[0] === ix && activeEncounter.cell[1] === iz
    if (!changing && encounters.noticeChange(ix, iz)) {
      trace('noticed-changed')
      run.recordEvent(true)
      run.note('roomChanged')
      tell(t('roomChanged'), 2.8)
    }
    const canSee = (ax: number, az: number, bx: number, bz: number) =>
      sightNav.hasSight({ x: ax, z: az }, { x: bx, z: bz }, sealed)
    const { lamps, locallyLit } = lampEnvironment(eye.x, eye.z, canSee)
    const wet = surfaceAt(curr.x, curr.z) === 'wet'
    if (foundFootageEnabled()) {
      const tape = camcorderState(run.seconds, wasChasing, time < hurtUntil, reducedFlashes())
      audio.loop('tape', 'breeze', tape.noise, 0.86, undefined, 0, false)
    }
    const exitPulse = run.exitReady && !reducedFlashes() ? 0.045 + Math.sin(time * 7.3) * 0.02 : 0
    const dim = lightDim()
    exposureTarget = baseExposure - depth * 0.13 - Math.max(blackoutDim * 0.24, dim * 0.22) - tightness * 0.07
      - (survival ? survivalDecayDim(survivalStage) * 0.55 : 0)
      + (locallyLit || dim > 0.5 ? 0 : 0.04) + (wet ? 0.015 : 0) + exitPulse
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
    ghost.visible = !survival && !inverted && run.signals.includes('screen') &&
      Math.hypot(screen.x - curr.x, screen.z - curr.z) < 16
    if (ghost.visible) {
      const offset = reducedFlashes() ? 0.055 : 0.09 * Math.sin(time * 29)
      ghost.position.set(screen.x + offset, 0.69, screen.z)
      const pos = { x: screen.x, y: screen.y + 0.8, z: screen.z }
      audio.loop('story-crt', 'signal', 0.23, 0.6, pos, 0, !canSeeInteract(pos.x, pos.z))
      if (time >= nextScreenCaption) {
        const dir = soundArrow(pos.x - curr.x, pos.z - curr.z, viewYaw())
        run.note('screenHum', 'service', dir)
        if (soundCaptions()) soundCaptionView.show(t('screenHum') + ' ' + dir, 2, time, 2)
        nextScreenCaption = time + 5
      }
    }
    if (voice && !interact.isOn(VOICE) && Math.hypot(voice.x - curr.x, voice.z - curr.z) < 10 && time >= nextVoiceCaption) {
      const dir = soundArrow(voice.x - curr.x, voice.z - curr.z, viewYaw())
      if (!survival) run.note('voiceReady', 'service', dir)
      if (soundCaptions()) soundCaptionView.show(t('voiceReady') + ' ' + dir, 2, time, 2)
      nextVoiceCaption = time + 5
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
        audio.loop('radio-noise', 'tune', 0.11, 0.64 + (interact.tuner.station + 1) * 0.12, radioPos, 0, occluded)
      }
    }
    ambience.hum(eye, viewYaw(), time, { lamps, wet, dark: !locallyLit, depth, inverted, tightness })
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
    voiceCaption = voiceState.caption
    ambience.distant(eye, viewYaw(), time, activeStandees, Math.random)
    const targetFov = fovBase - tightness * 5.5
    if (Math.abs(camera.fov - targetFov) > 0.002) {
      camera.fov += (targetFov - camera.fov) * tightStep
      camera.updateProjectionMatrix()
    }
  }

  function syncFilm(foundFootageActive: boolean, seconds = run.seconds) {
    if (!post) return
    const reduced = reducedFlashes()
    const state = camcorderState(seconds, wasChasing, time < hurtUntil, reduced)
    const jitter = tapeJitter(time, state.instability)
    post.setFilm({
      time,
      reduced,
      vhs: foundFootageActive ? (reduced ? 0.35 : 1) : 0,
      instability: state.instability,
      roll: jitter.roll / Math.max(1, window.innerHeight),
      jitter: jitter.jitter,
      grain: filmGrain() / 100,
      tightness: playing && !over ? tightness : 0,
    })
  }

  function paintCamcorder(active: boolean, seconds: number) {
    if (camcorder.hidden === active) camcorder.hidden = !active
    if (!active) return
    const hurt = time < hurtUntil
    const state = camcorderState(seconds, wasChasing, hurt, reducedFlashes())
    camcorder.classList.toggle('glitch', state.instability > 0.24)
    camcorder.classList.toggle('hurt', hurt)
    camcorder.classList.toggle('low-battery', state.lowBattery)
    if (camcorderBattery) camcorderBattery.style.transform = `scaleX(${state.battery.toFixed(3)})`
    const second = Math.floor(seconds)
    if (second !== lastCamcorderSecond) {
      lastCamcorderSecond = second
      camcorderTime.textContent = formatTimecode(second)
    }
  }

  function frame(now: number) {
    frameId = undefined
    if (!active()) return
    if (!photoActive) syncFieldOfView()
    if (playing || !started || chairShot || photoActive) scheduleFrame()
    if (!photoActive && !playing && started && !redraw && !chairShot) return
    const elapsed = Math.max(0, now - previousTime)
    if (!photoActive && !playing && !redraw && !capture && elapsed < 1000 / profiles[quality].menuFps - 1) return
    previousTime = now
    if (playing && budget) {
      const step = budget.sample(elapsed, quality, resolutionScale)
      if (step.changed) {
        quality = step.quality
        resolutionScale = step.scale
        if (step.reason === 'quality') {
          post?.setBloom(quality === 'high')
          setTextureAnisotropyLimit(profiles[quality].anisotropy)
          setNormalMapsEnabled(profiles[quality].normalMaps)
          setEnvironmentQuality(quality)
          setShadowStrength(profiles[quality].shadowSize > 0)
          if (profiles[quality].shadowSize === 0) renderer.shadowMap.needsUpdate = false
          if (quality === 'minimal' && post) {
            post.dispose()
            post = undefined
          }
          nextShadow = 0
          mark('quality-' + quality)
          if (time >= until) {
            const key: CopyKey = quality === 'minimal' ? 'qualityReducedMinimal'
              : quality === 'low' ? 'qualityReducedLow' : 'qualityReducedBalanced'
            tell(t(key), 2.8)
          }
        } else if (step.reason === 'scale-down') {
          mark('scale-' + resolutionScale.toFixed(2))
        }
        pendingResize = true
      }
    }
    if (pendingResize) applyResize()
    if (photoActive) {
      const dtPhoto = Math.min(0.05, Math.max(0, elapsed / 1000))
      updatePhotoCamera(dtPhoto, now)
      camera.position.copy(photoPos)
      camera.rotation.set(photoPitch, photoYaw, 0, 'YXZ')
      camera.fov = photoFov
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      syncFilm(foundFootageEnabled())
      if (post) post.render()
      else renderer.render(scene, camera)
      return
    }
    stream(curr.x, curr.z, elapsed)
    syncGeneratedStations(curr.x, curr.z)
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
    if (prologueShot && shotPrologue) {
      applyPrologueSplashLoop(0)
      renderer.render(shotPrologue.scene, camera)
      return
    }
    redraw = false
    const lookBackHeld = actionDown('lookBack') || touch.motion.lookBack
    {
      const lookDt = Math.min(0.1, Math.max(0.001, elapsed / 1000))
      const targetLookBack = playing && !over && lookBackHeld ? 1 : 0
      lookBackBlend += (targetLookBack - lookBackBlend) * (1 - Math.exp(-16 * lookDt))
      if (Math.abs(targetLookBack - lookBackBlend) < 0.001) lookBackBlend = targetLookBack
      const targetTurn = playing && !over ? (lookBackHeld ? 1 : lookBackBlend > 0.001 ? -1 : 0) : 0
      lookBackTurn += (targetTurn - lookBackTurn) * (1 - Math.exp(-16 * lookDt))
      if (Math.abs(targetTurn - lookBackTurn) < 0.001) lookBackTurn = targetTurn
    }
    const forward = actionDown('forward') - actionDown('back') + touch.motion.forward
    const right = actionDown('right') - actionDown('left') + touch.motion.right
    const sprint = touch.motion.sprint || Boolean(actionDown('sprint'))
    const crouch = (crouchToggleEnabled() ? crouchLatched : Boolean(actionDown('crouch'))) || touch.motion.crouch
    let simulated = 0
    playerJumped = false
    playerSprinting = false
    if (prologueActive) {
      if (!playing) return
      const frameSeconds = Math.min(0.1, elapsed / 1000)
      time += frameSeconds
      const sway = foundFootageEnabled() && cameraSwayEnabled()
        ? handheldSway(time, 0, reducedFlashes())
        : { yaw: 0, pitch: 0, roll: 0 }
      const result = prologue!.update(camera, {
        dt: frameSeconds, forward, right, sprint, yaw, pitch, time, sway,
      })
      if (time >= until) notice.hidden = true
      else if (notice.hidden) notice.hidden = false
      paintCamcorder(foundFootageEnabled(), time)
      if (result.done) {
        finishPrologue(false)
        scheduleFrame()
        return
      }
      syncFilm(foundFootageEnabled(), time)
      if (post) post.render(prologue!.scene, camera)
      else renderer.render(prologue!.scene, camera)
      scheduleFrame()
      return
    }
    if (!playing && !started) time += Math.min(0.05, elapsed / 1000)
    if (playing) {
      const frameSeconds = Math.min(0.05, elapsed / 1000)
      if (dragMode && (edgeLookX || edgeLookY)) {
        const edgeScale = lookSensitivity()
        const edgeY = invertLookY() ? -edgeLookY : edgeLookY
        yaw -= edgeLookX * 2.2 * edgeScale * frameSeconds
        pitch = T.MathUtils.clamp(pitch - edgeY * 1.5 * edgeScale * frameSeconds, -1.45, 1.45)
      }
      run.tick(elapsed / 1000)
      // Cap catch-up to three fixed steps so slow devices do not spiral.
      lag = Math.min(lag + Math.min(0.1, elapsed / 1000), dt * 3)
      while (lag >= dt) {
        prev.copy(curr)
        const prevFeetY = sim.feetY
        const events = sim.step({ forward, right, yaw, jump: jump || jumpBuffer.active(time), sprint, crouch })
        jump = false
        if (events.jumped) jumpBuffer.consume()
        curr.copy(sim.position)
        const currFeetY = sim.feetY
        const inVent = survivalVentSafe(curr.x, curr.z, curr.y)
        playerVx = (curr.x - prev.x) / dt
        playerVz = (curr.z - prev.z) / dt
        playerSpeed = Math.hypot(playerVx, playerVz)
        const drop = prevFeetY - currFeetY
        if (!wasGrounded && sim.grounded && drop > 0.002) {
          landingDip = Math.min(0.16, landingDip + Math.max(0.018, drop * 0.55))
          if (inVent) {
            cameraShakeState.add(Math.min(0.2, 0.06 + drop * 0.35))
            dustPuffs.burst(curr.x, currFeetY, curr.z, Math.min(10, 4 + Math.round(drop * 14)))
          }
        }
        wasGrounded = sim.grounded
        if (events.jumped) playerJumped = true
        if (events.sprinting) playerSprinting = true
        for (const cue of ventFeedback.step(events, inVent, curr.x, currFeetY, curr.z)) {
          if (cue.kind === 'rung') {
            audio.cue(ALLOY_CUES[cue.variant], cue.volume, cue.rate, undefined, cue.pan)
          } else {
            audio.cue('land', 0.34, 1.05)
            audio.cue(ALLOY_CUES[cue.variant], 0.13, 0.88, undefined, 0.08)
            landingDip = Math.min(0.16, landingDip + cue.dip * (cameraShake() / 100))
            cameraShakeState.add(cue.trauma)
            dustPuffs.burst(cue.x, cue.y, cue.z, cue.dust)
            haptic('light')
          }
        }
        const ventFloor = inVentInterior(curr.x, currFeetY, curr.z) ? 'metal' : undefined
        ambience.travel(
          { x: prev.x, y: prevFeetY, z: prev.z },
          { x: curr.x, y: currFeetY, z: curr.z },
          sim.grounded,
          events,
          ventFloor,
          sim.crouched ? 0.45 : 1,
        )

        run.visit(curr.x, curr.z, events.moved)
        if (reachedExit(forward)) {
          finishRun()
          lag = 0
          break
        }
        lag -= dt
        simulated += dt
        time += dt
      }
      if (!over) {
        const frameSeconds = Math.min(0.1, elapsed / 1000)
        updateCameraLean(frameSeconds)
        updateIntroHint(frameSeconds)
        updateEnvironment(frameSeconds)
        updateSurvivalHound(frameSeconds)
      }
    } else {
      updateCameraLean(Math.min(0.1, elapsed / 1000))
    }
    if (!playing) {
      exposureTarget = baseExposure
      const baseFov = fovBase
      if (Math.abs(camera.fov - baseFov) > 0.002) {
        camera.fov += (baseFov - camera.fov) * (1 - Math.exp(-8 * Math.max(0.001, elapsed / 1000)))
        camera.updateProjectionMatrix()
      }
    }
    const alpha = playing ? lag / dt : 1
    const eye = prev.clone().lerp(curr, alpha)
    const cameraDt = Math.min(0.1, Math.max(0.001, elapsed / 1000))
    const motionOn = playing && foundFootageEnabled() && cameraSwayEnabled() && !reducedFlashes()
    if (motionOn) {
      const view = viewYaw()
      const strafe = playerVx * Math.cos(view) - playerVz * Math.sin(view)
      const targetRoll = T.MathUtils.clamp(strafe / 7.5, -1, 1) * 0.022
      cameraRoll += (targetRoll - cameraRoll) * (1 - Math.exp(-8 * cameraDt))
      const speedFactor = Math.min(1, playerSpeed / 4.5)
      const groundFactor = sim.grounded ? 1 : 0
      const crouchScale = sim.crouched ? 0.45 : 1
      bobPhase += playerSpeed * cameraDt * 7.2
      bobAmount += (speedFactor * groundFactor * crouchScale - bobAmount) * (1 - Math.exp(-10 * cameraDt))
    } else {
      cameraRoll += (0 - cameraRoll) * (1 - Math.exp(-8 * cameraDt))
      bobAmount += (0 - bobAmount) * (1 - Math.exp(-10 * cameraDt))
    }
    landingDip += (0 - landingDip) * (1 - Math.exp(-14 * cameraDt))
    const bobY = Math.sin(bobPhase * 2) * 0.016 * bobAmount
    const bobRoll = Math.sin(bobPhase) * 0.006 * bobAmount
    const lookTurn = lookBackBlend * Math.PI
    const turnRoll = Math.sin(lookBackBlend * Math.PI) * 0.03 * lookBackTurn
    const shake = cameraShakeState.update(cameraDt, playing && !over ? cameraShake() / 100 : 0)
    eye.y += sim.eyeOffset + bobY + landingDip + shake.y
    eye.x += leanX + shake.x
    eye.z += leanZ + shake.z
    const sway = foundFootageEnabled() && cameraSwayEnabled()
      ? handheldSway(time, Math.min(1, playerSpeed / 4), reducedFlashes())
      : { yaw: 0, pitch: 0, roll: 0 }
    const leanRoll = -leanDistance * 0.07
    camera.position.copy(eye)
    camera.rotation.set(
      pitch + sway.pitch,
      yaw + lookTurn + sway.yaw,
      sway.roll + cameraRoll + bobRoll + turnRoll + leanRoll + shake.roll,
      'YXZ',
    )
    paintCamcorder(playing && foundFootageEnabled() && !chairShot, time)
    if (playing) {
      const look = lookDir(pitch, viewYaw())
      const presenceCues = updatePresences(
        curr.x, curr.z, look.x, look.z, time,
        playerSprinting ? 1 : sim.crouched ? 0 : Math.min(0.6, playerSpeed / 5),
        (ax, az, bx, bz) => sightNav.hasSight({ x: ax, z: az }, { x: bx, z: bz }, sealed),
      )
      for (const cue of presenceCues) {
        const pos = { x: cue.x, y: 0.9, z: cue.z }
        const occluded = !sightNav.hasSight(
          { x: curr.x, z: curr.z },
          { x: cue.x, z: cue.z },
          sealed,
        )
        const arrow = soundArrow(cue.x - curr.x, cue.z - curr.z, viewYaw())
        const key: CopyKey = cue.cue === 'hunt' ? 'soundHound' : 'soundLunge'
        if (soundCaptions()) threatCaptionView.show(`${t(key)} ${arrow}`, 1.3, time, 3)
        run.recordEvent(true)
        trace(`presence-${cue.kind}-${cue.cue}`)
        haptic('warning')
        audio.cue('deny', 0.24, 0.54, pos, 0, occluded)
        if (cue.cue === 'lunge') audio.beingShriek(pos, 0.68, occluded)
        if (survival && cue.cue === 'lunge' && !run.protected) {
          // The commotion carries: a lunging presence gives the Being a fresh bearing.
          if (entity.investigate(cue.x, cue.z, time, sealed)) trace('presence-draw')
        }
      }

      if (time >= nextRadioNoise) {
        if (interact.isOn('radio')) {
          const radioPos = interact.position('radio')
          if (radioPos) {
            const distance = Math.hypot(
              entity.body.position.x - radioPos.x,
              entity.body.position.z - radioPos.z,
            )
            if (!run.protected && distance <= 15) entity.investigate(radioPos.x, radioPos.z, time, sealed)
            if (soundCaptions() && time >= nextRadioCaption && Math.hypot(curr.x - radioPos.x, curr.z - radioPos.z) < 16) {
              soundCaptionView.show(
                `${t('soundRadio')} ${soundArrow(radioPos.x - curr.x, radioPos.z - curr.z, viewYaw())}`,
                1.4,
                time,
              )
              nextRadioCaption = time + 5
            }
          }
        }
        // Powered screens and lit office floors draw the Being like a beacon.
        if (interact.isOn('crt')) {
          const crtPos = interact.position('crt')
          if (crtPos) {
            const distance = Math.hypot(
              entity.body.position.x - crtPos.x,
              entity.body.position.z - crtPos.z,
            )
            if (!run.protected && distance <= 14) entity.investigate(crtPos.x, crtPos.z, time, sealed)
            if (soundCaptions() && time >= nextRadioCaption && Math.hypot(curr.x - crtPos.x, curr.z - crtPos.z) < 16) {
              soundCaptionView.show(
                `${t('soundScreen')} ${soundArrow(crtPos.x - curr.x, crtPos.z - curr.z, viewYaw())}`,
                1.1,
                time,
              )
              nextRadioCaption = time + 6
            }
          }
        }
        nextRadioNoise = time + 1.4
      }
      syncBeing(time)
      const environment = survival ? { pressure: survivalPressure(run.seconds) } : undefined
      const darkX = Math.round(curr.x / CELL)
      const darkZ = Math.round(curr.z / CELL)
      const entityState = entity.update(eye, look, simulated, time, {
        environment,
        player: {
          x: curr.x,
          z: curr.z,
          vx: playerVx,
          vz: playerVz,
          speed: playerSpeed,
          sprinting: playerSprinting,
          jumped: playerJumped,
          crouched: sim.crouched,
          protected: run.protection === 'recovery',
          chaseRest: run.protection === 'escape',
          mask: time < calmUntil ? 0.45 : 1,
          holdingBreath: survival && survivalBreath.holding,
          unreachable: survivalVentSafe(curr.x, curr.z, curr.y),
          dark: interact.isDark(darkX, darkZ) || dimmedOut(darkX, darkZ),
          sealed,
        },
      })
      if (entityState.brokeRest) run.breakChaseRest()
      devEntityState = entityState.state
      const entityDist = entityState.dist
      updateSurvivalStatus(entityState.chasing, entityState.state, entityDist)
      if (entityState.chasing) exposureTarget += 0.035
      const acquired = entityState.chasing && !wasChasing
      if (acquired && !entityState.caught) {
        trace('chase')
        haptic('medium')
        if (activeEncounter?.kind === 'blackout') {
          cleanupEncounter(encounters.dismiss(time))
          activeEncounter = seenEvent = undefined
        }
      }
      if (!entityState.chasing && wasChasing && !entityState.caught) {
        trace('escaped-chase')
        if (survival && !over) {
          tell(t('survivalChaseLost'), 2.8)
          haptic('success')
        }
      }
      if (!entityState.caught) {
        run.chase(
          entityState.chasing,
          survival ? survivalRest(survivalPressure(run.seconds)) : undefined,
        )
      }
      wasChasing = entityState.chasing
      if (entityState.caught && !devGod) {
        if (!survival && run.capture(firstPlay)) {
          hurtUntil = time + 3
          trace('recover')
          respawn()
          cameraShakeState.add(HIT_TRAUMA * 0.6)
          saveProgress()
          audio.cue('fold', 0.4, 0.48)
          haptic('warning')
          tell(t('firstCaught'), 5)
          scheduleFrame()
          return
        }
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
        const beingArrow = soundArrow(beingPos.x - curr.x, beingPos.z - curr.z, viewYaw())
        if ('beingLights' in built && !run.protected && !beingDormant() && entityState.cue !== 'attack' &&
            built.beingLights(time, curr.x, curr.z, sealed)) trace('being-lights')
        if (!firstSighting && entity.body.visible) {
          const sightDist = Math.hypot(beingPos.x - curr.x, beingPos.z - curr.z)
          if (
            sightDist > 1.1 && sightDist < 18 &&
            isVisiblePoint(beingPos.x, beingPos.z)
          ) {
            firstSighting = true
            sightingUntil = time + 3
            trace('first-sighting')
            if (!acquired) {
              audio.cue('shut', 0.42, 0.58, beingPos)
              haptic('heavy')
            }
          }
        }
        if (acquired) {
          ambience.cut(time + 0.45)
          nextBreath = time + 1
          audio.cue('hinge', 0.4, 0.62, beingPos)
          audio.beingShriek(beingPos, 1.1, beingOccluded, 0.12)
          if (soundCaptions()) threatCaptionView.show(t('soundAlert') + ' ' + beingArrow, 1, time, 4)
        }
        if (entityState.cue === 'attack') {
          hurtUntil = time + 2.2
          cameraShakeState.add(HIT_TRAUMA)
          trace('attack')
          audio.cue('shut', 0.5, 0.53, beingPos)
          audio.beingShriek(beingPos, 1.25, beingOccluded)
          haptic('heavy')
          if (soundCaptions()) threatCaptionView.show(t('soundAttack') + ' ' + beingArrow, 0.7, time, 5)
        }
        if (entityState.chasing && entityDist < 20 && soundCaptions()) {
          threatCaptionView.show(`${t('soundChasing')} ${beingArrow}`, 0.4, time, 3)
        }
        if (entityState.cue === 'knock' || entityState.cue === 'scrape') {
          const cue = entityState.cue
          trace('being-' + cue)
          const { pan } = spatial(eye, viewYaw(), beingPos)
          const gain = Math.min(0.6, 3.2 / entityDist) * (1 - entityDist / 28)
          audio.distant(cue, gain, pan)
          // Give the sound room in the mix, without masking the next chase warning.
          ambience.cut(time + 0.65)
          nextBreath = time + 1.8
          if (soundCaptions()) {
            const label = cue === 'knock' ? 'soundBeingKnock' : 'soundBeingScrape'
            threatCaptionView.show(t(label) + ' ' + beingArrow, 1.5, time, 3)
          }
        } else if (entityState.cue === 'mimic') {
          audio.cue('tune', 0.2, 0.54, beingPos, 0, beingOccluded)
          if (soundCaptions()) threatCaptionView.show(`${t('soundMimic')} ${beingArrow}`, 0.8, time, 3)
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
            threatCaptionView.show(`${t('soundSteps')} ${beingArrow}`, 1.25, time, 2)
          }
        } else if (entityState.cue === 'whisper') {
          audio.cue('deny', 0.16, 0.46, beingPos, 0, beingOccluded)
          audio.breath(beingPos, 0.5, beingOccluded)
        }
        if (time >= nextBreath && entityDist < 14) {
          audio.breath(beingPos, entityState.chasing ? 1.15 : 0.85, beingOccluded)
          nextBreath = time + (entityState.chasing ? 0.85 + Math.random() * 0.2 : 1.8 + Math.random() * 1.1)
        }
      }
      const noclipDist = Math.hypot(curr.x - exit.x, curr.z - exit.z)
      const wingDist = Math.hypot(curr.x - wing.entity.homeX, curr.z - wing.entity.homeZ)
      let stress = 0
      if (sealed) stress += 0.4
      stress += tightness * 0.16
      if (noclipDist < 6.5) stress += 0.45 * (1 - noclipDist / 6.5)
      if (wingDist < 16) stress += 0.18 * (1 - wingDist / 16)
      if (entityState.chasing) stress += 0.72 * (1 - Math.min(1, entityDist / 12)) + 0.12
      else if (entityState.state === 'investigate' || entityState.state === 'search') {
        stress += 0.3 * (1 - Math.min(1, entityDist / 16))
      } else if (entityDist < 12) stress += 0.42 * (1 - entityDist / 12)
      if (playerSprinting) stress += 0.1
      if (survival) stress += Math.min(0.22, survivalPressure(run.seconds) * 0.1)
      if (time < calmUntil) stress *= 0.45
      ambience.pulse(time, Math.min(1, stress))
      if (!debug.hidden) {
        const perf = metrics.snapshot()
        debug.textContent = [
          'WORLD   ' + world.levelId,
          `DEPTH   ${level0Depth(Math.round(curr.x / CELL), Math.round(curr.z / CELL)).toFixed(2)} phase ${depthStage(Math.round(curr.x / CELL), Math.round(curr.z / CELL))}${inverted ? ' (-0)' : ''}`,
          `POS     ${curr.x.toFixed(2)}  ${curr.y.toFixed(2)}  ${curr.z.toFixed(2)}`,
          `LOOP    ${run.signals.join(',')} ${sealed ? 'sealed' : 'open'}`,
          `CLIP    cool ${noclipCool.toFixed(2)}  crouch ${sim.crouched ? 'on' : 'off'}`,
          `BEING   ${entityState.state} ${entity.body.position.x.toFixed(1)} ${entity.body.position.z.toFixed(1)} dist ${entityDist.toFixed(2)}`,
          `EVENT   ${activeEncounter ? activeEncounter.kind : 'quiet'}`,
          `YAW     ${yaw.toFixed(2)}`,
          `PERF    frame ${perf.frame.avgMs.toFixed(1)} p95 ${perf.frame.p95Ms.toFixed(1)} calls ${perf.render.calls} tris ${perf.render.triangles}`,
          `STREAM  build ${perf.stream.lastBuildMs.toFixed(1)} furn ${perf.stream.lastFurnitureMs.toFixed(1)} nav ${perf.nav.lastMs.toFixed(2)} loaded ${perf.loaded.chunks}/${perf.loaded.furniture}/${perf.loaded.lamps}`,
        ].join('\n')
      }
    }
    dust.update(curr.x, curr.z, time)
    dustPuffs.update(cameraDt)
    definition.update(built, time, { x: curr.x, z: curr.z })
    interact.update(time)
    let focused: ReturnType<typeof interact.target>
    if (playing && !over) {
      const eyeNow = interactEye.copy(sim.position)
      eyeNow.y += sim.eyeOffset
      eyeNow.x += leanX
      eyeNow.z += leanZ
      focused = interact.target(eyeNow, lookDir(pitch, viewYaw()), canSeeInteract)
    }
    aim.classList.toggle('valid', Boolean(focused))
    touch.setUseReady(Boolean(focused))
    const prompt = focused ? interactionHint(focused) : ''
    if (focused && useBuffer.active(time)) useNearby()
    if (prompt && prompt !== hint.textContent) hint.textContent = prompt
    if (hint.hidden !== !prompt) hint.hidden = !prompt
    if (time >= until) {
      if (!notice.hidden) notice.hidden = true
    } else if (notice.hidden) {
      notice.hidden = false
    }
    renderCaption()
    soundCaptionView.render(time, playing && !over && soundCaptions())
    threatCaptionView.render(time, playing && !over && soundCaptions())
    if (renderer.shadowMap.enabled && profiles[quality].shadowSize > 0 && time >= nextShadow) {
      const sx = playing ? curr.x : camera.position.x
      const sz = playing ? curr.z : camera.position.z
      const anchorChanged = shadows(sx, sz)
      const moved = !(Math.hypot(sx - shadowX, sz - shadowZ) < 0.35)
      const beingNear = !beingDormant() && entity.body.visible &&
        Math.hypot(entity.body.position.x - sx, entity.body.position.z - sz) < 12
      if (anchorChanged || moved || beingNear || time >= nextShadowIdle) {
        renderer.shadowMap.needsUpdate = true
        shadowX = sx
        shadowZ = sz
        nextShadowIdle = time + 2
      }
      nextShadow = time + (playing ? profiles[quality].shadowInterval : 0.5)
    }
    const exposureRate = reducedFlashes() ? 0.8 : 2.8
    const exposureStep = 1 - Math.exp(-exposureRate * Math.min(0.05, elapsed / 1000))
    exposure += (exposureTarget - exposure) * exposureStep
    renderer.toneMappingExposure = exposure
    syncFilm(foundFootageEnabled())
    if (post) post.render()
    else renderer.render(scene, camera)
    metrics.recordFrame(elapsed, {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
    })
    updateFpsMeter(now, elapsed)
    if (telemetry && playing && time >= nextTelemetry) {
      drainGlErrors()
      console.info('[backrooms] metrics', snapshot())
      nextTelemetry = time + 5
    }
    if (playing && !renderedPlay) {
      renderedPlay = true
      mark('first-play-frame')
    }
    if (!markedFrame) {
      markedFrame = true
      mark('first-frame')
      runtime?.onLoadStage?.('frame')
      resolveFirstFrame()
    }
  }
  function devNearestCell(x: number, z: number) {
    let best = { x: spawn.x, z: spawn.z }
    let bestDistance = Infinity
    for (const [ix, iz] of [...coreCells, ...wing.cells]) {
      const cx = ix * CELL
      const cz = iz * CELL
      const distance = Math.hypot(cx - x, cz - z)
      if (distance < bestDistance) {
        bestDistance = distance
        best = { x: cx, z: cz }
      }
    }
    return best
  }

  function devLookSpot(id: string, label: string, x: number, z: number, targetY = 1.6): DevSpot {
    const from = devNearestCell(x, z)
    const dx = x - from.x
    const dz = z - from.z
    const dist = Math.hypot(dx, dz)
    // Stand about 1.4 m from the target when the cell centre is too far or blocked.
    let sx = from.x
    let sz = from.z
    if (dist > 1.4) {
      for (let d = 1.4; d <= dist; d += 0.2) {
        const px = x - (dx / dist) * d
        const pz = z - (dz / dist) * d
        if (sightNav.pointFree(px, pz, sealed)) {
          sx = px
          sz = pz
          break
        }
      }
    }
    const aimDist = Math.hypot(x - sx, z - sz)
    return {
      id, label, x: sx, z: sz,
      yaw: aimDist > 0.01 ? Math.atan2(-(x - sx), -(z - sz)) : 0,
      pitch: Math.atan2(targetY - 1.6, Math.max(0.6, aimDist)),
    }
  }

  function devSpots(): DevSpot[] {
    const spots: DevSpot[] = [
      { id: 'spawn', label: 'Спавн', x: spawn.x, z: spawn.z, yaw: spawn.yaw, pitch: -0.05 },
    ]
    spots.push(devLookSpot('exit', 'Дверь из скотча', noclip.trigger.x, noclip.trigger.z))
    for (const item of currentLevel0Lore()) spots.push(devLookSpot('lore-' + item.id, t(item.label), item.x, item.z))
    const realityExit = currentRealityExit()
    spots.push(devLookSpot('reality-exit', 'Белая дверь', realityExit.x, realityExit.z))
    for (const [id, label] of [['radio', 'Радио'], ['crt', 'Телевизор'], [STOP, 'STOP']] as const) {
      const point = interact.position(id)
      if (point) spots.push(devLookSpot('device-' + id, label, point.x, point.z, point.y))
    }
    const being = entity.body.position
    const near = devLookSpot('being', 'Существо', being.x, being.z)
    if (Math.hypot(near.x - being.x, near.z - being.z) < 0.6) {
      near.x = being.x - 2.5
      near.yaw = -Math.PI / 2
    }
    spots.push(near)
    return spots
  }

  function devTeleportTo(x: number, z: number, viewYaw = 0, viewPitch = -0.05) {
    if (!started || over) return false
    if (prologueActive) finishPrologue(true)
    stream(x, z)
    sim.warp({ x, y: 0, z })
    prev.copy(sim.position)
    curr.copy(sim.position)
    yaw = viewYaw
    pitch = T.MathUtils.clamp(viewPitch, -1.45, 1.45)
    playerSpeed = playerVx = playerVz = 0
    keys.clear()
    crouchLatched = false
    jumpBuffer.clear()
    useBuffer.clear()
    if (!playing) {
      const eye = new T.Vector3(curr.x, sim.position.y + sim.eyeOffset, curr.z)
      syncCamera(eye)
      redraw = true
      scheduleFrame()
    }
    return true
  }

  /** Dev capture helper: reopen or seal the shifting doorway without touching run records. */
  function devSetSealed(on: boolean) {
    sealed = on
    for (const solid of shiftWalls) sim.setSolid(solid, on)
    for (const mesh of shiftMeshes) mesh.visible = on
    redraw = true
    scheduleFrame()
    return true
  }

  function devSetView(viewYaw: number, viewPitch: number) {
    yaw = viewYaw
    pitch = T.MathUtils.clamp(viewPitch, -1.45, 1.45)
    redraw = true
    scheduleFrame()
    return true
  }

  function devSnapshot(): DevSnapshot {
    const perf = metrics.snapshot()
    const being = entity.body.position
    return {
      levelId: world.levelId,
      seed: world.seed,
      phase: run.phase,
      elapsed: run.seconds,
      started,
      playing,
      over,
      quality,
      position: { x: curr.x, y: sim.position.y, z: curr.z, yaw, pitch },
      being: {
        x: being.x, z: being.z,
        distance: Math.hypot(being.x - curr.x, being.z - curr.z),
        state: devEntityState,
        dormant: beingDormant(),
      },
      performance: {
        frameMs: perf.frame.avgMs,
        p95Ms: perf.frame.p95Ms,
        calls: perf.render.calls,
        triangles: perf.render.triangles,
        chunks: perf.loaded.chunks,
        contextLost: perf.render.contextLost,
        glErrors: perf.render.glErrors,
      },
      signals: [...run.signals],
      sealed,
      lore: [...run.lore],
      god: devGod,
      beingOff: devBeingOff,
    }
  }

  setMapRenderer(buildLevelMapSvg)
  setMapStateProvider(() => {
    const activePrologue = prologueActive ? prologue : undefined
    return {
      explored: mapExplored,
      player: !activePrologue && (started || playing || over)
        ? { x: curr.x, z: curr.z, yaw: viewYaw() }
        : undefined,
      prologue: activePrologue ? activePrologue.position() : undefined,
      elapsed: run.seconds,
      survival,
    }
  })

  if (devModeEnabled(params)) {
    const api: DevApi = {
      snapshot: devSnapshot,
      spots: devSpots,
      teleport(id) {
        const spot = devSpots().find(item => item.id === id)
        return spot ? devTeleportTo(spot.x, spot.z, spot.yaw, spot.pitch) : false
      },
      teleportTo: devTeleportTo,
      setView: devSetView,
      setSealed: devSetSealed,
      setGod(on) { devGod = on },
      setBeingOff(on) {
        devBeingOff = on
        syncBeing(time)
      },
      finish(realExit) { finishRun(realExit) },
      caught() { gameOver() },
      restart() { restartRun() },
      pause() { pause() },
    }
    registerDevApi(api)
  }

  const controller = { requestStart, pause, back, setActive, resize }
  runtime?.onController?.(controller)
  scheduleFrame()
  await Promise.all([firstFrame, assetsReady])

  /** Upload every texture that the scene uses before gameplay draws it. */
  function primeSceneTextures(root: T.Object3D) {
    const seen = new Set<T.Texture>()
    const upload = (texture: T.Texture | null | undefined) => {
      if (!texture || seen.has(texture) || !(texture as T.Texture & { image?: unknown }).image) return
      seen.add(texture)
      try {
        renderer.initTexture(texture)
      } catch {
        /* Optional texture warm-up. */
      }
    }
    upload(scene.environment)
    root.traverse(object => {
      if (!(object instanceof T.Mesh)) return
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      for (const material of materials) {
        const slots = material as unknown as Record<string, unknown>
        for (const key of [
          'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap',
          'aoMap', 'alphaMap', 'bumpMap', 'specularMap', 'lightMap',
        ]) {
          const value = slots[key]
          if (value instanceof T.Texture) upload(value)
        }
      }
    })
  }

  /** Draw once from a gameplay pose under the loading overlay to upload GPU buffers. */
  function warmDrawFromPose(pose: { x: number; y: number; z: number; yaw: number; pitch: number }, root: T.Scene) {
    const savedPos = camera.position.clone()
    const savedQuat = camera.quaternion.clone()
    const savedFov = camera.fov
    camera.position.set(pose.x, pose.y, pose.z)
    camera.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ')
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    try {
      if (post) post.render(root, camera)
      else renderer.render(root, camera)
    } finally {
      camera.position.copy(savedPos)
      camera.quaternion.copy(savedQuat)
      camera.fov = savedFov
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    }
  }

  if (shouldPlayPrologue()) {
    try {
      prologue ??= createPrologue(audio)
      prologue.reset()
      prologue.update(camera, {
        dt: 0, forward: 0, right: 0, sprint: false, yaw: 0, pitch: -0.03, time: 0,
        sway: { yaw: 0, pitch: 0, roll: 0 },
      })
      // Load the stockroom props and compile its shaders under the loading
      // overlay, so the first playable frame has no pop-in or shader stall.
      await prologue.ready
      await renderer.compileAsync(prologue.scene, camera)
      primeSceneTextures(prologue.scene)
      const pPos = camera.position.clone()
      const pQuat = camera.quaternion.clone()
      const pFov = camera.fov
      try {
        prologue.reset()
        prologue.update(camera, {
          dt: 0, forward: 0, right: 0, sprint: false, yaw: 0, pitch: -0.03, time: 0,
          sway: { yaw: 0, pitch: 0, roll: 0 },
        })
        if (post) post.render(prologue.scene, camera)
        else renderer.render(prologue.scene, camera)
      } finally {
        camera.position.copy(pPos)
        camera.quaternion.copy(pQuat)
        camera.fov = pFov
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
      }
    } catch (err) {
      console.warn('Prologue warm-up failed', err)
    }
  } else if (!introDone()) void preloadPrologueModels()
  // Compile Level 0 materials before the player can leave the stockroom, so
  // the cut after the fall does not stall on a black canvas.
  try {
    await Promise.all([interact.ready, audio.load()])
  } catch (err) {
    console.warn('Device or audio warm-up failed', err)
  }
  try {
    await renderer.compileAsync(scene, camera)
  } catch (err) {
    console.warn('Level 0 shader warm-up failed', err)
  }
  // Prime the spawn view: textures and geometry upload under the loading
  // overlay instead of stalling the first playable frame.
  try {
    primeSceneTextures(scene)
    shadows(spawn.x, spawn.z)
    renderer.shadowMap.needsUpdate = true
    warmDrawFromPose({
      x: spawn.x,
      y: 0.915 + sim.eyeOffset,
      z: spawn.z,
      yaw: spawn.yaw,
      pitch: -0.05,
    }, scene)
  } catch (err) {
    console.warn('Spawn view warm-up failed', err)
  }
  runtime?.onLoadStage?.('ready')
  // Simplify furniture LODs after the first frame so startup does not stall on SimplifyModifier.
  if (furniture) {
    const queue = [...furnitureTypes]
    const idle = (window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number
    }).requestIdleCallback
    const next = () => {
      const type = queue.shift()
      if (!type) return
      const run = () => {
        void simplifyFurnitureLod(furniture[type].full).then(lod => {
          furniture[type].lod = lod
          furniture[type].lodTriangles = triangleCount(lod)
          setFurnitureLod(type, lod)
        }).catch(err => {
          console.warn(`Furniture LOD ${type} failed`, err)
        }).finally(() => {
          if (typeof idle === 'function') next()
          else window.setTimeout(next, 120)
        })
      }
      if (typeof idle === 'function') idle(run, { timeout: 1500 })
      else window.setTimeout(run, 120)
    }
    next()
  }
  return controller
}
