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
const WIDTH = 1920
const HEIGHT = 1080
const FONT_BARLOW = await readFile('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2')
const FONT_MONO = await readFile('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2')
const fontFace = (family, data, weight) =>
  `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${data.toString('base64')}) format('woff2');}`
const GRAIN = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.82' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.72'/%3E%3C/svg%3E"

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

async function hidingUi(page) {
  await page.addStyleTag({
    content: '#survival-hud,#aim,#hint,#notice,#caption,#objective,#camcorder,#sound-caption,#threat-caption,#touch-controls,#dev-panel,pre,main,header,footer,#loading{display:none!important;visibility:hidden!important}',
  })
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
  await hidingUi(page)
}

const lookYaw = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z))

async function captionCard(page, file, text) {
  await page.setViewportSize({ width: WIDTH, height: HEIGHT })
  await page.setContent(`<!doctype html><html><head><style>
    ${fontFace('Barlow Condensed', FONT_BARLOW, 700)}
    ${fontFace('IBM Plex Mono', FONT_MONO, 500)}
    *{box-sizing:border-box;margin:0}
    body{width:${WIDTH}px;height:${HEIGHT}px;background:transparent;font-family:'Barlow Condensed',sans-serif}
    .cap{position:absolute;left:0;right:0;bottom:150px;text-align:center;padding:0 140px}
    .rule{width:54px;height:2px;background:#ffd65a;margin:0 auto 18px;box-shadow:0 0 12px rgba(255,214,90,.55)}
    .text{font-size:68px;line-height:.98;font-weight:700;letter-spacing:.025em;color:#f8efd0;text-transform:uppercase;text-shadow:0 4px 26px rgba(0,0,0,.96),0 0 2px #000}
  </style></head><body><div class="cap"><div class="rule"></div><div class="text">${text}</div></div></body></html>`)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: file, omitBackground: true })
}

async function titleCard(page, file) {
  await page.setViewportSize({ width: WIDTH, height: HEIGHT })
  await page.setContent(`<!doctype html><html><head><style>
    ${fontFace('Barlow Condensed', FONT_BARLOW, 700)}
    ${fontFace('IBM Plex Mono', FONT_MONO, 500)}
    *{box-sizing:border-box;margin:0}
    html,body{width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;background:#070603;font-family:'Barlow Condensed',sans-serif}
    .glow{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 42%,rgba(166,148,60,.28),transparent 56%),radial-gradient(ellipse at 50% 50%,transparent 38%,rgba(0,0,0,.72) 100%)}
    .scan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 1px,transparent 1px 4px);opacity:.65}
    .grain{position:absolute;inset:-10%;opacity:.32;mix-blend-mode:overlay;background:url("${GRAIN}") 0 0/210px 210px repeat}
    .band{position:absolute;left:0;right:0;top:31%;height:4%;background:linear-gradient(180deg,transparent,rgba(255,255,255,.08),transparent);filter:blur(1px)}
    .wrap{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding-bottom:20px}
    .the{display:flex;align-items:center;gap:16px;color:#ffd65a;font-size:44px;font-weight:700;letter-spacing:.26em;margin-bottom:10px}
    .the:before,.the:after{content:'';width:96px;height:2px;background:#ffd65a;box-shadow:0 0 12px rgba(255,214,90,.55)}
    .name{font-size:168px;font-weight:700;line-height:.82;letter-spacing:.025em;color:#fbf1d1;text-transform:uppercase;text-shadow:0 6px 40px rgba(0,0,0,.9)}
    .tag{margin-top:30px;font-family:'IBM Plex Mono',monospace;font-size:24px;letter-spacing:.05em;color:#e8dfbf}
    .kicker{margin-top:16px;font-family:'IBM Plex Mono',monospace;font-size:19px;letter-spacing:.2em;color:#ffd65a;text-transform:uppercase}
    .url{margin-top:34px;font-family:'IBM Plex Mono',monospace;font-size:15px;letter-spacing:.12em;color:#b9ae86;text-transform:uppercase}
    .rec{position:absolute;left:48px;top:42px;display:flex;align-items:center;gap:8px;font-family:'IBM Plex Mono',monospace;font-size:17px;letter-spacing:.14em;color:#f3e8c6}
    .rec:before{content:'';width:9px;height:9px;border-radius:50%;background:#e0392c;box-shadow:0 0 10px #e0392c}
    .date{position:absolute;right:48px;top:42px;font-family:'IBM Plex Mono',monospace;font-size:15px;letter-spacing:.1em;color:#d8cdab}
  </style></head><body>
    <div class="glow"></div><div class="scan"></div><div class="grain"></div><div class="band"></div>
    <div class="rec">REC</div><div class="date">12 MAY 1996</div>
    <div class="wrap">
      <div class="the">THE</div>
      <div class="name">BACKROOMS</div>
      <div class="tag">Look away, and the passage disappears.</div>
      <div class="kicker">Play free in your browser</div>
      <div class="url">backrooms-rose.vercel.app</div>
    </div>
  </body></html>`)
  await page.evaluate(() => document.fonts.ready)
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
const marks = {}
try {
  await page.addInitScript(seedScript, progress())
  await page.goto(`${base}?dev=1&skipPrologue=1&seed=42&level=level0&resume=1`, { waitUntil: 'domcontentloaded' })
  await waitPlaying(page, 'level0')
  await hidingUi(page)
  trimStart = Math.max(0, (Date.now() - createdAt) / 1000)
  const elapsed = () => Math.max(0, (Date.now() - createdAt) / 1000 - trimStart)

  // 0-4s: blue tape door in the entry room.
  marks.doorStart = elapsed()
  await page.evaluate(() => window.__dev.teleportTo(-1.5, -0.45, -0.56, -0.03))
  await page.waitForTimeout(450)
  await turn(page, -0.56, -0.16, -0.03, 2800)
  await page.waitForTimeout(550)
  marks.doorEnd = elapsed()

  // 4-8s: the pole room and the endless window.
  marks.polesStart = elapsed()
  await page.evaluate(() => window.__dev.teleportTo(0.2, 6.5, -1.88, -0.02))
  await page.waitForTimeout(350)
  await turn(page, -1.88, -1.52, -0.02, 2600)
  await page.waitForTimeout(1150)
  marks.polesEnd = elapsed()

  // 8-12s: the furniture pile and CRT.
  marks.pileStart = elapsed()
  await page.evaluate(() => window.__dev.teleportTo(0, -1.55, Math.PI, -0.035))
  await page.waitForTimeout(350)
  await turn(page, Math.PI, Math.PI - 0.2, -0.035, 2400)
  await page.waitForTimeout(700)
  marks.pileEnd = elapsed()

  // 12-17s: the climbable ventilation shaft and its low duct.
  marks.ventStart = elapsed()
  {
    const x = 22.45, z = 11.15
    const y0 = lookYaw(x, z, 19.72, 9.35)
    await page.evaluate(([x, z, yaw]) => window.__dev.teleportTo(x, z, yaw, -0.12), [x, z, y0])
    await page.waitForTimeout(350)
    await turn(page, y0, y0 - 0.2, -0.12, 2000)
    await page.waitForTimeout(250)
    const x2 = 21.2, z2 = 10.75
    const y2 = lookYaw(x2, z2, 20.3, 8.7)
    await page.evaluate(([x, z, yaw]) => window.__dev.teleportTo(x, z, yaw, -0.06), [x2, z2, y2])
    await page.waitForTimeout(300)
    await turn(page, y2, y2 + 0.17, -0.06, 1400)
    await page.waitForTimeout(500)
  }
  marks.ventEnd = elapsed()

  // 17-21s: look away, and the passage disappears.
  marks.shiftStart = elapsed()
  await page.evaluate(() => {
    window.__dev.setBeingOff(true)
    window.__dev.teleportTo(5.4, 1.45, Math.PI, -0.02)
    window.__dev.setSealed(false)
  })
  await page.waitForTimeout(800)
  await turn(page, Math.PI, 0, -0.02, 650)
  await page.waitForTimeout(250)
  marks.sealAt = elapsed()
  await page.evaluate(() => window.__dev.setSealed(true))
  await page.waitForTimeout(700)
  await turn(page, 0, Math.PI, -0.02, 700)
  await page.waitForTimeout(1400)
  marks.shiftEnd = elapsed()

  // 21-26s: the Being hears your steps.
  marks.beingStart = elapsed()
  await page.evaluate(() => {
    window.__dev.setBeingOff(false)
    const spot = window.__dev.spots().find(item => item.id === 'being')
    if (spot) window.__dev.teleportTo(spot.x, spot.z, spot.yaw, spot.pitch ?? -0.03)
  })
  await page.waitForTimeout(2300)
  await turn(page, Math.PI, Math.PI - 0.35, -0.03, 900)
  await page.waitForTimeout(750)
  marks.beingEnd = elapsed()

  // 26-31s: Freight Depot.
  marks.gotoAt = elapsed()
  await page.goto(`${base}?dev=1&skipPrologue=1&seed=42&level=level1`, { waitUntil: 'domcontentloaded' })
  await waitPlaying(page, 'level1')
  await hidingUi(page)
  marks.freightStart = elapsed()
  await page.evaluate(() => {
    window.__dev.setBeingOff(true)
    window.__dev.teleportTo(5.4, 5.4, -Math.PI / 2, -0.03)
  })
  await page.waitForTimeout(500)
  await turn(page, -Math.PI / 2, -Math.PI / 2 + 0.36, -0.03, 2600)
  await page.waitForTimeout(1300)
  marks.freightEnd = elapsed()

  // Hold the final scene, then replace it with the title card.
  await page.waitForTimeout(1300)
  marks.titleStart = elapsed()
  await page.waitForTimeout(3600)
  marks.end = elapsed()
  if (errors.length) throw new Error(errors.join('\n'))
} finally {
  await context.close()
}
const video = await page.video().path()
if (errors.length) console.warn('page errors:', errors.join('; '))

const captions = [
  { file: 'cap-0.png', text: 'The room repeats.', start: marks.polesStart + 0.25, end: marks.polesEnd - 0.25 },
  { file: 'cap-1.png', text: 'There are levels above the halls.', start: marks.ventStart + 0.35, end: marks.ventEnd - 0.2 },
  { file: 'cap-2.png', text: 'Look away, and the passage disappears.', start: marks.shiftStart + 0.35, end: marks.shiftEnd - 0.2 },
  { file: 'cap-3.png', text: 'It hears your steps.', start: marks.beingStart + 0.55, end: marks.beingEnd - 0.2 },
  { file: 'cap-4.png', text: 'No exit. Only time.', start: marks.freightStart + 0.45, end: marks.freightEnd - 0.2 },
]
const overlayPage = await browser.newPage()
const inputs = []
try {
  for (const cap of captions) {
    const file = `${WORK}/${cap.file}`
    await captionCard(overlayPage, file, cap.text)
    inputs.push({ file, start: cap.start, end: cap.end })
  }
  const title = `${WORK}/title.png`
  await titleCard(overlayPage, title)
  inputs.push({ file: title, start: marks.titleStart, end: marks.end + 2 })
  // Clean cut to black while the second level loads.
  await overlayPage.setViewportSize({ width: WIDTH, height: HEIGHT })
  await overlayPage.setContent(`<!doctype html><html><body style="margin:0;background:#000;width:${WIDTH}px;height:${HEIGHT}px"></body></html>`)
  const black = `${WORK}/black.png`
  await overlayPage.screenshot({ path: black })
  inputs.push({ file: black, start: marks.gotoAt + 0.05, end: marks.freightStart - 0.05 })
} finally {
  await overlayPage.close()
}

const duration = marks.end + 0.25
const tail = [
  `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase`,
  `crop=${WIDTH}:${HEIGHT}`,
  'fps=30',
  'format=yuv420p',
  'eq=contrast=1.06:saturation=0.88:gamma=0.96',
  'vignette=PI/4.7',
  'noise=alls=5:allf=t+u',
  'drawbox=x=0:y=0:w=iw:h=84:color=black:t=fill',
  'drawbox=x=0:y=ih-84:w=iw:h=84:color=black:t=fill',
  `fade=t=in:st=0:d=1.0`,
  `fade=t=out:st=${Math.max(0, duration - 1.0).toFixed(2)}:d=1.0`,
].join(',')
const chain = [
  ...inputs.map((item, i) => `[${i === 0 ? 'base' : `v${i}`}][${i + 1}:v]overlay=0:0:enable='between(t,${item.start.toFixed(2)},${item.end.toFixed(2)})'[v${i + 1}]`),
].join(';')
const silent = `${WORK}/silent.mp4`
const outLabel = `v${inputs.length}`
await run('ffmpeg', [
  '-y', '-loglevel', 'error', '-ss', String(trimStart), '-i', video,
  ...inputs.flatMap(item => ['-i', item.file]),
  '-filter_complex', `${tail}[base];${chain}`,
  '-map', `[${outLabel}]`, '-an', '-t', duration.toFixed(2),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart', silent,
])

// Sound bed: title music, lamp hum, tape hiss and game cues aligned to the scenes.
const bank = 'public/mobile/audio/sounds.ogg'
const titleAudio = 'public/mobile/audio/title.ogg'
const at = (seconds, offset = 0) => Math.max(0, Math.round((seconds + offset) * 1000))
const cues = [
  { ss: 40.99, t: 12, vol: 0.2, delay: 0 },
  { ss: 40.99, t: 10, vol: 0.16, delay: at(marks.ventStart) },
  { ss: 20.63, t: 0.52, vol: 0.9, delay: at(marks.sealAt, -0.15) },
  { ss: 21.21, t: 0.49, vol: 0.8, delay: at(marks.sealAt, 0.45) },
  { ss: 22.46, t: 0.25, vol: 0.85, delay: at(marks.beingStart, 0.2) },
  { ss: 9.15, t: 0.32, vol: 0.75, delay: at(marks.beingStart, 0.85) },
  { ss: 9.53, t: 0.32, vol: 0.75, delay: at(marks.beingStart, 1.55) },
  { ss: 9.91, t: 0.32, vol: 0.8, delay: at(marks.beingStart, 2.25) },
  { ss: 10.29, t: 0.32, vol: 0.85, delay: at(marks.beingStart, 2.95) },
  { ss: 9.15, t: 0.32, vol: 0.85, delay: at(marks.beingStart, 3.65) },
  { ss: 22.77, t: 0.55, vol: 0.5, delay: at(marks.freightStart, 0.2) },
  { ss: 24.75, t: 2, vol: 0.45, delay: at(marks.freightStart, 0.9) },
  { ss: 68.7, t: 9, vol: 0.3, delay: at(marks.freightStart, 0.1) },
]
const audioArgs = ['-y', '-loglevel', 'error']
for (const cue of cues) audioArgs.push('-ss', String(cue.ss), '-t', String(cue.t), '-i', bank)
const titleIndex = cues.length
audioArgs.push('-stream_loop', '-1', '-i', titleAudio)
const humIndex = titleIndex + 1
audioArgs.push('-f', 'lavfi', '-t', duration.toFixed(2), '-i', `aevalsrc=0.045*sin(2*PI*55*t)+0.022*sin(2*PI*110*t)*(0.65+0.35*sin(2*PI*0.17*t)):s=44100:d=${duration.toFixed(2)}`)
const noiseIndex = humIndex + 1
audioArgs.push('-f', 'lavfi', '-t', duration.toFixed(2), '-i', `anoisesrc=color=pink:amplitude=0.06:duration=${duration.toFixed(2)}:sample_rate=44100`)
const cueFilters = cues.map((cue, i) =>
  `[${i}:a]aresample=44100,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS,volume=${cue.vol},adelay=${cue.delay}:all=1[c${i}]`,
)
const mixLabels = cues.map((_, i) => `[c${i}]`).join('')
const audioFilter = [
  ...cueFilters,
  `[${titleIndex}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${duration.toFixed(2)},asetpts=PTS-STARTPTS,volume=0.24,afade=t=in:st=0:d=1.4,afade=t=out:st=${Math.max(0, duration - 2).toFixed(2)}:d=2.0[music]`,
  `[${humIndex}:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.8[hum]`,
  `[${noiseIndex}:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.35[noise]`,
  `${mixLabels}[music][hum][noise]amix=inputs=${cues.length + 3}:duration=longest:normalize=0,alimiter=limit=0.9,afade=t=in:st=0:d=0.4,afade=t=out:st=${Math.max(0, duration - 1.1).toFixed(2)}:d=1.1[out]`,
].join(';')
const audio = `${WORK}/audio.wav`
await run('ffmpeg', [
  ...audioArgs, '-filter_complex', audioFilter, '-map', '[out]',
  '-c:a', 'pcm_s16le', '-t', duration.toFixed(2), audio,
])
const out = `${OUT}/trailer-16x9.mp4`
await run('ffmpeg', [
  '-y', '-loglevel', 'error', '-i', silent, '-i', audio,
  '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
  '-shortest', '-movflags', '+faststart', out,
])
const probe = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', out])
console.log('wrote', out, 'duration', probe.stdout.trim(), marks)
await browser.close()
await server.close()
