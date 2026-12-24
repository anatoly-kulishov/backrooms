/**
 * Capture store screenshots and covers from the production build.
 * Run: npm run build && npm run capture:store
 * Output: docs/media/store/*.png
 */
import { spawnSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const OUT = 'docs/media/store'
const CHROME = process.env.CHROMIUM_PATH || undefined
const FONT_BARLOW = await readFile('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2')
const FONT_MONO = await readFile('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2')
const GRAIN = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.82' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.72'/%3E%3C/svg%3E"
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

async function launch() {
  return chromium.launch({ channel: CHROME ? undefined : 'chrome', executablePath: CHROME, headless: true })
}

async function hideOverlay(page) {
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas#view')
    for (const node of document.querySelectorAll('body *')) {
      if (node === canvas || node.contains(canvas) || canvas?.contains(node)) continue
      node.style.visibility = 'hidden'
    }
    document.body.style.background = '#000'
  })
}

async function captureExplore(browser, grader, base, { level, startReady, shots }) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  try {
    await page.addInitScript(SEED_SCRIPT)
    await page.goto(`${base}?explore=1&seed=42&level=${level}`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => typeof window.__exploreGo === 'function', undefined, { timeout: 120000 })
    await page.waitForTimeout(startReady)
    await hideOverlay(page)
    for (const [file, x, z, yaw, pitch] of shots) {
      await page.evaluate(([x, z, yaw, pitch]) => window.__exploreGo(x, z, yaw, pitch), [x, z, yaw, pitch])
      await page.waitForTimeout(900)
      const raw = await page.screenshot({ type: 'png' })
      const graded = await gradePng(grader, raw)
      await writeFile(`${OUT}/${file}`, graded)
      console.log('wrote', `${OUT}/${file}`, graded.length, 'bytes')
    }
  } finally {
    await page.close()
  }
}

async function captureCoverBackground(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  try {
    await page.addInitScript(SEED_SCRIPT)
    await page.goto(`${base}?being=1&dev=1&seed=42&level=level0`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => typeof window.__beingReady === 'function', undefined, { timeout: 120000 })
    await page.waitForFunction(() => window.__beingReady() === true, undefined, { timeout: 60000 })
    await hideOverlay(page)
    await page.evaluate(() => {
      window.__dev.setGod(true)
      window.__beingGo()
    })
    await page.waitForTimeout(2200)
    return await page.screenshot({ type: 'png' })
  } finally {
    await page.close()
  }
}

function gradeHtml(dataUrl) {
  return `<!doctype html><html><head><style>
    *{box-sizing:border-box;margin:0}
    html,body{width:1920px;height:1080px;overflow:hidden;background:#000}
    .wrap{position:relative;width:100%;height:100%;overflow:hidden}
    img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(.72) contrast(1.3) saturate(.7) sepia(.2) hue-rotate(-8deg)}
    .glow{position:absolute;inset:0;background:radial-gradient(ellipse at 62% 28%,rgba(255,226,140,.16),transparent 58%);mix-blend-mode:screen}
    .tint{position:absolute;inset:0;background:linear-gradient(180deg,rgba(255,214,120,.06),rgba(28,22,6,.2));mix-blend-mode:soft-light}
    .scan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.16) 0 1px,transparent 1px 4px);opacity:.55}
    .vignette{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 46%,rgba(0,0,0,0) 22%,rgba(0,0,0,.24) 52%,rgba(0,0,0,.76) 100%)}
    .grain{position:absolute;inset:-12%;opacity:.38;mix-blend-mode:overlay;background:url("${GRAIN}") 0 0/220px 220px repeat}
  </style></head><body><div class="wrap"><img src="${dataUrl}"><div class="glow"></div><div class="tint"></div><div class="scan"></div><div class="vignette"></div><div class="grain"></div></div></body></html>`
}

async function gradePng(grader, png) {
  const dataUrl = `data:image/png;base64,${png.toString('base64')}`
  await grader.setContent(gradeHtml(dataUrl), { waitUntil: 'load' })
  await grader.evaluate(() => Promise.all([...document.images].map(img => img.decode().catch(() => {}))))
  return grader.screenshot({ type: 'png' })
}

function coverHtml({ width, height, background, tagline = '', titleScale = 1 }) {
  const bg = background.toString('base64')
  return `<!doctype html><html><head><style>
    ${fontFace('Barlow Condensed', FONT_BARLOW, 700)}
    ${fontFace('IBM Plex Mono', FONT_MONO, 500)}
    *{box-sizing:border-box;margin:0}
    html,body{width:${width}px;height:${height}px;overflow:hidden;background:#0b0a06}
    .cover{position:relative;width:100%;height:100%;display:flex;flex-direction:column;justify-content:flex-end;padding:${Math.round(width * 0.06)}px;color:#f6edc9;font-family:'Barlow Condensed',sans-serif;text-transform:uppercase}
    .bg{position:absolute;inset:0;background:url(data:image/png;base64,${bg}) 50% center/cover no-repeat;filter:brightness(1.18) contrast(1.16) saturate(1.02) sepia(.08) hue-rotate(-5deg)}
    .chroma-r,.chroma-b{position:absolute;inset:0;background:url(data:image/png;base64,${bg}) 50% center/cover no-repeat;mix-blend-mode:screen;opacity:.12;pointer-events:none}
    .chroma-r{filter:sepia(1) saturate(8) hue-rotate(-45deg) contrast(1.4) brightness(.6);transform:translateX(-2px)}
    .chroma-b{filter:sepia(1) saturate(8) hue-rotate(145deg) contrast(1.4) brightness(.6);transform:translateX(2px)}
    .glow{position:absolute;inset:0;background:radial-gradient(ellipse at 62% 34%,rgba(255,224,138,.26),transparent 58%);mix-blend-mode:screen}
    .scan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.22) 0 1px,transparent 1px 4px);opacity:.55}
    .shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,7,4,.06) 0%,rgba(8,7,4,.08) 34%,rgba(8,7,4,.54) 64%,rgba(8,7,4,.95) 100%),linear-gradient(90deg,rgba(8,7,4,.5) 0%,rgba(8,7,4,.05) 60%)}
    .vignette{position:absolute;inset:0;background:radial-gradient(ellipse at 54% 44%,transparent 28%,rgba(0,0,0,.28) 58%,rgba(0,0,0,.82) 100%)}
    .grain{position:absolute;inset:-12%;opacity:.42;mix-blend-mode:overlay;background:url("${GRAIN}") 0 0/190px 190px repeat}
    .tracking{position:absolute;left:0;right:0;top:23%;height:5%;background:linear-gradient(180deg,transparent,rgba(255,255,255,.07),transparent);filter:blur(1px)}
    .rec{position:absolute;left:${Math.round(width * 0.045)}px;top:${Math.round(width * 0.045)}px;display:flex;align-items:center;gap:6px;font-family:'IBM Plex Mono',monospace;font-size:${Math.max(9, Math.round(width * 0.016))}px;letter-spacing:.14em;color:#f3e8c6;text-shadow:0 1px 5px #000}
    .rec:before{content:'';width:7px;height:7px;border-radius:50%;background:#e0392c;box-shadow:0 0 8px #e0392c}
    .date{position:absolute;right:${Math.round(width * 0.045)}px;top:${Math.round(width * 0.045)}px;font-family:'IBM Plex Mono',monospace;font-size:${Math.max(8, Math.round(width * 0.014))}px;letter-spacing:.1em;color:#efe2bd;text-shadow:0 1px 5px #000}
    .content{position:relative;display:flex;flex-direction:column;gap:${Math.round(height * 0.012)}px;text-shadow:0 4px 24px rgba(0,0,0,.85)}
    .the{display:flex;align-items:center;gap:10px;color:#ffd65a;font-size:${Math.round(width * 0.03 * titleScale)}px;font-weight:700;letter-spacing:.22em}
    .the:after{content:'';width:${Math.round(width * 0.075)}px;height:2px;background:#ffd65a;box-shadow:0 0 10px rgba(255,214,90,.5)}
    .name{font-size:${Math.round(width * 0.105 * titleScale)}px;line-height:.82;letter-spacing:.02em;color:#fbf1d1;white-space:nowrap}
    .edition{font-family:'IBM Plex Mono',monospace;font-size:${Math.round(width * 0.02 * Math.min(1, titleScale + .05))}px;line-height:1.2;letter-spacing:.24em;color:#ffd65a;text-transform:uppercase;margin-top:${Math.max(2, Math.round(height * 0.006))}px;text-shadow:0 3px 18px rgba(0,0,0,.8)}
    .tag{font-family:'IBM Plex Mono',monospace;font-size:${Math.round(width * 0.019 * Math.min(1, titleScale + .05))}px;line-height:1.35;color:#e8dfbf;text-transform:none;letter-spacing:.01em;max-width:86%}
    .kicker{margin-top:${Math.round(height * 0.008)}px;font-family:'IBM Plex Mono',monospace;font-size:${Math.max(8, Math.round(width * 0.014))}px;letter-spacing:.17em;color:#c8b981}
    body.narrow .the{font-size:${Math.round(width * 0.04)}px}
    body.narrow .name{font-size:${Math.round(width * 0.11)}px}
    body.narrow .tag{font-size:${Math.round(width * 0.03)}px}
    body.square .the{font-size:${Math.round(width * 0.04)}px}
    body.square .name{font-size:${Math.round(width * 0.11)}px}
    body.square .tag{font-size:${Math.round(width * 0.026)}px}
  </style></head><body class="${width < height ? 'narrow' : width === height ? 'square' : ''}">
    <div class="cover"><div class="bg"></div><div class="chroma-r"></div><div class="chroma-b"></div><div class="glow"></div>
      <div class="scan"></div><div class="shade"></div><div class="vignette"></div><div class="tracking"></div><div class="grain"></div>
      <div class="rec">REC</div><div class="date">20 JUNE 1999</div>
      <div class="content"><div class="the">THE</div><div class="name">BACKROOMS</div><div class="edition">Endless Survival</div>${tagline ? `<div class="tag">${tagline}</div>` : ''}<div class="kicker">FOUND FOOTAGE SURVIVAL HORROR</div></div>
    </div></body></html>`
}

async function captureCovers(browser, background) {
  const covers = [
    { file: 'cover-1920x1080.png', width: 1920, height: 1080, tagline: '', titleScale: 1.06 },
    { file: 'cover-800x1200.png', width: 800, height: 1200, tagline: '', titleScale: 1.05 },
    { file: 'cover-800x800.png', width: 800, height: 800, tagline: '', titleScale: 1.05 },
    { file: 'cover-itch-630x500.png', width: 630, height: 500, tagline: 'Look away, and the passage disappears.', titleScale: 1.16 },
    { file: 'cover-yandex-800x470.png', width: 800, height: 470, tagline: 'Look away, and the passage disappears.', titleScale: 1.04 },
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
const grader = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
try {
  await captureExplore(browser, grader, base, {
    level: 'level0',
    startReady: 1200,
    shots: [
      ['01-pole-room.png', -0.6, 3.0, Math.PI + 0.12, -0.02],
      ['02-blue-tape-door.png', -1.5, -0.45, -0.56, -0.03],
      ['03-furniture-pile.png', 0, -1.55, Math.PI, -0.04],
      ['04-endless-window.png', 0.2, 6.5, -1.88, -0.02],
      ['05-dinner-room.png', 26.05, 9.9, -2.343, -0.24],
      ['06-fridge-head.png', 25.35, 9.85, 0.33, -0.6],
      ['07-observation-camera.png', 4.3, 5.8, 2.798, -0.425],
    ],
  })
  const coverBackground = await captureCoverBackground(browser, base)
  await captureCovers(browser, coverBackground)
  const shrink = spawnSync('python3', ['scripts/shrink-store-png.py', OUT], { stdio: 'inherit' })
  if (shrink.status !== 0) throw new Error('shrink-store-png failed')
} finally {
  await grader.close()
  await browser.close()
  await server.close()
}
