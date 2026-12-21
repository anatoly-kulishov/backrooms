import type { Lang } from './i18n'
import { localizeChangelog, type ChangelogRelease, type LocalizedChangelogRelease } from './changelog-model'
import { RECENT_CHANGELOG } from './changelog-latest'
import { ARCHIVE_PAGE as ARCHIVE_01 } from './changelog-archive-01'
import { ARCHIVE_PAGE as ARCHIVE_02 } from './changelog-archive-02'
import { ARCHIVE_PAGE as ARCHIVE_03 } from './changelog-archive-03'
import { ARCHIVE_PAGE as ARCHIVE_04 } from './changelog-archive-04'
import { ARCHIVE_PAGE as ARCHIVE_05 } from './changelog-archive-05'

export type { ChangelogRelease, LocalizedChangelogRelease } from './changelog-model'

/** Newest first. The UI loads archive pages lazily, tests use the full list. */
export const CHANGELOG: readonly ChangelogRelease[] = [
  ...RECENT_CHANGELOG,
  ...ARCHIVE_01, ...ARCHIVE_02, ...ARCHIVE_03, ...ARCHIVE_04, ...ARCHIVE_05,
]

export function localizedChangelog(lang: Lang): LocalizedChangelogRelease[] {
  return localizeChangelog(CHANGELOG, lang)
}
