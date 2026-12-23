import { showDialog } from './dialogs'
import { localizeChangelog, type ChangelogRelease, type LocalizedChangelogRelease } from '../content/changelog-model'
import { RECENT_CHANGELOG } from '../content/changelog-latest'
import { getLang, t } from '../content/i18n'
import { APP_VERSION_LABEL } from '../boot/version'

type ArchiveModule = { ARCHIVE_PAGE: readonly ChangelogRelease[] }

const archiveLoaders = import.meta.glob<ArchiveModule>('./changelog-archive-*.ts')
const archivePaths = Object.keys(archiveLoaders).sort()

function releaseItem(release: LocalizedChangelogRelease, latest: boolean) {
  const item = document.createElement('li')
  item.className = 'changelog-release'

  const head = document.createElement('div')
  head.className = 'changelog-version-row'
  const version = document.createElement('span')
  version.className = 'changelog-version'
  version.textContent = release.label
  head.append(version)
  if (latest) {
    const badge = document.createElement('span')
    badge.className = 'changelog-new'
    badge.textContent = t('changelogNew')
    head.append(badge)
  }

  const highlights = document.createElement('ul')
  highlights.className = 'changelog-items'
  for (const text of release.highlights) {
    const li = document.createElement('li')
    li.textContent = text
    highlights.append(li)
  }
  item.append(head, highlights)
  return item
}

/** Bind the menu version button and its lazily paged changelog modal. */
export function bindChangelog() {
  const open = document.querySelector<HTMLButtonElement>('#version')
  const dialog = document.querySelector<HTMLDialogElement>('#changelog')
  const list = dialog?.querySelector<HTMLElement>('#changelog-list')
  const more = dialog?.querySelector<HTMLButtonElement>('#changelog-more')
  const close = dialog?.querySelector<HTMLButtonElement>('#changelog-close')
  if (!open || !dialog || !list || !more) return

  const label = open.querySelector<HTMLElement>('[data-version-label]')
  if (label) label.textContent = APP_VERSION_LABEL

  const archive: ChangelogRelease[] = []
  let loadedPages = 0
  let loading = false
  const hasMore = () => loadedPages < archivePaths.length

  function syncLabel() {
    open!.setAttribute('aria-label', `${t('changelogOpen')}: ${APP_VERSION_LABEL}`)
  }

  function render() {
    syncLabel()
    if (!dialog!.open) return
    const releases = localizeChangelog([...RECENT_CHANGELOG, ...archive], getLang())
    list!.replaceChildren(...releases.map((release, index) => releaseItem(release, index === 0)))
    more!.hidden = !hasMore()
    more!.disabled = loading
    more!.textContent = t(loading ? 'changelogMoreLoading' : 'changelogMore')
  }

  async function loadMore() {
    if (loading || !hasMore()) return
    loading = true
    render()
    try {
      const module = await archiveLoaders[archivePaths[loadedPages]]()
      archive.push(...module.ARCHIVE_PAGE)
      loadedPages++
    } catch (error) {
      console.warn('Changelog archive unavailable', error)
    } finally {
      loading = false
      render()
    }
  }

  open.addEventListener('click', () => {
    showDialog(dialog, open, close ?? undefined)
    render()
  })
  more.addEventListener('click', () => { void loadMore() })
  close?.addEventListener('click', () => dialog.close())
  document.addEventListener('backrooms:lang', render)
  syncLabel()
}
