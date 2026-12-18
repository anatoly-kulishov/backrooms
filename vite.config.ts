import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  build: { license: { fileName: 'THIRD-PARTY-NOTICES.md' } },
  plugins: [
    {
      name: 'social-preview-urls',
      apply: 'build',
      transformIndexHtml(html) {
        const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
        if (!host) return html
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
  ],
})
