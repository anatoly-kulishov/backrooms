export type AudioChannel = 'effects' | 'speech' | 'music'
export type AudioPreferences = Record<AudioChannel, number> & { mono: boolean }

const KEYS: Record<AudioChannel, string> = {
  effects: 'backrooms.volume.effects',
  speech: 'backrooms.volume.speech',
  music: 'backrooms.volume.music',
}
const MONO_KEY = 'backrooms.audio.mono'

export const AUDIO_DEFAULTS: AudioPreferences = { effects: 100, speech: 100, music: 100, mono: false }

export function clampAudioVolume(value: number) {
  if (!Number.isFinite(value)) return 100
  return Math.min(100, Math.max(0, Math.round(value / 5) * 5))
}

export function parseAudioVolume(raw: string | null | undefined, fallback = 100) {
  if (raw === null || raw === undefined || raw === '') return fallback
  const value = Number(raw)
  return Number.isFinite(value) ? clampAudioVolume(value) : fallback
}

export function parseMonoAudio(raw: string | null | undefined) {
  return raw === '1' || raw === 'true'
}

let preferences: AudioPreferences = { ...AUDIO_DEFAULTS }

export function audioPreferences(): AudioPreferences {
  return preferences
}

export function loadAudioPreferences() {
  try {
    preferences = {
      effects: parseAudioVolume(localStorage.getItem(KEYS.effects), AUDIO_DEFAULTS.effects),
      speech: parseAudioVolume(localStorage.getItem(KEYS.speech), AUDIO_DEFAULTS.speech),
      music: parseAudioVolume(localStorage.getItem(KEYS.music), AUDIO_DEFAULTS.music),
      mono: parseMonoAudio(localStorage.getItem(MONO_KEY)),
    }
  } catch {
    preferences = { ...AUDIO_DEFAULTS }
  }
  return { ...preferences }
}

export function setAudioChannel(channel: AudioChannel, value: number) {
  preferences[channel] = clampAudioVolume(value)
  try {
    localStorage.setItem(KEYS[channel], String(preferences[channel]))
  } catch {
    /* Optional storage. */
  }
  return preferences[channel]
}

export function setMonoAudio(value: boolean) {
  preferences.mono = value
  try {
    localStorage.setItem(MONO_KEY, value ? '1' : '0')
  } catch {
    /* Optional storage. */
  }
  return preferences.mono
}

export function resetAudioPreferences() {
  preferences = { ...AUDIO_DEFAULTS }
  try {
    for (const key of [...Object.values(KEYS), MONO_KEY]) localStorage.removeItem(key)
  } catch {
    /* Optional storage. */
  }
  return { ...preferences }
}
