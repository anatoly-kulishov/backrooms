const MUTE = 'backrooms.muted'
let memory = false

export function sessionMuted() {
  try {
    const saved = history.state?.backroomsMuted
    if (typeof saved === 'boolean') return saved
  } catch { /* Optional history state. */ }
  try {
    const value = sessionStorage.getItem(MUTE)
    if (value !== null) return value === '1'
  } catch { /* Optional session storage. */ }
  return memory
}

export function rememberSessionMute(muted: boolean) {
  memory = muted
  let stored = false
  try {
    sessionStorage.setItem(MUTE, muted ? '1' : '0')
    stored = true
  } catch { /* Use the entry for reloads when browser storage is unavailable. */ }
  try {
    if (!stored) history.replaceState({ ...history.state, backroomsMuted: muted }, '')
    else if (history.state?.backroomsMuted !== undefined) {
      const state = { ...history.state }
      delete state.backroomsMuted
      history.replaceState(state, '')
    }
  } catch { /* Keep in memory. */ }
}
