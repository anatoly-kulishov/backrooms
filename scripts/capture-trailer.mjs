/**
 * Record the 16:9 itch.io trailer from gameplay scenes.
 * Run: npm run build && npm run capture:trailer
 * Output: docs/media/clips/trailer-16x9.mp4
 */
import { execFile } from 'node:child_process'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { promisify } from 'node:util'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const run = promisify(execFile)
const OUT = 'docs/media/clips'
const WORK = 'test-results/trailer-work'
const WIDTH = 1280
const HEIGHT = 720

const progress = () => ({
  levelId: 'level0', version: 1, seed: 42, checkpoint: 'spawn', elapsed: 120,
  signals: ['stop', 'voice'], sealed: false, radio: true, crt: true,
})

const seedScript = (data) => {
  try {
    localStorage.setItem('backrooms.safetyNotice', '1')
    sessionStorage.setItem('backrooms.introDone', '1')
    if (data) {
      localStorage.setItem('backrooms.campaign.v1', JSON.stringify({
        version: 1, order: 2, unlocked: 5,
        progress: { level0: data },
        records: {}, collection: {},
      }))
    }
  } catch { /* Optional storage. */ }
}

async function turn(page, from, to, pitch, ms = 700) {
  const steps = Math.max(2, Math.round(ms / 40))
  for (let i = 0; i <= steps; i++) {
    const k = i / steps
    const ease = k * k * (3 - 2 * k)
    await page.evaluate(({ yaw, pitch }) => window.__dev.setView(yaw, pitch), {
      yaw: from + (to - from) * ease,
      pitch,
    })
    await page.waitForTimeout(ms / steps)
  }
}

async function waitPlaying(page, level) {
  await page.waitForSelector('html.menu-ready', { timeout: 60000 })
  await page.locator('#play').click()
  await page.waitForFunction((levelId) => window.__dev?.snapshot().playing === true &&
    window.__dev.snapshot().levelId === levelId, level, { timeout: 120000 })
  await page.evaluate(() => {
    window.__dev.setGod(true)
    document.querySelector('#dev-panel')?.remove()
    document.querySelector('pre')?.setAttribute('hidden', '')
  })
}

async function overlay(page, file, text, { size = 54, top = 0.78, sub = '' } = {}) {
  await page.setViewportSize({ width: WIDTH, height: HEIGHT })
  const topPx = Math.round(top * HEIGHT)
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">
    <div style="position:absolute;left:40px;right:40px;top:${topPx}px;text-align:center;font-family:Arial,sans-serif;font-weight:700;font-size:${size}px;line-height:1.12;color:#fff;text-shadow:0 4px 18px rgba(0,0,0,.95);-webkit-text-stroke:4px rgba(0,0,0,.75);paint-order:stroke fill">${text}${sub ? `<div style="margin-top:10px;font-family:monospace;font-weight:500;font-size:20px;letter-spacing:.08em;text-transform:uppercase;color:#ffd65a;-webkit-text-stroke:0">${sub}</div>` : ''}</div>
  </body></html>`)
  await page.screenshot({ path: file, omitBackground: true })
}

async function titleCard(page, file) {
  await page.setViewportSize({ width: WIDTH, height: HEIGHT })
  await page.setContent(`<!doctype html><html><body style="margin:0;width:1280px;height:720px;background:#080704;display:grid;place-items:center;text-align:center;font-family:Arial,sans-serif">
    <div>
      <div style="color:#ffd65a;font-size:26px;font-weight:700;letter-spacing:.24em;margin-bottom:10px">THE</div>
      <div style="color:#f8efd2;font-size:112px;font-weight:800;line-height:.86;letter-spacing:.02em">BACKROOMS</div>
      <div style="margin-top:24px;color:#e8dfbf;font-family:monospace;font-size:20px;letter-spacing:.06em">PLAY FREE IN YOUR BROWSER</div>
    </div>
  </body></html>`)
  await page.screenshot({ path: file })
}

await mkdir(OUT, { recursive: true })
await rm(WORK, { recursive: true, force: true })
await mkdir(WORK, { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({
  viewport: { width: WIDTH, height: HEIGHT },
  recordVideo: { dir: WORK, size: { width: WIDTH, height: HEIGHT } },
  locale: 'en-US',
})
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(String(error)))
const createdAt = Date.now()
let trimStart = 0
try {
  await page.addInitScript(seedScript, progress())
  await page.goto(`${base}?dev=1&skipPrologue=1&seed=42&level=level0&resume=1`, { waitUntil: 'domcontentloaded' })
  await waitPlaying(page, 'level0')
  trimStart = Math.max(0, (Date.now() - createdAt) / 1000)

  // 0-4s: blue tape door and the pole room.
  await page.evaluate(() => window.__dev.teleportTo(-1.5, -0.45, -0.56, -0.03))
  await page.waitForTimeout(500)
  await turn(page, -0.56, -0.22, -0.03, 2600)
  await page.waitForTimeout(800)

  // 4-8.5s: endless window in the pole room.
  await page.evaluate(() => window.__dev.teleportTo(0.2, 6.5, -1.88, -0.02))
  await page.waitForTimeout(400)
  await turn(page, -1.88, -1.55, -0.02, 2600)
  await page.waitForTimeout(900)

  // 8.5-13.5s: look away and the shifting passage disappears.
  await page.evaluate(() => {
    window.__dev.setBeingOff(true)
    window.__dev.teleportTo(5.4, 1.45, Math.PI, -0.02)
    window.__dev.setSealed(false)
  })
  await page.waitForTimeout(900)
  await turn(page, Math.PI, 0, -0.02, 720)
  await page.waitForTimeout(1200)
  await turn(page, 0, Math.PI, -0.02, 720)
  await page.waitForTimeout(1300)

  // 13.5-18s: the Being hears your steps.
  await page.evaluate(() => {
    window.__dev.setBeingOff(false)
    const spot = window.__dev.spots().find(item => item.id === 'being')
    if (spot) window.__dev.teleportTo(spot.x, spot.z, spot.yaw, spot.pitch ?? -0.03)
  })
  await page.waitForTimeout(2400)
  await turn(page, Math.PI, Math.PI - 0.35, -0.03, 900)
  await page.waitForTimeout(700)

  // 18-23s: Freight Depot (Level 1).
  await page.goto(`${base}?dev=1&skipPrologue=1&seed=42&level=level1`, { waitUntil: 'domcontentloaded' })
  await waitPlaying(page, 'level1')
  await page.evaluate(() => {
    window.__dev.setBeingOff(true)
    window.__dev.teleportTo(5.4, 5.4, -Math.PI / 2, -0.03)
  })
  await page.waitForTimeout(500)
  await turn(page, -Math.PI / 2, -Math.PI / 2 + 0.32, -0.03, 2600)
  await page.waitForTimeout(1400)

  // 23-26s: hold the final scene for the title card.
  await page.waitForTimeout(2600)
  if (errors.length) throw new Error(errors.join('\n'))
} finally {
  await context.close()
}
const video = await page.video().path()
const overlays = [
  { text: 'The room repeats.', start: 4.4, end: 8.3, size: 56 },
  { text: 'Look away, and the passage disappears.', start: 8.8, end: 13.2, size: 52 },
  { text: 'It hears your steps.', start: 13.8, end: 17.8, size: 58 },
  { text: 'Survive the yellow halls.', start: 18.2, end: 22.4, size: 56 },
]
const files = []
const overlayPage = await browser.newPage()
try {
  for (let i = 0; i < overlays.length; i++) {
    const file = `${WORK}/text-${i}.png`
    await overlay(overlayPage, file, overlays[i].text, { size: overlays[i].size })
    files.push(file)
  }
  const title = `${WORK}/title.png`
  await titleCard(overlayPage, title)
  files.push(title)
} finally {
  await overlayPage.close()
}
await browser.close()
await server.close()

const tail = `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase,crop=${WIDTH}:${HEIGHT},fps=30,format=yuv420p,fade=t=in:st=0:d=0.35[base]`
const chain = [
  ...overlays.map((item, i) => `[${i === 0 ? 'base' : `v${i}`}][${i + 1}:v]overlay=0:0:enable='between(t,${item.start},${item.end})'[v${i + 1}]`),
  `[v${overlays.length}][${overlays.length + 1}:v]overlay=0:0:enable='gte(t,22.7)'[out]`,
].join(';')
const silent = `${WORK}/silent.mp4`
await run('ffmpeg', [
  '-y', '-loglevel', 'error', '-ss', String(trimStart), '-i', video,
  ...files.flatMap(file => ['-i', file]),
  '-filter_complex', `${tail};${chain}`, '-map', '[out]', '-an',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart', silent,
])

// Sound bed: title loop, lamp hum, tape hiss and short game cues aligned to scenes.
const bank = 'public/mobile/audio/sounds.ogg'
const title = 'public/mobile/audio/title.ogg'
const cues = [
  { ss: 40.99, t: 11, vol: 0.22, delay: 0 },
  { ss: 40.99, t: 11, vol: 0.18, delay: 11600 },
  { ss: 20.63, t: 0.52, vol: 0.9, delay: 10300 },
  { ss: 21.21, t: 0.49, vol: 0.8, delay: 11000 },
  { ss: 22.46, t: 0.25, vol: 0.85, delay: 14200 },
  { ss: 9.15, t: 0.32, vol: 0.8, delay: 14400 },
  { ss: 9.53, t: 0.32, vol: 0.8, delay: 15150 },
  { ss: 9.91, t: 0.32, vol: 0.8, delay: 15900 },
  { ss: 10.29, t: 0.32, vol: 0.85, delay: 16650 },
  { ss: 9.15, t: 0.32, vol: 0.9, delay: 17400 },
  { ss: 22.77, t: 0.55, vol: 0.55, delay: 19200 },
  { ss: 24.75, t: 2, vol: 0.5, delay: 18400 },
  { ss: 68.7, t: 9, vol: 0.32, delay: 18200 },
]
const audioArgs = ['-y', '-loglevel', 'error']
for (const cue of cues) audioArgs.push('-ss', String(cue.ss), '-t', String(cue.t), '-i', bank)
const titleIndex = cues.length
audioArgs.push('-stream_loop', '-1', '-i', title)
const humIndex = titleIndex + 1
audioArgs.push('-f', 'lavfi', '-t', '25.8', '-i', "aevalsrc=0.045*sin(2*PI*55*t)+0.022*sin(2*PI*110*t)*(0.65+0.35*sin(2*PI*0.17*t)):s=44100:d=25.8")
const noiseIndex = humIndex + 1
audioArgs.push('-f', 'lavfi', '-t', '25.8', '-i', 'anoisesrc=color=pink:amplitude=0.06:duration=25.8:sample_rate=44100')
const cueFilters = cues.map((cue, i) =>
  `[${i}:a]aresample=44100,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS,volume=${cue.vol},adelay=${cue.delay}:all=1[c${i}]`,
)
const mixLabels = cues.map((_, i) => `[c${i}]`).join('')
const audioFilter = [
  ...cueFilters,
  `[${titleIndex}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:25.8,asetpts=PTS-STARTPTS,volume=0.24,afade=t=in:st=0:d=1.4,afade=t=out:st=23.6:d=2.2[music]`,
  `[${humIndex}:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.8[hum]`,
  `[${noiseIndex}:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.35[noise]`,
  `${mixLabels}[music][hum][noise]amix=inputs=${cues.length + 3}:duration=longest:normalize=0,alimiter=limit=0.9,afade=t=in:st=0:d=0.4,afade=t=out:st=24.7:d=1.1[out]`,
].join(';')
const audio = `${WORK}/audio.wav`
await run('ffmpeg', [
  ...audioArgs, '-filter_complex', audioFilter, '-map', '[out]',
  '-c:a', 'pcm_s16le', '-t', '25.8', audio,
])
const out = `${OUT}/trailer-16x9.mp4`
await run('ffmpeg', [
  '-y', '-loglevel', 'error', '-i', silent, '-i', audio,
  '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
  '-shortest', '-movflags', '+faststart', out,
])
const probe = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', out])
console.log('wrote', out, 'duration', probe.stdout.trim())
