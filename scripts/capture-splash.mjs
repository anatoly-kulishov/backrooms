/**
 * Capture loader art into public/loading/.
 *
 * Stills: spawn, doorway, armchair, depth, stockroom (2560x1440 WebP, supersampled from 4K).
 * Loops:  --loop renders 5 s seamless shots into loop.mp4/webm (stockroom),
 *         halls-loop.mp4/webm (Level 0 spawn) and menu-loop.mp4/webm (title doorway).
 *         --halls-loop / --menu-loop build only that loop. --spawn-still / --doorway-still
 *         capture only that still. --all captures stills and loops.
 *
 * Usage: node scripts/capture-splash.mjs [--loop|--halls-loop|--menu-loop|--spawn-still|--doorway-still|--all]
 * Launches a Vite preview server after `npm run build` (or uses dev on :5173).
 */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const STILLS = ['spawn', 'doorway', 'armchair', 'depth', 'stockroom']
const OUT = 'public/loading'
const LOOPS = [
  { preset: 'stockroom', out: 'loop', width: 1920, height: 1080, fps: 24, crf: 28, vp9Crf: 32 },
  { preset: 'spawn', out: 'halls-loop', width: 1920, height: 1080, fps: 24, crf: 28, vp9Crf: 32 },
  // The title backdrop is enlarged behind the menu on dense displays, so it
  // keeps 1440p detail and a higher bitrate than the loading loops.
  { preset: 'doorway', out: 'menu-loop', width: 2560, height: 1440, fps: 24, crf: 28, vp9Crf: 32 },
]
const LOOP_SECONDS = 5
const args = new Set(process.argv.slice(2))
const loopFilter = args.has('--halls-loop') ? 'halls-loop' : args.has('--menu-loop') ? 'menu-loop' : undefined
const onlyStills = args.has('--spawn-still') ? ['spawn'] : args.has('--doorway-still') ? ['doorway'] : undefined
const wantStills = args.has('--all') || Boolean(onlyStills) || (!args.has('--loop') && !loopFilter)
const wantLoop = args.has('--all') || (!onlyStills && (args.has('--loop') || Boolean(loopFilter)))

async function waitReady(page) {
  await page.waitForFunction(() => window.__splashReady === true, null, { timeout: 45000 })
}

async function openShotPage(browser, base, viewport, shotScale, film = false) {
  const page = await browser.newPage({ viewport })
  page.on('pageerror', e => console.error(e))
  const filmParam = film ? '&film=1' : ''
  await page.goto(base + `?splashShot=1&shotScale=${shotScale}${filmParam}`, { waitUntil: 'domcontentloaded' })
  await waitReady(page)
  await page.evaluate(() => document.fonts.ready)
  return page
}

async function captureStills(browser, base) {
  await mkdir(OUT, { recursive: true })
  // Render at 3840x2160, then downsample to 2560x1440 for crisp edges.
  const page = await openShotPage(browser, base, { width: 2560, height: 1440 }, 1.5)
  try {
    for (const name of onlyStills ?? STILLS) {
      const ok = await page.evaluate(name => window.__splashGo(name), name)
      if (!ok) throw new Error(`preset ${name} missing`)
      // Let shadows and any deferred chunk work settle before reading pixels.
      await page.waitForTimeout(350)
      const dataUrl = await page.evaluate(async name => {
        // Read the WebGL buffer in the same animation frame that rendered it.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const source = document.querySelector('canvas')
        const out = document.createElement('canvas')
        out.width = 2560
        out.height = 1440
        const ctx = out.getContext('2d')
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        if (name === 'doorway') ctx.filter = 'saturate(1.28) contrast(1.08) brightness(1.05)'
        ctx.drawImage(source, 0, 0, out.width, out.height)
        const blob = await new Promise(resolve => out.toBlob(resolve, 'image/webp', 0.94))
        if (!blob) return null
        const bytes = new Uint8Array(await blob.arrayBuffer())
        let binary = ''
        for (let n = 0; n < bytes.length; n++) binary += String.fromCharCode(bytes[n])
        return 'data:image/webp;base64,' + btoa(binary)
      }, name)
      if (!dataUrl) throw new Error(`webp encode failed for ${name}`)
      const bytes = Buffer.from(dataUrl.replace(/^data:image\/\w+;base64,/, ''), 'base64')
      const path = `${OUT}/${name}.webp`
      await writeFile(path, bytes)
      console.log('wrote', path, bytes.length, 'bytes')
    }
  } finally {
    await page.close()
  }
}

async function captureLoop(browser, base, loop) {
  await mkdir(OUT, { recursive: true })
  const { preset, out, width, height, fps, crf, vp9Crf } = loop
  const page = await openShotPage(browser, base, { width, height }, 1, true)
  try {
    const ok = await page.evaluate(preset => window.__splashGo(preset), preset)
    if (!ok) throw new Error(`${preset} preset missing`)
    await page.waitForTimeout(350)

    const frames = fps * LOOP_SECONDS
    const mp4 = `${OUT}/${out}.mp4`
    const ffmpeg = spawn('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart', '-an', mp4,
    ], { stdio: ['pipe', 'inherit', 'inherit'] })
    const closed = once(ffmpeg, 'close')

    for (let i = 0; i < frames; i++) {
      const data = await page.evaluate(t => window.__splashSeek(t, 'image/jpeg', 0.98), i / fps)
      const buffer = Buffer.from(data.split(',')[1], 'base64')
      if (!ffmpeg.stdin.write(buffer)) await once(ffmpeg.stdin, 'drain')
    }
    ffmpeg.stdin.end()
    const [code] = await closed
    if (code !== 0) throw new Error(`ffmpeg exited with ${code}`)

    const webm = `${OUT}/${out}.webm`
    const vp9 = spawn('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-i', mp4,
      '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(vp9Crf), '-row-mt', '1', '-cpu-used', '2',
      '-pix_fmt', 'yuv420p', '-an', webm,
    ], { stdio: 'inherit' })
    const [vp9Code] = await once(vp9, 'close')
    if (vp9Code !== 0) throw new Error(`vp9 encode exited with ${vp9Code}`)
    console.log(`wrote ${mp4} (${width}x${height}) and ${webm} (${frames} frames at ${fps} fps)`)
  } finally {
    await page.close()
  }
}

async function withServer(run) {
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

await withServer(async base => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    if (wantStills) await captureStills(browser, base)
    if (wantLoop) {
      const selected = loopFilter ? LOOPS.filter(loop => loop.out === loopFilter) : LOOPS
      for (const loop of selected) await captureLoop(browser, base, loop)
    }
  } finally {
    await browser.close()
  }
})
