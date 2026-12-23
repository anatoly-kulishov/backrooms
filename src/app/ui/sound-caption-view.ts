/** Timed HUD caption for important non-speech sounds. */
export function createSoundCaptionView(element: HTMLElement) {
  let text = ''
  let until = 0
  let rank = 0
  return {
    show(message: string, seconds: number, now: number, priority = 0) {
      if (now < until && priority < rank) return
      text = message
      until = now + seconds
      rank = priority
    },
    clear() {
      text = ''
      until = 0
      rank = 0
    },
    render(now: number, enabled: boolean) {
      const visible = enabled && now < until && Boolean(text)
      if (element.hidden !== !visible) element.hidden = !visible
      if (visible && element.textContent !== text) element.textContent = text
    },
  }
}
