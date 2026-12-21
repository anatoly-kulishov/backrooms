import { t, type CopyKey } from './i18n'
import type { CampaignLevel } from '../shared/run-report'
import { showDialog } from './dialogs'

const levelGoalTips: Record<CampaignLevel, CopyKey> = {
  level0: 'loadingTipGoal', level1: 'stageLevel1', level2: 'stageLevel2',
  poolrooms: 'stagePool', level3: 'stageLevel3', level4: 'stageLevel4',
}

export function deviceLoadingTips(touch: boolean, telegram: boolean, levelId: CampaignLevel = 'level0', survival = false): CopyKey[] {
  const goal: CopyKey = survival ? 'loadingTipSurvival' : levelGoalTips[levelId]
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

export function bindControlsOnboarding() {
  const dialog = document.querySelector<HTMLDialogElement>('#controls-onboard')!
  const trigger = document.getElementById('show-controls')!
  trigger.addEventListener('click', () => showDialog(dialog, trigger, document.getElementById('controls-onboard-title')!))
  document.getElementById('controls-onboard-ok')!.addEventListener('click', () => dialog.close())
}
