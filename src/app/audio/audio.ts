import bank from './sounds.ogg?url'
import theme from './title.ogg?url'
import cues from './sounds.json'
import greeter from './greeter.ogg?url'
import greeterCues from './greeter.json'
import { spatial, type SoundPoint } from '../../shared/audio'
import type { Point } from '../../shared/types'
import { t } from '../content/i18n'
import { rememberSessionMute, sessionMuted } from './sound-preferences'
import { decodeBank } from './audio-bank'
import { audioPreferences, loadAudioPreferences } from './audio-prefs'

export type Cue = keyof typeof cues
export type DistantSound = 'scrape' | 'knock' | 'door' | 'buzz' | 'whisper' | 'chime'
type Location = SoundPoint
type Voice = {
  source: AudioBufferSourceNode
  filter: BiquadFilterNode
  level: GainNode
  stereo: StereoPannerNode
  position?: Location
  volume: number
  pan: number
  active: boolean
  occluded: boolean
}

function smooth(param: AudioParam, value: number, now: number, seconds = 0.024) {
  param.setTargetAtTime(value, now, seconds)
}

// Short, diffuse stereo reflections. The dry path keeps transients centered.
function reflections(ctx: AudioContext) {
  const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 0.82), ctx.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = ir.getChannelData(channel)
    let low = 0
    for (let i = Math.floor(ctx.sampleRate * 0.012); i < data.length; i++) {
      low += (Math.random() * 2 - 1 - low) * 0.46
      data[i] = low * Math.exp(-8.6 * i / ctx.sampleRate) * 0.063
    }
  }
  return new ConvolverNode(ctx, { buffer: ir, disableNormalization: true })
}

export class Mixer {
  private buffers = new Map<Cue, AudioBuffer>()
  private greeterBuffers = new Map<string, AudioBuffer>()
  private voices = new Set<Voice>()
  private defeatVoices = new Set<Voice>()
  private loops = new Map<string, Voice>()
  private speechVoice?: Voice
  private ctx?: AudioContext
  private master?: GainNode
  private input?: GainNode
  private wet?: GainNode
  private effectsGain?: GainNode
  private speechBus?: GainNode
  private speechGain?: GainNode
  private normalOut?: GainNode
  private monoOut?: GainNode
  private suspendTimer?: number
  private tailTimer?: number
  private tailing = false
  private playing = false
  private title = true
  private titleBuffer?: AudioBuffer
  private titleLoading = false
  private music?: { source: AudioBufferSourceNode; level: GainNode }
  private listener: Point = { x: 0, y: 1, z: 0 }
  private yaw = 0
  private noise?: AudioBuffer
  private beingStepFlip = -1
  private houndStepFlip = -1
  private slider = document.querySelector<HTMLInputElement>('#volume')!
  private controls = document.querySelector<HTMLElement>('.volume')!
  private toggle = document.querySelector<HTMLInputElement>('#sound-toggle')!
  private touchSound = document.querySelector<HTMLButtonElement>('[data-action="sound"]')
  private readout = document.querySelector<HTMLOutputElement>('#volume-label')!
  private previous = 80
  onMute?: (message: string) => void

  private readonly mobile: boolean
  private readonly telegram: boolean
  private wetNode?: ConvolverNode
  private minimal = false
  private hostActive = true
  private windowFocused = true
  private effects?: Promise<void>
  private speech?: Promise<void>

  constructor(options: { context?: AudioContext; mode?: 'telegram' | 'browser' } = {}) {
    this.telegram = options.mode === 'telegram'
    this.mobile = this.telegram || document.documentElement.classList.contains('touch')
    this.ctx = options.context
    loadAudioPreferences()
    // Keep the last audible level and the current tab's mute state separate.
    try {
      const saved = Number(localStorage.getItem('backrooms.volume'))
      if (saved > 0 && saved <= 100) this.previous = saved
    } catch { /* Storage is optional. */ }
    this.slider.valueAsNumber = sessionMuted() ? 0 : this.previous
    // The AudioContext is created lazily inside unlock() on the first gesture.
    if (!this.telegram) void this.titleMusic()
    this.slider.oninput = () => {
      if (this.title || !this.playing) this.unlock()
      if (this.title && this.slider.valueAsNumber > 0) void this.titleMusic()
      this.volume()
    }
    this.toggle.onchange = () => this.enable(this.toggle.checked)
    window.addEventListener('keydown', e => {
      if (e.code === 'KeyM' && e.shiftKey && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey)
        this.enable(!this.toggle.checked)
      else if (this.title && !e.repeat && e.target !== this.toggle) this.resumeTitle()
    })
    const label = this.toggle.closest('label')!
    const resumeTitle = (event: Event) => {
      if (this.title && !label.contains(event.target as Node)) this.resumeTitle()
    }
    window.addEventListener('pointerdown', resumeTitle)
    window.addEventListener('touchend', resumeTitle, { passive: true })
    document.addEventListener('visibilitychange', () => this.volume())
    document.addEventListener('backrooms:lang', () => this.volume())
    window.addEventListener('backrooms:audio-prefs', () => this.volume())
    window.addEventListener('blur', () => {
      this.windowFocused = false
      this.volume()
    })
    window.addEventListener('focus', () => {
      this.windowFocused = true
      this.volume()
    })
    this.volume()
  }

  /** A browser gesture may arrive before or after the theme was decoded. */
  private resumeTitle() {
    this.unlock()
    if (this.slider.valueAsNumber > 0) void this.titleMusic()
  }

  /** Creepy loop on splash/menu only. Stops on Enter so Level 0 stays quiet. */
  private async titleMusic() {
    const ctx = this.ctx
    if (!ctx || !this.master || this.music || this.titleLoading) return
    this.titleLoading = true
    try {
      let buffer = this.titleBuffer
      if (!buffer) {
        buffer = await decodeBank(ctx, 'title', theme, this.mobile)
        this.titleBuffer = buffer
      }
      if (!this.title || this.playing || this.music) return
      const level = new GainNode(ctx, { gain: 0 })
      const source = new AudioBufferSourceNode(ctx, { buffer, loop: true })
      source.connect(level).connect(this.master)
      this.music = { source, level }
      source.start()
      this.volume()
    } catch (error) {
      console.warn('Title music unavailable', error)
    } finally {
      this.titleLoading = false
    }
  }

  /** Return to the title menu and bring the theme back. */
  toTitle() {
    window.clearTimeout(this.tailTimer)
    this.tailTimer = undefined
    this.tailing = false
    this.playing = false
    this.title = true
    this.controls.hidden = false
    this.stopDefeat()
    if (this.ctx) {
      for (const voice of this.loops.values()) voice.active = false
      this.finishFrame()
    }
    this.unlock()
    void this.titleMusic()
    this.volume()
  }

  /** Telegram can deactivate a visible page, including its menu and defeat tail. */
  setHostActive(active: boolean) {
    this.hostActive = active
    this.volume()
    if (!active) {
      this.stopSpeech()
      void this.ctx?.suspend().catch(() => {})
    } else if (this.title && this.hostAudible()) {
      this.resumeTitle()
    }
  }

  private hostAudible() {
    return this.hostActive && this.windowFocused && !document.hidden
  }

  private volume() {
    const value = this.slider.valueAsNumber
    if (value) this.previous = value
    this.toggle.checked = value > 0
    rememberSessionMute(!this.toggle.checked)
    this.touchSound?.setAttribute('aria-pressed', value > 0 ? 'true' : 'false')
    this.readout.value = value ? value + '%' : t('off')
    this.slider.setAttribute('aria-valuetext', value ? value + '%' : t('off'))
    // Menu: title music. In-game: SFX only. Pause: silence.
    const menuMusic = this.title && !this.playing && !!this.music
    const live = this.hostAudible() && value > 0 && (this.playing || menuMusic || this.tailing)
    const now = this.ctx?.currentTime ?? 0
    if (this.ctx && this.master) {
      if (!live) {
        this.master.gain.cancelScheduledValues(now)
        this.master.gain.setValueAtTime(0, now)
      } else {
        smooth(this.master.gain, (value / 100) ** 1.5, now, 0.012)
      }
    }
    const prefs = audioPreferences()
    const channelGain = (raw: number) => (Math.max(0, Math.min(100, raw)) / 100) ** 1.5
    if (this.ctx && this.effectsGain) smooth(this.effectsGain.gain, channelGain(prefs.effects), now, 0.012)
    if (this.ctx && this.speechGain) smooth(this.speechGain.gain, channelGain(prefs.speech), now, 0.012)
    if (this.ctx && this.normalOut) smooth(this.normalOut.gain, prefs.mono ? 0 : 1, now, 0.012)
    if (this.ctx && this.monoOut) smooth(this.monoOut.gain, prefs.mono ? 1 : 0, now, 0.012)
    if (this.music && this.ctx) {
      if (menuMusic && value > 0 && this.hostAudible()) {
        smooth(this.music.level.gain, 0.4 * channelGain(prefs.music), now, 0.35)
      } else {
        this.music.level.gain.cancelScheduledValues(now)
        this.music.level.gain.setValueAtTime(0, now)
      }
    }
    try {
      localStorage.setItem('backrooms.volume', String(this.previous))
    } catch { /* Private browsing. */ }
  }

  private enable(enabled: boolean) {
    if (this.title) this.unlock()
    // Mute must always win, even while the AudioContext is still suspended.
    if (enabled && this.title) void this.titleMusic()
    this.slider.valueAsNumber = enabled ? (this.previous || 80) : 0
    this.volume()
    if (this.playing) {
      this.onMute?.(
        this.slider.valueAsNumber ? `${t('soundVolume')} ${this.readout.value}` : t('soundMuted'),
      )
    }
  }

  private sliceCues(decoder: BaseAudioContext, pcm: AudioBuffer, table: Record<string, number[]>) {
    const clips = new Map<string, AudioBuffer>()
    // Independent buffers let loops wrap exactly at the sample seam.
    for (const [name, [start, length]] of Object.entries(table)) {
      const clip = decoder.createBuffer(1, Math.round(length * pcm.sampleRate), pcm.sampleRate)
      pcm.copyFromChannel(clip.getChannelData(0), 0, Math.round(start * pcm.sampleRate))
      clips.set(name, clip)
    }
    return clips
  }

  async load() {
    await (this.effects ??= this.loadEffects())
    if (!this.telegram) await (this.speech ??= this.loadSpeech())
  }

  /** Disable the reflection convolution on the lowest profile. */
  setMinimal(on: boolean) {
    this.minimal = on
    if (!on || !this.wetNode) return
    this.input?.disconnect(this.wetNode)
    this.wetNode.disconnect()
    this.wetNode = undefined
  }

  /** Decode greeter speech only when the device is idle, off the load path. */
  warmSpeech(delay = 2500) {
    if (this.telegram || this.speech) return
    const start = () => {
      this.speech ??= this.loadSpeech()
    }
    const idle = (window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number
    }).requestIdleCallback
    if (typeof idle === 'function') idle(start, { timeout: delay + 4000 })
    else window.setTimeout(start, delay)
  }

  private async loadEffects() {
    try {
      const decoder = new OfflineAudioContext(1, 1, this.mobile ? 24000 : 48000)
      const pcm = await decodeBank(decoder, 'sounds', bank, this.mobile)
      this.sliceCues(decoder, pcm, cues).forEach((clip, name) => this.buffers.set(name as Cue, clip))
    } catch (error) {
      console.warn('Playing without sound', error)
    }
  }

  private async loadSpeech() {
    try {
      const decoder = new OfflineAudioContext(1, 1, this.mobile ? 24000 : 48000)
      const pcm = await decodeBank(decoder, 'greeter', greeter, this.mobile)
      this.greeterBuffers = this.sliceCues(decoder, pcm, greeterCues)
    } catch (error) {
      console.warn('Greeter voices unavailable', error)
    }
  }

  // Browsers may keep the title suspended until the first user gesture.
  unlock() {
    window.clearTimeout(this.suspendTimer)
    try {
      if (!this.input) {
        const ctx = this.ctx ?? new AudioContext({ latencyHint: 'interactive' })
        const input = ctx.createGain()
        const master = new GainNode(ctx, { gain: 0 })
        const wet = new GainNode(ctx, { gain: 0.13 })
        const effectsGain = new GainNode(ctx, { gain: 1 })
        const speechBus = ctx.createGain()
        const speechGain = new GainNode(ctx, { gain: 1 })
        const compressor = new DynamicsCompressorNode(ctx, {
          threshold: -10, knee: 8, ratio: 8, attack: 0.003, release: 0.17,
        })
        const warmth = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 3100, gain: -3 })
        input.connect(effectsGain)
        if (!this.minimal) {
          const wetNode = reflections(ctx)
          this.wetNode = wetNode
          input.connect(wetNode).connect(wet).connect(effectsGain)
        }
        effectsGain.connect(warmth).connect(compressor).connect(new GainNode(ctx, { gain: 0.66 })).connect(master)
        speechBus.connect(speechGain).connect(compressor)
        const normalOut = new GainNode(ctx, { gain: 1 })
        const monoOut = new GainNode(ctx, {
          gain: 0,
          channelCount: 1,
          channelCountMode: 'explicit',
          channelInterpretation: 'speakers',
        })
        // Brickwall limiter after Master keeps stacked cues and speech peaks under -1 dBFS.
        const limiter = new DynamicsCompressorNode(ctx, {
          threshold: -1, knee: 0, ratio: 20, attack: 0.001, release: 0.05,
        })
        master.connect(limiter)
        limiter.connect(normalOut).connect(ctx.destination)
        limiter.connect(monoOut).connect(ctx.destination)
        this.ctx = ctx
        this.input = input
        this.master = master
        this.wet = wet
        this.effectsGain = effectsGain
        this.speechBus = speechBus
        this.speechGain = speechGain
        this.normalOut = normalOut
        this.monoOut = monoOut
      }
      if (this.hostActive && this.ctx && this.ctx.state !== 'running')
        void this.ctx.resume().catch(error => console.warn('Audio suspended', error))
      this.volume()
    } catch (error) {
      console.warn('Audio output unavailable', error)
    }
  }

  play(active: boolean, tailMs = 0) {
    window.clearTimeout(this.tailTimer)
    this.tailTimer = undefined
    if (active) {
      if (this.telegram) this.speech ??= this.loadSpeech()
      this.tailing = false
      this.stopDefeat()
    }
    if (active && this.title) {
      this.title = false
      this.unlock()
      // Kill menu music so Level 0 is only hum / steps / pulse.
      if (this.ctx && this.music) {
        const now = this.ctx.currentTime
        this.music.level.gain.cancelScheduledValues(now)
        this.music.level.gain.setValueAtTime(0, now)
        this.music.source.stop(now + 0.05)
        this.music = undefined
      }
    }
    // Volume sits in the menu: show on title and pause, hide only while playing.
    this.controls.hidden = active
    this.playing = active
    if (!active && this.ctx && !this.title) {
      for (const voice of this.loops.values()) voice.active = false
      this.finishFrame()
    }
    if (!active && !this.title && tailMs > 0) {
      this.tailing = true
      window.clearTimeout(this.suspendTimer)
      this.tailTimer = window.setTimeout(() => {
        this.tailing = false
        this.tailTimer = undefined
        this.volume()
        if (!this.playing) void this.ctx?.suspend()
      }, tailMs)
    } else if (!active) {
      this.tailing = false
    }
    this.volume()
    if (!active && this.ctx && !this.title && !this.tailing) {
      window.clearTimeout(this.suspendTimer)
      this.suspendTimer = window.setTimeout(() => {
        if (!this.playing) void this.ctx?.suspend()
      }, 80)
    }
  }

  listen(listener: Point, yaw: number, wetGain = 0.14) {
    this.listener = listener
    this.yaw = yaw
    if (this.ctx && this.wet) {
      smooth(this.wet.gain, wetGain, this.ctx.currentTime, 0.12)
    }
  }

  private place(voice: Voice, initial: boolean) {
    const { level, stereo, filter, position, volume, pan, occluded } = voice
    const location = position && spatial(this.listener, this.yaw, position)
    const gain = volume * (location?.gain ?? 1) * (occluded ? 0.72 : 1)
    const balance = location?.pan ?? pan
    const cutoff = occluded ? 620 : 22000
    if (initial) {
      level.gain.value = voice.source.loop ? 0 : gain
      stereo.pan.value = balance
      filter.frequency.value = cutoff
    } else {
      const now = level.context.currentTime
      smooth(level.gain, gain, now)
      smooth(stereo.pan, balance, now)
      smooth(filter.frequency, cutoff, now, 0.06)
    }
  }

  private start(
    name: Cue,
    loop: boolean,
    volume: number,
    rate: number,
    position?: Location,
    pan = 0,
    occluded = false,
  ) {
    const ctx = this.ctx, buffer = this.buffers.get(name)
    if (!ctx || !buffer || !this.playing || !this.input) return
    const source = new AudioBufferSourceNode(ctx, { buffer, loop, playbackRate: rate })
    const filter = new BiquadFilterNode(ctx, {
      type: 'lowpass',
      frequency: occluded ? 620 : 22000,
      Q: 0.4,
    })
    const level = ctx.createGain(), stereo = ctx.createStereoPanner()
    const voice = { source, filter, stereo, level, volume, position, pan, active: true, occluded }
    source.connect(filter).connect(level).connect(stereo).connect(this.input)
    this.place(voice, true)
    this.voices.add(voice)
    source.onended = () => {
      this.voices.delete(voice)
      this.defeatVoices.delete(voice)
      filter.disconnect()
      stereo.disconnect()
    }
    source.start()
    return voice
  }

  cue(name: Cue, volume: number, rate = 1, position?: Location, pan = 0, occluded = false) {
    if (position && !spatial(this.listener, this.yaw, position).gain) return
    this.start(name, false, volume, rate, position, pan, occluded)
  }

  /** Start a cue that belongs to the defeat tail and can be cancelled on retry or title return. */
  cueDefeat(name: Cue, volume: number, rate = 1) {
    const voice = this.start(name, false, volume, rate)
    if (voice) this.defeatVoices.add(voice)
  }

  /** Fade out defeat cues quickly so they never stack on a new run or the menu theme. */
  stopDefeat(fadeMs = 40) {
    if (!this.defeatVoices.size) return
    const ctx = this.ctx
    const fade = Math.max(0, fadeMs) / 1000
    for (const voice of this.defeatVoices) {
      this.defeatVoices.delete(voice)
      this.voices.delete(voice)
      try {
        if (ctx && fade > 0) {
          const now = ctx.currentTime
          const gain = voice.level.gain
          gain.cancelScheduledValues(now)
          gain.setValueAtTime(gain.value, now)
          gain.linearRampToValueAtTime(0, now + fade)
          voice.source.stop(now + fade + 0.01)
        } else {
          voice.source.stop()
        }
      } catch { /* already stopped */ }
    }
  }

  /** True while game audio is actively audible (not paused, muted or hidden). */
  get audible() {
    return this.hostAudible() && this.playing && !this.title && this.slider.valueAsNumber > 0
  }

  /**
   * Speech gain inside the mixer. The shared volume slider already scales
   * master gain, so scaling here too would make voices fade faster than SFX.
   */
  get speechVolume() {
    return 1
  }

  /** Play a recorded greeter line. Returns its clip length in seconds. */
  speak(code: string, volume: number, position?: Location, occluded = false) {
    this.stopSpeech()
    const ctx = this.ctx, buffer = this.greeterBuffers.get(code)
    if (!ctx || !buffer) return 0
    if (!this.playing || !this.input || volume <= 0.001) return buffer.duration
    if (position && spatial(this.listener, this.yaw, position).gain * volume < 0.001) {
      return buffer.duration
    }
    const source = new AudioBufferSourceNode(ctx, { buffer })
    const filter = new BiquadFilterNode(ctx, {
      type: 'lowpass',
      frequency: occluded ? 620 : 22000,
      Q: 0.4,
    })
    const level = ctx.createGain(), stereo = ctx.createStereoPanner()
    const voice = { source, filter, stereo, level, volume, position, pan: 0, active: true, occluded }
    source.connect(filter).connect(level).connect(stereo).connect(this.speechBus ?? this.input)
    this.place(voice, true)
    this.voices.add(voice)
    this.speechVoice = voice
    source.onended = () => {
      if (this.speechVoice === voice) this.speechVoice = undefined
      this.voices.delete(voice)
      filter.disconnect()
      stereo.disconnect()
    }
    source.start()
    return buffer.duration
  }

  stopSpeech() {
    const voice = this.speechVoice
    if (!voice) return
    this.speechVoice = undefined
    try { voice.source.stop() } catch { /* already stopped */ }
  }

  private noiseBuffer(ctx: AudioContext) {
    if (!this.noise) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      this.noise = buffer
    }
    return this.noise
  }

  /** Synthesized far-off Level 0 cues: something moves where the player cannot see it. */
  distant(kind: DistantSound, volume: number, pan = 0) {
    const ctx = this.ctx, input = this.input
    if (!ctx || !input || !this.playing || volume < 0.001) return
    const now = ctx.currentTime
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.max(-0.9, Math.min(0.9, pan))
    panner.connect(input)
    const master = ctx.createGain()
    master.gain.value = volume
    master.connect(panner)

    const noise = (
      start: number,
      duration: number,
      type: BiquadFilterType,
      frequency: number,
      q: number,
      peak: number,
      attack: number,
      release: number,
      sweepTo?: number,
    ) => {
      const source = new AudioBufferSourceNode(ctx, { buffer: this.noiseBuffer(ctx), loop: true })
      const filter = ctx.createBiquadFilter()
      filter.type = type
      filter.Q.value = q
      filter.frequency.setValueAtTime(frequency, now + start)
      if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, now + start + duration)
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, now + start)
      env.gain.exponentialRampToValueAtTime(peak, now + start + attack)
      env.gain.setValueAtTime(peak, now + start + Math.max(attack, duration - release))
      env.gain.exponentialRampToValueAtTime(0.0001, now + start + duration)
      source.connect(filter).connect(env).connect(master)
      source.start(now + start)
      source.stop(now + start + duration + 0.05)
    }

    const tone = (
      type: OscillatorType,
      frequency: number,
      start: number,
      duration: number,
      peak: number,
      endFrequency = frequency,
    ) => {
      const osc = ctx.createOscillator()
      osc.type = type
      osc.frequency.setValueAtTime(frequency, now + start)
      if (endFrequency !== frequency) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + start + duration)
      }
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, now + start)
      env.gain.exponentialRampToValueAtTime(peak, now + start + 0.012)
      env.gain.exponentialRampToValueAtTime(0.0001, now + start + duration)
      osc.connect(env).connect(master)
      osc.start(now + start)
      osc.stop(now + start + duration + 0.03)
    }

    if (kind === 'scrape') {
      noise(0, 0.95, 'bandpass', 380, 1.2, 0.55, 0.06, 0.35, 150)
      tone('sawtooth', 68, 0.08, 0.45, 0.12, 52)
    } else if (kind === 'knock') {
      tone('sine', 76, 0, 0.22, 0.8, 48)
      tone('sine', 64, 0.19, 0.25, 0.55, 42)
      noise(0.01, 0.12, 'lowpass', 420, 0.7, 0.35, 0.004, 0.08)
    } else if (kind === 'door') {
      tone('sine', 88, 0, 0.35, 0.65, 38)
      noise(0, 0.45, 'bandpass', 240, 1.0, 0.45, 0.01, 0.22, 120)
      noise(0.05, 0.18, 'bandpass', 2100, 2.2, 0.12, 0.01, 0.12)
    } else if (kind === 'buzz') {
      tone('sawtooth', 118, 0, 0.42, 0.28, 114)
      noise(0, 0.32, 'bandpass', 2600, 3.5, 0.16, 0.005, 0.12)
      noise(0.18, 0.14, 'bandpass', 3100, 4.2, 0.1, 0.005, 0.08)
    } else if (kind === 'whisper') {
      noise(0, 1.15, 'bandpass', 1050, 1.9, 0.34, 0.32, 0.45, 720)
      noise(0.2, 0.72, 'bandpass', 1850, 2.6, 0.16, 0.2, 0.3, 1350)
    } else if (kind === 'chime') {
      tone('sine', 659, 0, 0.75, 0.48, 655)
      tone('sine', 523, 0.42, 0.95, 0.38, 520)
      tone('triangle', 1318, 0, 0.35, 0.08, 1310)
    }
  }

  /** Low, wet growl and ragged breath from the Being when it is close. */
  breath(position: SoundPoint, intensity = 1, occluded = false) {
    const ctx = this.ctx, input = this.input
    if (!ctx || !input || !this.playing || intensity < 0.01) return
    const { gain, pan } = spatial(this.listener, this.yaw, position)
    const volume = gain * intensity * 1.35
    if (volume < 0.006) return
    const now = ctx.currentTime
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.max(-0.9, Math.min(0.9, pan))
    panner.connect(input)
    const master = ctx.createGain()
    master.gain.value = Math.min(0.85, volume) * (occluded ? 0.72 : 1)
    const wall = new BiquadFilterNode(ctx, {
      type: 'lowpass',
      frequency: occluded ? 520 : 20000,
      Q: 0.4,
    })
    master.connect(wall).connect(panner)
    const source = new AudioBufferSourceNode(ctx, { buffer: this.noiseBuffer(ctx), loop: true })
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 1.1
    filter.frequency.setValueAtTime(210, now)
    filter.frequency.exponentialRampToValueAtTime(540, now + 0.34)
    filter.frequency.exponentialRampToValueAtTime(150, now + 1.0)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, now)
    env.gain.exponentialRampToValueAtTime(0.55, now + 0.28)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.08)
    source.connect(filter).connect(env).connect(master)
    source.start(now)
    source.stop(now + 1.15)

    const growl = ctx.createOscillator()
    growl.type = 'sawtooth'
    growl.frequency.setValueAtTime(58, now)
    growl.frequency.exponentialRampToValueAtTime(41, now + 0.55)
    growl.frequency.exponentialRampToValueAtTime(31, now + 1.05)
    const growlFilter = ctx.createBiquadFilter()
    growlFilter.type = 'lowpass'
    growlFilter.frequency.value = 260
    growlFilter.Q.value = 2.4
    const growlEnv = ctx.createGain()
    growlEnv.gain.setValueAtTime(0.0001, now)
    growlEnv.gain.exponentialRampToValueAtTime(0.5, now + 0.16)
    growlEnv.gain.exponentialRampToValueAtTime(0.0001, now + 1.04)
    growl.connect(growlFilter).connect(growlEnv).connect(master)
    growl.start(now)
    growl.stop(now + 1.08)

    const rasp = ctx.createBufferSource()
    rasp.buffer = this.noiseBuffer(ctx)
    rasp.loop = true
    const raspFilter = ctx.createBiquadFilter()
    raspFilter.type = 'bandpass'
    raspFilter.Q.value = 2.8
    raspFilter.frequency.setValueAtTime(760, now + 0.12)
    raspFilter.frequency.exponentialRampToValueAtTime(430, now + 0.88)
    const raspEnv = ctx.createGain()
    raspEnv.gain.setValueAtTime(0.0001, now + 0.12)
    raspEnv.gain.exponentialRampToValueAtTime(0.24, now + 0.3)
    raspEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.92)
    rasp.connect(raspFilter).connect(raspEnv).connect(master)
    rasp.start(now + 0.12)
    rasp.stop(now + 0.96)

    source.onended = () => {
      for (const node of [source, filter, env, growl, growlFilter, growlEnv, rasp, raspFilter, raspEnv, wall, master, panner]) {
        node.disconnect()
      }
    }
  }

  /** A sharp two-note whistle: the Being calls the hound into the low passage. */
  beingWhistle(position: SoundPoint, intensity = 1, occluded = false) {
    const ctx = this.ctx, input = this.input
    if (!ctx || !input || !this.playing || intensity < 0.01) return
    const { gain, pan } = spatial(this.listener, this.yaw, position)
    const volume = Math.min(0.95, gain ** 0.72 * intensity * 1.25) * (occluded ? 0.68 : 1)
    if (volume < 0.006) return
    const now = ctx.currentTime
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.max(-0.9, Math.min(0.9, pan))
    panner.connect(input)
    const master = ctx.createGain()
    master.gain.setValueAtTime(volume, now)
    const wall = ctx.createBiquadFilter()
    wall.type = 'lowpass'
    wall.frequency.value = occluded ? 900 : 17000
    wall.Q.value = 0.4
    master.connect(wall).connect(panner)
    const cleanup: AudioNode[] = [master, wall, panner]

    const duration = 0.72
    const vibrato = ctx.createOscillator()
    vibrato.type = 'sine'
    vibrato.frequency.value = 7.4
    const vibratoGain = ctx.createGain()
    vibratoGain.gain.value = 34
    vibrato.connect(vibratoGain)
    vibrato.start(now)
    vibrato.stop(now + duration + 0.05)
    cleanup.push(vibrato, vibratoGain)

    let lastVoice: OscillatorNode | undefined
    const note = (
      type: OscillatorType,
      from: number,
      peak: number,
      to: number,
      start: number,
      length: number,
      level: number,
    ) => {
      const osc = ctx.createOscillator()
      osc.type = type
      osc.frequency.setValueAtTime(from, now + start)
      osc.frequency.exponentialRampToValueAtTime(peak, now + start + length * 0.32)
      osc.frequency.exponentialRampToValueAtTime(to, now + start + length)
      vibratoGain.connect(osc.frequency)
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, now + start)
      env.gain.exponentialRampToValueAtTime(level, now + start + 0.025)
      env.gain.setValueAtTime(level, now + start + length * 0.68)
      env.gain.exponentialRampToValueAtTime(0.0001, now + start + length)
      osc.connect(env).connect(master)
      osc.start(now + start)
      osc.stop(now + start + length + 0.03)
      cleanup.push(osc, env)
      lastVoice = osc
    }
    note('sine', 1180, 1620, 1380, 0, 0.3, 0.66)
    note('triangle', 1590, 1760, 1060, 0.27, 0.42, 0.34)
    note('sine', 2360, 3240, 2760, 0, 0.3, 0.11)

    const air = ctx.createBufferSource()
    air.buffer = this.noiseBuffer(ctx)
    air.loop = true
    const airFilter = ctx.createBiquadFilter()
    airFilter.type = 'bandpass'
    airFilter.Q.value = 7
    airFilter.frequency.setValueAtTime(2400, now)
    airFilter.frequency.linearRampToValueAtTime(2800, now + 0.6)
    const airEnv = ctx.createGain()
    airEnv.gain.setValueAtTime(0.0001, now)
    airEnv.gain.exponentialRampToValueAtTime(0.13, now + 0.05)
    airEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.68)
    air.connect(airFilter).connect(airEnv).connect(master)
    air.start(now)
    air.stop(now + duration + 0.03)
    cleanup.push(air, airFilter, airEnv)

    if (lastVoice) {
      ;(lastVoice as OscillatorNode).onended = () => {
        for (const node of cleanup) node.disconnect()
      }
    }
  }

  /** Guttural hound growl or snarl: throat rumble, modulation and a wet rasp. */
  houndGrowl(position: SoundPoint, intensity = 1, snarl = false, occluded = false) {
    const ctx = this.ctx, input = this.input
    if (!ctx || !input || !this.playing || intensity < 0.01) return
    const { gain, pan } = spatial(this.listener, this.yaw, position)
    const volume = Math.min(0.95, gain ** 0.72 * intensity * 1.5) * (occluded ? 0.72 : 1)
    if (volume < 0.006) return
    const now = ctx.currentTime
    const duration = snarl ? 0.46 : 0.9
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.max(-0.9, Math.min(0.9, pan))
    panner.connect(input)
    const master = ctx.createGain()
    master.gain.setValueAtTime(volume, now)
    const wall = new BiquadFilterNode(ctx, {
      type: 'lowpass',
      frequency: occluded ? 560 : 18000,
      Q: 0.5,
    })
    master.connect(wall).connect(panner)

    const cleanup: AudioNode[] = [master, wall, panner]

    const throat = ctx.createGain()
    const tremolo = ctx.createGain()
    tremolo.gain.value = 0.52
    const lfo = ctx.createOscillator()
    lfo.type = 'sine'
    lfo.frequency.setValueAtTime(snarl ? 27 : 18, now)
    lfo.frequency.linearRampToValueAtTime(snarl ? 21 : 14, now + duration)
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 0.48
    lfo.connect(lfoGain).connect(tremolo.gain)
    const throatFilter = ctx.createBiquadFilter()
    throatFilter.type = 'lowpass'
    throatFilter.Q.value = 3.4
    throatFilter.frequency.setValueAtTime(snarl ? 620 : 330, now)
    throatFilter.frequency.exponentialRampToValueAtTime(snarl ? 320 : 210, now + duration)
    const shaper = ctx.createWaveShaper()
    const curve = new Float32Array(256)
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1
      curve[i] = Math.tanh(x * 3.2)
    }
    shaper.curve = curve
    const throatEnv = ctx.createGain()
    throatEnv.gain.setValueAtTime(0.0001, now)
    throatEnv.gain.exponentialRampToValueAtTime(snarl ? 0.78 : 0.58, now + (snarl ? 0.025 : 0.07))
    throatEnv.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    const osc = (type: OscillatorType, from: number, mid: number, to: number, level: number, detune = 0) => {
      const voice = ctx.createOscillator()
      voice.type = type
      voice.detune.value = detune
      voice.frequency.setValueAtTime(from, now)
      voice.frequency.exponentialRampToValueAtTime(mid, now + duration * 0.22)
      voice.frequency.exponentialRampToValueAtTime(to, now + duration)
      const levelNode = ctx.createGain()
      levelNode.gain.value = level
      voice.connect(levelNode).connect(throat)
      voice.start(now)
      voice.stop(now + duration + 0.04)
      cleanup.push(voice, levelNode)
    }
    osc('sawtooth', snarl ? 104 : 72, snarl ? 128 : 84, snarl ? 54 : 46, 0.55)
    osc('square', snarl ? 52 : 36, snarl ? 66 : 42, snarl ? 33 : 27, 0.34, 8)
    osc('sawtooth', snarl ? 208 : 145, snarl ? 176 : 120, snarl ? 86 : 68, 0.12, -11)
    throat.connect(throatFilter).connect(shaper).connect(tremolo).connect(throatEnv).connect(master)
    lfo.start(now)
    lfo.stop(now + duration + 0.05)
    cleanup.push(throat, tremolo, lfo, lfoGain, throatFilter, shaper, throatEnv)

    const rasp = ctx.createBufferSource()
    rasp.buffer = this.noiseBuffer(ctx)
    rasp.loop = true
    const raspFilter = ctx.createBiquadFilter()
    raspFilter.type = 'bandpass'
    raspFilter.Q.value = snarl ? 2.3 : 1.7
    raspFilter.frequency.setValueAtTime(snarl ? 1500 : 760, now)
    raspFilter.frequency.exponentialRampToValueAtTime(snarl ? 520 : 310, now + duration)
    const raspEnv = ctx.createGain()
    raspEnv.gain.setValueAtTime(0.0001, now)
    raspEnv.gain.exponentialRampToValueAtTime(snarl ? 0.48 : 0.26, now + (snarl ? 0.015 : 0.1))
    raspEnv.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    rasp.connect(raspFilter).connect(raspEnv).connect(master)
    rasp.start(now)
    rasp.stop(now + duration + 0.04)
    cleanup.push(rasp, raspFilter, raspEnv)

    const sub = ctx.createOscillator()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(snarl ? 94 : 68, now)
    sub.frequency.exponentialRampToValueAtTime(snarl ? 44 : 35, now + duration * 0.8)
    const subEnv = ctx.createGain()
    subEnv.gain.setValueAtTime(0.0001, now)
    subEnv.gain.exponentialRampToValueAtTime(0.45, now + 0.02)
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.9)
    sub.connect(subEnv).connect(master)
    sub.start(now)
    sub.stop(now + duration + 0.02)
    cleanup.push(sub, subEnv)

    if (snarl) {
      const bark = ctx.createBufferSource()
      bark.buffer = this.noiseBuffer(ctx)
      bark.loop = true
      const barkFilter = ctx.createBiquadFilter()
      barkFilter.type = 'bandpass'
      barkFilter.Q.value = 1.1
      barkFilter.frequency.setValueAtTime(2300, now)
      barkFilter.frequency.exponentialRampToValueAtTime(680, now + 0.2)
      const barkEnv = ctx.createGain()
      barkEnv.gain.setValueAtTime(0.0001, now)
      barkEnv.gain.exponentialRampToValueAtTime(0.4, now + 0.008)
      barkEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.22)
      bark.connect(barkFilter).connect(barkEnv).connect(master)
      bark.start(now)
      bark.stop(now + 0.25)
      cleanup.push(bark, barkFilter, barkEnv)
    }

    rasp.onended = () => {
      for (const node of cleanup) node.disconnect()
    }
  }

  /** Descending scream and sub-bass hit when the Being spots or strikes the player. */
  beingShriek(position: SoundPoint, intensity = 1, occluded = false, minGain = 0) {
    const ctx = this.ctx, input = this.input
    if (!ctx || !input || !this.playing || intensity < 0.01) return
    const { gain, pan } = spatial(this.listener, this.yaw, position)
    // At the edge of vision spatial gain reaches zero. Keep the initial alert audible.
    const volume = Math.max(minGain, gain) * intensity * 1.7
    if (volume < 0.008) return
    const now = ctx.currentTime
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.max(-0.9, Math.min(0.9, pan))
    panner.connect(input)
    const master = ctx.createGain()
    master.gain.value = Math.min(0.95, volume) * (occluded ? 0.72 : 1)
    const wall = new BiquadFilterNode(ctx, {
      type: 'lowpass',
      frequency: occluded ? 620 : 19000,
      Q: 0.5,
    })
    master.connect(wall).connect(panner)

    const voice = (type: OscillatorType, startFreq: number, midFreq: number, endFreq: number, peak: number, start: number, duration: number) => {
      const osc = ctx.createOscillator()
      osc.type = type
      osc.frequency.setValueAtTime(startFreq, now + start)
      osc.frequency.exponentialRampToValueAtTime(midFreq, now + start + duration * 0.28)
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + start + duration)
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.setValueAtTime(2400, now + start)
      filter.frequency.exponentialRampToValueAtTime(420, now + start + duration)
      filter.Q.value = 2.2
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, now + start)
      env.gain.exponentialRampToValueAtTime(peak, now + start + 0.035)
      env.gain.exponentialRampToValueAtTime(peak * 0.62, now + start + duration * 0.45)
      env.gain.exponentialRampToValueAtTime(0.0001, now + start + duration)
      osc.connect(filter).connect(env).connect(master)
      osc.start(now + start)
      osc.stop(now + start + duration + 0.03)
    }
    voice('sawtooth', 390, 560, 105, 0.42, 0, 1.05)
    voice('square', 196, 280, 62, 0.22, 0.015, 0.92)
    voice('triangle', 82, 64, 29, 0.75, 0, 0.72)

    const hiss = ctx.createBufferSource()
    hiss.buffer = this.noiseBuffer(ctx)
    hiss.loop = true
    const hissFilter = ctx.createBiquadFilter()
    hissFilter.type = 'bandpass'
    hissFilter.Q.value = 1.4
    hissFilter.frequency.setValueAtTime(1650, now)
    hissFilter.frequency.exponentialRampToValueAtTime(360, now + 0.85)
    const hissEnv = ctx.createGain()
    hissEnv.gain.setValueAtTime(0.0001, now)
    hissEnv.gain.exponentialRampToValueAtTime(0.5, now + 0.028)
    hissEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.9)
    hiss.connect(hissFilter).connect(hissEnv).connect(master)
    hiss.start(now)
    hiss.stop(now + 0.94)
    hiss.onended = () => {
      hiss.disconnect()
      hissFilter.disconnect()
      hissEnv.disconnect()
      wall.disconnect()
      master.disconnect()
      panner.disconnect()
    }
  }

  /** Dry crunch and metallic ring for Being footsteps, distinct from player carpet. */
  beingStep(position: SoundPoint, intensity = 1, chasing = false, occluded = false) {
    const ctx = this.ctx, input = this.input
    if (!ctx || !input || !this.playing || intensity < 0.01) return
    const { gain, pan } = spatial(this.listener, this.yaw, position)
    // Ease distance falloff so approaching footsteps stand out without raising the close-up peak.
    const volume = Math.min(0.8, gain ** 0.8 * intensity * 1.35) * (occluded ? 0.72 : 1)
    if (volume < 0.006) return
    const now = ctx.currentTime
    const flip = this.beingStepFlip = -this.beingStepFlip
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.max(-0.9, Math.min(0.9, pan + flip * 0.11))
    const master = ctx.createGain()
    master.gain.value = volume * (flip > 0 ? 1 : 0.9)
    const wall = new BiquadFilterNode(ctx, {
      type: 'lowpass',
      frequency: occluded ? 540 : 22000,
      Q: 0.4,
    })
    master.connect(wall).connect(panner)
    panner.connect(input)
    const burst = (start: number, duration: number, peak: number, frequency: number) => {
      const source = new AudioBufferSourceNode(ctx, { buffer: this.noiseBuffer(ctx), loop: true })
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = 1.35
      filter.frequency.setValueAtTime(frequency, now + start)
      filter.frequency.exponentialRampToValueAtTime(frequency * 0.62, now + start + duration)
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, now + start)
      env.gain.exponentialRampToValueAtTime(peak, now + start + 0.008)
      env.gain.exponentialRampToValueAtTime(0.0001, now + start + duration)
      source.connect(filter).connect(env).connect(master)
      source.start(now + start)
      source.stop(now + start + duration + 0.03)
    }
    burst(0, 0.13, 0.72, (chasing ? 1850 : 1450) * (0.94 + Math.random() * 0.12))
    burst(0.045, 0.09, 0.36, 3100)
    // Damped carpet tear under the heel plant, then a dry bony scrape as the foot rolls.
    burst(0.008, 0.2, 0.24, 540)
    burst(0.075, 0.11, 0.2, 2500)
    const ring = ctx.createOscillator()
    ring.type = 'triangle'
    ring.frequency.setValueAtTime((chasing ? 430 : 360) * (flip > 0 ? 1.04 : 0.96), now)
    ring.frequency.exponentialRampToValueAtTime(chasing ? 245 : 210, now + 0.14)
    const ringGain = ctx.createGain()
    ringGain.gain.setValueAtTime(0.0001, now)
    ringGain.gain.exponentialRampToValueAtTime(0.22, now + 0.006)
    ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16)
    ring.connect(ringGain).connect(master)
    ring.start(now)
    ring.stop(now + 0.18)
    const thud = ctx.createOscillator()
    thud.type = 'sine'
    thud.frequency.setValueAtTime(chasing ? 82 : 68, now)
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.16)
    const thudGain = ctx.createGain()
    thudGain.gain.setValueAtTime(0.0001, now)
    thudGain.gain.exponentialRampToValueAtTime(0.78, now + 0.012)
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24)
    thud.connect(thudGain).connect(master)
    thud.start(now)
    thud.stop(now + 0.26)
    const weight = ctx.createOscillator()
    weight.type = 'sine'
    weight.frequency.setValueAtTime(chasing ? 58 : 49, now)
    weight.frequency.exponentialRampToValueAtTime(31, now + 0.3)
    const weightGain = ctx.createGain()
    weightGain.gain.setValueAtTime(0.0001, now)
    weightGain.gain.exponentialRampToValueAtTime(0.42, now + 0.024)
    weightGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34)
    weight.connect(weightGain).connect(master)
    weight.start(now)
    weight.stop(now + 0.36)
  }

  /** Padded paw thump and claw tick for a hound, dry on carpet and clinking on metal. */
  houndStep(position: SoundPoint, intensity = 1, hard = false, occluded = false) {
    const ctx = this.ctx, input = this.input
    if (!ctx || !input || !this.playing || intensity < 0.01) return
    const { gain, pan } = spatial(this.listener, this.yaw, position)
    const volume = Math.min(0.72, gain ** 0.85 * intensity * 1.2) * (occluded ? 0.72 : 1)
    if (volume < 0.006) return
    const now = ctx.currentTime
    const flip = this.houndStepFlip = -this.houndStepFlip
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.max(-0.9, Math.min(0.9, pan + flip * 0.12))
    const master = ctx.createGain()
    master.gain.value = volume * (flip > 0 ? 1 : 0.86)
    const wall = new BiquadFilterNode(ctx, {
      type: 'lowpass',
      frequency: occluded ? 540 : 20000,
      Q: 0.4,
    })
    master.connect(wall).connect(panner)
    panner.connect(input)
    const noise = (start: number, duration: number, peak: number, from: number, to: number, q = 1.1) => {
      const source = new AudioBufferSourceNode(ctx, { buffer: this.noiseBuffer(ctx), loop: true })
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = q
      filter.frequency.setValueAtTime(from, now + start)
      filter.frequency.exponentialRampToValueAtTime(to, now + start + duration)
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, now + start)
      env.gain.exponentialRampToValueAtTime(peak, now + start + 0.006)
      env.gain.exponentialRampToValueAtTime(0.0001, now + start + duration)
      source.connect(filter).connect(env).connect(master)
      source.start(now + start)
      source.stop(now + start + duration + 0.03)
    }
    // Soft pad lands first, then claws touch a few milliseconds later.
    const pad = ctx.createOscillator()
    pad.type = 'sine'
    pad.frequency.setValueAtTime((hard ? 132 : 112) * (flip > 0 ? 1.05 : 0.95), now)
    pad.frequency.exponentialRampToValueAtTime(hard ? 58 : 47, now + 0.13)
    const padGain = ctx.createGain()
    padGain.gain.setValueAtTime(0.0001, now)
    padGain.gain.exponentialRampToValueAtTime(0.62, now + 0.009)
    padGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17)
    pad.connect(padGain).connect(master)
    pad.start(now)
    pad.stop(now + 0.19)
    noise(0, 0.11, hard ? 0.34 : 0.42, hard ? 1050 : 720, hard ? 460 : 260, 0.9)
    noise(0.022, 0.035, hard ? 0.36 : 0.24, hard ? 3900 : 2800, hard ? 2200 : 1750, 1.6)
    noise(0.055, 0.028, hard ? 0.24 : 0.16, hard ? 3400 : 2450, hard ? 1900 : 1550, 1.8)
    if (hard) {
      const clink = ctx.createOscillator()
      clink.type = 'triangle'
      clink.frequency.setValueAtTime(680 * (flip > 0 ? 1.05 : 0.95), now)
      clink.frequency.exponentialRampToValueAtTime(360, now + 0.09)
      const clinkGain = ctx.createGain()
      clinkGain.gain.setValueAtTime(0.0001, now)
      clinkGain.gain.exponentialRampToValueAtTime(0.18, now + 0.005)
      clinkGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11)
      clink.connect(clinkGain).connect(master)
      clink.start(now)
      clink.stop(now + 0.13)
    }
  }

  /** Wet carpet squelch layered under a footstep. */
  squelch(volume: number, pan = 0) {
    const ctx = this.ctx, input = this.input
    if (!ctx || !input || !this.playing || volume < 0.004) return
    const now = ctx.currentTime
    const panner = ctx.createStereoPanner()
    panner.pan.value = Math.max(-0.9, Math.min(0.9, pan))
    const master = ctx.createGain()
    master.gain.value = Math.min(0.25, volume)
    master.connect(panner)
    panner.connect(input)
    const source = new AudioBufferSourceNode(ctx, { buffer: this.noiseBuffer(ctx), loop: true })
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 1.1
    filter.frequency.setValueAtTime(620, now)
    filter.frequency.exponentialRampToValueAtTime(260, now + 0.15)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, now)
    env.gain.exponentialRampToValueAtTime(0.55, now + 0.012)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.17)
    source.connect(filter).connect(env).connect(master)
    source.start(now)
    source.stop(now + 0.2)
  }

  /** Soft lub-dub for Level 0 stress. Mid-bass so laptop speakers can hear it. */
  thump(volume: number) {
    const ctx = this.ctx
    if (!ctx || !this.playing || !this.input || volume < 0.004) return
    const now = ctx.currentTime
    const beat = (delay: number, gain: number, freq: number, body: number) => {
      const osc = ctx.createOscillator()
      const click = ctx.createOscillator()
      const amp = ctx.createGain()
      const clickAmp = ctx.createGain()
      const tone = ctx.createBiquadFilter()
      tone.type = 'lowpass'
      tone.frequency.setValueAtTime(220, now + delay)
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + delay)
      osc.frequency.exponentialRampToValueAtTime(Math.max(48, freq * 0.55), now + delay + body)
      // Brief mid click rides on top of the sine so the beat reads on thin speakers.
      click.type = 'triangle'
      click.frequency.setValueAtTime(freq * 2.4, now + delay)
      click.frequency.exponentialRampToValueAtTime(freq * 1.1, now + delay + 0.05)
      amp.gain.setValueAtTime(0.0001, now + delay)
      amp.gain.exponentialRampToValueAtTime(gain * volume, now + delay + 0.01)
      amp.gain.exponentialRampToValueAtTime(0.0001, now + delay + body)
      clickAmp.gain.setValueAtTime(0.0001, now + delay)
      clickAmp.gain.exponentialRampToValueAtTime(gain * volume * 0.45, now + delay + 0.006)
      clickAmp.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.055)
      osc.connect(tone).connect(amp).connect(this.input!)
      click.connect(clickAmp).connect(this.input!)
      osc.start(now + delay)
      osc.stop(now + delay + body + 0.04)
      click.start(now + delay)
      click.stop(now + delay + 0.07)
    }
    beat(0, 1, 78, 0.2)
    beat(0.16, 0.62, 58, 0.24)
  }

  // Each audible emitter claims its loop once per frame. Leaving a zone
  // or stopping a source automatically retires old loops.
  loop(
    id: string,
    name: Cue,
    volume: number,
    rate = 1,
    position?: Location,
    pan = 0,
    occluded = false,
  ) {
    if (volume < 0.001 || (position && spatial(this.listener, this.yaw, position).gain * volume < 0.001)) return
    let voice = this.loops.get(id)
    if (!voice) {
      voice = this.start(name, true, volume, rate, position, pan, occluded)
      if (!voice) return
      this.loops.set(id, voice)
    }
    voice.active = true
    voice.position = position
    voice.volume = volume
    voice.occluded = occluded
    smooth(voice.source.playbackRate, rate, voice.source.context.currentTime, 0.04)
  }

  finishFrame() {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    for (const [id, voice] of this.loops) {
      if (!voice.active) {
        this.loops.delete(id)
        voice.volume = 0
        voice.source.stop(now + 0.14)
      }
      voice.active = false
    }
    for (const voice of this.voices) this.place(voice, false)
  }
}
