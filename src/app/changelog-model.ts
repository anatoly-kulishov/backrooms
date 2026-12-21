import type { Lang } from './i18n'

export type ChangelogRelease = {
  /** Semver without `v`, must match package.json and release tags. */
  version: string
  highlights: Record<Lang, string[]>
}

export type LocalizedChangelogRelease = {
  version: string
  label: string
  highlights: string[]
}

export function localizeChangelog(
  releases: readonly ChangelogRelease[],
  lang: Lang,
): LocalizedChangelogRelease[] {
  return releases.map((entry) => ({
    version: entry.version,
    label: `v${entry.version}`,
    highlights: entry.highlights[lang] ?? entry.highlights.en,
  }))
}
