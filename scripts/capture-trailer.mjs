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
const yandex = process.argv.includes('--yandex')
const russian = process.argv.includes('--ru')
const time = (ms) => yandex ? Math.round(ms * 0.78) : ms
const WORK = 'test-results/trailer-work'
const WIDTH = 1920
const HEIGHT = 1080
const FONT_BARLOW = await readFile('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2')
const FONT_MONO = await readFile('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2')
const FONT_MONO_CYR = await readFile('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-cyrillic-500-normal.woff2')
const fontFace = (family, data, weight, range = '') =>
  `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${data.toString('base64')}) format('woff2');${range ? `unicode-range:${range};` : ''}}`
const GRAIN = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.82' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.72'/%3E%3C/svg%3E"

const progress = () => ({
  levelId: 'level0', version: 1, seed: 42, checkpoint: 'spawn', elapsed: 120,
  signals: [], sealed: false, radio: true, crt: true,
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
  await page.evaluate(({ from, to, pitch, ms }) => new Promise(resolve => {
    const start = performance.now()
    function frame(now) {
      const k = Math.min(1, Math.max(0, (now - start) / ms))
      window.__dev.setView(from + (to - from) * k * k * (3 - 2 * k), pitch)
      if (k < 1) requestAnimationFrame(frame)
      else resolve()
    }
    requestAnimationFrame(frame)
  }), { from, to, pitch, ms })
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

async function captionCard(page, file, text) {
  await page.setViewportSize({ width: WIDTH, height: HEIGHT })
  await page.setContent(`<!doctype html><html><head><style>
    ${fontFace('Barlow Condensed', FONT_BARLOW, 700)}
    ${fontFace('IBM Plex Mono', FONT_MONO, 500)}
    ${fontFace('IBM Plex Mono', FONT_MONO_CYR, 500, 'U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116')}
    *{box-sizing:border-box;margin:0}
    body{width:${WIDTH}px;height:${HEIGHT}px;background:transparent;font-family:'Barlow Condensed','Arial Narrow',Arial,sans-serif}
    .cap{position:absolute;left:0;right:0;bottom:150px;text-align:center;padding:0 140px}
    .rule{width:54px;height:2px;background:#ffd65a;margin:0 auto 18px;box-shadow:0 0 12px rgba(255,214,90,.55)}
    .text small{display:block;color:#ffd65a;font-size:36px;letter-spacing:.16em;margin-top:10px}
    .text{font-size:68px;line-height:.98;font-weight:700;letter-spacing:.025em;color:#f8efd0;text-transform:uppercase;text-shadow:0 4px 26px rgba(0,0,0,.96),0 0 2px #000}
  </style></head><body><div class="cap"><div class="rule"></div><div class="text">${text}</div></div></body></html>`)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: file, omitBackground: true })
}

async function titleCard(page, file, includeUrl = true) {
  await page.setViewportSize({ width: WIDTH, height: HEIGHT })
  await page.setContent(`<!doctype html><html><head><style>
    ${fontFace('Barlow Condensed', FONT_BARLOW, 700)}
    ${fontFace('IBM Plex Mono', FONT_MONO, 500)}
    ${fontFace('IBM Plex Mono', FONT_MONO_CYR, 500, 'U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116')}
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
    .subtitle{margin-top:24px;color:#ffd65a;font-size:52px;letter-spacing:.18em}
    .tag{margin-top:30px;font-family:'IBM Plex Mono',monospace;font-size:24px;letter-spacing:.05em;color:#e8dfbf}
    .kicker{margin-top:16px;font-family:'IBM Plex Mono',monospace;font-size:19px;letter-spacing:.2em;color:#ffd65a;text-transform:uppercase}
    .url{margin-top:34px;font-family:'IBM Plex Mono',monospace;font-size:15px;letter-spacing:.12em;color:#b9ae86;text-transform:uppercase}
    .rec{position:absolute;left:48px;top:42px;display:flex;align-items:center;gap:8px;font-family:'IBM Plex Mono',monospace;font-size:17px;letter-spacing:.14em;color:#f3e8c6}
    .rec:before{content:'';width:9px;height:9px;border-radius:50%;background:#e0392c;box-shadow:0 0 10px #e0392c}
    .date{position:absolute;right:48px;top:42px;font-family:'IBM Plex Mono',monospace;font-size:15px;letter-spacing:.1em;color:#d8cdab}
  </style></head><body>
    <div class="glow"></div><div class="scan"></div><div class="grain"></div><div class="band"></div>
    <div class="rec">REC</div><div class="date">20 JUNE 1999</div>
    <div class="wrap">
      <div class="the">THE</div>
      <div class="name">BACKROOMS</div>
      <div class="subtitle">ENDLESS SURVIVAL</div>
      <div class="tag">${russian ? 'Отвернись, и проход исчезнет.' : 'Look away, and the passage disappears.'}</div>
      <div class="kicker">${russian ? 'Играйте бесплатно в браузере' : 'Play free in your browser'}</div>
      ${includeUrl ? '<div class="url">backrooms-rose.vercel.app</div>' : ''}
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
const pendingModels = new Set(['dinner_suit.glb', 'dinner_knit.glb', 'dinner_dress.glb', 'dinner_head.glb'])
page.on('requestfinished', request => pendingModels.delete(new URL(request.url()).pathname.split('/').pop()))
const createdAt = Date.now()
let trimStart = 0
const marks = {}
try {
  await page.addInitScript(seedScript, progress())
  await page.goto(`${base}?dev=1&skipPrologue=1&seed=42&level=level0&resume=1`, { waitUntil: 'domcontentloaded' })
  await waitPlaying(page, 'level0')
  await page.evaluate(() => window.__dev.setBeingOff(true))
  await page.waitForTimeout(1200)
  if (pendingModels.size) throw new Error('Missing Rocketbox models: ' + [...pendingModels].join(', '))
  trimStart = Math.max(0, (Date.now() - createdAt) / 1000)
  const elapsed = () => Math.max(0, (Date.now() - createdAt) / 1000 - trimStart)

  // Seed 42 keeps the dinner room at (27, 10.8) and the shaft at (21.6, 10.8).
  async function shot(name, x, z, from, to, pitch, ms) {
    marks[name] = elapsed()
    await page.evaluate(pose => window.__dev.teleportTo(...pose), [x, z, from, pitch])
    await turn(page, from, to, pitch, time(ms))
  }

  await shot('doorStart', -1.5, -0.45, -0.78, -0.47, -0.16, 3800)
  await shot('cameraStart', 5.8, 6, 1.74, 2.12, -0.36, 3700)
  await shot('dinnerStart', 26.4, 10.2, -2.57, -2.25, -0.28, 2500)
  await shot('tableStart', 29.22, 11.9, 1.45, 1.7, -0.39, 2700)
  await shot('fridgeStart', 25.32, 9.55, 0.19, 0.52, -0.78, 3100)
  await shot('ventStart', 22.4, 9.4, 1.42, 1.12, -0.24, 2700)
  await shot('ductStart', 19.72, 12.55, 0.14, 0, -0.11, 650)
  await page.keyboard.down('c')
  await page.waitForTimeout(350)
  await page.keyboard.down('w')
  await page.waitForTimeout(1450)
  await page.keyboard.up('w')
  await page.keyboard.up('c')

  await shot('shiftStart', 5.4, 0.35, Math.PI, Math.PI, -0.05, 1400)
  await turn(page, Math.PI, 0, -0.05, time(800))
  marks.sealAt = elapsed()
  await page.evaluate(() => window.__dev.setSealed(true))
  await page.waitForTimeout(time(550))
  await turn(page, 0, Math.PI, -0.05, time(800))
  await page.waitForTimeout(time(1450))

  // Wait on the Being's patrol line, looking through the doorway.
  marks.beingStart = elapsed()
  await page.evaluate(() => {
    window.__dev.teleportTo(21.65, 5.4, -Math.PI / 2, 0.07)
    window.__dev.setBeingOff(false)
  })
  await page.waitForTimeout(time(3150))
  marks.titleStart = elapsed()
  await page.waitForTimeout(time(4500))
  marks.end = elapsed()
  if (errors.length) throw new Error(errors.join('\n'))
} finally {
  await context.close()
}
const video = await page.video().path()
if (errors.length) throw new Error(errors.join('\n'))

const captionText = russian
  ? ['THE BACKROOMS<small>ENDLESS SURVIVAL</small>', 'ASYNC следит.', 'Вам оставили место.', 'Держись ниже.', 'Отвернись, и проход исчезнет.', 'Оно слышит твои шаги.']
  : ['THE BACKROOMS<small>ENDLESS SURVIVAL</small>', 'ASYNC is watching.', 'They saved you a seat.', 'Stay low.', 'Look away, and the passage disappears.', 'It hears your steps.']
const captions = [
  { text: captionText[0], start: 0.9, end: marks.cameraStart - 0.25 },
  { text: captionText[1], start: marks.cameraStart + 0.35, end: marks.dinnerStart - 0.25 },
  { text: captionText[2], start: marks.dinnerStart + 0.4, end: marks.tableStart + 0.7 },
  { text: captionText[3], start: marks.ventStart + 0.5, end: marks.ductStart + 0.6 },
  { text: captionText[4], start: marks.shiftStart + 0.3, end: marks.beingStart - 0.3 },
  { text: captionText[5], start: marks.beingStart + 0.2, end: marks.beingStart + 2 },
]
const overlayPage = await browser.newPage()
const inputs = []
try {
  for (const cap of captions) {
    const file = `${WORK}/cap-${inputs.length}.png`
    await captionCard(overlayPage, file, cap.text)
    inputs.push({ file, start: cap.start, end: cap.end })
  }
  const title = `${WORK}/title.png`
  await titleCard(overlayPage, title, !yandex)
  inputs.push({ file: title, start: marks.titleStart, end: marks.end + 2 })
} finally {
  await overlayPage.close()
}

const duration = marks.end
const tail = [
  `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase`,
  `crop=${WIDTH}:${HEIGHT}`,
  'fps=30',
  'format=yuv420p',
  'eq=contrast=1.06:saturation=0.88:gamma=0.96',
  `eq=gamma=1.65:enable='gte(t,${marks.beingStart})'`,
  'vignette=PI/4.7',
  'noise=alls=5:allf=t+u',
  'drawbox=x=0:y=0:w=iw:h=84:color=black:t=fill',
  'drawbox=x=0:y=ih-84:w=iw:h=84:color=black:t=fill',
  `fade=t=in:st=0:d=1.0`,
].join(',')
const chain = [
  ...inputs.map((item, i) => `[${i === 0 ? 'base' : `v${i}`}][${i + 1}:v]overlay=0:0:enable='between(t,${item.start.toFixed(2)},${item.end.toFixed(2)})'[v${i + 1}]`),
].join(';')
const silent = `${WORK}/silent.mp4`
const outLabel = `v${inputs.length}`
await run('ffmpeg', [
  '-y', '-loglevel', 'error', '-ss', String(trimStart), '-i', video,
  ...inputs.flatMap(item => ['-i', item.file]),
  '-filter_complex', `${tail}[base];${chain};[${outLabel}]fade=t=out:st=${duration - 0.85}:d=0.85[final]`,
  '-map', '[final]', '-an', '-t', duration.toFixed(2),
  '-c:v', 'libx264', '-preset', 'fast', '-crf', '22', '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart', silent,
])

// Use only the game soundtrack and cues from its audio sprite.
const bank = 'public/mobile/audio/sounds.ogg'
const titleAudio = 'public/mobile/audio/title.ogg'
const sounds = JSON.parse(await readFile('src/app/audio/sounds.json', 'utf8'))
function cue(name, start, vol) {
  const [ss, t] = sounds[name]
  return { ss, t, vol, delay: Math.round(start * 1000) }
}
const cues = [
  cue('interior', 0, 0.3),
  cue('click', marks.cameraStart, 0.65),
  cue('scan', marks.cameraStart, 0.18),
  cue('cup', marks.tableStart, 0.35),
  cue('hinge', marks.fridgeStart, 0.65),
  cue('breeze', marks.ventStart, 0.25),
  cue('alloy0', marks.ductStart + 1, 0.5),
  cue('alloy1', marks.ductStart + 1.65, 0.5),
  cue('seal', marks.sealAt, 0.9),
  cue('shut', marks.sealAt + 0.5, 0.8),
  cue('deny', marks.beingStart, 0.85),
  ...[0, 1, 2, 3, 0].map((n, i) => cue('stone' + n, marks.beingStart + 0.42 + i * 0.58, 0.6 + 0.08 * i)),
]
const audioArgs = ['-y', '-loglevel', 'error']
for (const cue of cues) audioArgs.push('-ss', String(cue.ss), '-t', String(cue.t), '-i', bank)
const titleIndex = cues.length
audioArgs.push('-stream_loop', '-1', '-i', titleAudio)
const cueFilters = cues.map((cue, i) =>
  `[${i}:a]aresample=44100,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS,volume=${cue.vol},adelay=${cue.delay}:all=1[c${i}]`,
)
const mixLabels = cues.map((_, i) => `[c${i}]`).join('')
const audioFilter = [
  ...cueFilters,
  `[${titleIndex}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:${duration.toFixed(2)},asetpts=PTS-STARTPTS,volume=0.24,afade=t=in:st=0:d=1.4,afade=t=out:st=${Math.max(0, duration - 2).toFixed(2)}:d=2.0[music]`,
  `${mixLabels}[music]amix=inputs=${cues.length + 1}:duration=longest:normalize=0,alimiter=limit=0.9,afade=t=in:st=0:d=0.4,afade=t=out:st=${Math.max(0, duration - 1.1).toFixed(2)}:d=1.1[out]`,
].join(';')
const audio = `${WORK}/audio.wav`
await run('ffmpeg', [
  ...audioArgs, '-filter_complex', audioFilter, '-map', '[out]',
  '-c:a', 'pcm_s16le', '-t', duration.toFixed(2), audio,
])
const out = `${OUT}/${yandex ? `trailer-yandex-16x9${russian ? '-ru' : ''}.mp4` : russian ? 'trailer-16x9-ru.mp4' : 'trailer-16x9.mp4'}`
await run('ffmpeg', [
  '-y', '-loglevel', 'error', '-i', silent, '-i', audio,
  '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
  '-shortest', '-movflags', '+faststart', out,
])
const probe = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', out])
console.log('wrote', out, 'duration', probe.stdout.trim(), marks)
await browser.close()
await server.close()
