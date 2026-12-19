import { loadComfortSettings, setReducedFlashes, setSoundCaptions } from './comfort'
import { loadLookSensitivity, setLookSensitivity } from './look'
import { parseQuality, qualityPreference } from './view'

/** Bind menu preference controls and restore their stored values. */
export function bindPreferenceControls() {
  const root = document.documentElement
  const quality = document.querySelector<HTMLSelectElement>('#quality')!
  quality.value = qualityPreference()
  quality.addEventListener('change', () => {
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
  const comfort = loadComfortSettings()
  root.classList.toggle('reduce-flashes', comfort.reducedFlashes)
  flashesToggle.checked = comfort.reducedFlashes
  captionsToggle.checked = comfort.soundCaptions
  flashesToggle.addEventListener('change', () => {
    root.classList.toggle('reduce-flashes', setReducedFlashes(flashesToggle.checked))
  })
  captionsToggle.addEventListener('change', () => {
    setSoundCaptions(captionsToggle.checked)
  })
}
