import { t, type CopyKey } from './i18n'

const CONTROLS_SEEN = 'backrooms.controlsSeen'

export function deviceLoadingTips(touch: boolean, telegram: boolean): CopyKey[] {
  if (touch) return ['loadingTipTouch', 'loadingTipTouchUse', 'loadingTipGoal']
  return telegram
    ? ['loadingTipMove', 'loadingTipTelegram', 'loadingTipUse', 'loadingTipGoal']
    : ['loadingTipMove', 'loadingTipUse', 'loadingTipGoal']
}

/** Rotate short loading tips without owning the element lifecycle. */
export function createTipRotator(
  element: HTMLElement,
  tips: () => CopyKey[],
  intervalMs = 1800,
) {
  let timer: number | undefined
  let index = 0
  const show = () => {
    const list = tips()
    element.textContent = t(list[index % list.length])
    index++
  }
  return {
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
  return {
    maybeShow() {
      if (shown || dialog.open) return
      try {
        if (localStorage.getItem(CONTROLS_SEEN)) return
      } catch {
        /* Optional storage. */
      }
      shown = true
      dialog.showModal()
      confirm.focus({ preventScroll: true })
    },
  }
}
