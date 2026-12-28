const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

function getFocusableElements(container) {
  if (!container) return []
  return [...container.querySelectorAll(FOCUSABLE_SELECTOR)].filter((el) => {
    if (el.closest('[hidden], .hidden, [aria-hidden="true"]')) return false
    const style = window.getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden') return false
    return el.getClientRects().length > 0
  })
}

export function createFocusTrap(container) {
  let active = false
  let previouslyFocused = null

  function handleKeyDown(e) {
    if (!active || e.key !== 'Tab' || !container) return
    const focusable = getFocusableElements(container)
    if (!focusable.length) {
      e.preventDefault()
      return
    }
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const current = document.activeElement
    if (!container.contains(current)) {
      e.preventDefault()
      ;(e.shiftKey ? last : first).focus()
      return
    }
    if (e.shiftKey) {
      if (current === first || current === container) {
        e.preventDefault()
        last.focus()
      }
    } else if (current === last) {
      e.preventDefault()
      first.focus()
    }
  }

  function activate(initialFocusEl = null) {
    if (!container) return
    if (!active) {
      previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
      active = true
      document.addEventListener('keydown', handleKeyDown, true)
    }
    const target =
      initialFocusEl && initialFocusEl.isConnected && !initialFocusEl.disabled
        ? initialFocusEl
        : getFocusableElements(container)[0]
    if (target) {
      setTimeout(() => {
        if (active && target.isConnected) target.focus()
      }, 10)
    }
  }

  function deactivate({ restoreFocus = true } = {}) {
    if (!active) return
    active = false
    document.removeEventListener('keydown', handleKeyDown, true)
    const prev = previouslyFocused
    previouslyFocused = null
    if (restoreFocus && prev && prev.isConnected && typeof prev.focus === 'function') {
      setTimeout(() => {
        if (prev.isConnected) prev.focus()
      }, 10)
    }
  }

  return { activate, deactivate }
}
