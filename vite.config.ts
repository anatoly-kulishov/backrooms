import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { defineConfig } from 'vite'

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
let dedicatedTelegram = false

const sha256 = (value: string | Uint8Array) =>
  createHash('sha256').update(value).digest('hex').slice(0, 16)

/** Shell and first-screen public assets installed synchronously. */
const CORE_PUBLIC = [
  '/manifest.webmanifest',
  '/icons/favicon.svg',
  '/icons/favicon-16.png',
  '/icons/favicon-32.png',
  '/icons/favicon-48.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/loading/doorway.webp',
  '/loading/stockroom.webp',
]

/** Optional assets warmed in the background after the menu is ready. */
const DEFERRED_PUBLIC = [
  '/loading/freight.webp',
  '/loading/poolrooms.webp',
  '/loading/engine.webp',
  '/loading/armchair.webp',
  '/loading/depth.webp',
  '/artwork/level0/backrooms-wall-diffuse.webp',
  '/artwork/level0/backrooms-wall-normal.webp',
  '/artwork/level0/backrooms-wall-roughness.webp',
  '/artwork/level0/carpet011-color.webp',
  '/artwork/level0/carpet011-normal.webp',
  '/artwork/level0/carpet011-roughness.webp',
  '/artwork/level0/backrooms-ceiling-tile-diffuse.webp',
  '/artwork/level0/backrooms-ceiling-tile-normal.webp',
  '/artwork/level0/backrooms-ceiling-tile-roughness.webp',
  '/artwork/level0/outlet-detail.webp',
  '/artwork/level0/switch-detail.webp',
  '/artwork/level0/stain.webp',
  '/artwork/level0/bacteria_lifeform.glb',
  '/artwork/level0/caveman_cutout.glb',
  '/artwork/level0/furniture/boxes.glb',
  '/artwork/level0/furniture/cabinet.glb',
  '/artwork/level0/furniture/carton.glb',
  '/artwork/level0/furniture/chair.glb',
  '/artwork/level0/furniture/crt.glb',
  '/artwork/level0/furniture/dresser.glb',
  '/artwork/level0/furniture/sofa.glb',
  '/artwork/level0/furniture/table.glb',
  '/artwork/level0/field_case.glb',
  '/artwork/level0/mirrored_stop.glb',
  '/artwork/level0/window.glb',
  '/artwork/level1/drain.glb',
  '/artwork/level1/leak_pipe.glb',
  '/artwork/level1/pallet_stack.glb',
  '/artwork/level0/props/boxes.glb',
  '/artwork/level0/props/broken_crt_monitor.glb',
  '/artwork/level0/props/broken_office_chair_1.glb',
  '/artwork/level0/props/computer_case.glb',
  '/artwork/level0/props/computer_mouse.glb',
  '/artwork/level0/props/damaged_boxes.glb',
  '/artwork/level0/props/damaged_cardboard_pile.glb',
  '/artwork/level0/props/filing_cabinet.glb',
  '/artwork/level0/props/keyboard.glb',
  '/artwork/level0/props/kiosk_machine.glb',
  '/artwork/level0/props/office_chair.glb',
  '/artwork/level0/props/office_table.glb',
  '/artwork/level0/props/on_crt_monitor.glb',
  '/artwork/level0/props/printer.glb',
  '/artwork/level0/props/recorder.glb',
  '/artwork/level0/props/stack_of_paper.glb',
  '/artwork/level0/props/telephone.glb',
  '/artwork/level0/props/trash_can.glb',
  '/artwork/level0/props/vhs_tape.glb',
  '/artwork/level0/props/wall_cctv_camera.glb',
  '/artwork/level0/props/warning_sign_1.glb',
  '/artwork/level0/props/warning_sign_2.glb',
  '/artwork/level0/props/water_cooler.glb',
  '/artwork/level0/props/worm_dossier.glb',
]

function publicFiles(dir = 'public'): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return publicFiles(path)
    return [relative('public', path).replaceAll('\\', '/')]
  })
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    license: { fileName: 'THIRD-PARTY-NOTICES.md' },
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 30 },
            { name: 'rapier', test: /node_modules[\\/]@dimforge[\\/]rapier3d-compat[\\/]/, priority: 20 },
            { name: 'vendor', test: /node_modules[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
  plugins: [
    {
      name: 'social-preview-urls',
      apply: 'build',
      transformIndexHtml(html) {
        const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || 'backrooms-rose.vercel.app'
        // Vite resolves the image placeholders to root-relative paths after this hook.
        // Only prefix image metas: og:url is already absolute in index.html.
        const origin = new URL(`https://${host}`).origin
        return html.replace(
          /(property="og:image"|name="twitter:image") content="(?!https?:\/\/)/g,
          `$1 content="${origin}`,
        )
      },
    },
    {
      name: 'font-licenses',
      apply: 'build',
      generateBundle() {
        // Vite's dependency report covers bundled JS but skips CSS-only fonts.
        const notices = ['barlow-condensed', 'ibm-plex-mono'].map(name =>
          readFileSync(`node_modules/@fontsource/${name}/LICENSE`, 'utf8'),
        )
        this.emitFile({ type: 'asset', fileName: 'THIRD-PARTY-FONTS.txt', source: notices.join('\n\n') })
      },
    },
    {
      name: 'pwa-service-worker',
      apply: 'build',
      configResolved(config) {
        dedicatedTelegram = config.env.VITE_TELEGRAM === '1'
      },
      generateBundle(_, bundle) {
        if (dedicatedTelegram) return
        const precache: Array<{ url: string; revision: string }> = []
        const deferred: Array<{ url: string; revision: string }> = []
        const seen = new Set<string>()
        const addTo = (list: Array<{ url: string; revision: string }>, url: string, revision: string) => {
          if (seen.has(url)) return
          seen.add(url)
          list.push({ url, revision })
        }
        const add = (url: string, revision: string) => addTo(precache, url, revision)
        const addDeferred = (url: string, revision: string) => addTo(deferred, url, revision)
        // Vite emits HTML outside the JS/asset bundle, so add the shell here.
        add('/', sha256(readFileSync('index.html')))
        for (const [name, item] of Object.entries(bundle)) {
          if (name === 'sw.js' || /\.(?:map|txt|md)$/.test(name)) continue
          const source = item.type === 'asset' ? item.source : item.code
          const revision = sha256(typeof source === 'string' ? Buffer.from(source) : source)
          if (name === 'index.html') add('/', revision)
          else if (/\.(?:css|woff2?)$/.test(name) || (item.type === 'chunk' && item.isEntry)) add('/' + name, revision)
          else addDeferred('/' + name, revision)
        }
        for (const url of CORE_PUBLIC) {
          const file = join('public', url.slice(1))
          add(url, sha256(readFileSync(file)))
        }
        for (const url of DEFERRED_PUBLIC) {
          const file = join('public', url.slice(1))
          addDeferred(url, sha256(readFileSync(file)))
        }
        // Public PWA assets keep their URLs, but Telegram profiles never belong to its precache.
        const publicRevisions = Object.fromEntries(
          publicFiles().filter(file => !file.startsWith('mobile/'))
            .map(file => [file, sha256(readFileSync(join('public', file)))]),
        )
        const versionHash = sha256(JSON.stringify({ precache, deferred, publicRevisions })).slice(0, 12)
        const template = readFileSync('tools/sw.js', 'utf8')
        const source = template
          .replace('__VERSION__', `backrooms-${versionHash}`)
          .replace('__PRECACHE__', JSON.stringify(precache))
          .replace('__DEFERRED__', JSON.stringify(deferred))
        this.emitFile({ type: 'asset', fileName: 'sw.js', source })
      },
    },
  ],
})
