import { resetCampaignProgress } from './campaign'
import { clearCloudQueue } from './cloud'
import { loadComfortSettings, setFoundFootage, setIntroEnabled, setNavigationMode, setReducedFlashes, setRouteHints, setSoundCaptions } from './comfort'
import { showDialog } from './dialogs'
import { loadLookSensitivity, setLookSensitivity } from './look'
import { clearBestRun } from './record'
import { clearSurvivalBest } from './survival'
import { parseQuality, qualityPreference } from './view'
import { t } from './i18n'
import { rememberSessionMute, sessionMuted } from './sound-preferences'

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
    sensitivityReadout.value = `${value}%`
  }
  showSensitivity(loadLookSensitivity())
  sensitivity.addEventListener('input', () => {
    showSensitivity(setLookSensitivity(sensitivity.valueAsNumber))
  })

  const flashesToggle = document.querySelector<HTMLInputElement>('#flashes-toggle')!
  const captionsToggle = document.querySelector<HTMLInputElement>('#captions-toggle')!
  const footageToggle = document.querySelector<HTMLInputElement>('#footage-toggle')!
  const introToggle = document.querySelector<HTMLInputElement>('#intro-toggle')!
  const routeToggle = document.querySelector<HTMLInputElement>('#route-hints-toggle')!
  const navigationSelect = document.querySelector<HTMLSelectElement>('#navigation')!
  const comfort = loadComfortSettings()
  root.classList.toggle('reduce-flashes', comfort.reducedFlashes)
  root.classList.toggle('found-footage', comfort.foundFootage)
  flashesToggle.checked = comfort.reducedFlashes
  captionsToggle.checked = comfort.soundCaptions
  footageToggle.checked = comfort.foundFootage
  introToggle.checked = comfort.intro
  routeToggle.checked = comfort.routeHints
  navigationSelect.value = comfort.navigation
  flashesToggle.addEventListener('change', () => {
    root.classList.toggle('reduce-flashes', setReducedFlashes(flashesToggle.checked))
  })
  captionsToggle.addEventListener('change', () => {
    setSoundCaptions(captionsToggle.checked)
  })
  footageToggle.addEventListener('change', () => {
    root.classList.toggle('found-footage', setFoundFootage(footageToggle.checked))
  })
  introToggle.addEventListener('change', () => {
    setIntroEnabled(introToggle.checked)
  })
  routeToggle.addEventListener('change', () => {
    setRouteHints(routeToggle.checked)
  })
  navigationSelect.addEventListener('change', () => {
    setNavigationMode(navigationSelect.value as ReturnType<typeof loadComfortSettings>['navigation'])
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
    if (!attached && event.code === 'KeyM' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) {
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
