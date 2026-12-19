import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { license: { fileName: 'THIRD-PARTY-NOTICES.md' } },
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
      generateBundle(_, bundle) {
        const assets = Object.keys(bundle)
          .filter(name => !/\.(?:map|txt|md)$/.test(name) && name !== 'sw.js')
          .map(name => '/' + name)
        const precache = [...new Set([
          '/',
          '/manifest.webmanifest',
          '/icons/icon-192.png',
          '/icons/icon-512.png',
          '/icons/apple-touch-icon.png',
          '/loading/room.webp',
          '/loading/corridor.webp',
          '/loading/dim.webp',
          ...assets,
        ])]
        const hash = createHash('sha256').update(precache.join('|')).digest('hex').slice(0, 8)
        const template = readFileSync('tools/sw.js', 'utf8')
        const source = template
          .replace('__VERSION__', `backrooms-${hash}`)
          .replace('__PRECACHE__', JSON.stringify(precache))
        this.emitFile({ type: 'asset', fileName: 'sw.js', source })
      },
    },
  ],
})
