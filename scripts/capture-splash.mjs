/**
 * Capture three Level 0 liminal frames into public/loading/*.webp.
 * Loading screen crossfades all three (room, corridor, dim).
 *
 * Usage: node scripts/capture-splash.mjs
 * Needs a running `npm run dev` on 127.0.0.1:5173, or launches preview after build.
 */
import { chromium } from 'playwright-core'
import { writeFile, mkdir } from 'node:fs/promises'
import { preview } from 'vite'

const PRESETS = ['room', 'corridor', 'dim']
const OUT = 'public/loading'

async function waitReady(page) {
  await page.waitForFunction(() => window.__splashReady === true, null, { timeout: 45000 })
}

async function capture(page) {
  await mkdir(OUT, { recursive: true })
  for (let i = 0; i < PRESETS.length; i++) {
    const ok = await page.evaluate(index => window.__splashGo(index), i)
    if (!ok) throw new Error(`preset ${i} missing`)
    // Let materials settle one frame after warp.
    await page.waitForTimeout(120)
    const dataUrl = await page.evaluate(async () => {
      const png = await window.__splashPng()
      // Prefer WebP when the browser can encode it.
      const canvas = document.querySelector('canvas')
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.92))
      if (!blob) return png
      const buf = await blob.arrayBuffer()
      const bytes = new Uint8Array(buf)
      let binary = ''
      for (let n = 0; n < bytes.length; n++) binary += String.fromCharCode(bytes[n])
      return 'data:image/webp;base64,' + btoa(binary)
    })
    const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '')
    const path = `${OUT}/${PRESETS[i]}.webp`
    const bytes = Buffer.from(base64, 'base64')
    await writeFile(path, bytes)
    console.log('wrote', path, bytes.length, 'bytes')
  }
}

async function withDevServer(run) {
  const probe = await fetch('http://127.0.0.1:5173/', { method: 'HEAD' }).then(
    () => true,
    () => false,
  )
  if (probe) {
    await run('http://127.0.0.1:5173/')
    return
  }
  const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
  try {
    await run(server.resolvedUrls.local[0])
  } finally {
    await server.close()
  }
}

await withDevServer(async base => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
    page.on('pageerror', e => console.error(e))
    await page.goto(base + '?splashShot=1', { waitUntil: 'domcontentloaded' })
    await waitReady(page)
    // Hide chrome so the canvas fills the frame.
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('main, #aim, #notice, #error, pre, #touch-controls'))
        el?.remove()
    })
    await capture(page)
  } finally {
    await browser.close()
  }
})
