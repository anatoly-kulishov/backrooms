/** Enter fullscreen and lock landscape when a touch play starts. */
export function enterImmersive() {
  const standalone =
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  if (standalone) return
  const orientation = screen.orientation as ScreenOrientation & {
    lock?: (orientation: 'landscape') => Promise<void>
  }
  const root = document.documentElement
  if (!document.fullscreenElement && root.requestFullscreen) {
    void root.requestFullscreen({ navigationUI: 'hide' })
      .then(() => orientation?.lock?.('landscape'))
      .catch(() => {})
  } else {
    void orientation?.lock?.('landscape').catch(() => {})
  }
}
