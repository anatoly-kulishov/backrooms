type Actions = {
  look: (dx: number, dy: number) => void
  use: () => void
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
  const motion = { forward: 0, right: 0, sprint: false, crouch: false }
  const held = new Map<number, HTMLButtonElement>()
  let moving: number | undefined
  let looking: number | undefined
  let lastX = 0, lastY = 0
  let centerX = 0, centerY = 0, radius = 1

  function move(x: number, y: number) {
    const dx = x - centerX, dy = y - centerY
    const length = Math.hypot(dx, dy)
    const extent = Math.min(1, length / radius)
    const scale = extent / Math.max(1, length)
    // Ignore tiny thumb movements and reserve the outer rim for sprinting.
    const speed = Math.max(0, Math.min(1, (extent - 0.12) / 0.65)) / Math.max(1, length)
    motion.right = dx * speed
    motion.forward = -dy * speed
    motion.sprint = extent >= 0.96
    stick.classList.toggle('sprinting', motion.sprint)
    nub.style.transform = `translate(${dx * scale * radius}px, ${dy * scale * radius}px)`
  }

  function toggleCrouch() {
    motion.crouch = !motion.crouch
    crouch?.setAttribute('aria-pressed', String(motion.crouch))
  }

  function pressAction(action: keyof Omit<Actions, 'look'>) {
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
      const action = button.dataset.action as keyof Omit<Actions, 'look'>
      pressAction(action)
      return
    }
    if (stick.contains(target)) {
      if (moving !== undefined) return
      moving = e.pointerId
      const box = stick.getBoundingClientRect()
      centerX = box.left + box.width / 2
      centerY = box.top + box.height / 2
      radius = box.width * 0.32
      move(e.clientX, e.clientY)
    } else {
      if (looking !== undefined) return
      looking = e.pointerId
      lastX = e.clientX
      lastY = e.clientY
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
    }
    if (e.pointerId === looking) looking = undefined
    const button = held.get(e.pointerId)
    if (button) {
      held.delete(e.pointerId)
      button.classList.remove('held')
    }
  }
  panel.addEventListener('pointerup', release)
  panel.addEventListener('pointercancel', release)
  panel.addEventListener('lostpointercapture', release)
  // Keyboard and assistive activation arrives as click with detail 0.
  panel.addEventListener('click', e => {
    if (e.detail !== 0) return
    const target = e.target as HTMLElement
    const button = target.closest('button')
    if (!button || !panel.contains(button)) return
    const action = button.dataset.action as keyof Omit<Actions, 'look'>
    if (action) pressAction(action)
  })
  return {
    motion,
    get active() { return !panel.hidden },
    show() { panel.hidden = false },
    hide() {
      panel.hidden = true
      moving = looking = undefined
      move(centerX, centerY)
      motion.crouch = false
      crouch?.setAttribute('aria-pressed', 'false')
      held.forEach(button => button.classList.remove('held'))
      held.clear()
    },
  }
}
