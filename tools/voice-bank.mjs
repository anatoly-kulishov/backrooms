// Builds the pre-recorded greeter voice sprite.
// Needs Node with tsx (`node --import tsx`), uv (for uvx edge-tts), and FFmpeg (libopus).
// Voices come from Microsoft Edge neural TTS, then run through an old speaker chain.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { greetings } from '../src/level0/render/standee.ts'

const sr = 48000
const gap = Math.round(0.08 * sr)
const voices = {
  'en-US': 'en-US-JennyNeural',
  'es-ES': 'es-ES-ElviraNeural',
  'fr-FR': 'fr-FR-YvetteNeural',
  'de-DE': 'de-DE-TanjaNeural',
  'ru-RU': 'ru-RU-SvetlanaNeural',
  'pt-BR': 'pt-BR-FranciscaNeural',
  'it-IT': 'it-IT-IsabellaNeural',
  'pl-PL': 'pl-PL-ZofiaNeural',
  'tr-TR': 'tr-TR-EmelNeural',
  'ja-JP': 'ja-JP-NanamiNeural',
  'zh-CN': 'zh-CN-XiaoxiaoNeural',
  'ko-KR': 'ko-KR-SunHiNeural',
  'hi-IN': 'hi-IN-SwaraNeural',
  'ar-SA': 'ar-SA-ZariyahNeural',
}

// Cheap standee speaker: band-limited, slightly boxy mids, soft compression and
// short cardboard-room reflections. The voice itself stays natural.
const chain = [
  'silenceremove=start_periods=1:start_threshold=-45dB',
  'areverse',
  'silenceremove=start_periods=1:start_threshold=-45dB',
  'areverse',
  'highpass=f=180',
  'lowpass=f=4200',
  'equalizer=f=1500:t=q:w=1.1:g=2.5',
  'acompressor=threshold=-20dB:ratio=3:attack=5:release=120:makeup=2',
  'aecho=0.85:0.55:42|84:0.12|0.055',
  'alimiter=limit=0.92',
].join(',')

const wait = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options })
  if (result.error) throw result.error
  return result
}

const dir = mkdtempSync(join(tmpdir(), 'backrooms-voice-'))
const parts = []
const cues = {}
let cursor = 0

try {
  for (const greeting of greetings) {
    const voice = voices[greeting.code]
    if (!voice) throw new Error(`No voice mapped for ${greeting.code}`)
    const raw = join(dir, `${greeting.code}.mp3`)
    const pcmPath = join(dir, `${greeting.code}.f32`)
    let generated = false
    for (let attempt = 1; attempt <= 4 && !generated; attempt++) {
      const result = run('uvx', [
        'edge-tts',
        '--voice', voice,
        '--text', greeting.text,
        '--rate=+6%',
        '--write-media', raw,
      ])
      generated = result.status === 0
      if (!generated) wait(700 * attempt)
    }
    if (!generated) throw new Error(`edge-tts failed for ${greeting.code}`)
    const processed = run('ffmpeg', [
      '-y', '-loglevel', 'error', '-i', raw,
      '-af', chain,
      '-ac', '1', '-ar', String(sr), '-f', 'f32le', pcmPath,
    ])
    if (processed.status !== 0) throw new Error(`ffmpeg failed for ${greeting.code}: ${processed.stderr}`)
    const pcm = readFileSync(pcmPath)
    const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength)
    const length = pcm.length / 4
    if (!length) throw new Error(`Empty clip for ${greeting.code}`)
    const samples = new Float32Array(length)
    let peak = 0
    for (let i = 0; i < length; i++) {
      const value = view.getFloat32(i * 4, true)
      samples[i] = value
      peak = Math.max(peak, Math.abs(value))
    }
    const gain = peak ? 0.88 / peak : 1
    for (let i = 0; i < length; i++) samples[i] *= gain
    parts.push(Buffer.from(samples.buffer), Buffer.alloc(gap * 4))
    cues[greeting.code] = [Number((cursor / sr).toFixed(3)), Number((length / sr).toFixed(3))]
    cursor += length + gap
    console.log(`${greeting.code} ${voice} ${cues[greeting.code][1]}s`)
    wait(350)
  }

  const mix = Buffer.concat(parts)
  const encoded = spawnSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'f32le', '-ar', String(sr), '-ac', '1', '-i', '-',
    '-c:a', 'libopus', '-b:a', '64k', '-bitexact', 'src/app/audio/greeter.ogg',
  ], { input: mix })
  if (encoded.status !== 0) throw new Error(encoded.stderr?.toString() || 'ffmpeg encode failed')
  writeFileSync(
    'src/app/audio/greeter.json',
    '{\n' + Object.entries(cues).map(([code, cue]) => `  "${code}": [${cue.join(', ')}]`).join(',\n') + '\n}\n',
  )
  console.log(`wrote src/app/audio/greeter.ogg (${(mix.length / 4 / sr).toFixed(2)}s)`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
