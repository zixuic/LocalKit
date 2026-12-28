import { escapeHtml, refreshIcons } from '../api.js'
import { animateToastIn, animateToastOut } from '../motion.js'

const TOAST_ICONS = {
  success: 'check-circle-2',
  error: 'alert-circle',
  info: 'info',
}

export function showToast(message, type = 'info', duration = 3200) {
  const container = document.getElementById('toast-container')
  if (!container) return
  const el = document.createElement('div')
  const iconName = TOAST_ICONS[type] || TOAST_ICONS.info
  el.className = `toast ${type}`
  el.setAttribute('role', type === 'error' ? 'alert' : 'status')
  el.innerHTML = `<span class="toast-icon" aria-hidden="true"><i data-lucide="${iconName}" aria-hidden="true"></i></span><span class="toast-text">${escapeHtml(message)}</span>`
  container.appendChild(el)
  refreshIcons(el)
  animateToastIn(el)
  setTimeout(() => {
    animateToastOut(el, () => el.remove())
  }, duration)
}
