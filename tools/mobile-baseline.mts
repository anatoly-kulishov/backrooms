/**
 * Reproducible startup and frame baseline for The Backrooms.
 * Serves the production build from dist/, launches the game through the normal
 * Play button path, records raw frame intervals and resource timings, then
 * visits fixed scripted cameras for Level 0.
 *
 * Run: npm run build && npm run perf:baseline -- --runs 5 --devices desktop
 */
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir, release } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { configureWorld } from '../src/level0/world/world'
import { depthStage } from '../src/level0/world/depth'
import { storyCrtItem } from '../src/level0/world/procedural'
import { CELL, level0Spawn } from '../src/level0/world/plan'

type Point = { name: string; x: number; z: number; yaw: number; pitch: number }
type CacheMode = 'clean' | 'warm' | 'sw'
type DevicePreset = {
  id: string
  viewport: { width: number; height: number }
  deviceScaleFactor: number
  isMobile: boolean
  hasTouch: boolean
  cpuThrottle: number
  userAgent?: string
}

const DEVICES: Record<string, DevicePreset> = {
  desktop: {
    id: 'desktop',
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
    cpuThrottle: 1,
  },
  android: {
    id: 'android',
    viewport: { width: 800, height: 360 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    cpuThrottle: 4,
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  },
  iphone: {
    id: 'iphone',
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    cpuThrottle: 4,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  },
  /** Budget 2020 Android: 720p panel, 6x CPU throttle, touch controls. */
  weak: {
    id: 'weak',
    viewport: { width: 640, height: 360 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    cpuThrottle: 6,
    userAgent: 'Mozilla/5.0 (Linux; Android 10; Redmi 9A) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  },
}

const MIME: Record<string, string> = {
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

function option(name: string, fallback: string) {
  const index = process.argv.indexOf('--' + name)
  if (index < 0) return fallback
  return process.argv[index + 1] ?? fallback
}

function flag(name: string) {
  return process.argv.includes('--' + name)
}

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

function yawTo(dx: number, dz: number) {
  return Math.atan2(-dx, -dz)
}

function routeFor(seed: number): Point[] {
  const world = configureWorld('level0', seed)
  const route = world.route
  const stages = new Map<number, number>()
  route.forEach(([ix, iz], index) => {
    const stage = depthStage(ix, iz)
    if (!stages.has(stage)) stages.set(stage, index)
  })
  // Use the last cell of stage 0 before the first drop as the six-stage marker.
  for (let index = 0; index < route.length; index++) {
    const [ix, iz] = route[index]
    if (depthStage(ix, iz) === 0 && route[index + 1] && depthStage(...route[index + 1]) > 0) {
      stages.set(0, index)
      break
    }
  }
  const atRoute = (name: string, index: number): Point => {
    const [ix, iz] = route[index]
    const next = route[index + 1]
    return {
      name,
      x: ix * CELL,
      z: iz * CELL,
      yaw: next ? yawTo(next[0] - ix, next[1] - iz) : 0,
      pitch: -0.05,
    }
  }
  const guestIndex = route.findIndex(([ix, iz]) => ix === world.greeter[0] && iz === world.greeter[1])
  const points: Point[] = [
    { name: 'spawn', x: level0Spawn.x, z: level0Spawn.z, yaw: level0Spawn.yaw, pitch: -0.05 },
  ]
  if (guestIndex >= 0) points.push(atRoute('guest', guestIndex))
  for (const stage of [...stages.keys()].sort((a, b) => a - b)) {
    points.push(atRoute('stage-' + stage, stages.get(stage)!))
  }
  const crt = storyCrtItem()
  points.push({ name: 'far-crt', x: crt.x, z: crt.z + 3, yaw: 0, pitch: -0.05 })
  points.push({ name: 'return', x: level0Spawn.x, z: level0Spawn.z, yaw: level0Spawn.yaw, pitch: -0.05 })
  return points
}

function percentile(sorted: number[], value: number) {
  if (!sorted.length) return null
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * value))]
}

function summarizeFrames(frames: number[]) {
  const sorted = [...frames].sort((a, b) => a - b)
  const round = (value: number | null) => value === null ? null : Math.round(value * 100) / 100
  return {
    samples: frames.length,
    p50: round(percentile(sorted, 0.5)),
    p95: round(percentile(sorted, 0.95)),
    p99: round(percentile(sorted, 0.99)),
    max: round(sorted.at(-1) ?? null),
    gt50: frames.filter(ms => ms > 50).length,
    gt100: frames.filter(ms => ms > 100).length,
  }
}

function csv(value: unknown) {
  const text = value === null || value === undefined ? '' : String(value)
  return /[",\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
}

const DIST = resolve('dist')
if (!existsSync(join(DIST, 'index.html'))) {
  console.error('dist/index.html is missing. Run npm run build first.')
  process.exit(1)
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
  const headers: Record<string, string> = { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' }
  if (url.pathname.startsWith('/assets/')) headers['cache-control'] = 'public, max-age=31536000, immutable'
  else if (url.pathname === '/sw.js') headers['cache-control'] = 'no-cache'
  else if (url.pathname.startsWith('/mobile/')) headers['cache-control'] = 'public, max-age=0, must-revalidate'
  response.writeHead(200, headers)
  createReadStream(file).pipe(response)
})
await new Promise<void>(done => server.listen(0, '127.0.0.1', () => done()))
const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`

const levels = option('levels', 'level0')
  .split(',')
  .map(name => name.trim())
  .filter(name => name === 'level0')
const devices = option('devices', 'desktop')
  .split(',')
  .map(name => name.trim())
  .filter((name): name is keyof typeof DEVICES => name in DEVICES)
const runs = Math.max(1, Number(option('runs', '5')) || 5)
const seed = Math.max(0, Math.floor(Number(option('seed', '42')) || 42))
const windowMs = Math.max(250, Number(option('window', '1200')) || 1200)
const cache = option('cache', 'clean') as CacheMode
const quality = option('quality', '')
const software = flag('software')
const soakSeconds = Math.max(0, Number(option('soak', '0')) || 0)
const startWaitMs = Math.max(0, Number(option('start-wait', '0')) || 0)
const gate = flag('gate')
const maxP95 = Number(option('max-p95', '33.3')) || 33.3
const maxLongTask = Number(option('max-long-task', '250')) || 250
const outDir = resolve(option('out', 'test-results/perf/latest'))

if (!levels.length || !devices.length) {
  console.error('No levels or devices selected.')
  process.exit(1)
}
if (!['clean', 'warm', 'sw'].includes(cache)) {
  console.error('--cache must be clean, warm or sw')
  process.exit(1)
}

const executablePath = findChromium()
const browser = await chromium.launch({
  headless: !flag('headed'),
  ...(executablePath ? { executablePath } : {}),
  ...(software
    ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }
    : {}),
})
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
const buildId = `${pkg.version}+${process.env.BUILD_SHA ?? 'local'}`
const host = `${flag('headed') ? 'chromium-headed' : 'chromium-headless'}`
const osName = `${process.platform} ${release()}`
const records: Array<Record<string, unknown>> = []
const details: Array<Record<string, unknown>> = []

const INIT_SCRIPT = `(() => {
  try {
    localStorage.setItem('backrooms.safetyNotice', '1')
    localStorage.setItem('backrooms.campaign.v1', JSON.stringify({
      version: 1, order: 2, unlocked: 5, progress: {}, records: {}, collection: {}
    }))
    sessionStorage.setItem('backrooms.introDone', '1')
  } catch (error) {}
  var probe = {
    frames: [],
    recording: false,
    last: 0,
    start: function () {
      this.frames = []
      this.recording = true
      this.last = 0
      var self = this
      function loop(time) {
        if (!self.recording) return
        if (self.last) self.frames.push(time - self.last)
        self.last = time
        requestAnimationFrame(loop)
      }
      requestAnimationFrame(loop)
    },
    stop: function () {
      this.recording = false
      return this.frames.slice()
    }
  }
  window.__perfProbe = probe
  var allFrames = []
  window.__perfAllFrames = allFrames
  var lastAllFrame = 0
  function allFrameLoop(time) {
    if (lastAllFrame) {
      allFrames.push([Math.round(lastAllFrame * 100) / 100, Math.round((time - lastAllFrame) * 100) / 100])
    }
    lastAllFrame = time
    requestAnimationFrame(allFrameLoop)
  }
  requestAnimationFrame(allFrameLoop)
  var longTasks = []
  window.__perfLongTasks = longTasks
  var longTaskSpans = []
  window.__perfLongTaskSpans = longTaskSpans
  try {
    var observer = new PerformanceObserver(function (list) {
      list.getEntries().forEach(function (entry) {
        longTasks.push(Math.round(entry.duration * 100) / 100)
        longTaskSpans.push({
          start: Math.round(entry.startTime * 100) / 100,
          duration: Math.round(entry.duration * 100) / 100
        })
      })
    })
    observer.observe({ type: 'longtask', buffered: true })
  } catch (error) {}
  window.addEventListener('webglcontextlost', function () {
    window.__perfContextLost = (window.__perfContextLost || 0) + 1
  })
})()`

async function instrument(page: import('playwright-core').Page, preset: DevicePreset) {
  await page.addInitScript(INIT_SCRIPT)
  const client = await page.context().newCDPSession(page)
  if (preset.cpuThrottle > 1) {
    await client.send('Emulation.setCPUThrottlingRate', { rate: preset.cpuThrottle })
  }
}

async function openContext(preset: DevicePreset, allowServiceWorker: boolean) {
  const context = await browser.newContext({
    viewport: preset.viewport,
    deviceScaleFactor: preset.deviceScaleFactor,
    isMobile: preset.isMobile,
    hasTouch: preset.hasTouch,
    locale: 'ru-RU',
    userAgent: preset.userAgent,
    serviceWorkers: allowServiceWorker ? 'allow' : 'block',
  })
  return context
}

function gameUrl(level: 'level0') {
  const params = new URLSearchParams({ dev: '1', seed: String(seed), skipPrologue: '1', level })
  if (quality) params.set('quality', quality)
  return `${origin}/?${params}`
}

async function newMeasuredPage(context: import('playwright-core').BrowserContext, preset: DevicePreset) {
  const page = await context.newPage()
  await instrument(page, preset)
  return page
}

async function launchGame(page: import('playwright-core').Page, level: 'level0', preset: DevicePreset) {
  const errors: string[] = []
  const pageErrors: string[] = []
  const failedRequests: Array<{ url: string; error: string }> = []
  const resources: Array<Record<string, unknown>> = []
  page.on('pageerror', error => pageErrors.push(String(error)))
  page.on('console', message => {
    if (message.type() !== 'error') return
    const location = message.location().url
    if (location && !location.startsWith(origin)) return
    errors.push(message.text())
  })
  page.on('requestfailed', request => {
    failedRequests.push({ url: request.url(), error: request.failure()?.errorText ?? '' })
  })
  page.on('response', response => {
    resources.push({ url: response.url(), status: response.status(), method: response.request().method() })
  })
  await page.goto(gameUrl(level), { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('html.menu-ready', { timeout: 45000 })
  await page.evaluate(() => {
    ;(window as unknown as { __perfClickAt: number }).__perfClickAt = performance.now()
  })
  if (preset.hasTouch) await page.locator('#play').tap()
  else await page.locator('#play').click()
  await page.waitForFunction(
    () => {
      const dev = (window as unknown as { __dev?: { snapshot(): { playing: boolean } } }).__dev
      return dev?.snapshot().playing === true
    },
    undefined,
    { timeout: 120000 },
  )
  const before = await page.evaluate(() => {
    const dev = (window as unknown as { __dev: { snapshot(): { position: { x: number; z: number } } } }).__dev
    const position = dev.snapshot().position
    ;(window as unknown as { __perfStartX: number; __perfStartZ: number }).__perfStartX = position.x
    ;(window as unknown as { __perfStartX: number; __perfStartZ: number }).__perfStartZ = position.z
    return position
  })
  const keyAt = await page.evaluate(() => performance.now())
  await page.keyboard.down('KeyW')
  const moved = await page.waitForFunction(() => {
    const w = window as unknown as {
      __dev: { snapshot(): { position: { x: number; z: number } } }
      __perfStartX: number
      __perfStartZ: number
    }
    const now = w.__dev.snapshot().position
    return Math.hypot(now.x - w.__perfStartX, now.z - w.__perfStartZ) > 0.04
  }, undefined, { timeout: 1500 }).then(() => true).catch(() => false)
  await page.keyboard.up('KeyW')
  const controlAt = await page.evaluate(() => performance.now())
  const data = await page.evaluate(() => {
    const w = window as unknown as {
      __perfClickAt: number
      __dev: { snapshot(): Record<string, unknown> }
      __level0Metrics: () => Record<string, unknown>
      __backroomsVitals: () => Record<string, unknown>
      __perfLongTasks: number[]
      __perfLongTaskSpans: Array<{ start: number; duration: number }>
      __perfAllFrames: Array<[number, number]>
      __perfContextLost?: number
    }
    const marks = performance.getEntriesByType('mark')
      .filter(entry => entry.name.startsWith('backrooms:'))
      .map(entry => ({ name: entry.name.slice('backrooms:'.length), at: Math.round(entry.startTime * 100) / 100 }))
    const timing = performance.getEntriesByType('resource').map(entry => {
      const item = entry as PerformanceResourceTiming
      return {
        url: item.name,
        initiator: item.initiatorType,
        start: Math.round(item.startTime * 100) / 100,
        duration: Math.round(item.duration * 100) / 100,
        transferSize: item.transferSize,
        encodedBodySize: item.encodedBodySize,
        decodedBodySize: item.decodedBodySize,
      }
    })
    const canvas = document.querySelector('canvas')
    const gl = canvas?.getContext('webgl2')
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    const gpu = gl ? (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : 'NA'
    const memory = (performance as unknown as {
      memory?: { usedJSHeapSize?: number; totalJSHeapSize?: number; jsHeapSizeLimit?: number }
    }).memory
    return {
      clickAt: Math.round(w.__perfClickAt * 100) / 100,
      marks,
      timing,
      longTasks: w.__perfLongTasks ?? [],
      longTaskSpans: w.__perfLongTaskSpans ?? [],
      allFrames: w.__perfAllFrames ?? [],
      contextLost: w.__perfContextLost ?? 0,
      memory: memory?.usedJSHeapSize !== undefined ? {
        usedMB: Math.round(memory.usedJSHeapSize / 104857.6) / 10,
        totalMB: Math.round((memory.totalJSHeapSize ?? 0) / 104857.6) / 10,
        limitMB: Math.round((memory.jsHeapSizeLimit ?? 0) / 104857.6) / 10,
      } : null,
      dev: w.__dev.snapshot(),
      metrics: w.__level0Metrics(),
      vitals: w.__backroomsVitals(),
      gpu: String(gpu),
      viewport: {
        innerWidth, innerHeight, dpr: devicePixelRatio,
        screenWidth: screen.width, screenHeight: screen.height,
        hardwareConcurrency: navigator.hardwareConcurrency,
        deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null,
        ua: navigator.userAgent,
      },
    }
  })
  const mark = (name: string) => {
    const found = data.marks.filter(item => item.name === name)
    return found.length ? found[found.length - 1].at : null
  }
  const startIntent = mark('start-intent')
  const phases = {
    menu_ready_ms: mark('menu-ready'),
    start_intent_ms: startIntent,
    webgl_ready_after_intent_ms: startIntent !== null && mark('webgl-ready') !== null ? mark('webgl-ready')! - startIntent : null,
    mode_import_after_intent_ms: startIntent !== null && mark('mode-import') !== null ? mark('mode-import')! - startIntent : null,
    physics_after_intent_ms: startIntent !== null && mark('physics') !== null ? mark('physics')! - startIntent : null,
    first_frame_after_intent_ms: startIntent !== null && mark('first-frame') !== null ? mark('first-frame')! - startIntent : null,
    game_ready_after_intent_ms: startIntent !== null && mark('game-ready') !== null ? mark('game-ready')! - startIntent : null,
    game_started_after_intent_ms: startIntent !== null && mark('game-started') !== null ? mark('game-started')! - startIntent : null,
    first_play_frame_after_intent_ms: startIntent !== null && mark('first-play-frame') !== null ? mark('first-play-frame')! - startIntent : null,
    click_to_control_ms: Math.round((controlAt - data.clickAt) * 100) / 100,
    input_response_ms: Math.round((controlAt - keyAt) * 100) / 100,
  }
  const transferBytes = data.timing.reduce((sum, item) => sum + item.transferSize, 0)
  const encodedBytes = data.timing.reduce((sum, item) => sum + item.encodedBodySize, 0)
  const playAt = mark('first-play-frame') ?? mark('game-started') ?? data.clickAt
  const gameplayLongTasks = data.longTaskSpans
    .filter(entry => entry.start >= playAt)
    .map(entry => entry.duration)
  const gameplayLongTaskMax = gameplayLongTasks.length ? Math.max(...gameplayLongTasks) : 0
  const startupFrames = data.allFrames
    .filter(([at]) => at >= playAt && at <= playAt + 3000)
    .map(([, ms]) => ms)
  const startup = summarizeFrames(startupFrames)
  return {
    ...data, phases, transferBytes, encodedBytes, errors, pageErrors, failedRequests, resources, moved, controlAt,
    gameplayLongTasks, gameplayLongTaskMax, startup, startupFrames,
  }
}

async function soakPasses(page: import('playwright-core').Page, points: Point[], seconds: number) {
  const passes: Array<Record<string, unknown>> = []
  const deadline = Date.now() + seconds * 1000
  let pass = 0
  while (Date.now() < deadline) {
    pass++
    const pooled: number[] = []
    for (const point of points) {
      await page.evaluate(({ x, z, yaw, pitch }) => {
        const dev = (window as unknown as { __dev: { teleportTo(x: number, z: number, yaw: number, pitch: number): boolean } }).__dev
        dev.teleportTo(x, z, yaw, pitch)
      }, point)
      await page.waitForTimeout(Math.min(200, windowMs))
      await page.evaluate(() => {
        const probe = (window as unknown as { __perfProbe: { start(): void } }).__perfProbe
        probe.start()
      })
      await page.waitForTimeout(Math.min(500, windowMs))
      const frames = await page.evaluate(() => (window as unknown as { __perfProbe: { stop(): number[] } }).__perfProbe.stop())
      pooled.push(...frames)
    }
    passes.push({ pass, frame: summarizeFrames(pooled) })
    console.log(`soak pass ${pass}: p95 ${(passes.at(-1)!.frame as { p95: number }).p95}`)
  }
  return passes
}

async function collectSegments(page: import('playwright-core').Page, points: Point[]) {
  const segments: Array<Record<string, unknown>> = []
  await page.evaluate(() => {
    const dev = (window as unknown as { __dev: { setGod(on: boolean): void; setBeingOff(on: boolean): void } }).__dev
    dev.setGod(true)
    dev.setBeingOff(true)
  })
  for (const point of points) {
    await page.evaluate(({ x, z, yaw, pitch }) => {
      const dev = (window as unknown as { __dev: { teleportTo(x: number, z: number, yaw: number, pitch: number): boolean } }).__dev
      dev.teleportTo(x, z, yaw, pitch)
    }, point)
    await page.waitForTimeout(350)
    await page.evaluate(() => {
      const probe = (window as unknown as { __perfProbe: { start(): void } }).__perfProbe
      probe.start()
    })
    await page.waitForTimeout(windowMs)
    const frames = await page.evaluate(() => (window as unknown as { __perfProbe: { stop(): number[] } }).__perfProbe.stop())
    const state = await page.evaluate(() => {
      const w = window as unknown as {
        __dev: { snapshot(): Record<string, unknown> }
        __level0Metrics: () => Record<string, unknown>
      }
      return { dev: w.__dev.snapshot(), metrics: w.__level0Metrics() }
    })
    segments.push({
      name: point.name,
      x: point.x,
      z: point.z,
      yaw: point.yaw,
      pitch: point.pitch,
      frame: summarizeFrames(frames),
      frames: frames.map(ms => Math.round(ms * 100) / 100),
      ...state,
    })
  }
  return segments
}

async function collectWalk(page: import('playwright-core').Page, spawn: Point, durationMs = 2500) {
  await page.evaluate(({ x, z, yaw, pitch }) => {
    const dev = (window as unknown as {
      __dev: {
        teleportTo(x: number, z: number, yaw: number, pitch: number): boolean
        snapshot(): { position: { x: number; z: number } }
      }
    }).__dev
    dev.teleportTo(x, z, yaw, pitch)
    const position = dev.snapshot().position
    ;(window as unknown as { __walkStartX: number; __walkStartZ: number }).__walkStartX = position.x
    ;(window as unknown as { __walkStartX: number; __walkStartZ: number }).__walkStartZ = position.z
  }, spawn)
  await page.waitForTimeout(300)
  await page.keyboard.down('KeyW')
  await page.evaluate(() => (window as unknown as { __perfProbe: { start(): void } }).__perfProbe.start())
  await page.waitForTimeout(durationMs)
  const frames = await page.evaluate(() => (window as unknown as { __perfProbe: { stop(): number[] } }).__perfProbe.stop())
  await page.keyboard.up('KeyW')
  const moved = await page.evaluate(() => {
    const w = window as unknown as {
      __dev: { snapshot(): { position: { x: number; z: number } } }
      __walkStartX: number
      __walkStartZ: number
    }
    const p = w.__dev.snapshot().position
    return Math.hypot(p.x - w.__walkStartX, p.z - w.__walkStartZ)
  })
  return { frame: summarizeFrames(frames), frames: frames.map(ms => Math.round(ms * 100) / 100), moved: Math.round(moved * 100) / 100 }
}

async function warmPage(context: import('playwright-core').BrowserContext, preset: DevicePreset) {
  const page = await newMeasuredPage(context, preset)
  try {
    await page.goto(gameUrl('level0'), { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('html.menu-ready', { timeout: 45000 })
    if (preset.hasTouch) await page.locator('#play').tap()
    else await page.locator('#play').click()
    await page.waitForFunction(() => {
      const dev = (window as unknown as { __dev?: { snapshot(): { playing: boolean } } }).__dev
      return dev?.snapshot().playing === true
    }, undefined, { timeout: 120000 })
  } finally {
    await page.close()
  }
}

try {
  for (const deviceId of devices) {
    const preset = DEVICES[deviceId]
    for (const level of levels) {
      for (let run = 1; run <= runs; run++) {
        const context = await openContext(preset, cache === 'sw')
        let firstPage: import('playwright-core').Page | undefined
        try {
          if (cache === 'clean') {
            firstPage = await newMeasuredPage(context, preset)
          } else if (cache === 'warm') {
            await warmPage(context, preset)
            firstPage = await newMeasuredPage(context, preset)
          } else {
            const install = await newMeasuredPage(context, preset)
            firstPage = await newMeasuredPage(context, preset)
            await install.goto(gameUrl('level0'), { waitUntil: 'domcontentloaded' })
            await install.waitForSelector('html.menu-ready', { timeout: 45000 })
            await install.evaluate(() => navigator.serviceWorker.ready.then(() => true))
            await install.close()
          }
          const measured = await launchGame(firstPage!, level, preset)
          if (startWaitMs > 0) await firstPage!.waitForTimeout(startWaitMs)
          const points = routeFor(seed)
          const segments = await collectSegments(firstPage!, points)
          const pooled = segments.flatMap(segment => segment.frames as number[])
          const frame = summarizeFrames(pooled)
          const walk = await collectWalk(firstPage!, points.find(point => point.name === 'stage-0') ?? points[0])
          const timely = await firstPage!.evaluate(() => (window as unknown as {
            __perfAllFrames: Array<[number, number]>
          }).__perfAllFrames)
          const playMark = measured.marks.find(entry => entry.name === 'first-play-frame')
            ?? measured.marks.find(entry => entry.name === 'game-started')
          const playAt = playMark?.at ?? measured.clickAt
          const startupFrames = timely
            .filter(([at]) => at >= playAt && at <= playAt + 3000)
            .map(([, ms]) => ms)
          const startup = summarizeFrames(startupFrames)
          const soak = soakSeconds > 0 ? await soakPasses(firstPage!, points, soakSeconds) : []
          const sawContextLoss = (measured.metrics.render as { contextLost: number }).contextLost
          const record = {
            build: buildId,
            device: deviceId,
            OS: osName,
            host,
            bridge: 'none',
            cache,
            network: 'lab-default',
            seed,
            route: `${level}-${seed}`,
            profile: String((measured.metrics as { quality?: string }).quality ?? measured.dev.quality),
            asset_policy: 'A',
            run,
            level,
            play_to_control_ms: measured.phases.click_to_control_ms,
            frame_p50: frame.p50,
            frame_p95: frame.p95,
            frame_p99: frame.p99,
            frames_gt50: frame.gt50,
            frames_gt100: frame.gt100,
            bytes: measured.transferBytes,
            encoded_bytes: measured.encodedBytes,
            requests: measured.timing.length,
            long_tasks: measured.longTasks.length,
            long_task_max_ms: measured.longTasks.length ? Math.max(...measured.longTasks) : 0,
            gameplay_long_tasks: measured.gameplayLongTasks.length,
            gameplay_long_task_max_ms: measured.gameplayLongTaskMax,
            start_p95: startup.p95 ?? 'NA',
            start_max: startup.max ?? 'NA',
            start_gt50: startup.gt50,
            context_losses: sawContextLoss + measured.contextLost,
            outcome: measured.pageErrors.length || measured.errors.length ? 'error' : 'completed',
            quality_mode: quality || 'auto',
            gpu: measured.gpu,
            buffer: `${(measured.metrics as { bufferWidth?: number }).bufferWidth ?? 'NA'}x${(measured.metrics as { bufferHeight?: number }).bufferHeight ?? 'NA'}`,
            calls: (measured.metrics.render as { calls?: number } | undefined)?.calls ?? 'NA',
            triangles: (measured.metrics.render as { triangles?: number } | undefined)?.triangles ?? 'NA',
            chunks: (measured.metrics.loaded as { chunks?: number } | undefined)?.chunks ?? 'NA',
            nav_p95_ms: (measured.metrics.nav as { maxMs?: number } | undefined)?.maxMs ?? 'NA',
            metric_quality: (measured.metrics as { quality?: string }).quality ?? 'NA',
            control_input: measured.moved ? 'moved' : 'no-response',
            software: software ? 'swiftshader' : 'default',
            js_heap_mb: measured.memory?.usedMB ?? 'NA',
            walk_p95: walk.frame.p95 ?? 'NA',
            walk_p99: walk.frame.p99 ?? 'NA',
            walk_max: walk.frame.max ?? 'NA',
            walk_moved_m: walk.moved,
            soak_passes: soak.length || 'NA',
            soak_p95_first: soak[0]?.frame && typeof soak[0].frame === 'object' ? (soak[0].frame as { p95: number | null }).p95 ?? 'NA' : 'NA',
            soak_p95_last: soak.length ? (soak.at(-1)!.frame as { p95: number | null }).p95 ?? 'NA' : 'NA',
          }
          records.push(record)
          details.push({
            ...record,
            phases: measured.phases,
            marks: measured.marks,
            resources: measured.timing,
            responses: measured.resources,
            longTaskMs: measured.longTasks,
            longTaskSpans: measured.longTaskSpans,
            gameplayLongTasks: measured.gameplayLongTasks,
            startup,
            startupFrames,
            errors: measured.errors,
            pageErrors: measured.pageErrors,
            failedRequests: measured.failedRequests,
            viewport: measured.viewport,
            vitals: measured.vitals,
            metrics: measured.metrics,
            dev: measured.dev,
            memory: measured.memory,
            segments,
            walk,
            soak,
          })
          console.log(
            `${deviceId} ${level} run ${run}/${runs}: play->control ${record.play_to_control_ms} ms, ` +
            `p50 ${frame.p50} p95 ${frame.p95} p99 ${frame.p99}, >50 ${frame.gt50}, >100 ${frame.gt100}, ` +
            `${record.profile}, ${record.buffer}, bytes ${record.bytes}, errors ${measured.errors.length}/${measured.pageErrors.length}`,
          )
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          const record = {
            build: buildId,
            device: deviceId,
            OS: osName,
            host,
            bridge: 'none',
            cache,
            network: 'lab-default',
            seed,
            route: `${level}-${seed}`,
            profile: 'NA',
            asset_policy: 'A',
            run,
            level,
            play_to_control_ms: 'NA',
            frame_p50: 'NA',
            frame_p95: 'NA',
            frame_p99: 'NA',
            frames_gt50: 'NA',
            frames_gt100: 'NA',
            bytes: 'NA',
            encoded_bytes: 'NA',
            requests: 'NA',
            long_tasks: 'NA',
            long_task_max_ms: 'NA',
            gameplay_long_tasks: 'NA',
            gameplay_long_task_max_ms: 'NA',
            start_p95: 'NA',
            start_max: 'NA',
            start_gt50: 'NA',
            context_losses: 'NA',
            outcome: 'error',
            quality_mode: quality || 'auto',
            gpu: 'NA',
            buffer: 'NA',
            calls: 'NA',
            triangles: 'NA',
            chunks: 'NA',
            nav_p95_ms: 'NA',
            metric_quality: 'NA',
            control_input: 'NA',
            software: software ? 'swiftshader' : 'default',
            js_heap_mb: 'NA',
            walk_p95: 'NA',
            walk_p99: 'NA',
            walk_max: 'NA',
            walk_moved_m: 'NA',
            soak_passes: 'NA',
            soak_p95_first: 'NA',
            soak_p95_last: 'NA',
            error: message,
          }
          records.push(record)
          details.push(record)
          console.error(`${deviceId} ${level} run ${run}/${runs}: FAILED ${message}`)
        } finally {
          await context.close()
        }
      }
    }
  }
} finally {
  await browser.close()
  server.close()
}

mkdirSync(outDir, { recursive: true })
const columns = Object.keys(records[0] ?? {})
const lines = [columns.join(',')].concat(records.map(record => columns.map(column => csv(record[column])).join(',')))
writeFileSync(join(outDir, 'runs.csv'), lines.join('\n') + '\n')
writeFileSync(join(outDir, 'runs.json'), JSON.stringify({
  generatedAt: new Date().toISOString(),
  build: buildId,
  seed,
  windowMs,
  cache,
  qualityMode: quality || 'auto',
  software,
  soakSeconds,
  deviceNote: 'android, iphone and weak presets are Chromium emulation, not physical devices',
  runs: details,
}, null, 2) + '\n')
console.log(`Saved ${records.length} runs to ${outDir}`)
if (gate) {
  const failures: string[] = []
  for (const record of records) {
    const tag = `${record.device} ${record.level} run ${record.run}`
    if (record.outcome !== 'completed') failures.push(`${tag}: outcome ${record.outcome}`)
    if (typeof record.frame_p95 === 'number' && record.frame_p95 > maxP95) {
      failures.push(`${tag}: p95 ${record.frame_p95} ms > ${maxP95} ms`)
    }
    if (typeof record.gameplay_long_task_max_ms === 'number' && record.gameplay_long_task_max_ms > maxLongTask) {
      failures.push(`${tag}: gameplay long task ${record.gameplay_long_task_max_ms} ms > ${maxLongTask} ms`)
    }
    if (typeof record.context_losses === 'number' && record.context_losses > 0) {
      failures.push(`${tag}: context losses ${record.context_losses}`)
    }
    if (record.control_input !== 'moved') failures.push(`${tag}: input ${record.control_input}`)
    if (typeof record.walk_p95 === 'number' && record.walk_p95 > maxP95) {
      failures.push(`${tag}: walk p95 ${record.walk_p95} ms > ${maxP95} ms`)
    }
    if (typeof record.walk_max === 'number' && record.walk_max > Math.max(maxP95 * 2, 66.6)) {
      failures.push(`${tag}: walk spike ${record.walk_max} ms > ${Math.round(Math.max(maxP95 * 2, 66.6) * 10) / 10} ms`)
    }
  }
  if (failures.length) {
    console.error('Perf gate failed:\n' + failures.join('\n'))
    process.exitCode = 1
  } else {
    console.log(`Perf gate passed: p95 <= ${maxP95} ms, long task <= ${maxLongTask} ms`)
  }
}
