import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const fps = 30
const duration = 12
const frames = fps * duration
const outDir = 'docs/media'
const outFile = `${outDir}/chair-shot.mp4`

await mkdir(outDir, { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  await page.goto(server.resolvedUrls.local[0] + '?shot=chair&capture=1')
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 20000 })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(1200)

  const ffmpeg = spawn('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', outFile,
  ], { stdio: ['pipe', 'inherit', 'inherit'] })
  const closed = once(ffmpeg, 'close')

  for (let i = 0; i < frames; i++) {
    const data = await page.evaluate(t => window.__shotSeek(t, 'image/jpeg'), i / fps)
    const buffer = Buffer.from(data.split(',')[1], 'base64')
    if (!ffmpeg.stdin.write(buffer)) await once(ffmpeg.stdin, 'drain')
  }
  ffmpeg.stdin.end()
  const [code] = await closed
  if (code !== 0) throw new Error(`ffmpeg exited with ${code}`)
  if (errors.length) throw new Error(errors.join('\n'))

  // Mux room tone (0-8 s), abrupt cut, then one soft footstep from the sound bank.
  const mux = spawn('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-i', outFile, '-i', 'src/app/audio/sounds.ogg',
    '-filter_complex', [
      '[1:a]atrim=start=45.07:duration=6,asetpts=PTS-STARTPTS[h1]',
      '[1:a]atrim=start=45.07:duration=6,asetpts=PTS-STARTPTS[h2]',
      '[h1][h2]concat=n=2:v=0:a=1,volume=0.5,atrim=0:8[hum]',
      '[1:a]atrim=start=12.95:duration=0.32,asetpts=PTS-STARTPTS,volume=0.55,adelay=8250|8250[step]',
      '[hum][step]amix=inputs=2:duration=longest,apad=whole_dur=12[a]',
    ].join(';'),
    '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
    '-shortest', '-movflags', '+faststart', `${outFile}.tmp.mp4`,
  ], { stdio: 'inherit' })
  const [muxCode] = await once(mux, 'close')
  if (muxCode !== 0) throw new Error(`ffmpeg mux exited with ${muxCode}`)
  const { rename } = await import('node:fs/promises')
  await rename(`${outFile}.tmp.mp4`, outFile)
  console.log(`Wrote ${outFile} (${frames} frames at ${fps} fps)`)
} finally {
  await browser?.close()
  await server.close()
}
