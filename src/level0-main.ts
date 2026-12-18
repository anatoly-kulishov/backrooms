import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import type { Mixer } from './audio'
import { Motion, dt, eyeOffset } from './motion'
import { CELL, dampSpot, level0Spawn, noclip, northCell, shiftGate, shiftWalls } from './level0-plan'
import { level0Wing } from './layout'
import { buildLevel0 } from './level0'
import { Level0Ambience } from './level0-ambience'
import { t } from './i18n'
import { touchControls } from './touch'

document.documentElement.classList.add('level0')

const canvas = document.querySelector('canvas')!
const menu = document.querySelector('main')!
const play = menu.querySelector<HTMLButtonElement>('#play')!
const status = document.querySelector('#error')!
const aim = document.querySelector<HTMLElement>('#aim')!
const notice = document.querySelector<HTMLElement>('#notice')!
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

/** Level 0 playable slice. Classic house/lab: ?classic=1. */
export async function level0Main(audio: Mixer) {
  await RAPIER.init()
  const sim = new Motion(level0Spawn, 'level0')
  for (const solid of shiftWalls) sim.setSolid(solid, false)

  const scene = new T.Scene()
  const { shiftMeshes, pulse, entity } = buildLevel0(scene)
  const ambience = new Level0Ambience(audio)

  const renderer = new T.WebGLRenderer({ canvas, antialias: true })
  renderer.shadowMap.enabled = false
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
    until = 0
  let seenLandmark = false,
    visitedNorth = false,
    sealed = false,
    away = 0,
    noclipCool = 0,
    over = false
  const prev = new T.Vector3().copy(sim.position)
  const curr = prev.clone()
  const portrait = matchMedia('(orientation: portrait)')

  function resize() {
    redraw = true
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    const pixels = document.documentElement.classList.contains('touch') ? 1280 * 720 : 1920 * 1080
    const budget = Math.sqrt(pixels / (innerWidth * innerHeight))
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, budget))
    renderer.setSize(innerWidth, innerHeight, false)
  }
  resize()
  window.addEventListener('resize', resize)

  // Dev: ?splashShot=1 frames, ?being=1 stands in the wing looking at the entity.
  const params = new URLSearchParams(location.search)
  const splashShot = params.has('splashShot')
  const beingShot = params.has('being')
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
  if (!splashShot) poseAt(splashPresets[2])

  if (beingShot) {
    Object.assign(window, {
      __beingReady: () => entity.body.userData.dressed === true,
      __beingGo() {
        const p = entity.body.position
        sim.warp({ x: p.x - 2.4, y: 0, z: p.z + 0.85 })
        prev.copy(sim.position)
        curr.copy(sim.position)
        yaw = -1.25
        pitch = -0.04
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

  function look(dx: number, dy: number) {
    yaw -= dx * 0.002
    pitch = T.MathUtils.clamp(pitch - dy * 0.002, -1.45, 1.45)
  }

  function pause() {
    if (!playing || over) return
    redraw = true
    playing = false
    audio.play(false)
    keys.clear()
    jump = false
    if (touch.active) touch.hide()
    menu.hidden = false
    aim.hidden = true
    menu.querySelector('h1')!.textContent = t('paused')
    play.querySelector('span')!.textContent = t('resume')
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }

  function gameOver() {
    if (over) return
    over = true
    playing = false
    redraw = true
    keys.clear()
    jump = false
    audio.cue('deny', 0.55, 0.62)
    audio.cue('fold', 0.35, 0.5)
    ambience.cut(time + 8)
    audio.play(false)
    if (touch.active) touch.hide()
    menu.hidden = false
    aim.hidden = true
    menu.querySelector('h1')!.textContent = t('found')
    play.querySelector('span')!.textContent = t('tryAgain')
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  }

  function restartRun() {
    over = false
    sealed = false
    seenLandmark = false
    visitedNorth = false
    away = 0
    noclipCool = 0
    for (const solid of shiftWalls) sim.setSolid(solid, false)
    for (const mesh of shiftMeshes) mesh.visible = false
    entity.reset()
    ambience.cut(0)
    sim.warp(level0Spawn)
    prev.copy(sim.position)
    curr.copy(sim.position)
    yaw = 0
    pitch = -0.05
    menu.querySelector('h1')!.textContent = 'THE BACKROOMS'
  }

  const touch = touchControls({
    look,
    turnItem: () => {},
    primary: () => {},
    release: () => {},
    link: () => {},
    clear: () => {},
    use: () => {},
    jump: () => {
      jump = true
    },
    item: () => {},
    inspect: () => {},
    light: () => {},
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

  play.onclick = async () => {
    const touchMode = document.documentElement.classList.contains('touch')
    if (touchMode && portrait.matches) return
    status.textContent = ''
    audio.unlock()
    if (touchMode) {
      touch.show()
      startPlaying()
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
    // Keep the title view alive (fluorescent pulse) until the first Enter.
    if (!playing && !redraw && started) return
    redraw = false
    const forward = down('KeyW') - down('KeyS') + touch.motion.forward
    const right = down('KeyD') - down('KeyA') + touch.motion.right
    const sprint = touch.motion.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight')
    if (!playing && !started) time += Math.min(0.05, elapsed / 1000)
    if (playing) {
      lag += Math.min(0.1, elapsed / 1000)
      while (lag >= dt) {
        prev.copy(curr)
        const jumped = jump && sim.grounded
        sim.step({ forward, right, yaw, jump, sprint })
        jump = false
        curr.copy(sim.position)
        ambience.travel(prev, curr, sim.grounded, jumped)

        if (Math.hypot(curr.x - dampSpot.x, curr.z - dampSpot.z) < 1.35) seenLandmark = true
        if (Math.hypot(curr.x - northCell.x, curr.z - northCell.z) < CELL * 0.42) visitedNorth = true

        if (!sealed && seenLandmark && visitedNorth) {
          const eye = curr.clone()
          eye.y += eyeOffset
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
      eye.y += eyeOffset
      ambience.hum(eye, yaw, time)
    }
    const alpha = playing ? lag / dt : 1
    const eye = prev.clone().lerp(curr, alpha)
    eye.y += eyeOffset
    camera.position.copy(eye)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    if (playing) {
      const look = lookDir(pitch, yaw)
      const frameDt = Math.min(0.05, elapsed / 1000)
      const entityState = entity.update(eye, look, frameDt, time)
      const entityDist = entityState.dist
      if (entityState.caught) {
        gameOver()
      } else {
        if (entityState.cue === 'blink') audio.cue('fold', 0.18, 0.72)
        else if (entityState.cue === 'step') {
          audio.cue('soft2', entityState.chasing ? 0.14 : 0.07, entityState.chasing ? 0.7 : 0.55)
        } else if (entityState.cue === 'whisper' || entityState.cue === 'chase') {
          audio.cue('deny', entityState.cue === 'chase' ? 0.28 : 0.14, entityState.cue === 'chase' ? 0.58 : 0.48)
        }
      }
      const noclipDist = Math.hypot(curr.x - noclip.trigger.x, curr.z - noclip.trigger.z)
      const wingDist = Math.hypot(curr.x - level0Wing.entity.homeX, curr.z - level0Wing.entity.homeZ)
      let stress = 0
      if (sealed) stress += 0.4
      if (noclipDist < 6.5) stress += 0.45 * (1 - noclipDist / 6.5)
      if (wingDist < 16) stress += 0.5 * (1 - wingDist / 16)
      if (entityState.chasing) stress += 0.72 * (1 - Math.min(1, entityDist / 10))
      else if (entityDist < 12) stress += 0.42 * (1 - entityDist / 12)
      if (keys.has('ShiftLeft') || keys.has('ShiftRight')) stress += 0.1
      ambience.pulse(time, Math.min(1, stress))
      if (!debug.hidden) {
        debug.textContent = [
          'WORLD   Level 0',
          `POS     ${curr.x.toFixed(2)}  ${curr.y.toFixed(2)}  ${curr.z.toFixed(2)}`,
          `LOOP    ${seenLandmark ? 'stain' : '-'} ${visitedNorth ? 'north' : '-'} ${sealed ? 'sealed' : 'open'}`,
          `CLIP    cool ${noclipCool.toFixed(2)}`,
          `BEING   ${entityState.chasing ? 'chase' : 'idle'} dist ${entityDist.toFixed(2)}`,
          `YAW     ${yaw.toFixed(2)}`,
        ].join('\n')
      }
    }
    pulse(time)
    notice.hidden = time >= until
    renderer.render(scene, camera)
  }
  requestAnimationFrame(frame)
}
