/**
 * Capture store screenshots and covers from the production build.
 * Run: npm run build && npm run capture:store
 * Output: docs/media/store/*.png
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const OUT = 'docs/media/store'
const CHROME = process.env.CHROMIUM_PATH || undefined
const FONT_BARLOW = await readFile('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2')
const FONT_MONO = await readFile('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2')
const fontFace = (family, data, weight) =>
  `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${data.toString('base64')}) format('woff2');}`

const SEED_SCRIPT = () => {
  try {
    localStorage.setItem('backrooms.safetyNotice', '1')
    localStorage.setItem('backrooms.campaign.v1', JSON.stringify({
      version: 1, order: 2, unlocked: 5, progress: {}, records: {}, collection: {},
    }))
    sessionStorage.setItem('backrooms.introDone', '1')
  } catch { /* Optional storage. */ }
}

async function savePng(name, dataUrl) {
  const bytes = Buffer.from(dataUrl.replace(/^data:image\/\w+;base64,/, ''), 'base64')
  await writeFile(`${OUT}/${name}`, bytes)
  console.log('wrote', `${OUT}/${name}`, bytes.length, 'bytes')
}

async function launch() {
  return chromium.launch({ channel: CHROME ? undefined : 'chrome', executablePath: CHROME, headless: true })
}

async function captureStills(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  try {
    await page.goto(base + '?splashShot=1&shotScale=1', { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.__splashReady === true, null, { timeout: 60000 })
    await page.evaluate(() => document.fonts.ready)
    for (const [preset, file] of [
      ['stockroom', '01-stockroom.png'],
      ['depth', '02-level0-corridor.png'],
      ['doorway', '03-stop-doorway.png'],
      ['armchair', '04-level0-room.png'],
    ]) {
      const ok = await page.evaluate(name => window.__splashGo(name), preset)
      if (!ok) throw new Error(`preset ${preset} missing`)
      await page.waitForTimeout(400)
      await savePng(file, await page.evaluate(() => window.__splashPng()))
    }
  } finally {
    await page.close()
  }
}

async function startDesktop(page, base, level) {
  await page.addInitScript(SEED_SCRIPT)
  await page.goto(`${base}?dev=1&skipPrologue=1&seed=42&level=${level}`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('html.menu-ready', { timeout: 60000 })
  await page.locator('#play').click()
  await page.waitForFunction(() => window.__dev?.snapshot().playing === true, undefined, { timeout: 120000 })
  await page.evaluate(() => {
    window.__dev.setGod(true)
    window.__dev.setBeingOff(true)
    document.querySelector('#dev-panel')?.remove()
  })
  await page.waitForTimeout(600)
}

async function shootSpot(page, spot, file, before) {
  if (spot) {
    const found = await page.evaluate(id => window.__dev.teleport(id), spot)
    if (!found) throw new Error(`dev spot ${spot} missing`)
  }
  if (before) await page.evaluate(before)
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${OUT}/${file}` })
  console.log('wrote', `${OUT}/${file}`)
}

async function captureExplore(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  try {
    await page.addInitScript(SEED_SCRIPT)
    await page.goto(`${base}?explore=1&seed=42&level=level0`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => typeof window.__exploreGo === 'function', undefined, { timeout: 120000 })
    await page.waitForTimeout(1200)

    // Start room south wall: radio, blue tape door, CRT.
    await page.evaluate(() => window.__exploreGo(0.15, 1.35, 0, -0.04))
    await page.waitForTimeout(900)
    await page.screenshot({ path: `${OUT}/05-start-room-devices.png` })

    // Close view of the blue tape door for the store cover, scene without HUD.
    await page.evaluate(() => window.__exploreGo(0.1, -0.55, 0, -0.02))
    await page.waitForTimeout(900)
    await page.evaluate(() => {
      const canvas = document.querySelector('canvas#view')
      for (const node of document.querySelectorAll('body *')) {
        if (node === canvas || node.contains(canvas) || canvas?.contains(node)) continue
        node.style.visibility = 'hidden'
      }
      document.body.style.background = '#000'
    })
    await page.waitForTimeout(250)
    await page.screenshot({ path: `${OUT}/06-blue-tape-door.png` })
  } finally {
    await page.close()
  }

  const page2 = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  try {
    await startDesktop(page2, base, 'level0')
    await shootSpot(page2, 'being', '07-being.png', () => {
      window.__dev.setBeingOff(false)
    })
  } finally {
    await page2.close()
  }

  const level1 = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  try {
    await startDesktop(level1, base, 'level1')
    await shootSpot(level1, 'exit', '08-freight-depot.png')
  } finally {
    await level1.close()
  }
}

async function captureMobile(browser, base) {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'ru-RU',
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  })
  const page = await context.newPage()
  try {
    await page.addInitScript(SEED_SCRIPT)
    await page.goto(`${base}?dev=1&seed=42&skipPrologue=1&level=level0`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('html.menu-ready', { timeout: 60000 })
    await page.locator('#play').tap()
    await page.waitForFunction(() => window.__dev?.snapshot().playing === true, undefined, { timeout: 120000 })
    await page.evaluate(() => {
      window.__dev.setGod(true)
      window.__dev.setBeingOff(true)
      document.querySelector('#dev-panel')?.remove()
    })
    await page.waitForTimeout(800)
    await page.screenshot({ path: `${OUT}/09-mobile-controls.png` })
    console.log('wrote', `${OUT}/09-mobile-controls.png`)
  } finally {
    await context.close()
  }
}

function coverHtml({ width, height, background, tagline = '', titleScale = 1 }) {
  return `<!doctype html><html><head><style>
    ${fontFace('Barlow Condensed', FONT_BARLOW, 700)}
    ${fontFace('IBM Plex Mono', FONT_MONO, 500)}
    *{box-sizing:border-box;margin:0}
    html,body{width:${width}px;height:${height}px;overflow:hidden;background:#0d0c08}
    .cover{position:relative;width:100%;height:100%;display:flex;flex-direction:column;justify-content:flex-end;padding:${Math.round(width * 0.055)}px;color:#f6edc9;font-family:'Barlow Condensed',sans-serif;text-transform:uppercase}
    .bg{position:absolute;inset:0;background:url(data:image/png;base64,${background.toString('base64')}) center/cover no-repeat}
    .shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(13,12,8,.08) 0%,rgba(13,12,8,.22) 40%,rgba(13,12,8,.9) 100%)}
    .content{position:relative;display:flex;flex-direction:column;gap:${Math.round(height * 0.018)}px}
    .the{display:flex;align-items:center;gap:24px;color:#ffd65a;font-size:${Math.round(width * 0.055 * titleScale)}px;font-weight:700;letter-spacing:.08em}
    .the:after{content:'';flex:1;height:4px;background:#ffd65a}
    .name{font-size:${Math.round(width * 0.185 * titleScale)}px;line-height:.82;letter-spacing:.015em;color:#faf1d4;white-space:nowrap}
    .tag{font-family:'IBM Plex Mono',monospace;font-size:${Math.round(width * 0.024 * Math.min(1, titleScale + .05))}px;line-height:1.35;color:#e8dfbf;text-transform:none;letter-spacing:.01em;max-width:90%}
    body.narrow .the{font-size:${Math.round(width * 0.085)}px}
    body.narrow .name{font-size:${Math.round(width * 0.2)}px}
    body.narrow .tag{font-size:${Math.round(width * 0.038)}px}
    body.square .the{font-size:${Math.round(width * 0.06)}px}
    body.square .name{font-size:${Math.round(width * 0.185)}px}
  </style></head><body class="${width < height ? 'narrow' : width === height ? 'square' : ''}">
    <div class="cover"><div class="bg"></div><div class="shade"></div>
      <div class="content"><div class="the">THE</div><div class="name">BACKROOMS</div>${tagline ? `<div class="tag">${tagline}</div>` : ''}</div>
    </div></body></html>`
}

async function captureCovers(browser) {
  const background = await readFile(`${OUT}/06-blue-tape-door.png`)
  const covers = [
    { file: 'cover-1920x1080.png', width: 1920, height: 1080, tagline: '' },
    { file: 'cover-800x1200.png', width: 800, height: 1200, tagline: '' },
    { file: 'cover-800x800.png', width: 800, height: 800, tagline: '' },
    { file: 'cover-itch-630x500.png', width: 630, height: 500, tagline: 'Look away, and the passage disappears.' },
    { file: 'cover-yandex-800x470.png', width: 800, height: 470, tagline: '' },
  ]
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  try {
    for (const cover of covers) {
      await page.setViewportSize({ width: cover.width, height: cover.height })
      await page.setContent(coverHtml({ ...cover, background }), { waitUntil: 'load' })
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: `${OUT}/${cover.file}` })
      console.log('wrote', `${OUT}/${cover.file}`)
    }
  } finally {
    await page.close()
  }
}

await mkdir(OUT, { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const base = server.resolvedUrls.local[0]
const browser = await launch()
try {
  await captureStills(browser, base)
  await captureExplore(browser, base)
  await captureMobile(browser, base)
  await captureCovers(browser)
} finally {
  await browser.close()
  await server.close()
}
