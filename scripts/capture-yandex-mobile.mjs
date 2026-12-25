/**
 * Capture landscape mobile screenshots for the Yandex Games card (1920x1080, touch UI).
 * Run after `npm run build`: node scripts/capture-yandex-mobile.mjs [outDir]
 */
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const OUT = process.argv[2] ?? 'docs/media/store/mobile'
const LOCALE = process.argv[3] ?? 'ru-RU'
const WIDTH = 1920
const HEIGHT = 1080

const seedScript = () => {
  try {
    localStorage.setItem('backrooms.safetyNotice', '1')
    sessionStorage.setItem('backrooms.introDone', '1')
    localStorage.setItem('backrooms.campaign.v1', JSON.stringify({
      version: 1, order: 2, unlocked: 5,
      progress: {
        level0: {
          levelId: 'level0', version: 1, seed: 42, checkpoint: 'spawn', elapsed: 120,
          signals: [], sealed: false, radio: true, crt: true,
        },
      },
      records: {}, collection: {},
    }))
  } catch { /* Optional storage. */ }
}

const shots = [
  { file: 'mobile-01-pole-room.png', x: -0.6, z: 3.0, yaw: Math.PI + 0.12, pitch: -0.02 },
  { file: 'mobile-02-blue-tape-door.png', x: -1.5, z: -0.45, yaw: -0.56, pitch: -0.03 },
  { file: 'mobile-03-dinner-room.png', x: 26.05, z: 9.9, yaw: -2.343, pitch: -0.24 },
]

await mkdir(OUT, { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({
  viewport: { width: WIDTH, height: HEIGHT },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 1,
  locale: LOCALE,
})
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(String(error)))
try {
  await page.addInitScript(seedScript)
  await page.goto(`${base}?dev=1&skipPrologue=1&seed=42&level=level0&resume=1`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('html.menu-ready', { timeout: 60000 })
  await page.locator('#play').tap()
  await page.waitForFunction(() => window.__dev?.snapshot().playing === true &&
    window.__dev.snapshot().levelId === 'level0', undefined, { timeout: 120000 })
  await page.evaluate(() => {
    window.__dev.setGod(true)
    window.__dev.setBeingOff(true)
    document.querySelector('#dev-panel')?.remove()
    document.querySelector('pre')?.setAttribute('hidden', '')
  })
  const touch = await page.evaluate(() => ({
    controls: getComputedStyle(document.querySelector('#touch-controls')).display,
    hidden: document.querySelector('#touch-controls').hidden,
    coarse: matchMedia('(pointer: coarse)').matches,
    snapshot: window.__dev.snapshot(),
  }))
  console.log('touch', touch)
  await page.waitForTimeout(1200)
  for (const shot of shots) {
    await page.evaluate(pose => window.__dev.teleportTo(pose.x, pose.z, pose.yaw, pose.pitch), shot)
    await page.waitForTimeout(900)
    await page.screenshot({ path: `${OUT}/${shot.file}`, type: 'png' })
    console.log('wrote', `${OUT}/${shot.file}`)
  }
  if (errors.length) throw new Error(errors.join('\n'))
} finally {
  await context.close()
  await browser.close()
  await server.close()
}
