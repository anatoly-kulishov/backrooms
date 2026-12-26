import { haptic } from '../boot/telegram'

type Actions = {
  look: (dx: number, dy: number) => void
  use: () => void
  drop: () => void
  jump: () => void
  crouch: () => void
  sound: () => void
  pause: () => void
}

export function touchControls(actions: Actions) {
  const panel = document.querySelector<HTMLElement>('#touch-controls')!
  const stick = panel.querySelector<HTMLElement>('#stick')!
  const nub = stick.querySelector('div')!
  const crouch = panel.querySelector<HTMLButtonElement>('[data-action="crouch"]')
  const use = panel.querySelector<HTMLButtonElement>('[data-action="use"]')
  const motion = { forward: 0, right: 0, sprint: false, crouch: false, leanLeft: false, leanRight: false, lookBack: false }
  const held = new Map<number, HTMLButtonElement>()
  let moving: number | undefined
  let looking: number | undefined
  let sprinting = false
  let lastX = 0, lastY = 0
  let centerX = 0, centerY = 0, radius = 1
  const SPRINT_ON = 0.84
  const SPRINT_OFF = 0.74

  function move(x: number, y: number) {
    const dx = x - centerX, dy = y - centerY
    const length = Math.hypot(dx, dy)
    const extent = Math.min(1, length / radius)
    const scale = extent / Math.max(1, length)
    // Ignore tiny thumb movements and ramp up to walking speed before the rim.
    const speed = Math.max(0, Math.min(1, (extent - 0.12) / 0.65)) / Math.max(1, length)
    motion.right = dx * speed
    motion.forward = -dy * speed
    // Hysteresis keeps sprint from flickering near the threshold.
    if (!sprinting && extent >= SPRINT_ON) {
      sprinting = true
      stick.classList.add('sprinting')
      haptic('light')
    } else if (sprinting && extent < SPRINT_OFF) {
      sprinting = false
      stick.classList.remove('sprinting')
    }
    motion.sprint = sprinting
    nub.style.transform = `translate(${dx * scale * radius}px, ${dy * scale * radius}px)`
  }

  function resetStick() {
    sprinting = false
    motion.sprint = false
    stick.classList.remove('floating', 'sprinting')
    stick.style.left = ''
    stick.style.top = ''
    stick.style.bottom = ''
    nub.style.transform = ''
  }

  function beginLook(e: PointerEvent) {
    looking = e.pointerId
    lastX = e.clientX
    lastY = e.clientY
  }

  function beginStick(e: PointerEvent, fixed: boolean) {
    moving = e.pointerId
    const box = stick.getBoundingClientRect()
    const width = box.width || 1
    radius = width * 0.32
    if (fixed) {
      centerX = box.left + box.width / 2
      centerY = box.top + box.height / 2
    } else {
      stick.classList.add('floating')
      stick.style.left = `${e.clientX - width / 2}px`
      stick.style.top = `${e.clientY - box.height / 2}px`
      stick.style.bottom = 'auto'
      centerX = e.clientX
      centerY = e.clientY
    }
    move(e.clientX, e.clientY)
  }

  function toggleCrouch() {
    motion.crouch = !motion.crouch
    crouch?.setAttribute('aria-pressed', String(motion.crouch))
  }

  function pressAction(action: keyof Omit<Actions, 'look'>) {
    if (action === 'use' && use?.getAttribute('aria-disabled') === 'true') return
    if (action === 'crouch') {
      toggleCrouch()
      return
    }
    actions[action]()
  }

  // Capture each thumb independently so swiping over a button never triggers it.
  panel.addEventListener('pointerdown', e => {
    if (e.button !== 0) return
    e.preventDefault()
    const target = e.target as HTMLElement
    const button = target.closest('button')
    if (button) {
      if (button.classList.contains('held')) return
      held.set(e.pointerId, button)
      panel.setPointerCapture(e.pointerId)
      button.classList.add('held')
      const action = button.dataset.action
      if (action === 'leanLeft' || action === 'leanRight' || action === 'lookBack') {
        motion[action] = true
        return
      }
      if (!action) return
      pressAction(action as keyof Omit<Actions, 'look'>)
      return
    }
    const box = stick.getBoundingClientRect()
    const nearStick =
      e.clientX >= box.left - 24 && e.clientX <= box.right + 24 &&
      e.clientY >= box.top - 24 && e.clientY <= box.bottom + 24
    const moveZone = stick.contains(target) || nearStick ||
      (e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.45)
    if (moveZone && moving === undefined) {
      beginStick(e, stick.contains(target))
    } else if (looking === undefined) {
      // Anywhere outside the movement corner swipes the camera, including the left side.
      beginLook(e)
    } else {
      return
    }
    panel.setPointerCapture(e.pointerId)
  })
  panel.addEventListener('pointermove', e => {
    if (e.pointerId === moving) move(e.clientX, e.clientY)
    if (e.pointerId !== looking) return
    const dx = e.clientX - lastX, dy = e.clientY - lastY
    const sensitivity = 900 / Math.max(320, innerHeight)
    actions.look(dx * sensitivity, dy * sensitivity)
    lastX = e.clientX
    lastY = e.clientY
  })

  function release(e: PointerEvent) {
    if (e.pointerId === moving) {
      moving = undefined
      move(centerX, centerY)
      resetStick()
    }
    if (e.pointerId === looking) looking = undefined
    const button = held.get(e.pointerId)
    if (button) {
      held.delete(e.pointerId)
      button.classList.remove('held')
      const action = button.dataset.action
      if (action === 'leanLeft' || action === 'leanRight' || action === 'lookBack') motion[action] = false
    }
  }
  panel.addEventListener('pointerup', release)
  panel.addEventListener('pointercancel', release)
  panel.addEventListener('lostpointercapture', release)
  // Space on a focused button should activate only that button, not jump as well.
  panel.addEventListener('keydown', event => {
    if (event.code === 'Space' && event.target instanceof HTMLButtonElement) event.stopPropagation()
  })
  // Keyboard and assistive activation arrives as click with detail 0.
  panel.addEventListener('click', e => {
    if (e.detail !== 0) return
    const target = e.target as HTMLElement
    const button = target.closest('button')
    if (!button || !panel.contains(button)) return
    const action = button.dataset.action
    if (action === 'leanLeft' || action === 'leanRight' || action === 'lookBack') return
    if (action) pressAction(action as keyof Omit<Actions, 'look'>)
  })
  return {
    motion,
    get active() { return !panel.hidden },
    show() { panel.hidden = false },
    setUseReady(ready: boolean) {
      use?.classList.toggle('ready', ready)
      use?.setAttribute('aria-disabled', String(!ready))
    },
    hide() {
      panel.hidden = true
      use?.classList.remove('ready')
      use?.setAttribute('aria-disabled', 'true')
      moving = looking = undefined
      move(centerX, centerY)
      resetStick()
      motion.crouch = false
      motion.leanLeft = false
      motion.leanRight = false
      motion.lookBack = false
      crouch?.setAttribute('aria-pressed', 'false')
      held.forEach(button => button.classList.remove('held'))
      held.clear()
    },
  }
}
