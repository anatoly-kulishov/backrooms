import { t, type CopyKey } from './i18n'
import type { CampaignLevel } from '../shared/run-report'
import { showDialog } from './dialogs'
import { markSafetyNoticeSeen, reducedFlashes, safetyNoticeSeen, setReducedFlashes } from './comfort'
import { levelMeta } from './level-registry'

export function deviceLoadingTips(touch: boolean, telegram: boolean, levelId: CampaignLevel = 'level0', survival = false): CopyKey[] {
  const goal: CopyKey = survival ? 'loadingTipSurvival' : levelMeta(levelId).goal
  if (touch) return ['loadingTipTouch', 'loadingTipTouchUse', goal]
  return telegram
    ? ['loadingTipMove', 'loadingTipTelegram', 'loadingTipUse', goal]
    : ['loadingTipMove', 'loadingTipUse', goal]
}

/** Rotate short loading tips without owning the element lifecycle. */
export function createTipRotator(
  element: HTMLElement,
  tips: () => CopyKey[],
  intervalMs = 1800,
) {
  let timer: number | undefined
  let index = 0
  let current: CopyKey | undefined
  const show = () => {
    const list = tips()
    current = list[index % list.length]
    element.textContent = t(current)
    index++
  }
  return {
    translate() { if (current) element.textContent = t(current) },
    start() {
      if (timer !== undefined) return
      show()
      timer = window.setInterval(show, intervalMs)
    },
    stop() {
      if (timer !== undefined) window.clearInterval(timer)
      timer = undefined
    },
  }
}

/** Store-required content and photosensitivity notice shown once per device. */
export function bindSafetyNotice() {
  const dialog = document.querySelector<HTMLDialogElement>('#safety-notice')
  const ok = document.querySelector<HTMLButtonElement>('#safety-ok')
  const title = document.querySelector<HTMLElement>('#safety-title')
  if (!dialog || !ok || safetyNoticeSeen()) return
  dialog.addEventListener('cancel', event => event.preventDefault())
  const flashes = document.querySelector<HTMLInputElement>('#safety-flashes-toggle')
  const settingsFlashes = document.querySelector<HTMLInputElement>('#flashes-toggle')
  if (flashes) {
    flashes.checked = reducedFlashes()
    flashes.addEventListener('change', () => {
      const on = setReducedFlashes(flashes.checked)
      document.documentElement.classList.toggle('reduce-flashes', on)
      if (settingsFlashes) settingsFlashes.checked = on
    })
  }
  ok.addEventListener('click', () => {
    markSafetyNoticeSeen()
    dialog.close()
  })
  if (dialog.open) return
  dialog.showModal()
  title?.focus({ preventScroll: true })
}

export function bindControlsOnboarding() {
  const dialog = document.querySelector<HTMLDialogElement>('#controls-onboard')!
  const trigger = document.getElementById('show-controls')!
  trigger.addEventListener('click', () => showDialog(dialog, trigger, document.getElementById('controls-onboard-title')!))
  document.getElementById('controls-onboard-ok')!.addEventListener('click', () => dialog.close())
}
