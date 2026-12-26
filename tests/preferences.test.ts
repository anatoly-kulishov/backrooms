import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import {
  AUDIO_DEFAULTS,
  audioPreferences,
  clampAudioVolume,
  loadAudioPreferences,
  parseAudioVolume,
  resetAudioPreferences,
  setAudioChannel,
  setMonoAudio,
} from '../src/app/audio/audio-prefs'
import {
  DEFAULT_KEY_BINDINGS,
  bindActionCode,
  isKeyAction,
  keyActionForCode,
  keyBindings,
  keyLabel,
  loadKeyBindings,
  parseKeyBindings,
  resetKeyBindings,
  rememberKeyLabel,
  setKeyBinding,
} from '../src/app/ui/keybindings'
import {
  aimColor,
  cameraShake,
  cameraSwayEnabled,
  captionSize,
  filmGrain,
  fpsCounterEnabled,
  hideHud,
  loadComfortSettings,
  parseAimColor,
  parseCameraShake,
  parseCaptionSize,
  parseFilmGrain,
  practiceMode,
  setAimColor,
  setCameraShake,
  setCameraSway,
  setCrouchToggle,
  crouchToggleEnabled,
  setCaptionSize,
  setFilmGrain,
  setFpsCounter,
  setHideHud,
  setPracticeMode,
} from '../src/app/ui/comfort'
import { createLevel0Metrics } from '../src/level0/game/metrics'
import { WebVitalsCollector, emptyWebVitals } from '../src/app/boot/web-vitals'

function memoryStorage(t: TestContext, fail = false) {
  const values = new Map<string, string>()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) { return values.get(key) ?? null },
      setItem(key: string, value: string) {
        if (fail) throw new Error('blocked')
        values.set(key, value)
      },
      removeItem(key: string) { values.delete(key) },
    },
  })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  return values
}

test('audio channels clamp, persist and reset independently from master mute', (t) => {
  memoryStorage(t)
  assert.equal(clampAudioVolume(-5), 0)
  assert.equal(clampAudioVolume(103), 100)
  assert.equal(clampAudioVolume(47), 45)
  assert.equal(clampAudioVolume(Number.NaN), 100)
  assert.equal(parseAudioVolume('abc', 70), 70)
  assert.equal(parseAudioVolume(null, 70), 70)

  assert.deepEqual(loadAudioPreferences(), AUDIO_DEFAULTS)
  setAudioChannel('music', 35)
  setAudioChannel('speech', 60)
  setMonoAudio(true)
  assert.deepEqual(audioPreferences(), { ...AUDIO_DEFAULTS, music: 35, speech: 60, mono: true })
  assert.deepEqual(loadAudioPreferences(), { ...AUDIO_DEFAULTS, music: 35, speech: 60, mono: true })

  resetAudioPreferences()
  assert.deepEqual(audioPreferences(), AUDIO_DEFAULTS)
  assert.deepEqual(loadAudioPreferences(), AUDIO_DEFAULTS)
})

test('audio preferences fall back safely when storage is blocked', (t) => {
  memoryStorage(t, true)
  assert.deepEqual(loadAudioPreferences(), AUDIO_DEFAULTS)
  assert.equal(setAudioChannel('effects', 40), 40)
  assert.equal(setMonoAudio(true), true)
  assert.equal(resetAudioPreferences().effects, 100)
})

test('key bindings validate storage and swap conflicts without duplicates', (t) => {
  memoryStorage(t)
  assert.deepEqual(loadKeyBindings(), DEFAULT_KEY_BINDINGS)
  assert.equal(keyLabel('KeyE'), 'E')
  assert.equal(keyLabel('ShiftLeft'), 'Shift')
  assert.equal(keyLabel('ArrowUp'), '↑')
  assert.equal(isKeyAction('jump'), true)
  assert.equal(isKeyAction('unknown'), false)
  assert.equal(isKeyAction(undefined), false)
  assert.equal(keyActionForCode('ShiftRight'), 'sprint')
  assert.equal(keyActionForCode('ControlLeft'), 'crouch')
  assert.equal(keyActionForCode('KeyX'), 'lookBack')
  assert.equal(keyActionForCode('KeyQ'), 'leanLeft')
  assert.equal(keyActionForCode('KeyE'), 'leanRight')
  assert.equal(keyActionForCode('KeyF'), 'use')
  assert.equal(keyActionForCode('KeyG'), 'drop')
  assert.equal(keyActionForCode('KeyR'), undefined)

  const parsed = parseKeyBindings(JSON.stringify({
    forward: 'ArrowUp',
    back: 'KeyS',
    left: 'Escape',
    right: 'ArrowUp',
    use: 'KeyF',
  }))
  assert.equal(parsed.forward, 'ArrowUp')
  assert.equal(parsed.left, 'KeyA')
  assert.equal(parsed.right, 'KeyD')
  assert.equal(parsed.use, 'KeyF')

  setKeyBinding('forward', 'KeyS')
  assert.equal(bindActionCode('forward'), 'KeyS')
  assert.equal(bindActionCode('back'), 'KeyW')
  assert.equal(keyActionForCode('KeyS'), 'forward')
  assert.equal(keyActionForCode('KeyW'), 'back')

  const stored = loadKeyBindings()
  assert.equal(stored.forward, 'KeyS')
  assert.equal(stored.back, 'KeyW')
  assert.deepEqual(keyBindings(), stored)

  resetKeyBindings()
  assert.deepEqual(loadKeyBindings(), DEFAULT_KEY_BINDINGS)
})

test('key bindings ignore malformed data and reserved keys', (t) => {
  const values = memoryStorage(t)
  assert.deepEqual(parseKeyBindings('{'), DEFAULT_KEY_BINDINGS)
  values.set('backrooms.keybindings.v1', JSON.stringify({ jump: 'F3', use: 'KeyM', sprint: 'Escape', crouch: 42 }))
  assert.deepEqual(loadKeyBindings(), DEFAULT_KEY_BINDINGS)
  setKeyBinding('jump', 'KeyM')
  assert.equal(keyBindings().jump, 'Space')
  setKeyBinding('jump', 'KeyJ')
  assert.equal(keyBindings().jump, 'KeyJ')
  assert.equal(keyLabel('KeyJ'), 'J')
  assert.deepEqual(parseKeyBindings(JSON.stringify({ use: 'KeyE', lookBack: 'KeyX', leanLeft: 'KeyQ', leanRight: 'KeyR' })), DEFAULT_KEY_BINDINGS)
  const migrated = parseKeyBindings(JSON.stringify({ use: 'KeyG', sprint: 'KeyV' }))
  assert.equal(migrated.use, 'KeyG')
  assert.equal(migrated.sprint, 'KeyV')
  assert.notEqual(migrated.drop, 'KeyG')
  assert.equal(new Set(Object.values(migrated)).size, Object.keys(migrated).length)
})

test('subtitle size parses, persists and resets with comfort defaults', (t) => {
  memoryStorage(t)
  assert.equal(parseCaptionSize('small'), 'small')
  assert.equal(parseCaptionSize('large'), 'large')
  assert.equal(parseCaptionSize('xlarge'), 'xlarge')
  assert.equal(parseCaptionSize('huge'), 'normal')
  assert.equal(parseCaptionSize(undefined), 'normal')
  assert.equal(captionSize(), 'normal')
  assert.equal(setCaptionSize('xlarge'), 'xlarge')
  assert.equal(captionSize(), 'xlarge')
  assert.equal(loadComfortSettings().captionSize, 'xlarge')
  assert.equal(setCaptionSize('large'), 'large')
  assert.equal(loadComfortSettings().captionSize, 'large')
  assert.equal(setCaptionSize('small'), 'small')
  assert.equal(loadComfortSettings().captionSize, 'small')
})

test('assist settings persist camera sway, crosshair color and practice mode', (t) => {
  memoryStorage(t)
  const loaded = loadComfortSettings()
  assert.equal(loaded.cameraSway, true)
  assert.equal(loaded.aimColor, 'white')
  assert.equal(loaded.hideHud, false)
  assert.equal(loaded.filmGrain, 100)
  assert.equal(filmGrain(), 100)
  assert.equal(parseFilmGrain('43'), 45)
  assert.equal(parseFilmGrain('bad'), 100)
  assert.equal(loaded.cameraShake, 100)
  assert.equal(cameraShake(), 100)
  assert.equal(parseCameraShake('37'), 35)
  assert.equal(parseCameraShake('bad'), 100)
  assert.equal(hideHud(), false)
  assert.equal(loaded.practiceMode, false)
  assert.equal(parseAimColor('cyan'), 'cyan')
  assert.equal(parseAimColor('amber'), 'amber')
  assert.equal(parseAimColor('pink'), 'white')
  assert.equal(parseAimColor(undefined), 'white')

  assert.equal(setCameraSway(false), false)
  assert.equal(setAimColor('amber'), 'amber')
  assert.equal(setHideHud(true), true)
  assert.equal(hideHud(), true)
  assert.equal(loadComfortSettings().hideHud, true)
  assert.equal(setHideHud(false), false)
  assert.equal(setFilmGrain(40), 40)
  assert.equal(filmGrain(), 40)
  assert.equal(loadComfortSettings().filmGrain, 40)
  assert.equal(setFilmGrain(0), 0)
  assert.equal(filmGrain(), 0)
  assert.equal(setFilmGrain(100), 100)
  assert.equal(setCameraShake(40), 40)
  assert.equal(cameraShake(), 40)
  assert.equal(loadComfortSettings().cameraShake, 40)
  assert.equal(setCameraShake(0), 0)
  assert.equal(cameraShake(), 0)
  assert.equal(loadComfortSettings().cameraShake, 0)
  assert.equal(setCameraShake(100), 100)
  assert.equal(setPracticeMode(true), true)
  assert.equal(cameraSwayEnabled(), false)
  assert.equal(aimColor(), 'amber')
  assert.equal(practiceMode(), true)
  const restored = loadComfortSettings()
  assert.equal(restored.cameraSway, false)
  assert.equal(restored.aimColor, 'amber')
  assert.equal(restored.practiceMode, true)

  setCameraSway(true)
  setAimColor('cyan')
  setPracticeMode(false)
  assert.equal(loadComfortSettings().cameraSway, true)
  assert.equal(loadComfortSettings().aimColor, 'cyan')
  assert.equal(loadComfortSettings().practiceMode, false)

  assert.equal(loadComfortSettings().fpsCounter, false)
  assert.equal(fpsCounterEnabled(), false)
  assert.equal(setFpsCounter(true), true)
  assert.equal(fpsCounterEnabled(), true)
  assert.equal(loadComfortSettings().fpsCounter, true)
  assert.equal(setFpsCounter(false), false)
  assert.equal(loadComfortSettings().fpsCounter, false)
})

test('render telemetry counts context loss, restoration and WebGL errors', () => {
  const metrics = createLevel0Metrics()
  metrics.recordFrame(16.6, { calls: 30, triangles: 1200 })
  metrics.recordContextLost()
  metrics.recordContextLost()
  metrics.recordContextRestored()
  metrics.recordGlErrors(2)
  metrics.recordGlErrors(0)
  metrics.recordFrame(17, { calls: 31, triangles: 1300 })
  const render = metrics.snapshot().render
  assert.equal(render.calls, 31)
  assert.equal(render.contextLost, 2)
  assert.equal(render.contextRestored, 1)
  assert.equal(render.glErrors, 2)
})

test('web vitals collector keeps LCP, CLS, INP and long-task samples', () => {
  const collector = new WebVitalsCollector()
  collector.record({ entryType: 'largest-contentful-paint', startTime: 1800.4 })
  collector.record({ entryType: 'largest-contentful-paint', startTime: 1200 })
  collector.record({ entryType: 'layout-shift', value: 0.12, hadRecentInput: false })
  collector.record({ entryType: 'layout-shift', value: 0.2, hadRecentInput: true })
  collector.record({ entryType: 'layout-shift', value: 0.034, hadRecentInput: false })
  collector.record({ entryType: 'event', duration: 96, interactionId: 1 })
  collector.record({ entryType: 'event', duration: 240, interactionId: 2 })
  collector.record({ entryType: 'event', duration: 500 })
  collector.record({ entryType: 'longtask', duration: 72 })
  collector.record({ entryType: 'longtask', duration: 140 })
  assert.deepEqual(collector.snapshot(), {
    lcpMs: 1800,
    cls: 0.154,
    inpMs: 240,
    interactions: 2,
    longTasks: 2,
    maxLongTaskMs: 140,
  })
  assert.deepEqual(emptyWebVitals(), {
    lcpMs: 0, cls: 0, inpMs: 0, interactions: 0, longTasks: 0, maxLongTaskMs: 0,
  })
})

test('toggle crouch preference defaults off, persists and resets', (t) => {
  memoryStorage(t)
  assert.equal(loadComfortSettings().crouchToggle, false)
  assert.equal(crouchToggleEnabled(), false)
  assert.equal(setCrouchToggle(true), true)
  assert.equal(crouchToggleEnabled(), true)
  assert.equal(loadComfortSettings().crouchToggle, true)
  assert.equal(setCrouchToggle(false), false)
  assert.equal(loadComfortSettings().crouchToggle, false)
})

test('key labels follow the active keyboard layout while matching stays on physical codes', () => {
  rememberKeyLabel('KeyW', 'z')
  assert.equal(keyLabel('KeyW'), 'Z')
  assert.equal(bindActionCode('forward'), 'KeyW')
  rememberKeyLabel('Semicolon', ';')
  assert.equal(keyLabel('Semicolon'), ';')
  resetKeyBindings()
  assert.equal(keyLabel('KeyW'), 'W')
})
