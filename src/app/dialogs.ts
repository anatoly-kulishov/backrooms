/** Give native dialog focus restoration the same opener on touch, mouse and keyboard. */
export function showDialog(dialog: HTMLDialogElement, opener: HTMLElement, initial?: HTMLElement) {
  if (dialog.open) return
  opener.focus({ preventScroll: true })
  dialog.showModal()
  initial?.focus({ preventScroll: true })
  dialog.scrollTop = 0
}

export function bindDialogs() {
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog || dialog.matches('[data-modal-static]')) return
      const rect = dialog.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close()
    })
    // Native modals isolate the page, but Tab can still leave for the browser toolbar.
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab' || event.ctrlKey || event.metaKey || event.altKey) return
      const controls = [...dialog.querySelectorAll<HTMLElement>('button, input, select, summary, a[href], [tabindex]')]
        .filter(node => node.tabIndex >= 0 && !node.matches(':disabled') && node.getClientRects().length)
      const first = controls[0]
      const last = controls.at(-1)
      if (!first || !last) return
      const active = document.activeElement
      if (active === (event.shiftKey ? first : last) || !controls.some(node => node === active)) {
        event.preventDefault()
        const next = event.shiftKey ? last : first
        next.focus()
      }
    })
  }
}
