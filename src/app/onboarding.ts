import { t, type CopyKey } from './i18n'
import type { CampaignLevel } from '../shared/run-report'

const CONTROLS_SEEN = 'backrooms.controlsSeen'

export function deviceLoadingTips(touch: boolean, telegram: boolean, levelId: CampaignLevel = 'level0'): CopyKey[] {
  const goal = { level0: 'loadingTipGoal', level1: 'stageLevel1', poolrooms: 'stagePool', level3: 'stageLevel3' } as const
  if (touch) return ['loadingTipTouch', 'loadingTipTouchUse', goal[levelId]]
  return telegram
    ? ['loadingTipMove', 'loadingTipTelegram', 'loadingTipUse', goal[levelId]]
    : ['loadingTipMove', 'loadingTipUse', goal[levelId]]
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

export function bindControlsOnboarding(dialog: HTMLDialogElement, confirm: HTMLButtonElement) {
  let shown = false
  const remember = () => {
    try {
      localStorage.setItem(CONTROLS_SEEN, '1')
    } catch {
      /* Optional storage. */
    }
  }
  confirm.addEventListener('click', () => {
    remember()
    dialog.close()
  })
  dialog.addEventListener('close', remember)
  function show() {
    if (dialog.open) return
    shown = true
    dialog.showModal()
    confirm.focus({ preventScroll: true })
  }
  return {
    show,
    maybeShow() {
      if (shown || dialog.open) return
      try {
        if (localStorage.getItem(CONTROLS_SEEN)) return
      } catch {
        /* Optional storage. */
      }
      show()
    },
  }
}
