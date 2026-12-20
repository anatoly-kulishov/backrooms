/** Enter fullscreen and lock landscape when a touch play starts. */
let ownsFullscreen = false
let attempt = 0

export function enterImmersive() {
  const standalone =
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  if (standalone) return
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (orientation: 'landscape') => Promise<void>
  }
  const root = document.documentElement
  const token = ++attempt
  if (!document.fullscreenElement && root.requestFullscreen) {
    void root.requestFullscreen({ navigationUI: 'hide' })
      .then(() => {
        ownsFullscreen = true
        if (token !== attempt) return leaveImmersive()
        return orientation?.lock?.('landscape')
      })
      .catch(() => {})
  } else {
    void orientation?.lock?.('landscape').catch(() => {})
  }
}

export function leaveImmersive() {
  attempt++
  if (!ownsFullscreen) return
  ownsFullscreen = false
  if (document.fullscreenElement === document.documentElement) {
    screen.orientation?.unlock?.()
    void document.exitFullscreen().catch(() => {})
  }
}
