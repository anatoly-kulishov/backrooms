import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Build every store target and check the rules stores reject us for.
 * Finishes with the default standalone build so dist/ stays deployable.
 */
const targets = [
  { name: 'yandex', platform: 'yandex', base: './' },
  { name: 'vk', platform: 'vk' },
  { name: 'crazygames', platform: 'crazygames' },
  { name: 'standalone-zip', platform: 'standalone', base: './' },
  { name: 'standalone', platform: 'standalone' },
]

function build(target) {
  const env = { ...process.env, VITE_PLATFORM: target.platform }
  if (target.base) env.VITE_BASE = target.base
  else delete env.VITE_BASE
  const result = spawnSync('npm', ['run', 'build'], { env, encoding: 'utf8' })
  if (result.status !== 0) {
    process.stderr.write(result.stdout ?? '')
    process.stderr.write(result.stderr ?? '')
    throw new Error(`build failed for ${target.name}`)
  }
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    return entry.isDirectory() ? walk(path) : [path]
  })
}

function check(target, problems) {
  const html = readFileSync('dist/index.html', 'utf8')
  const fail = (message) => problems.push(`${target.name}: ${message}`)

  if (target.platform !== 'standalone') {
    if (html.includes('menu-credit')) fail('menu-credit is still in index.html')
    if (/https?:\/\/(?:www\.)?github\.com/.test(html)) fail('external GitHub link is still in index.html')
    if (existsSync('dist/telegram-web-app.js')) fail('telegram-web-app.js is in dist')
    if (html.includes('/telegram-web-app.js')) fail('telegram SDK is referenced from index.html')
  }

  if (target.base === './') {
    for (const [, url] of html.matchAll(/\s(?:src|href|poster)="([^"]+)"/g)) {
      if (!url.startsWith('./') && !url.startsWith('https://')) {
        fail(`asset URL is not relative: ${url}`)
      }
    }
    const manifest = JSON.parse(readFileSync('dist/manifest.webmanifest', 'utf8'))
    const paths = JSON.stringify(manifest).match(/"\/[^"]*"/g) ?? []
    if (paths.length) fail(`manifest still has root paths: ${paths.slice(0, 3).join(', ')}`)
    if (html.includes('serviceWorker')) fail('relative build still registers a service worker')
  }

  if (target.platform === 'standalone' && !target.base) {
    const files = walk('dist').map(path => path.replaceAll('\\', '/'))
    if (!files.some(path => path.endsWith('/sw.js') || path === 'dist/sw.js')) fail('standalone build has no service worker')
  }

  if (problems.length) return
  process.stdout.write(`ok ${target.name}\n`)
}

let failed = false
for (const target of targets) {
  build(target)
  const problems = []
  check(target, problems)
  if (problems.length) {
    failed = true
    for (const problem of problems) process.stderr.write(`FAIL ${problem}\n`)
  }
}
process.exit(failed ? 1 : 0)
