import { showDialog } from './dialogs'
import { localizedChangelog } from './changelog'
import { getLang, t } from './i18n'
import { APP_VERSION_LABEL } from './version'

/** Bind the menu version button and its changelog modal. */
export function bindChangelog() {
  const open = document.querySelector<HTMLButtonElement>('#version')
  const dialog = document.querySelector<HTMLDialogElement>('#changelog')
  const list = dialog?.querySelector<HTMLElement>('#changelog-list')
  const close = dialog?.querySelector<HTMLButtonElement>('#changelog-close')
  if (!open || !dialog || !list) return

  const label = open.querySelector<HTMLElement>('[data-version-label]')
  if (label) label.textContent = APP_VERSION_LABEL

  function render() {
    open!.setAttribute('aria-label', `${t('changelogOpen')}: ${APP_VERSION_LABEL}`)
    list!.replaceChildren(
      ...localizedChangelog(getLang()).map((release, index) => {
        const item = document.createElement('li')
        item.className = 'changelog-release'

        const head = document.createElement('div')
        head.className = 'changelog-version-row'
        const version = document.createElement('span')
        version.className = 'changelog-version'
        version.textContent = release.label
        head.append(version)
        if (index === 0) {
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
      }),
    )
  }

  open.addEventListener('click', () => showDialog(dialog, open, close ?? undefined))
  close?.addEventListener('click', () => dialog.close())
  document.addEventListener('backrooms:lang', render)
  render()
}
