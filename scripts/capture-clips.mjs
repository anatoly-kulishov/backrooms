/**
 * Record three vertical 9:16 clips from real gameplay scenes.
 * Run: npm run build && npm run capture:clips [-- door|steps|en]
 * Output: docs/media/clips/*.mp4
 */
import { execFile } from 'node:child_process'
import { mkdir, rm } from 'node:fs/promises'
import { promisify } from 'node:util'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const run = promisify(execFile)
const OUT = 'docs/media/clips'
const WORK = 'test-results/clips-work'
const args = new Set(process.argv.slice(2))
const only = ['door', 'steps'].find(name => args.has(name))
const english = args.has('en')

const progress = (overrides = {}) => ({
  levelId: 'level0', version: 1, seed: 42, checkpoint: 'spawn', elapsed: 120,
  signals: ['stop', 'voice'], sealed: false, radio: true, crt: true,
  ...overrides,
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

async function recordClip(browser, base, name, progressOverrides, fn, urlSuffix, overlays, keep = null) {
  const dir = `${WORK}/${name}`
  await rm(dir, { recursive: true, force: true })
  await mkdir(dir, { recursive: true })
  const context = await browser.newContext({
    viewport: { width: 720, height: 1280 },
    recordVideo: { dir, size: { width: 720, height: 1280 } },
    locale: english ? 'en-US' : 'ru-RU',
  })
  const createdAt = Date.now()
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(String(error)))
  try {
    await page.addInitScript(seedScript, progressOverrides ? progress(progressOverrides) : null)
    await page.goto(`${base}?dev=1&skipPrologue=1&seed=42&level=level0${urlSuffix}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('html.menu-ready', { timeout: 60000 })
    await page.locator('#play').click()
    await page.waitForFunction(() => window.__dev?.snapshot().playing === true, undefined, { timeout: 120000 })
    await page.evaluate(() => {
      window.__dev.setGod(true)
      document.querySelector('#dev-panel')?.remove()
    })
    await page.evaluate(() => document.querySelector('#dev-panel')?.remove())
    const trimStart = Math.max(0, (Date.now() - createdAt) / 1000)
    await fn(page)
    if (errors.length) throw new Error(`${name}: ${errors.join('\n')}`)
    context.recordedTrim = trimStart
  } finally {
    await context.close()
  }
  const video = await page.video().path()
  const mp4 = `${OUT}/${name}.mp4`
  const overlayFiles = []
  const textPage = await browser.newPage({ viewport: { width: 1080, height: 1920 } })
  try {
    for (let i = 0; i < overlays.length; i++) {
      const item = overlays[i]
      const file = `${dir}/text-${i}.png`
      const top = item.y ?? 'h*0.80'
      const topPx = top.startsWith('h*') ? Math.round(Number(top.slice(2)) * 1920) : Number(top)
      await textPage.setContent(`<!doctype html><html><body style="margin:0;background:transparent">
        <div style="position:absolute;left:40px;right:40px;top:${topPx}px;text-align:center;font-family:Arial,sans-serif;font-weight:700;font-size:${item.size ?? 58}px;line-height:1.15;color:#fff;text-shadow:0 4px 16px rgba(0,0,0,.9);-webkit-text-stroke:5px rgba(0,0,0,.85);paint-order:stroke fill">${item.text}</div>
      </body></html>`)
      await textPage.screenshot({ path: file, omitBackground: true })
      overlayFiles.push(file)
    }
  } finally {
    await textPage.close()
  }
  const tail = 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p,fade=t=in:st=0:d=0.35[base]'
  const filterBase = !keep
    ? `[0:v]${tail}`
    : `${keep.map(([from, to], i) =>
        `[0:v]trim=start=${from}${to === null ? '' : `:end=${to}`},setpts=PTS-STARTPTS[s${i}]`,
      ).join(';')};${keep.map((_, i) => `[s${i}]`).join('')}concat=n=${keep.length}:v=1:a=0,${tail}`
  const chain = overlays.map((item, i) => {
    const inputLabel = i === 0 ? '[base]' : `[v${i}]`
    const outLabel = i === overlays.length - 1 ? '[out]' : `[v${i + 1}]`
    return `${inputLabel}[${i + 1}:v]overlay=0:0:enable='between(t,${item.start},${item.end})'${outLabel}`
  }).join(';')
  const filter = `${filterBase};${chain}`
  await run('ffmpeg', [
    '-y', '-loglevel', 'error', '-ss', String(context.recordedTrim), '-i', video,
    ...overlayFiles.flatMap(file => ['-i', file]),
    '-filter_complex', filter, '-map', '[out]', '-an',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', mp4,
  ])
  console.log('wrote', mp4)
}

async function turn(page, from, to, pitch, ms = 500) {
  const steps = Math.max(2, Math.round(ms / 40))
  for (let i = 0; i <= steps; i++) {
    const k = i / steps
    const ease = k * k * (3 - 2 * k)
    await page.evaluate(({ yaw, pitch }) => window.__dev.setView(yaw, pitch), {
      yaw: from + (to - from) * ease, pitch,
    })
    await page.waitForTimeout(ms / steps)
  }
}

async function clipDoor(browser, base) {
  const suffix = english ? '-en' : ''
  await recordClip(browser, base, `door${suffix}`, { sealed: false, radio: false, crt: false }, async page => {
    await page.evaluate(() => window.__dev.setBeingOff(true))
    // Gate between cells (1,0) and (1,1): face it, look away, look back.
    await page.evaluate(() => {
      window.__dev.teleportTo(5.4, 1.45, Math.PI, -0.02)
      window.__dev.setSealed(false)
    })
    await page.waitForTimeout(2200)
    await turn(page, Math.PI, 0, -0.02, 520)
    await page.waitForTimeout(1800)
    await turn(page, 0, Math.PI, -0.02, 520)
    await page.waitForTimeout(2200)
  }, '&resume=1', english ? [
    { text: 'Look away for a second', start: 0.2, end: 2.5, size: 64, y: 'h*0.14' },
    { text: 'The passage is gone', start: 4.6, end: 7.2, size: 64, y: 'h*0.14' },
    { text: 'THE BACKROOMS', start: 5.2, end: 7.2, size: 40, y: 'h*0.74' },
  ] : [
    { text: 'Отвернись на секунду', start: 0.2, end: 2.5, size: 64, y: 'h*0.14' },
    { text: 'Проход исчез', start: 4.6, end: 7.2, size: 64, y: 'h*0.14' },
    { text: 'THE BACKROOMS', start: 5.2, end: 7.2, size: 40, y: 'h*0.74' },
  ])
}

async function clipSteps(browser, base) {
  const suffix = english ? '-en' : ''
  await recordClip(browser, base, `steps${suffix}`, null, async page => {
    const view = await page.evaluate(() => {
      const snap = window.__dev.snapshot()
      const being = snap.being
      const candidates = window.__dev.spots().filter(spot => spot.id !== 'being')
      let best
      for (const spot of candidates) {
        const distance = Math.hypot(spot.x - being.x, spot.z - being.z)
        if (distance < 4 || distance > 22) continue
        if (!best || distance > best.distance) best = { ...spot, distance }
      }
      if (!best) return null
      const dx = being.x - best.x
      const dz = being.z - best.z
      return { x: best.x, z: best.z, yaw: Math.atan2(-dx, -dz), pitch: -0.03, distance: best.distance }
    })
    if (!view) throw new Error('no step clip viewpoint')
    await page.evaluate(v => window.__dev.teleportTo(v.x, v.z, v.yaw, v.pitch), view)
    await page.waitForTimeout(2000)
    await page.keyboard.down('KeyC')
    await page.waitForTimeout(5000)
    await page.keyboard.up('KeyC')
    await page.waitForTimeout(2500)
  }, '', english ? [
    { text: 'You heard it.', start: 0.2, end: 3.2, size: 62, y: 'h*0.14' },
    { text: 'It heard you.', start: 0.2, end: 3.2, size: 62, y: 'h*0.19' },
    { text: 'Crouch and stay quiet', start: 3.8, end: 7.0, size: 56, y: 'h*0.14' },
    { text: 'THE BACKROOMS', start: 6.2, end: 8.4, size: 40, y: 'h*0.74' },
  ] : [
    { text: 'Ты услышал его.', start: 0.2, end: 3.2, size: 62, y: 'h*0.14' },
    { text: 'Оно услышало тебя.', start: 0.2, end: 3.2, size: 62, y: 'h*0.19' },
    { text: 'Присядь и не шуми', start: 3.8, end: 7.0, size: 56, y: 'h*0.14' },
    { text: 'THE BACKROOMS', start: 6.2, end: 8.4, size: 40, y: 'h*0.74' },
  ])
}

await mkdir(OUT, { recursive: true })
await mkdir(WORK, { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  if (!only || only === 'door') await clipDoor(browser, base)
  if (!only || only === 'steps') await clipSteps(browser, base)
} finally {
  await browser.close()
  await server.close()
}
