export const KEY_ACTIONS = [
  'forward', 'back', 'left', 'right', 'sprint', 'jump', 'crouch', 'use', 'drop', 'lookBack', 'leanLeft', 'leanRight',
] as const

export type KeyAction = (typeof KEY_ACTIONS)[number]
export type KeyBindings = Record<KeyAction, string>

export const DEFAULT_KEY_BINDINGS: Readonly<KeyBindings> = {
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  sprint: 'ShiftLeft',
  jump: 'Space',
  crouch: 'KeyC',
  use: 'KeyF',
  drop: 'KeyG',
  lookBack: 'KeyX',
  leanLeft: 'KeyQ',
  leanRight: 'KeyE',
}

export const RESERVED_KEYS: ReadonlySet<string> = new Set(['Escape', 'F3', 'KeyM'])

const STORAGE = 'backrooms.keybindings.v1'

let bindings: KeyBindings = { ...DEFAULT_KEY_BINDINGS }
/** Layout labels captured from the keyboard so AZERTY and QWERTZ players see their letters. */
const layoutLabels: Record<string, string> = {}

export function isKeyAction(value: string | undefined | null): value is KeyAction {
  return typeof value === 'string' && (KEY_ACTIONS as readonly string[]).includes(value)
}

export function isReservedKey(code: string) {
  return RESERVED_KEYS.has(code)
}

export function parseKeyBindings(raw: string | null | undefined): KeyBindings {
  const result: KeyBindings = { ...DEFAULT_KEY_BINDINGS }
  if (!raw) return result
  try {
    const data = JSON.parse(raw) as Record<string, unknown>
    // Older saves stored Use on E and Lean right on R. Move those defaults to
    // F and E once so the new layout applies without touching custom keys.
    if (data.use === 'KeyE' && data.leanRight === 'KeyR' &&
        (data.leanLeft === undefined || data.leanLeft === 'KeyQ')) {
      data.use = DEFAULT_KEY_BINDINGS.use
      data.leanLeft = DEFAULT_KEY_BINDINGS.leanLeft
      data.leanRight = DEFAULT_KEY_BINDINGS.leanRight
    }
    const used = new Set<string>()
    const explicit = new Set<KeyAction>()
    for (const action of KEY_ACTIONS) {
      const value = data[action]
      if (typeof value !== 'string' || !value || isReservedKey(value)) continue
      if (used.has(value)) continue
      result[action] = value
      used.add(value)
      explicit.add(action)
    }
    // A newly added action must not keep a default key another saved action now owns.
    const fallbackKeys = [
      ...Object.values(DEFAULT_KEY_BINDINGS), 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'KeyV', 'KeyB', 'KeyN',
    ]
    for (const action of KEY_ACTIONS) {
      if (explicit.has(action)) continue
      if (!used.has(result[action])) {
        used.add(result[action])
        continue
      }
      const spare = fallbackKeys.find(code => !isReservedKey(code) && !used.has(code))
      if (!spare) continue
      result[action] = spare
      used.add(spare)
    }
  } catch {
    return { ...DEFAULT_KEY_BINDINGS }
  }
  return result
}

export function loadKeyBindings() {
  try {
    bindings = parseKeyBindings(localStorage.getItem(STORAGE))
  } catch {
    bindings = { ...DEFAULT_KEY_BINDINGS }
  }
  return { ...bindings }
}

function persist() {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(bindings))
  } catch {
    /* Optional storage. */
  }
}

export function keyBindings(): KeyBindings {
  return { ...bindings }
}

export function bindActionCode(action: KeyAction) {
  return bindings[action]
}

export function keyActionForCode(code: string): KeyAction | undefined {
  for (const action of KEY_ACTIONS) {
    if (bindings[action] === code) return action
  }
  if (code === 'ShiftRight' && bindings.sprint === DEFAULT_KEY_BINDINGS.sprint) return 'sprint'
  if ((code === 'ControlLeft' || code === 'ControlRight') &&
      bindings.crouch === DEFAULT_KEY_BINDINGS.crouch) return 'crouch'
  return undefined
}

/** Assign a key; a conflict swaps the two actions so every action keeps a unique key. */
export function setKeyBinding(action: KeyAction, code: string) {
  if (!code || isReservedKey(code)) return { ...bindings }
  const previous = bindings[action]
  for (const other of KEY_ACTIONS) {
    if (other !== action && bindings[other] === code) {
      bindings[other] = previous
      break
    }
  }
  bindings[action] = code
  persist()
  return { ...bindings }
}

export function rememberKeyLabel(code: string, key: string | undefined) {
  if (!key || key === 'Unidentified' || key === 'Dead') return
  const label = (key === ' ' ? 'Space' : key).toUpperCase()
  if (label.length === 1) layoutLabels[code] = label
}

/** Ask the browser for the active layout once; unsupported browsers fall back to captured presses. */
export async function loadKeyboardLayoutLabels() {
  const keyboard = (navigator as Navigator & {
    keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> }
  }).keyboard
  try {
    const map = await keyboard?.getLayoutMap?.()
    if (!map) return
    for (const [code, key] of map) rememberKeyLabel(code, key)
    document.dispatchEvent(new Event('backrooms:keybindings'))
  } catch {
    /* Layout map is optional. */
  }
}

export function resetKeyBindings() {
  for (const code of Object.keys(layoutLabels)) delete layoutLabels[code]
  bindings = { ...DEFAULT_KEY_BINDINGS }
  try {
    localStorage.removeItem(STORAGE)
  } catch {
    /* Optional storage. */
  }
  return { ...bindings }
}

export function keyLabel(code: string) {
  const layout = layoutLabels[code]
  if (layout?.length === 1) return layout
  if (code.startsWith('Key')) return code.slice(3)
  if (code.startsWith('Digit')) return code.slice(5)
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6)
  const labels: Record<string, string> = {
    Space: 'Space',
    ShiftLeft: 'Shift',
    ShiftRight: 'Shift',
    ControlLeft: 'Ctrl',
    ControlRight: 'Ctrl',
    AltLeft: 'Alt',
    AltRight: 'Alt',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Enter: 'Enter',
    Tab: 'Tab',
    Backspace: 'Backspace',
    CapsLock: 'Caps',
  }
  return labels[code] ?? code
}
