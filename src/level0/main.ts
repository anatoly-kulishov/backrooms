import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import type { Mixer } from '../app/audio'
import { Motion, dt } from '../shared/motion'
import { CELL, dampSpot, level0Spawn, noclip, northCell, shiftGate, shiftWalls } from './plan'
import { level0Ladder } from './models'
import { level0Wing, level0World } from './layout'
import { buildLevel0 } from './scene'
import { loadLevel0Furniture } from './furniture'
import { Level0Ambience } from './ambience'
import { buildLevel0Interactables } from './interact'
import { StandeeVoice } from './standee'
import { t } from '../app/i18n'
import { enterImmersive } from '../app/immersive'
import { askLandscape, bindLandscapeResume, bindLeave, isPortraitTouch, markPlayed, setMenuMode } from '../app/menu'
import { mark } from '../app/ready'
import { fitRenderer } from '../app/view'
import { touchControls } from '../app/touch'

const canvas = document.querySelector('canvas')!
const menu = document.querySelector('main')!
const play = menu.querySelector<HTMLButtonElement>('#play')!
const status = document.querySelector('#error')!
const aim = document.querySelector<HTMLElement>('#aim')!
const notice = document.querySelector<HTMLElement>('#notice')!
const caption = document.querySelector<HTMLElement>('#caption')!
const debug = document.querySelector('pre')!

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

/** Level 0 playable slice. */
export async function level0Main(audio: Mixer) {
  const furniturePromise = loadLevel0Furniture().catch(err => {
    console.warn('Level 0 furniture models unavailable', err)
    return undefined
  })
  await RAPIER.init()
  mark('physics')
  const sim = new Motion(level0World)
  sim.addLadder(level0Ladder)
  for (const solid of shiftWalls) sim.setSolid(solid, false)

  const scene = new T.Scene()
  const furniture = await furniturePromise
  const { shiftMeshes, pulse, entity, stream, standees, shadows } = buildLevel0(scene, sim, furniture)
  const interact = buildLevel0Interactables(scene)
  const ambience = new Level0Ambience(audio)
  const standeeVoice = new StandeeVoice()

  const renderer = new T.WebGLRenderer({ canvas, antialias: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.outputColorSpace = T.SRGBColorSpace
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
    nextShadow = 0
  let seenLandmark = false,
    visitedNorth = false,
    sealed = false,
    away = 0,
    noclipCool = 0,
    over = false
  const prev = new T.Vector3().copy(sim.position)
  const curr = prev.clone()
  stream(curr.x, curr.z)
  let markedFrame = false
  let playerSpeed = 0
  let playerVx = 0
  let playerVz = 0
  let playerJumped = false
  const portrait = matchMedia('(orientation: portrait)')

  function resize() {
    redraw = true
    const fit = fitRenderer(renderer, camera)
    if (new URLSearchParams(location.search).has('telemetry')) {
      console.info('[backrooms] drawing-buffer', fit.buffer.x, fit.buffer.y)
    }
  }
  resize()
  window.addEventListener('resize', resize)
  window.visualViewport?.addEventListener('resize', resize)

  // Dev: ?splashShot=1 frames, ?being=1 stands in the wing looking at the entity.
  const params = new URLSearchParams(location.search)
  const splashShot = params.has('splashShot')
  const beingShot = params.has('being')
  const chairShot = params.get('shot') === 'chair'
  const shotManual = chairShot && params.has('capture')
  let shotStart = performance.now()
  let shotCut = false
  const splashPresets = [
    // Empty start cell: corner + carpet + ceiling, doorway off to the side.
    { name: 'room', x: -1.1, z: 0.7, yaw: 0.42, pitch: -0.08 },
    // Through the east opening into the next cell (same wallpaper, shifted lamp).
    // yaw −π/2 looks +X (yaw 0 is −Z in this camera setup).
    { name: 'corridor', x: 1.05, z: 0.2, yaw: -Math.PI / 2, pitch: -0.05 },
    // North route: openings in perspective, no noclip panel in frame.
    { name: 'dim', x: 0.12, z: -1.05, yaw: Math.PI, pitch: -0.04 },
  ] as const
  function poseAt(shot: (typeof splashPresets)[number]) {
    sim.warp({ x: shot.x, y: 0, z: shot.z })
    prev.copy(sim.position)
    curr.copy(sim.position)
    yaw = shot.yaw
    pitch = shot.pitch
    redraw = true
  }

  // Title screen: show depth and fluorescents, not the spawn wall corner.
  if (!splashShot && !chairShot) poseAt(splashPresets[2])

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
        return true
      },
    })
  }

  if (splashShot) {
    Object.assign(window, {
      __splashReady: true,
      __splashGo(index: number) {
        const shot = splashPresets[index]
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
    const target = interact.target(eye, lookDir(pitch, yaw))
    if (!target) return
    const result = interact.use(target)
    audio.cue(
      result.cue,
      result.cue === 'tune' ? 0.2 : 0.16,
      result.cue === 'tune' ? 0.68 : 0.92,
      { x: result.x, y: result.y, z: result.z },
    )
    tell(t(result.message), 2.4)
  }

  function look(dx: number, dy: number) {
    yaw -= dx * 0.002
    pitch = T.MathUtils.clamp(pitch - dy * 0.002, -1.45, 1.45)
  }

  function pause() {
    if (!playing || over) return
    redraw = true
    playing = false
    standeeVoice.silence()
    caption.hidden = true
    audio.play(false)
    keys.clear()
    jump = false
    playerSpeed = 0
    playerVx = 0
    playerVz = 0
    playerJumped = false
    if (touch.active) touch.hide()
    menu.hidden = false
    aim.hidden = true
    setMenuMode('pause')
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
    audio.cue('deny', 0.55, 0.62)
    audio.cue('fold', 0.35, 0.5)
    ambience.cut(time + 8)
    audio.play(false)
    if (touch.active) touch.hide()
    menu.hidden = false
    aim.hidden = true
    setMenuMode('over')
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }

  function restartRun() {
    over = false
    sealed = false
    playerSpeed = 0
    playerVx = 0
    playerVz = 0
    playerJumped = false
    seenLandmark = false
    visitedNorth = false
    away = 0
    noclipCool = 0
    nextBreath = 0
    nextShadow = 0
    for (const solid of shiftWalls) sim.setSolid(solid, false)
    for (const mesh of shiftMeshes) mesh.visible = false
    entity.reset()
    interact.reset()
    standeeVoice.reset()
    caption.hidden = true
    aim.classList.remove('valid')
    ambience.reset()
    sim.warp(level0Spawn)
    prev.copy(sim.position)
    curr.copy(sim.position)
    yaw = 0
    pitch = -0.05
    setMenuMode('title')
  }

  function returnToTitle() {
    playing = false
    started = false
    restartRun()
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
    audio.play(false)
    status.textContent = t('lockError')
  }

  const beginTouchPlay = () => {
    enterImmersive()
    touch.show()
    startPlaying()
  }
  bindLandscapeResume(() => {
    if (!menu.hidden) beginTouchPlay()
  })
  bindLeave(() => returnToTitle())

  play.onclick = async () => {
    const touchMode = document.documentElement.classList.contains('touch')
    status.textContent = ''
    audio.unlock()
    if (touchMode) {
      enterImmersive()
      if (isPortraitTouch()) {
        askLandscape(menu.dataset.mode !== 'pause')
        return
      }
      beginTouchPlay()
      return
    }
    try {
      await canvas.requestPointerLock()
    } catch {
      lockError()
    }
  }

  document.addEventListener('pointerlockerror', lockError)
  document.addEventListener('pointerlockchange', () => {
    if (touch.active) return
    if (document.pointerLockElement === canvas) startPlaying()
    else if (!over) pause()
  })

  function startPlaying() {
    const retry = over
    if (over) restartRun()
    playing = true
    audio.play(true)
    if (!started) {
      started = true
      // Leave the title camera pose; put the player at the real spawn.
      sim.warp(level0Spawn)
      prev.copy(sim.position)
      curr.copy(sim.position)
      yaw = 0
      pitch = -0.05
      audio.cue('draw', 0.22)
      tell(t('intro'), 3.2)
    } else if (retry) {
      audio.cue('draw', 0.18)
      tell(t('intro'), 2.4)
    }
    previousTime = performance.now()
    markPlayed()
    menu.hidden = true
    aim.hidden = false
    status.textContent = ''
    play.querySelector('span')!.textContent = t('resume')
  }

  window.addEventListener('blur', pause)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
  window.addEventListener('mousemove', e => {
    if (playing && !touch.active) look(e.movementX, e.movementY)
  })
  window.addEventListener('keydown', e => {
    if (e.code === 'F3' && !play.disabled) {
      e.preventDefault()
      if (!e.repeat) {
        redraw = true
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

  function frame(now: number) {
    const elapsed = Math.max(0, now - previousTime)
    previousTime = now
    requestAnimationFrame(frame)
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
    // Keep the title view alive (fluorescent pulse) until the first Enter.
    if (!playing && !redraw && started) return
    redraw = false
    const forward = down('KeyW') - down('KeyS') + touch.motion.forward
    const right = down('KeyD') - down('KeyA') + touch.motion.right
    const sprint = touch.motion.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight')
    const crouch = keys.has('KeyC') || keys.has('ControlLeft') || keys.has('ControlRight') || touch.motion.crouch
    playerJumped = false
    if (!playing && !started) time += Math.min(0.05, elapsed / 1000)
    if (playing) {
      lag += Math.min(0.1, elapsed / 1000)
      while (lag >= dt) {
        prev.copy(curr)
        const jumped = jump && sim.grounded
        sim.step({ forward, right, yaw, jump, sprint, crouch })
        jump = false
        curr.copy(sim.position)
        playerVx = (curr.x - prev.x) / dt
        playerVz = (curr.z - prev.z) / dt
        playerSpeed = Math.hypot(playerVx, playerVz)
        if (jumped) playerJumped = true
        ambience.travel(prev, curr, sim.grounded, jumped)

        if (Math.hypot(curr.x - dampSpot.x, curr.z - dampSpot.z) < 1.35) seenLandmark = true
        if (Math.hypot(curr.x - northCell.x, curr.z - northCell.z) < CELL * 0.42) visitedNorth = true

        if (!sealed && seenLandmark && visitedNorth) {
          const eye = curr.clone()
          eye.y += sim.eyeOffset
          if (lookingAtGate(eye, pitch, yaw)) away = 0
          else {
            away += dt
            if (away > 0.45) {
              sealed = true
              for (const solid of shiftWalls) sim.setSolid(solid, true)
              for (const mesh of shiftMeshes) mesh.visible = true
              audio.cue('seal', 0.4, 0.92)
              tell(t('loopSeal'), 3)
            }
          }
        }

        if (noclipCool > 0) noclipCool -= dt
        else if (nearNoclip(curr, pitch, yaw) && (forward > 0.15 || touch.motion.forward > 0.15)) {
          sim.warp(noclip.exit)
          curr.copy(sim.position)
          prev.copy(curr)
          playerSpeed = 0
          playerVx = 0
          playerVz = 0
          playerJumped = false
          yaw = noclip.exit.yaw
          pitch = -0.05
          noclipCool = 1.4
          ambience.cut(time + 0.7)
          audio.cue('cross', 0.48, 0.88)
          audio.cue('fold', 0.22, 1.1)
          tell(t('noclip'), 2.4)
        }

        lag -= dt
        time += dt
      }
      const eye = prev.clone().lerp(curr, lag / dt)
      eye.y += sim.eyeOffset
      ambience.hum(eye, yaw, time)
      const activeStandees = standees()
      const voiceState = standeeVoice.update({ x: curr.x, z: curr.z }, activeStandees, time, audio.audible)
      if (voiceState.spot) {
        audio.cue('tune', 0.13, 0.48, { x: voiceState.spot.x, y: 1.35, z: voiceState.spot.z })
      }
      caption.hidden = !voiceState.caption
      caption.textContent = voiceState.caption
      ambience.distant(eye, yaw, time, activeStandees)
    }
    const alpha = playing ? lag / dt : 1
    const eye = prev.clone().lerp(curr, alpha)
    eye.y += sim.eyeOffset
    camera.position.copy(eye)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    if (playing) {
      const look = lookDir(pitch, yaw)
      const frameDt = Math.min(0.05, elapsed / 1000)
      const entityState = entity.update(eye, look, frameDt, time, {
        player: {
          x: curr.x,
          z: curr.z,
          vx: playerVx,
          vz: playerVz,
          speed: playerSpeed,
          sprint,
          jumped: playerJumped,
          sealed,
        },
      })
      const entityDist = entityState.dist
      if (entityState.caught) {
        gameOver()
      } else {
        const beingPos = {
          x: entity.body.position.x,
          y: 1.45,
          z: entity.body.position.z,
        }
        if (entityState.cue === 'blink') audio.cue('fold', 0.18, 0.72)
        else if (entityState.cue === 'step') {
          audio.cue(
            'soft2',
            entityState.chasing ? 0.14 : 0.07,
            entityState.chasing ? 0.7 : 0.55,
            beingPos,
          )
        } else if (entityState.cue === 'whisper' || entityState.cue === 'chase') {
          audio.cue(
            'deny',
            entityState.cue === 'chase' ? 0.28 : 0.14,
            entityState.cue === 'chase' ? 0.58 : 0.48,
            beingPos,
          )
        }
        if (time >= nextBreath && entityDist < 11) {
          audio.breath(beingPos, entityState.chasing ? 1 : 0.65)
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
        debug.textContent = [
          'WORLD   Level 0',
          `POS     ${curr.x.toFixed(2)}  ${curr.y.toFixed(2)}  ${curr.z.toFixed(2)}`,
          `LOOP    ${seenLandmark ? 'stain' : '-'} ${visitedNorth ? 'north' : '-'} ${sealed ? 'sealed' : 'open'}`,
          `CLIP    cool ${noclipCool.toFixed(2)}  ladder ${sim.onLadder ? 'climb' : 'off'}  crouch ${sim.crouched ? 'on' : 'off'}`,
          `BEING   ${entityState.state} ${entity.body.position.x.toFixed(1)} ${entity.body.position.z.toFixed(1)} dist ${entityDist.toFixed(2)}`,
          `YAW     ${yaw.toFixed(2)}`,
        ].join('\n')
      }
    }
    pulse(time)
    interact.update(time)
    let focused: ReturnType<typeof interact.target>
    if (playing && !over) {
      const eyeNow = new T.Vector3().copy(sim.position)
      eyeNow.y += sim.eyeOffset
      focused = interact.target(eyeNow, lookDir(pitch, yaw))
    }
    aim.classList.toggle('valid', Boolean(focused))
    if (focused && time >= until) {
      notice.textContent = t('use')
      notice.hidden = false
    } else {
      notice.hidden = time >= until
    }
    if (time >= nextShadow) {
      const sx = playing ? curr.x : camera.position.x
      const sz = playing ? curr.z : camera.position.z
      shadows(sx, sz)
      renderer.shadowMap.needsUpdate = true
      nextShadow = time + (playing ? 0.12 : 0.5)
    }
    renderer.render(scene, camera)
    if (!markedFrame) {
      markedFrame = true
      mark('first-frame')
    }
  }
  requestAnimationFrame(frame)
}
