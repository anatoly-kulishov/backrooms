import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

/**
 * Short in-game HUD scenario for both languages against the production build.
 * Run: npm run build && npm run scenario:hud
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

const COPY = {
  en: {
    useSignalTv: 'Clear the interference',
    guideFarHunt: 'Too far from the core. The Being is already coming for you.',
    objectiveSeal: 'Turn away from the door to close the loop',
    waypointRadio: 'Radio in the starting room',
    waypointCrt: 'TV in the starting room',
    objectiveExit: 'Blue tape door',
    objectiveActivate: 'Turn on the radio and TV',
    staleLabels: ['Return to core'],
  },
  ru: {
    useSignalTv: 'Погасить помехи',
    guideFarHunt: 'Слишком далеко от ядра. Существо уже идёт за вами.',
    objectiveSeal: 'Отвернитесь от двери, чтобы замкнуть петлю',
    waypointRadio: 'Радио в стартовой комнате',
    waypointCrt: 'Телевизор в стартовой комнате',
    objectiveExit: 'Дверь из скотча',
    objectiveActivate: 'Включите радио и телевизор',
    staleLabels: ['Назад к ядру'],
  },
}

// Fixed Level 0 seed=42 positions used by the HUD checks.
const VOICE = { x: 12.52, z: -4.88, yaw: Math.PI }
const STOP = { x: 2.15, z: 12.4, yaw: Math.PI }
const SCREEN = { x: 12.15, z: -65.0, yaw: 0 }
const RADIO = { x: -1.9, z: -0.05, yaw: 0, pitch: -0.6 }
const TV = { x: 1.85, z: -0.05, yaw: 0, pitch: -0.55 }
const FAR = { x: 10.8, z: -54.0, yaw: 0 }
const WING = { x: 27.0, z: 0.0, yaw: 0 }
const GATE = { x: 5.4, z: 0.0, yaw: 0 }

const browser = await chromium.launch({
  headless: true,
  ...(findChromium() ? { executablePath: findChromium() } : {}),
})
const failures = []
const check = (condition, message) => {
  if (!condition) failures.push(message)
  else process.stdout.write(`ok ${message}\n`)
}

async function openGame(lang) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: lang === 'ru' ? 'ru-RU' : 'en-US' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(String(error)))
  await page.addInitScript(scriptLang => {
    try {
      localStorage.setItem('backrooms.safetyNotice', '1')
      localStorage.setItem('backrooms.lang', scriptLang)
      localStorage.setItem('backrooms.campaign.v1', JSON.stringify({
        version: 1, order: 2, unlocked: 5, progress: {}, records: {}, collection: {},
      }))
      sessionStorage.setItem('backrooms.introDone', '1')
    } catch { /* Optional storage. */ }
  }, lang)
  await page.goto(`${origin}/?dev=1&seed=42&skipPrologue=1&level=level0`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('html.menu-ready', { timeout: 45000 })
  await page.locator('#play').click()
  await page.waitForFunction(() => window.__dev?.snapshot().playing === true, undefined, { timeout: 120000 })
  await page.evaluate(() => {
    window.__dev.setGod(true)
    window.__dev.setBeingOff(true)
  })
  return { context, page, errors }
}

async function teleport(page, point) {
  await page.evaluate(({ x, z, yaw, pitch }) => {
    window.__dev.teleportTo(x, z, yaw, pitch ?? -0.05)
  }, point)
  await page.waitForTimeout(220)
}

async function use(page, wait = 220) {
  await page.keyboard.press('KeyE')
  await page.waitForTimeout(wait)
}

async function hud(page) {
  return page.evaluate(() => {
    const waypoint = document.querySelector('#objective-waypoint')
    const label = document.querySelector('#waypoint-label')
    const distance = document.querySelector('#waypoint-distance')
    const arrow = waypoint.querySelector('svg')
    const notice = document.querySelector('#notice')
    const snap = window.__dev.snapshot()
    return {
      hidden: waypoint.hidden,
      label: label.textContent,
      distance: distance.textContent,
      arrow: arrow.style.transform,
      labelVisible: label.getClientRects().length > 0,
      distanceVisible: distance.getClientRects().length > 0,
      arrowVisible: arrow.getClientRects().length > 0,
      notice: notice.hidden ? '' : notice.textContent,
      objective: document.querySelector('#objective-current').textContent,
      signals: snap.signals ?? [],
      sealed: snap.sealed,
      position: snap.position,
    }
  })
}

for (const lang of ['ru', 'en']) {
  const copy = COPY[lang]
  const tag = `[${lang}]`

  // 1. Far CRT descent with one voice signal: target stays the CRT, threat is separate.
  {
    const { context, page, errors } = await openGame(lang)
    await teleport(page, VOICE)
    await use(page)
    let state = await hud(page)
    check(state.signals.includes('voice'), `${tag} voice signal collected`)
    await teleport(page, FAR)
    await page.waitForFunction(text => {
      const notice = document.querySelector('#notice')
      return !notice.hidden && notice.textContent === text
    }, copy.guideFarHunt, { timeout: 6000 }).catch(() => {})
    state = await hud(page)
    check(!state.hidden && state.labelVisible && state.distanceVisible && state.arrowVisible, `${tag} waypoint is visible at farTier 2`)
    check(state.label === copy.useSignalTv, `${tag} far waypoint keeps CRT label: ${state.label}`)
    check(!copy.staleLabels.includes(state.label), `${tag} old "return to core" label is gone`)
    check(/^\d+ (?:m|м)$/.test(state.distance), `${tag} distance belongs to the CRT target: ${state.distance}`)
    check(state.arrow.startsWith('rotate('), `${tag} arrow has a bearing: ${state.arrow}`)
    check(state.notice === copy.guideFarHunt, `${tag} far threat is shown separately: ${state.notice}`)
    check(errors.length === 0, `${tag} far CRT scenario has no page errors`)
    await context.close()
  }

  // 2. Short path STOP + voice: close the loop, return to radio and TV without the far CRT.
  {
    const { context, page, errors } = await openGame(lang)
    await teleport(page, STOP)
    await use(page)
    await teleport(page, VOICE)
    await use(page)
    let state = await hud(page)
    check(state.signals.length === 2 && state.signals.includes('stop') && state.signals.includes('voice'), `${tag} short path collects STOP and voice`)
    check(!state.signals.includes('screen'), `${tag} short path does not touch the far CRT`)
    await teleport(page, WING)
    state = await hud(page)
    check(!state.hidden && state.label === copy.objectiveSeal, `${tag} open loop explains sealing: ${state.label}`)
    await teleport(page, GATE)
    await page.waitForTimeout(900)
    state = await hud(page)
    check(state.sealed === true, `${tag} loop seals after turning away from the door`)
    await teleport(page, WING)
    state = await hud(page)
    check(!state.hidden && state.label === copy.waypointRadio, `${tag} sealed loop points to the radio: ${state.label}`)
    await teleport(page, RADIO)
    await use(page)
    await teleport(page, WING)
    state = await hud(page)
    check(!state.hidden && state.label === copy.waypointCrt, `${tag} after radio points to the starting TV: ${state.label}`)
    await teleport(page, TV)
    await use(page)
    await teleport(page, WING)
    state = await hud(page)
    check(!state.hidden && state.label === copy.objectiveExit, `${tag} powered exit is the blue tape door: ${state.label}`)
    check(!state.signals.includes('screen'), `${tag} short path still has no screen signal`)
    check(errors.length === 0, `${tag} short path scenario has no page errors`)
    await context.close()
  }

  // 3. Screen recorded: return target wins, entering -0 stays voluntary.
  {
    const { context, page, errors } = await openGame(lang)
    await teleport(page, VOICE)
    await use(page)
    await teleport(page, SCREEN)
    await use(page, 150)
    let state = await hud(page)
    const returnLabel = state.sealed ? copy.waypointRadio : copy.objectiveSeal
    check(state.signals.includes('voice') && state.signals.includes('screen'), `${tag} voice and screen signals collected`)
    check(!state.hidden && state.label !== copy.useSignalTv && state.label === returnLabel, `${tag} two signals point at the return objective, not the far CRT: ${state.label}`)
    check(state.objective === (state.sealed ? copy.objectiveActivate : copy.objectiveSeal),
      `${tag} objective HUD matches the return phase: ${state.objective}`)
    const before = state.position
    await page.keyboard.down('KeyW')
    await page.waitForFunction(start => {
      const now = window.__dev.snapshot().position
      return Math.hypot(now.x - start.x, now.z - start.z) > 2
    }, before, { timeout: 2500 }).catch(() => {})
    await page.keyboard.up('KeyW')
    state = await hud(page)
    const moved = Math.hypot(state.position.x - before.x, state.position.z - before.z) > 2
    check(moved, `${tag} pushing into the far CRT still enters -0 on purpose`)
    const zeroLabel = state.sealed ? copy.waypointRadio : copy.objectiveSeal
    check(!state.hidden && state.label !== copy.useSignalTv && state.label === zeroLabel, `${tag} -0 keeps the return objective: ${state.label}`)
    check(errors.length === 0, `${tag} screen signal scenario has no page errors`)
    await context.close()
  }

  // 4. Route loss and restore: hide together, then show the fresh label instead of a stale one.
  {
    const { context, page, errors } = await openGame(lang)
    await teleport(page, VOICE)
    await use(page)
    await teleport(page, FAR)
    let state = await hud(page)
    check(!state.hidden && state.label === copy.useSignalTv, `${tag} waypoint visible before route loss`)
    await page.evaluate(() => {
      const select = document.querySelector('#navigation')
      select.value = 'off'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await page.waitForTimeout(250)
    state = await hud(page)
    check(state.hidden && !state.labelVisible && !state.distanceVisible && !state.arrowVisible, `${tag} route loss hides arrow, distance and label together`)
    await teleport(page, SCREEN)
    await use(page, 150)
    state = await hud(page)
    check(state.hidden && state.signals.includes('screen'), `${tag} signal is collected while the waypoint is hidden`)
    await page.evaluate(() => {
      const select = document.querySelector('#navigation')
      select.value = 'full'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await page.waitForTimeout(300)
    state = await hud(page)
    const freshLabel = state.sealed ? copy.waypointRadio : copy.objectiveSeal
    check(!state.hidden && state.labelVisible && state.distanceVisible && state.arrowVisible, `${tag} route restore shows the waypoint again`)
    check(state.label === freshLabel && state.label !== copy.useSignalTv, `${tag} route restore shows the fresh label, not stale copy: ${state.label}`)
    check(errors.length === 0, `${tag} route loss scenario has no page errors`)
    await context.close()
  }
}

await browser.close()
server.close()

if (failures.length) {
  console.error('\nHUD scenario failed:')
  for (const failure of failures) console.error(' - ' + failure)
  process.exit(1)
}
console.log('\nHUD scenario passed for RU and EN')
