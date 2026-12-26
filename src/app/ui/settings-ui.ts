import { resetCampaignProgress } from '../campaign/campaign'
import { clearCloudQueue } from '../campaign/cloud'
import {
  aimColor,
  cameraShake,
  captionSize,
  filmGrain,
  hideHud,
  loadComfortSettings,
  parseAimColor,
  parseCaptionSize,
  setAimColor,
  setCameraShake,
  setCameraSway,
  setCrouchToggle,
  setCaptionSize,
  setFoundFootage,
  setHideHud,
  setFilmGrain,
  setFpsCounter,
  setIntroEnabled,
  setPracticeMode,
  setReducedFlashes,
  setSoundCaptions,
} from './comfort'
import { showDialog } from './dialogs'
import {
  AUDIO_DEFAULTS,
  clampAudioVolume,
  loadAudioPreferences,
  resetAudioPreferences,
  setAudioChannel,
  setMonoAudio,
  type AudioChannel,
} from '../audio/audio-prefs'
import {
  isKeyAction,
  isReservedKey,
  keyBindings,
  keyLabel,
  rememberKeyLabel,
  loadKeyboardLayoutLabels,
  loadKeyBindings,
  resetKeyBindings,
  setKeyBinding,
  type KeyAction,
} from './keybindings'
import {
  FIELD_OF_VIEW_DEFAULT,
  LOOK_SENSITIVITY_DEFAULT,
  loadLookPreferences,
  setFieldOfView,
  setInvertLookY,
  setLookSensitivity,
} from './look'
import { clearBestRun } from '../campaign/record'
import { clearSurvivalBest, clearSurvivalTips } from '../campaign/survival'
import { parseQuality, qualityPreference } from '../../engine/render/quality'
import { t } from '../content/i18n'
import { rememberSessionMute, sessionMuted } from '../audio/sound-preferences'

/** Bind menu preference controls and restore their stored values. */
export function bindPreferenceControls() {
  const root = document.documentElement
  const quality = document.querySelector<HTMLSelectElement>('#quality')!
  quality.value = qualityPreference()
  quality.addEventListener('change', () => {
    const url = new URL(location.href)
    if (url.searchParams.has('quality')) {
      url.searchParams.delete('quality')
      history.replaceState(history.state, '', url.href)
    }
    try {
      localStorage.setItem('backrooms.quality', parseQuality(quality.value) ?? 'auto')
    } catch {
      /* Optional storage. */
    }
  })

  const sensitivity = document.querySelector<HTMLInputElement>('#sensitivity')!
  const sensitivityReadout = document.querySelector<HTMLOutputElement>('#sensitivity-label')!
  const showSensitivity = (value: number) => {
    sensitivity.valueAsNumber = value
    sensitivity.setAttribute('aria-valuetext', `${value}%`)
    sensitivityReadout.value = `${value}%`
  }
  const look = loadLookPreferences()
  showSensitivity(look.sensitivity)
  sensitivity.addEventListener('input', () => {
    showSensitivity(setLookSensitivity(sensitivity.valueAsNumber))
  })

  const fov = document.querySelector<HTMLInputElement>('#fov')!
  const fovReadout = document.querySelector<HTMLOutputElement>('#fov-label')!
  const showFieldOfView = (value: number) => {
    fov.valueAsNumber = value
    fov.setAttribute('aria-valuetext', `${value}°`)
    fovReadout.value = `${value}°`
  }
  showFieldOfView(look.fieldOfView)
  fov.addEventListener('input', () => {
    showFieldOfView(setFieldOfView(fov.valueAsNumber))
  })

  const comfort = loadComfortSettings()
  const grainSlider = document.querySelector<HTMLInputElement>('#film-grain')!
  const grainReadout = document.querySelector<HTMLOutputElement>('#film-grain-label')!
  const showFilmGrain = (value: number) => {
    grainSlider.valueAsNumber = value
    grainSlider.setAttribute('aria-valuetext', value ? `${value}%` : t('off'))
    grainReadout.value = value ? `${value}%` : t('off')
  }
  showFilmGrain(filmGrain())
  grainSlider.addEventListener('input', () => {
    showFilmGrain(setFilmGrain(grainSlider.valueAsNumber))
  })

  const shakeSlider = document.querySelector<HTMLInputElement>('#camera-shake')!
  const shakeReadout = document.querySelector<HTMLOutputElement>('#camera-shake-label')!
  const showCameraShake = (value: number) => {
    shakeSlider.valueAsNumber = value
    shakeSlider.setAttribute('aria-valuetext', value ? `${value}%` : t('off'))
    shakeReadout.value = value ? `${value}%` : t('off')
  }
  showCameraShake(cameraShake())
  shakeSlider.addEventListener('input', () => {
    showCameraShake(setCameraShake(shakeSlider.valueAsNumber))
  })

  const fpsToggle = document.querySelector<HTMLInputElement>('#fps-toggle')!
  fpsToggle.checked = comfort.fpsCounter
  fpsToggle.addEventListener('change', () => {
    setFpsCounter(fpsToggle.checked)
  })

  const invertToggle = document.querySelector<HTMLInputElement>('#invert-toggle')!
  invertToggle.checked = look.invertY
  invertToggle.addEventListener('change', () => {
    setInvertLookY(invertToggle.checked)
  })

  const audioSliders: Record<AudioChannel, HTMLInputElement> = {
    effects: document.querySelector<HTMLInputElement>('#effects-volume')!,
    speech: document.querySelector<HTMLInputElement>('#speech-volume')!,
    music: document.querySelector<HTMLInputElement>('#music-volume')!,
  }
  const audioReadouts: Record<AudioChannel, HTMLOutputElement> = {
    effects: document.querySelector<HTMLOutputElement>('#effects-volume-label')!,
    speech: document.querySelector<HTMLOutputElement>('#speech-volume-label')!,
    music: document.querySelector<HTMLOutputElement>('#music-volume-label')!,
  }
  const monoToggle = document.querySelector<HTMLInputElement>('#mono-toggle')!
  const announceAudio = () => window.dispatchEvent(new Event('backrooms:audio-prefs'))
  const showAudioChannel = (channel: AudioChannel, value: number) => {
    const slider = audioSliders[channel]
    slider.valueAsNumber = value
    slider.setAttribute('aria-valuetext', value ? `${value}%` : t('off'))
    audioReadouts[channel].value = value ? `${value}%` : t('off')
  }
  const syncAudioControls = () => {
    const prefs = loadAudioPreferences()
    for (const channel of ['effects', 'speech', 'music'] as const) showAudioChannel(channel, prefs[channel])
    monoToggle.checked = prefs.mono
  }
  syncAudioControls()
  for (const channel of ['effects', 'speech', 'music'] as const) {
    audioSliders[channel].addEventListener('input', () => {
      showAudioChannel(channel, clampAudioVolume(audioSliders[channel].valueAsNumber))
      setAudioChannel(channel, audioSliders[channel].valueAsNumber)
      announceAudio()
    })
  }
  monoToggle.addEventListener('change', () => {
    setMonoAudio(monoToggle.checked)
    announceAudio()
  })

  const captionSizeSelect = document.querySelector<HTMLSelectElement>('#caption-size')!
  const applyCaptionSizeClass = () => {
    const size = captionSize()
    root.classList.toggle('caption-small', size === 'small')
    root.classList.toggle('caption-large', size === 'large')
    root.classList.toggle('caption-xlarge', size === 'xlarge')
  }

  const keyButtons = [...document.querySelectorAll<HTMLButtonElement>('.key-binding')]
  let listening: KeyAction | undefined
  const syncKeys = () => {
    const bindings = keyBindings()
    for (const button of keyButtons) {
      const action = button.dataset.bind
      if (!isKeyAction(action)) continue
      const kbd = button.querySelector('kbd')
      if (kbd) kbd.textContent = listening === action ? t('keyPress') : keyLabel(bindings[action])
      button.classList.toggle('is-listening', listening === action)
      button.setAttribute('aria-pressed', String(listening === action))
    }
    for (const kbd of document.querySelectorAll<HTMLElement>('[data-key]')) {
      const action = kbd.dataset.key
      if (isKeyAction(action)) kbd.textContent = keyLabel(bindings[action])
    }
  }
  loadKeyBindings()
  syncKeys()
  void loadKeyboardLayoutLabels()
  for (const button of keyButtons) {
    button.addEventListener('click', () => {
      const action = button.dataset.bind
      if (!isKeyAction(action)) return
      listening = listening === action ? undefined : action
      syncKeys()
      button.focus()
    })
  }
  window.addEventListener('keydown', event => {
    if (!listening) return
    if (event.code === 'Tab') {
      listening = undefined
      syncKeys()
      return
    }
    event.preventDefault()
    event.stopPropagation()
    if (event.code === 'Escape') {
      listening = undefined
      syncKeys()
      return
    }
    if (isReservedKey(event.code)) return
    rememberKeyLabel(event.code, event.key)
    setKeyBinding(listening, event.code)
    listening = undefined
    syncKeys()
    document.dispatchEvent(new Event('backrooms:keybindings'))
  }, true)
  document.addEventListener('backrooms:lang', () => {
    syncKeys()
    showFilmGrain(filmGrain())
    showCameraShake(cameraShake())
    syncAudioControls()
  })
  document.querySelector<HTMLDialogElement>('#settings-panel')?.addEventListener('close', () => {
    if (!listening) return
    listening = undefined
    syncKeys()
  })

  const flashesToggle = document.querySelector<HTMLInputElement>('#flashes-toggle')!
  const captionsToggle = document.querySelector<HTMLInputElement>('#captions-toggle')!
  const footageToggle = document.querySelector<HTMLInputElement>('#footage-toggle')!
  const swayToggle = document.querySelector<HTMLInputElement>('#sway-toggle')!
  const crouchToggle = document.querySelector<HTMLInputElement>('#crouch-toggle')!
  const aimColorSelect = document.querySelector<HTMLSelectElement>('#aim-color')!
  const practiceToggle = document.querySelector<HTMLInputElement>('#practice-toggle')!
  const hideHudToggle = document.querySelector<HTMLInputElement>('#hide-hud-toggle')!
  const introToggle = document.querySelector<HTMLInputElement>('#intro-toggle')!
  const applyAimColorClass = () => {
    const color = aimColor()
    root.classList.toggle('aim-amber', color === 'amber')
    root.classList.toggle('aim-cyan', color === 'cyan')
  }
  root.classList.toggle('reduce-flashes', comfort.reducedFlashes)
  root.classList.toggle('found-footage', comfort.foundFootage)
  root.classList.toggle('hide-hud', comfort.hideHud)
  flashesToggle.checked = comfort.reducedFlashes
  captionsToggle.checked = comfort.soundCaptions
  footageToggle.checked = comfort.foundFootage
  swayToggle.checked = comfort.cameraSway
  crouchToggle.checked = comfort.crouchToggle
  aimColorSelect.value = comfort.aimColor
  practiceToggle.checked = comfort.practiceMode
  hideHudToggle.checked = comfort.hideHud
  introToggle.checked = comfort.intro
  captionSizeSelect.value = comfort.captionSize
  applyCaptionSizeClass()
  applyAimColorClass()
  captionSizeSelect.addEventListener('change', () => {
    setCaptionSize(parseCaptionSize(captionSizeSelect.value))
    applyCaptionSizeClass()
  })
  flashesToggle.addEventListener('change', () => {
    root.classList.toggle('reduce-flashes', setReducedFlashes(flashesToggle.checked))
  })
  captionsToggle.addEventListener('change', () => {
    setSoundCaptions(captionsToggle.checked)
  })
  footageToggle.addEventListener('change', () => {
    root.classList.toggle('found-footage', setFoundFootage(footageToggle.checked))
  })
  swayToggle.addEventListener('change', () => {
    setCameraSway(swayToggle.checked)
  })
  crouchToggle.addEventListener('change', () => {
    setCrouchToggle(crouchToggle.checked)
  })
  aimColorSelect.addEventListener('change', () => {
    setAimColor(parseAimColor(aimColorSelect.value))
    applyAimColorClass()
  })
  practiceToggle.addEventListener('change', () => {
    setPracticeMode(practiceToggle.checked)
    document.dispatchEvent(new Event('backrooms:comfort'))
  })
  hideHudToggle.addEventListener('change', () => {
    root.classList.toggle('hide-hud', setHideHud(hideHudToggle.checked))
  })
  introToggle.addEventListener('change', () => {
    setIntroEnabled(introToggle.checked)
  })

  const resetButton = document.querySelector<HTMLButtonElement>('#settings-reset')
  const resetStatus = document.querySelector<HTMLElement>('#settings-reset-status')
  const volumeSlider = document.querySelector<HTMLInputElement>('#volume')!
  let resetTimer: number | undefined
  resetButton?.addEventListener('click', () => {
    quality.value = 'auto'
    quality.dispatchEvent(new Event('change'))
    showSensitivity(setLookSensitivity(LOOK_SENSITIVITY_DEFAULT))
    showFieldOfView(setFieldOfView(FIELD_OF_VIEW_DEFAULT))
    showFilmGrain(setFilmGrain(100))
    fpsToggle.checked = setFpsCounter(false)
    invertToggle.checked = setInvertLookY(false)
    const prefersReduced = typeof matchMedia === 'function' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches
    showCameraShake(setCameraShake(prefersReduced ? 0 : 100))
    const defaults: Array<[HTMLInputElement, boolean]> = [
      [flashesToggle, prefersReduced],
      [captionsToggle, true],
      [footageToggle, true],
      [swayToggle, true],
      [crouchToggle, false],
      [practiceToggle, false],
      [hideHudToggle, false],
      [introToggle, true],
    ]
    for (const [toggle, checked] of defaults) {
      toggle.checked = checked
      toggle.dispatchEvent(new Event('change'))
    }
    aimColorSelect.value = 'white'
    aimColorSelect.dispatchEvent(new Event('change'))
    captionSizeSelect.value = 'normal'
    captionSizeSelect.dispatchEvent(new Event('change'))
    volumeSlider.valueAsNumber = 80
    volumeSlider.dispatchEvent(new Event('input'))
    resetAudioPreferences()
    syncAudioControls()
    announceAudio()
    listening = undefined
    resetKeyBindings()
    syncKeys()
    document.dispatchEvent(new Event('backrooms:keybindings'))
    if (resetStatus) {
      resetStatus.textContent = t('settingsResetDone')
      if (resetTimer !== undefined) window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(() => { resetStatus.textContent = '' }, 3000)
    }
  })
}

/** Switch settings categories with tabs and arrow keys. */
export function bindSettingsTabs() {
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-settings-tab]')]
  const panels = [...document.querySelectorAll<HTMLElement>('[data-settings-panel]')]
  if (!tabs.length || !panels.length) return
  const list = tabs[0].closest<HTMLElement>('[role="tablist"]')
  const vertical = matchMedia('(min-width: 761px)')
  const syncOrientation = () => {
    list?.setAttribute('aria-orientation', vertical.matches ? 'vertical' : 'horizontal')
  }
  syncOrientation()
  vertical.addEventListener('change', syncOrientation)
  const select = (tab: HTMLButtonElement, focus = false) => {
    const name = tab.dataset.settingsTab
    for (const item of tabs) {
      const active = item === tab
      item.setAttribute('aria-selected', String(active))
      item.tabIndex = active ? 0 : -1
    }
    for (const panel of panels) panel.hidden = panel.dataset.settingsPanel !== name
    if (focus) tab.focus()
  }
  for (const tab of tabs) {
    tab.addEventListener('click', () => select(tab))
    tab.addEventListener('keydown', event => {
      const index = tabs.indexOf(tab)
      let next = index
      const nextKey = vertical.matches ? 'ArrowDown' : 'ArrowRight'
      const prevKey = vertical.matches ? 'ArrowUp' : 'ArrowLeft'
      if (event.key === nextKey) next = (index + 1) % tabs.length
      else if (event.key === prevKey) next = (index - 1 + tabs.length) % tabs.length
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = tabs.length - 1
      else return
      event.preventDefault()
      select(tabs[next], true)
    })
  }
}

/** Bind the settings action that wipes campaign progress after explicit confirmation. */
export function bindProgressReset() {
  const button = document.querySelector<HTMLButtonElement>('#reset-progress')
  const dialog = document.querySelector<HTMLDialogElement>('#reset-progress-dialog')
  if (!button || !dialog) return
  const cancel = dialog.querySelector<HTMLButtonElement>('#reset-progress-cancel')!
  const confirm = dialog.querySelector<HTMLButtonElement>('#reset-progress-confirm')!
  button.addEventListener('click', () => showDialog(dialog, button, cancel))
  cancel.addEventListener('click', () => dialog.close())
  confirm.addEventListener('click', () => {
    resetCampaignProgress()
    clearBestRun()
    clearSurvivalBest()
    clearSurvivalTips()
    clearCloudQueue()
    try {
      sessionStorage.removeItem('backrooms.introDone')
      sessionStorage.removeItem('backrooms.devPlay')
    } catch { /* Optional session storage. */ }
    dialog.close()
    const url = new URL(location.href)
    url.searchParams.delete('level')
    url.searchParams.delete('seed')
    url.searchParams.delete('resume')
    url.searchParams.delete('survival')
    const state = { ...history.state }
    delete state.backroomsCampaign
    history.replaceState(state, '', url.href)
    location.reload()
  })
}

/** Restore sound controls early. The mixer takes over once the world starts loading. */
export function bindShellVolume() {
  const slider = document.querySelector<HTMLInputElement>('#volume')!
  const toggle = document.querySelector<HTMLInputElement>('#sound-toggle')!
  const readout = document.querySelector<HTMLOutputElement>('#volume-label')!
  let audible = 80
  let attached = false
  try {
    const saved = Number(localStorage.getItem('backrooms.volume'))
    if (saved > 0 && saved <= 100) audible = saved
  } catch { /* Optional storage. */ }
  slider.valueAsNumber = sessionMuted() ? 0 : audible

  function show() {
    if (attached) return
    const value = slider.valueAsNumber
    readout.value = value ? `${value}%` : t('off')
    slider.setAttribute('aria-valuetext', value ? `${value}%` : t('off'))
    toggle.checked = value > 0
    rememberSessionMute(!toggle.checked)
    if (value) {
      audible = value
      try { localStorage.setItem('backrooms.volume', String(audible)) } catch { /* Optional storage. */ }
    }
  }
  slider.addEventListener('input', show)
  toggle.addEventListener('change', () => {
    if (attached) return
    slider.valueAsNumber = toggle.checked ? audible : 0
    show()
  })
  window.addEventListener('keydown', event => {
    if (!attached && event.code === 'KeyM' && event.shiftKey && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) {
      toggle.click()
    }
  })
  document.addEventListener('backrooms:lang', show)
  show()

  return function attach<T>(create: () => T) {
    const requested = slider.valueAsNumber
    attached = true
    const value = create()
    slider.valueAsNumber = requested
    slider.dispatchEvent(new Event('input'))
    return value
  }
}
