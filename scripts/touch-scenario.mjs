import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

/**
 * Emulated touch controls scenario: simultaneous stick and look, pause from
 * touch, pointer cancellation and orientation pause. Lab only, not a physical
 * phone substitute.
 * Run: npm run build && npm run scenario:touch
 */
const DIST = resolve('dist')
if (!existsSync(join(DIST, 'index.html'))) {
  console.error('dist/index.html is missing. Run npm run build first.')
  process.exit(1)
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.xml': 'application/xml',
}

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1')
  const relative = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)
  const file = resolve(DIST, '.' + relative)
  if (!file.startsWith(DIST) || !existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404)
    response.end('not found')
    return
  }
  response.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' })
  createReadStream(file).pipe(response)
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const origin = `http://127.0.0.1:${server.address().port}`

function findChromium() {
  if (process.env.CHROMIUM_PATH && existsSync(process.env.CHROMIUM_PATH)) return process.env.CHROMIUM_PATH
  const roots = [
    join(homedir(), 'Library/Caches/ms-playwright'),
    join(homedir(), '.cache/ms-playwright'),
    join(homedir(), 'AppData/Local/ms-playwright'),
  ]
  const relative = [
    'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    'chrome-mac/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    'chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium',
    'chrome-linux/chrome',
    'chrome-linux64/chrome',
    'chrome-win/chrome.exe',
    'chrome-headless-shell-mac-arm64/chrome-headless-shell',
    'chrome-headless-shell-linux64/chrome-headless-shell',
  ]
  for (const root of roots) {
    if (!existsSync(root)) continue
    const versions = readdirSync(root)
      .filter(name => /^chromium(?:-headless-shell)?-\d+$/.test(name))
      .sort((a, b) => Number(b.split('-').at(-1)) - Number(a.split('-').at(-1)))
    for (const version of versions) {
      for (const path of relative) {
        const candidate = join(root, version, path)
        if (existsSync(candidate)) return candidate
      }
    }
  }
  return undefined
}

const browser = await chromium.launch({
  headless: true,
  ...(findChromium() ? { executablePath: findChromium() } : {}),
})
const failures = []
const check = (condition, message) => {
  if (!condition) failures.push(message)
  else process.stdout.write(`ok ${message}\n`)
}
const context = await browser.newContext({
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'ru-RU',
  userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
})
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(String(error)))
const client = await context.newCDPSession(page)
await page.addInitScript(() => {
  try {
    localStorage.setItem('backrooms.safetyNotice', '1')
    localStorage.setItem('backrooms.campaign.v1', JSON.stringify({
      version: 1, order: 2, unlocked: 5, progress: {}, records: {}, collection: {},
    }))
    sessionStorage.setItem('backrooms.introDone', '1')
  } catch { /* Optional storage. */ }
})

const snapshot = () => page.evaluate(() => window.__dev.snapshot())
const touch = (type, points) => client.send('Input.dispatchTouchEvent', {
  type,
  touchPoints: points.map(point => ({
    x: point.x, y: point.y, id: point.id, radiusX: 10, radiusY: 10, force: 1,
  })),
})
const point = (x, y, id) => ({ x, y, id })

try {
  await page.goto(`${origin}/?dev=1&seed=42&skipPrologue=1&level=level0`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('html.menu-ready', { timeout: 45000 })
  await page.locator('#play').tap()
  await page.waitForFunction(() => window.__dev?.snapshot().playing === true, undefined, { timeout: 120000 })
  await page.evaluate(() => {
    window.__dev.setGod(true)
    window.__dev.setBeingOff(true)
    document.querySelector('#dev-panel')?.remove()
  })
  check(await page.locator('#touch-controls').isVisible(), 'touch controls are visible in touch mode')
  const stickBox = await page.locator('#stick').boundingBox()
  const stickCenter = { x: stickBox.x + stickBox.width / 2, y: stickBox.y + stickBox.height / 2 }
  const radius = stickBox.width * 0.32
  const lookPoint = { x: 760, y: 90 }
  const targetAtLook = await page.evaluate(({ x, y }) => {
    const element = document.elementFromPoint(x, y)
    return {
      action: element?.closest('button')?.getAttribute('data-action') ?? '',
      tag: element?.tagName ?? '',
      id: element?.id ?? '',
      inPanel: Boolean(element?.closest('#touch-controls')),
    }
  }, lookPoint)
  check(targetAtLook.action === '' && targetAtLook.inPanel, `look touch point reaches the touch panel: ${JSON.stringify(targetAtLook)}`)

  // One finger moves the stick while another looks around.
  const before = await snapshot()
  await touch('touchStart', [point(stickCenter.x, stickCenter.y, 1), point(lookPoint.x, lookPoint.y, 2)])
  await page.waitForTimeout(100)
  await touch('touchMove', [point(stickCenter.x, stickCenter.y - radius, 1), point(lookPoint.x + 70, lookPoint.y + 12, 2)])
  await page.waitForTimeout(450)
  const during = await snapshot()
  const moved = Math.hypot(during.position.x - before.position.x, during.position.z - before.position.z)
  check(moved > 0.1, `stick moves the player while the second finger is down: ${moved.toFixed(2)} m`)
  check(Math.abs(during.position.yaw - before.position.yaw) > 0.05, 'second finger turns the camera at the same time')
  await touch('touchEnd', [])
  await page.waitForTimeout(450)
  const releasedA = await snapshot()
  await page.waitForTimeout(250)
  const releasedB = await snapshot()
  const drift = Math.hypot(releasedB.position.x - releasedA.position.x, releasedB.position.z - releasedA.position.z)
  check(drift < 0.05, `releasing touches stops movement: ${drift.toFixed(3)} m`)
  check(await page.evaluate(() => document.querySelector('#stick > div').style.transform === ''), 'stick returns to zero after release')

  // Pointer cancellation releases the stick and does not leave it stuck.
  await touch('touchStart', [point(stickCenter.x, stickCenter.y, 3)])
  await touch('touchMove', [point(stickCenter.x, stickCenter.y - radius, 3)])
  await page.waitForTimeout(300)
  await touch('touchCancel', [])
  await page.waitForTimeout(300)
  check(await page.evaluate(() => document.querySelector('#stick > div').style.transform === ''), 'pointer cancel resets the stick')
  const canceledA = await snapshot()
  await page.waitForTimeout(250)
  const canceledB = await snapshot()
  const cancelDrift = Math.hypot(canceledB.position.x - canceledA.position.x, canceledB.position.z - canceledA.position.z)
  check(cancelDrift < 0.05, `pointer cancel stops movement: ${cancelDrift.toFixed(3)} m`)

  // A second finger on Pause while moving hides controls and pauses the run.
  const pauseBox = await page.locator('#touch-controls [data-action="pause"]').boundingBox()
  const pausePoint = { x: pauseBox.x + pauseBox.width / 2, y: pauseBox.y + pauseBox.height / 2 }
  await touch('touchStart', [point(stickCenter.x, stickCenter.y, 4), point(pausePoint.x, pausePoint.y, 5)])
  await page.waitForTimeout(250)
  check(await page.evaluate(() => {
    const menu = document.querySelector('main')
    return menu && !menu.hidden && menu.dataset.mode === 'pause'
  }), 'pause works from touch while movement is active')
  check(!(await page.locator('#touch-controls').isVisible()), 'touch controls hide on pause')
  check((await snapshot()).playing === false, 'pause stops the game loop')
  await touch('touchEnd', [])
  await page.waitForTimeout(150)
  check(await page.evaluate(() => document.querySelector('#stick > div').style.transform === ''), 'pause resets the stick')

  await page.locator('#play').tap()
  await page.waitForFunction(() => window.__dev?.snapshot().playing === true && document.querySelector('main').hidden === true, undefined, { timeout: 5000 })
  check(await page.locator('#touch-controls').isVisible(), 'resume returns to touch controls')
  check(await page.evaluate(() => document.querySelector('#stick > div').style.transform === ''), 'resume starts with a zeroed stick')

  // Portrait orientation pauses touch play.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => {
    const menu = document.querySelector('main')
    return menu && !menu.hidden && menu.dataset.mode === 'pause'
  }, undefined, { timeout: 5000 })
  check((await snapshot()).playing === false, 'portrait orientation pauses touch play')
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(250)
  await page.locator('#play').tap()
  await page.waitForFunction(() => window.__dev?.snapshot().playing === true, undefined, { timeout: 5000 })
  check(true, 'landscape resume works after orientation pause')
  check(errors.length === 0, `touch scenario has no page errors: ${errors.slice(0, 1).join(' | ')}`)
} catch (error) {
  failures.push(`touch scenario aborted: ${error instanceof Error ? error.message : String(error)}`)
} finally {
  await context.close()
  await browser.close()
  server.close()
}

if (failures.length) {
  console.error('\nTouch scenario failed:')
  for (const failure of failures) console.error(' - ' + failure)
  process.exit(1)
}
console.log('\nTouch scenario passed')
