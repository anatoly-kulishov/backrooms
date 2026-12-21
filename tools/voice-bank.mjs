// Builds the original synthesized greeter speaker sprite.
// No third-party voice recordings are used: every line is formant-synthesized
// in Node and encoded with FFmpeg (libopus). Captions carry the meaning.
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { greetings } from '../src/level0/standee.ts'

const sr = 48000
const gap = Math.round(0.08 * sr)
const { sin, cos, exp, sqrt, max, round, PI } = Math
const tau = PI * 2

function hashText(text) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function prng(seed) {
  let state = seed || 1
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
}

// Vowel formant centres (Hz) and bandwidths for a muted cardboard speaker.
const VOWELS = [
  [[730, 1090, 2440], [90, 110, 160]],
  [[270, 2290, 3010], [80, 120, 180]],
  [[300, 870, 2240], [80, 100, 150]],
  [[530, 1840, 2480], [90, 120, 170]],
  [[570, 840, 2410], [90, 110, 160]],
  [[440, 1020, 2240], [85, 105, 155]],
  [[660, 1720, 2410], [90, 120, 170]],
  [[390, 1990, 2550], [80, 120, 175]],
]

function formantSample(t, f0, formants, bandwidths) {
  const harmonicCount = Math.min(28, Math.floor(4200 / f0))
  let value = 0
  for (let k = 1; k <= harmonicCount; k++) {
    const freq = k * f0
    let envelope = 0
    for (let j = 0; j < 3; j++) {
      const d = (freq - formants[j]) / bandwidths[j]
      envelope += [1, 0.62, 0.34][j] * exp(-d * d)
    }
    if (envelope < 0.002) continue
    value += (sin(tau * freq * t) * envelope) / sqrt(k)
  }
  return value
}

function renderGreeting(code, index) {
  const rand = prng(hashText(code) ^ 0x9e3779b9)
  const baseF0 = 94 + rand() * 64 + (index % 3) * 3
  const wordOne = 2 + (rand() < 0.55 ? 1 : 0)
  const wordTwo = 2 + (rand() < 0.45 ? 1 : 0)
  const syllables = []
  const wordGap = 0.15 + rand() * 0.06
  const syllableGap = 0.035 + rand() * 0.03
  const consonant = 0.032 + rand() * 0.018
  let cursor = 0.04
  for (let word = 0; word < 2; word++) {
    const count = word === 0 ? wordOne : wordTwo
    for (let s = 0; s < count; s++) {
      const length = (word === 1 && s === count - 1 ? 0.2 : 0.14) + rand() * 0.055
      const vowel = VOWELS[Math.floor(rand() * VOWELS.length) % VOWELS.length]
      syllables.push({
        at: cursor,
        consonant,
        length,
        vowel,
        accent: s === 0,
        lead: word === 0 && s === 0 ? 0.035 : 0.012,
        f0: baseF0 * (0.94 + rand() * 0.13),
      })
      cursor += consonant + length + syllableGap
    }
    cursor += wordGap - syllableGap
  }
  const total = Math.max(1.05, cursor + 0.14)
  const count = Math.ceil(total * sr)
  const samples = new Float32Array(count)
  let noiseState = hashText(code) | 1
  const noise = () => {
    noiseState = (Math.imul(noiseState, 1664525) + 1013904223) >>> 0
    return noiseState / 2147483648 - 1
  }
  for (const syllable of syllables) {
    const consonantStart = Math.floor(syllable.at * sr)
    const consonantCount = Math.floor(syllable.consonant * sr)
    for (let i = 0; i < consonantCount; i++) {
      const at = consonantStart + i
      if (at >= count) break
      const env = sin(PI * i / consonantCount) * 0.13
      samples[at] += noise() * env
    }
    const vowelStart = Math.floor((syllable.at + syllable.consonant) * sr)
    const vowelCount = Math.floor(syllable.length * sr)
    let phase = 0
    for (let i = 0; i < vowelCount; i++) {
      const at = vowelStart + i
      if (at >= count) break
      const u = i / vowelCount
      const env = Math.min(1, u / 0.14, (1 - u) / 0.22)
      const glide = syllable.accent
        ? 1.06 - 0.1 * u
        : 0.98 + 0.05 * u
      const f0 = syllable.f0 * glide * (1 + 0.012 * sin(tau * 5.1 * u))
      phase += tau * f0 / sr
      const t = i / sr
      const voiced = formantSample(t, f0, syllable.vowel[0], syllable.vowel[1])
      const buzz = 0.018 * sin(phase) * env
      samples[at] += (voiced * 0.5 + buzz) * env * (syllable.accent ? 1 : 0.86)
    }
  }
  // Speaker hiss tail and gentle limiter.
  let peak = 0
  for (let i = 0; i < count; i++) {
    const t = i / sr
    const tail = 0.006 * noise() * exp(-Math.max(0, t - total + 0.2) * 8)
    samples[i] += tail
    peak = max(peak, Math.abs(samples[i]))
  }
  const gain = peak ? 0.82 / peak : 1
  for (let i = 0; i < count; i++) {
    const t = i / sr
    const fadeIn = Math.min(1, t / 0.012)
    const fadeOut = Math.min(1, (total - t) / 0.05)
    samples[i] = 0.86 * Math.tanh(1.5 * samples[i] * gain) * fadeIn * Math.max(0, fadeOut)
  }
  return { samples, length: count / sr }
}

const parts = []
const cues = {}
let cursor = 0

for (const [index, greeting] of greetings.entries()) {
  const { samples, length } = renderGreeting(greeting.code, index)
  parts.push(Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength), Buffer.alloc(gap * 4))
  cues[greeting.code] = [Number((cursor / sr).toFixed(3)), Number(length.toFixed(3))]
  cursor += samples.length + gap
  console.log(`${greeting.code} synthesized ${cues[greeting.code][1]}s`)
}

const mix = Buffer.concat(parts)
const encoded = spawnSync('ffmpeg', [
  '-y', '-loglevel', 'error',
  '-f', 'f32le', '-ar', String(sr), '-ac', '1', '-i', '-',
  '-c:a', 'libopus', '-b:a', '64k', '-bitexact', 'src/app/greeter.ogg',
], { input: mix })
if (encoded.status !== 0) throw new Error(encoded.stderr?.toString() || 'ffmpeg encode failed')
writeFileSync(
  'src/app/greeter.json',
  '{\n' + Object.entries(cues).map(([code, cue]) => `  "${code}": [${cue.join(', ')}]`).join(',\n') + '\n}\n',
)

// Keep the Telegram/mobile copies in sync when the output folder exists.
mkdirSync('public/mobile/audio', { recursive: true })
for (const [extension, codec, rate] of [['ogg', 'libopus', '32k'], ['mp3', 'libmp3lame', '56k']]) {
  const mobile = spawnSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-i', 'src/app/greeter.ogg',
    '-ac', '1', '-ar', '24000', '-c:a', codec, '-b:a', rate,
    '-map_metadata', '-1', '-fflags', '+bitexact',
    `public/mobile/audio/greeter.${extension}`,
  ])
  if (mobile.status !== 0) throw new Error(mobile.stderr?.toString() || 'ffmpeg mobile encode failed')
}
console.log(`wrote src/app/greeter.ogg (${(mix.length / 4 / sr).toFixed(2)}s) and mobile copies`)
