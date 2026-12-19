/**
 * Rasterize public/icons/favicon.svg into every icon size the app and PWA need.
 *
 * Usage: node scripts/build-icons.mjs
 * Needs Google Chrome via playwright-core (already a dev dependency).
 */
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const DIR = 'public/icons'
const SOURCE = `${DIR}/favicon.svg`
const BACKGROUND = '#12100a'

const OUTPUTS = [
  { file: 'favicon-16.png', size: 16, background: 'transparent' },
  { file: 'favicon-32.png', size: 32, background: 'transparent' },
  { file: 'favicon-48.png', size: 48, background: 'transparent' },
  { file: 'apple-touch-icon.png', size: 180, background: BACKGROUND },
  { file: 'icon-192.png', size: 192, background: 'transparent' },
  { file: 'icon-512.png', size: 512, background: 'transparent' },
  // Maskable icons need their content inside the central 80% safe zone.
  { file: 'icon-maskable-512.png', size: 512, background: BACKGROUND, scale: 0.8 },
]

const svg = await readFile(SOURCE, 'utf8')
const dataUrl = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')
await mkdir(DIR, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 64, height: 64 } })
  for (const { file, size, background, scale = 1 } of OUTPUTS) {
    const data = await page.evaluate(async ({ dataUrl, size, background, scale }) => {
      const img = new Image()
      img.src = dataUrl
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (background !== 'transparent') {
        ctx.fillStyle = background
        ctx.fillRect(0, 0, size, size)
      }
      const draw = size * scale
      const offset = (size - draw) / 2
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, offset, offset, draw, draw)
      return canvas.toDataURL('image/png').split(',')[1]
    }, { dataUrl, size, background, scale })
    const { writeFile } = await import('node:fs/promises')
    const bytes = Buffer.from(data, 'base64')
    await writeFile(`${DIR}/${file}`, bytes)
    console.log('wrote', `${DIR}/${file}`, `${size}x${size}`, bytes.length, 'bytes')
  }
} finally {
  await browser.close()
}
