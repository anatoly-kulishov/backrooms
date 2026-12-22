import { createReadStream, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import AxeBuilder from '@axe-core/playwright'

/**
 * Store smoke test against the production build. Run `npm run build` first.
 * Checks the shell menu, content notice, controls and settings dialogs, and
 * the start transition without pointer lock.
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

const executablePath = findChromium()
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) })
const failures = []
const check = (condition, message) => {
  if (!condition) failures.push(message)
  else process.stdout.write(`ok ${message}\n`)
}
const TRACE_DIR = resolve('test-results/traces')
const traceAll = process.argv.includes('--trace')
const failAt = process.env.SMOKE_FAIL_AT

async function withTrace(context, name, body) {
  const before = failures.length
  await context.tracing.start({ screenshots: true, snapshots: true, sources: true })
  try {
    await body()
  } catch (error) {
    failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    const failed = failures.length > before
    if (failed || traceAll) {
      mkdirSync(TRACE_DIR, { recursive: true })
      const path = join(TRACE_DIR, `${name}-${failed ? 'failure' : 'trace'}.zip`)
      await context.tracing.stop({ path })
      console.log(`${failed ? 'failure' : 'diagnostic'} trace: ${path}`)
    } else {
      await context.tracing.stop().catch(() => {})
    }
  }
}

async function auditOpen(page, selector, label) {
  const results = await new AxeBuilder({ page }).include(selector).analyze()
  const violations = results.violations
  if (violations.length) {
    console.log(`axe ${label}: ${violations.map(item => `${item.id}(${item.impact},${item.nodes.length})`).join(', ')}`)
    if (process.env.DEBUG_AXE) {
      for (const item of violations) {
        for (const node of item.nodes.slice(0, 5)) {
          console.log('  ', item.id, node.target.join(' '), node.failureSummary?.replace(/\n/g, ' '))
        }
      }
    }
  }
  const serious = violations.filter(item => item.impact === 'serious' || item.impact === 'critical')
  check(
    serious.length === 0,
    `axe ${label}: no serious or critical violations${serious.length
      ? ': ' + serious.map(item => `${item.id}(${item.nodes.length})`).join(', ')
      : ''}`,
  )
}

async function auditSettingsTabs(page, label) {
  // The panel animates opacity for 160ms; scanning mid-fade invents contrast errors.
  await page.waitForTimeout(250)
  for (const tab of ['audio', 'gameplay', 'graphics', 'profile']) {
    await page.locator(`[data-settings-tab="${tab}"]`).click()
    await page.waitForTimeout(250)
    await auditOpen(page, '#settings-panel', `${label}/settings-${tab}`)
  }
}

const pausedCopy = { ru: 'ПАУЗА', en: 'PAUSED' }

async function pauseFlow(lang) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: lang === 'ru' ? 'ru-RU' : 'en-US',
  })
  await withTrace(context, `smoke-pause-${lang}`, async () => {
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
    await page.waitForSelector('html.menu-ready', { timeout: 30000 })
    await page.locator('#play').click()
    await page.waitForFunction(() => window.__dev?.snapshot().playing === true, undefined, { timeout: 90000 })
    check(await page.evaluate(() => document.querySelector('main').hidden === true), `${lang} menu to game starts`)
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => {
      const menu = document.querySelector('main')
      return menu && !menu.hidden && menu.dataset.mode === 'pause'
    }, undefined, { timeout: 5000 })
    check(await page.evaluate(() => window.__dev.snapshot().playing === false), `${lang} Escape pauses the game`)
    check(
      (await page.locator('main h1').textContent())?.trim() === pausedCopy[lang],
      `${lang} pause title is localized`,
    )
    await page.waitForTimeout(320)
    await auditOpen(page, 'main', `pause-${lang}/pause`)
    await page.locator('#menu-more').click()
    check(await page.locator('#more-actions').evaluate(dialog => dialog.open), `${lang} more actions open from pause`)
    const journal = page.locator('#journal')
    await page.locator('#show-journal').click()
    check(await journal.evaluate(dialog => dialog.open), `${lang} journal opens from pause`)
    await page.waitForTimeout(250)
    await auditOpen(page, '#journal', `pause-${lang}/journal`)
    await journal.locator('.dialog-close').click()
    check(!(await journal.evaluate(dialog => dialog.open)), `${lang} journal closes back to pause`)
    check(
      await page.evaluate(() => {
        const menu = document.querySelector('main')
        return menu.dataset.mode === 'pause' && !menu.hidden
      }),
      `${lang} closing journal stays on pause`,
    )
    if (failAt === 'settings') failures.push('injected failure for trace diagnostics')
    const panel = page.locator('#settings-panel')
    await page.locator('#settings-toggle').click()
    check(await panel.evaluate(dialog => dialog.open), `${lang} settings open from pause`)
    await auditSettingsTabs(page, `pause-${lang}`)
    await page.keyboard.press('Escape')
    check(!(await panel.evaluate(dialog => dialog.open)), `${lang} Escape closes settings only`)
    check(
      await page.evaluate(() => {
        const menu = document.querySelector('main')
        return menu.dataset.mode === 'pause' && !menu.hidden
      }),
      `${lang} closing settings stays on pause`,
    )
    check(
      await page.evaluate(() => document.activeElement?.id === 'settings-toggle'),
      `${lang} focus returns to the settings opener`,
    )
    check(await page.evaluate(() => window.__dev.snapshot().playing === false), `${lang} closing settings does not resume`)
    await page.locator('#settings-toggle').click()
    await page.locator('#settings-close').click()
    check(!(await panel.evaluate(dialog => dialog.open)), `${lang} close button closes settings`)
    await page.locator('#play').click()
    await page.waitForFunction(
      () => window.__dev?.snapshot().playing === true && document.querySelector('main').hidden === true,
      undefined,
      { timeout: 5000 },
    )
    check(true, `${lang} pause to game resumes without reloading`)
    await page.evaluate(() => window.__dev.finish(false))
    await page.waitForFunction(() => {
      const menu = document.querySelector('main')
      return window.__dev?.snapshot().over === true && menu && !menu.hidden && menu.dataset.mode === 'complete'
    }, undefined, { timeout: 5000 })
    await page.waitForTimeout(350)
    await auditOpen(page, 'main', `pause-${lang}/result`)
    check(true, `${lang} result screen opens after finishing the run`)
    check(errors.length === 0, `${lang} pause flow has no page errors`)
  })
  await context.close()
}

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ru-RU' })
  await withTrace(context, 'smoke-menu', async () => {
  const page = await context.newPage()
  const pageErrors = []
  const requests = []
  const consoleWarnings = []
  page.on('pageerror', error => pageErrors.push(String(error)))
  page.on('request', request => requests.push(request.url()))
  page.on('console', message => {
    if (message.type() === 'warning' || message.type() === 'error') consoleWarnings.push(message.text())
  })

  await page.goto(origin + '/', { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('html.menu-ready', { timeout: 30000 })

  const notice = page.locator('#safety-notice')
  check(await notice.evaluate(dialog => dialog.open), 'safety notice opens on first launch')
  check((await page.locator('#safety-title').textContent())?.trim().length > 0, 'safety notice has a title')
  await page.keyboard.press('Escape')
  check(await notice.evaluate(dialog => dialog.open), 'Escape keeps the safety notice open')
  await page.locator('#safety-flashes-toggle').check()
  check(
    await page.evaluate(() => document.documentElement.classList.contains('reduce-flashes') &&
      localStorage.getItem('backrooms.reduceFlashes') === '1'),
    'Reduce flashing toggles from the safety notice',
  )
  check(await page.locator('#flashes-toggle').isChecked(), 'Settings mirror the safety notice toggle')
  await page.locator('#safety-flashes-toggle').uncheck()
  await page.locator('#safety-ok').click()
  check(!(await notice.evaluate(dialog => dialog.open)), 'safety notice closes after confirmation')
  check(await page.evaluate(() => localStorage.getItem('backrooms.safetyNotice') === '1'), 'safety notice flag is stored')

  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForSelector('html.menu-ready', { timeout: 30000 })
  check(!(await notice.evaluate(dialog => dialog.open)), 'safety notice stays closed after reload')

  if (await page.locator('#menu-more').isVisible()) {
    await page.locator('#menu-more').click()
    check(await page.locator('#more-actions').evaluate(dialog => dialog.open), 'More actions opens from menu')
  }
  await page.locator('#show-controls').click()
  check(await page.locator('#controls-onboard').evaluate(dialog => dialog.open), 'How to play opens')
  await page.locator('#controls-onboard .dialog-close').click()
  check(!(await page.locator('#controls-onboard').evaluate(dialog => dialog.open)), 'How to play closes')

  if (await page.locator('#menu-more').isVisible()) await page.locator('#menu-more').click()
  await page.locator('#show-credits').click()
  const credits = page.locator('#credits')
  check(await credits.evaluate(dialog => dialog.open), 'Credits opens')
  check((await credits.locator('#credits-list li').count()) >= 10, 'Credits lists attributed assets')
  check((await credits.textContent()).includes('CC BY 4.0'), 'Credits name the license')
  await credits.locator('.dialog-close').click()
  check(!(await credits.evaluate(dialog => dialog.open)), 'Credits closes')

  await page.locator('#settings-toggle').click()
  const settings = page.locator('#settings-panel')
  check(await settings.evaluate(dialog => dialog.open), 'Settings opens')
  await auditSettingsTabs(page, 'title')
  await page.locator('[data-settings-tab="gameplay"]').click()
  check(
    await page.locator('[data-settings-panel="gameplay"]').isVisible(),
    'Settings gameplay tab is shown',
  )
  await page.locator('#settings-close').click()
  check(!(await settings.evaluate(dialog => dialog.open)), 'Settings closes')

  await page.locator('#play').click()
  await page.waitForSelector('#loading:not([hidden])', { timeout: 30000 })
  check(true, 'Start game shows the loading screen')
  await page.waitForFunction(() => document.querySelector('#loading')?.hasAttribute('hidden') === true, undefined, { timeout: 90000 })
  check(true, 'Loading screen finishes without a startup error')
  check((await page.locator('#error').textContent())?.trim() === '', 'No startup error is shown')
  check(requests.some(url => url.endsWith('.ktx2')), 'Level 0 loads KTX2 surface textures')
  check(requests.some(url => /basis_transcoder\.(?:js|wasm)$/.test(new URL(url).pathname)), 'Basis transcoder is fetched')
  check(
    !consoleWarnings.some(text => text.includes('Compressed texture unavailable')),
    'KTX2 surfaces decode without WebP fallback',
  )

  check(await page.evaluate(() => document.documentElement.dataset.survival === 'true'), 'public entry opens Survival')
  await page.waitForFunction(() => document.documentElement.classList.contains('in-prologue'), undefined, { timeout: 15000 })
  check(await page.evaluate(() => document.querySelector('#survival-hud').hidden), 'Survival HUD stays hidden in the stockroom')
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => {
    const menu = document.querySelector('main')
    return menu && !menu.hidden && menu.dataset.mode === 'pause'
  }, undefined, { timeout: 5000 })
  const prologueLead = (await page.locator('.tagline').textContent()) ?? ''
  check(/Магазин|store closed/.test(prologueLead), 'Survival prologue pause keeps the stockroom lead')
  await page.locator('#menu-more').click()
  check(await page.locator('#more-actions').evaluate(dialog => dialog.open), 'Survival prologue More opens')
  check(
    (await page.locator('#more-actions-list > button:not([hidden])').first().getAttribute('id')) === 'skip-prologue',
    'Skip intro is offered first during the Survival prologue',
  )
  await page.locator('#skip-prologue').click()
  await page.waitForFunction(() => {
    return !document.documentElement.classList.contains('in-prologue') &&
      !document.querySelector('#survival-hud').hidden &&
      document.querySelector('main').hidden
  }, undefined, { timeout: 15000 })
  check(true, 'Skip intro starts the Survival run')

  check(pageErrors.length === 0, `No page errors: ${pageErrors.slice(0, 2).join(' | ')}`)
  })
  await context.close()

  await pauseFlow('ru')
  await pauseFlow('en')

  if (process.argv.includes('--levels')) {
    for (const level of ['level0', 'level1']) {
      const levelContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU' })
      await withTrace(levelContext, `smoke-${level}`, async () => {
        const levelPage = await levelContext.newPage()
        const levelErrors = []
        levelPage.on('pageerror', error => levelErrors.push(String(error)))
        await levelPage.addInitScript(() => {
          localStorage.setItem('backrooms.safetyNotice', '1')
          localStorage.setItem('backrooms.campaign.v1', JSON.stringify({
            version: 1, order: 2, unlocked: 5, progress: {}, records: {}, collection: {},
          }))
        })
        await levelPage.goto(`${origin}/?dev=1&explore=1&seed=42&level=${level}`, { waitUntil: 'domcontentloaded' })
        await levelPage.waitForSelector('html.menu-ready', { timeout: 30000 })
        await levelPage.locator('#play').click()
        await levelPage.waitForFunction(
          () => document.querySelector('#loading')?.hasAttribute('hidden') === true,
          undefined,
          { timeout: 90000 },
        )
        await levelPage.waitForFunction(() => typeof window.__exploreGo === 'function', undefined, { timeout: 20000 })
        const entered = await levelPage.evaluate(() => window.__exploreGo(0, 0, 0))
        await levelPage.waitForTimeout(1800)
        const snapshot = await levelPage.evaluate(() => window.__dev.snapshot())
        check(entered === true && snapshot.playing === true && snapshot.levelId === level, `${level} starts and keeps rendering`)
        if (level === 'level1') {
          await levelPage.evaluate(() => window.__exploreGo(16.2, 10.7, Math.PI))
          await levelPage.keyboard.down('KeyW')
          await levelPage.waitForFunction(() => window.__dev.snapshot().over === true, undefined, { timeout: 5000 })
          await levelPage.keyboard.up('KeyW')
          check(await levelPage.locator('#result-kicker').isVisible(), 'level1 freight lift completes the run')
        }
        check(levelErrors.length === 0, `${level} has no page errors: ${levelErrors.slice(0, 1).join(' | ')}`)
      })
      await levelContext.close()
    }
  }
} finally {
  await browser.close()
  server.close()
}

if (failures.length) {
  console.error('\nSmoke failed:')
  for (const failure of failures) console.error(' - ' + failure)
  process.exit(1)
}
console.log('\nSmoke passed')
