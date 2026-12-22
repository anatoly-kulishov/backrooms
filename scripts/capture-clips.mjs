/**
 * Record three vertical 9:16 clips from real gameplay scenes.
 * Run: npm run build && npm run capture:clips [-- door|steps|depot]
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
const only = ['door', 'steps', 'depot'].find(name => args.has(name))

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
    locale: 'ru-RU',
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
  await recordClip(browser, base, 'door', { sealed: false, radio: false, crt: false }, async page => {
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
  }, '&resume=1', [
    { text: 'Отвернись на секунду', start: 0.2, end: 2.5, size: 64, y: 'h*0.14' },
    { text: 'Проход исчез', start: 4.6, end: 7.2, size: 64, y: 'h*0.14' },
    { text: 'THE BACKROOMS', start: 5.2, end: 7.2, size: 40, y: 'h*0.74' },
  ])
}

async function clipSteps(browser, base) {
  await recordClip(browser, base, 'steps', null, async page => {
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
  }, '', [
    { text: 'Ты услышал его.', start: 0.2, end: 3.2, size: 62, y: 'h*0.14' },
    { text: 'Оно услышало тебя.', start: 0.2, end: 3.2, size: 62, y: 'h*0.19' },
    { text: 'Присядь и не шуми', start: 3.8, end: 7.0, size: 56, y: 'h*0.14' },
    { text: 'THE BACKROOMS', start: 6.2, end: 8.4, size: 40, y: 'h*0.74' },
  ])
}

async function clipDepot(browser, base) {
  await recordClip(browser, base, 'depot', { sealed: true }, async page => {
    await page.evaluate(() => window.__dev.setBeingOff(true))
    // Blue tape door opens to the Freight Depot once both devices are on.
    await page.evaluate(() => window.__dev.teleportTo(0.05, 0.55, 0, -0.03))
    await page.waitForTimeout(1800)
    await page.keyboard.down('w')
    await page.waitForTimeout(2300)
    await page.keyboard.up('w')
    await page.waitForFunction(() => {
      const menu = document.querySelector('main')
      return menu && !menu.hidden && menu.dataset.mode === 'complete'
    }, undefined, { timeout: 15000 }).catch(() => {})
    await page.waitForTimeout(250)
    const next = page.locator('#next-level')
    if (await next.isVisible().catch(() => false)) {
      await next.click()
      await page.waitForSelector('html.menu-ready', { timeout: 60000 })
      await page.waitForTimeout(200)
      await page.locator('#play').click()
      await page.waitForFunction(() => window.__dev?.snapshot().levelId === 'level1' &&
        window.__dev.snapshot().playing === true, undefined, { timeout: 120000 })
      await page.evaluate(() => {
        window.__dev.setBeingOff(true)
        document.querySelector('#dev-panel')?.remove()
      })
      const exit = await page.evaluate(() => window.__dev.spots().find(s => s.id === 'exit'))
      await page.evaluate(s => window.__dev.teleportTo(s.x, s.z, s.yaw, s.pitch ?? -0.03), exit)
      await page.waitForTimeout(3600)
    }
  }, '&resume=1', [
    { text: 'Думал, это выход?', start: 0.2, end: 1.9, size: 62, y: 'h*0.14' },
    { text: 'Два уровня. Попробуй выбраться.', start: 2.0, end: 5.4, size: 50, y: 'h*0.14' },
    { text: 'THE BACKROOMS', start: 2.4, end: 5.4, size: 40, y: 'h*0.74' },
  ], [[0, 1.95], [5.0, null]])
}

await mkdir(OUT, { recursive: true })
await mkdir(WORK, { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  if (!only || only === 'door') await clipDoor(browser, base)
  if (!only || only === 'steps') await clipSteps(browser, base)
  if (!only || only === 'depot') await clipDepot(browser, base)
} finally {
  await browser.close()
  await server.close()
}
