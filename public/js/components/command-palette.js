import { escapeHtml, refreshIcons } from '../api.js'
import { animateModalClose, animateModalOpen, pauseSmoothScroll, resumeSmoothScroll } from '../motion.js'
import { createFocusTrap } from './focus-trap.js'

export function initCommandPalette({ getTools, onSelect }) {
  const backdrop = document.getElementById('cmd-backdrop')
  const modal = document.getElementById('cmd-modal') || backdrop.querySelector('.cmd-modal')
  const input = document.getElementById('cmd-input')
  const list = document.getElementById('cmd-list')
  const focusTrap = createFocusTrap(modal)
  let filtered = []
  let activeIdx = 0

  if (modal && !modal.querySelector('.cmd-footer')) {
    const footer = document.createElement('div')
    footer.className = 'cmd-footer'
    footer.setAttribute('aria-hidden', 'true')
    footer.innerHTML = `
      <span><span class="kbd">↑</span> <span class="kbd">↓</span> Navigasi</span>
      <span><span class="kbd">↵</span> Buka</span>
      <span><span class="kbd">Esc</span> Tutup</span>
    `
    modal.appendChild(footer)
  }

  function score(tool, q) {
    if (!q) return 1
    const hay = `${tool.name} ${tool.id} ${tool.description} ${tool.category} ${(tool.tags || []).join(' ')}`.toLowerCase()
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
    let pts = 0
    for (const t of terms) {
      if (tool.name.toLowerCase().includes(t)) pts += 4
      else if ((tool.tags || []).some((tag) => tag.toLowerCase().includes(t))) pts += 3
      else if (hay.includes(t)) pts += 1
      else return 0
    }
    return pts
  }

  function render({ scrollActive = false } = {}) {
    const q = input.value.trim()
    filtered = getTools()
      .map((t) => ({ tool: t, s: score(t, q) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 14)
      .map((x) => x.tool)

    if (activeIdx >= filtered.length) activeIdx = 0
    if (!filtered.length) {
      list.innerHTML = '<div class="empty-state">Tidak ada tool yang cocok.</div>'
      return
    }
    list.innerHTML = filtered
      .map(
        (t, i) => `
      <button type="button" class="cmd-item ${i === activeIdx ? 'selected' : ''}" data-category="${escapeHtml(t.category)}" data-cat="${escapeHtml(t.category)}" data-idx="${i}">
        <span class="cmd-item-left">
          <span class="cmd-cat-dot" data-cat="${escapeHtml(t.category)}" aria-hidden="true"></span>
          <i data-lucide="${escapeHtml(t.icon)}" aria-hidden="true"></i>
          <span style="min-width:0">
            <div style="font-weight:600;font-size:13.5px">${escapeHtml(t.name)}</div>
            <div class="cmd-item-desc">${escapeHtml(t.description)}</div>
          </span>
        </span>
        <span class="pill cat-pill" data-cat="${escapeHtml(t.category)}">${escapeHtml(t.category)}</span>
      </button>`
      )
      .join('')
    refreshIcons(list)
    list.querySelectorAll('.cmd-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = filtered[Number(btn.dataset.idx)]
        close({ restoreFocus: false })
        if (t) onSelect(t)
      })
    })
    if (scrollActive) {
      const activeEl = list.querySelector('.cmd-item.selected')
      activeEl?.scrollIntoView({ block: 'nearest' })
    }
  }

  function open() {
    pauseSmoothScroll()
    backdrop.setAttribute('aria-hidden', 'false')
    animateModalOpen(backdrop, modal)
    input.value = ''
    activeIdx = 0
    render()
    focusTrap.activate(input)
  }

  function close({ restoreFocus = true } = {}) {
    resumeSmoothScroll()
    backdrop.setAttribute('aria-hidden', 'true')
    animateModalClose(backdrop, modal)
    focusTrap.deactivate({ restoreFocus })
  }

  input.addEventListener('input', () => {
    activeIdx = 0
    render()
  })

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (filtered.length) activeIdx = (activeIdx + 1) % filtered.length
      render({ scrollActive: true })
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (filtered.length) activeIdx = (activeIdx - 1 + filtered.length) % filtered.length
      render({ scrollActive: true })
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const t = filtered[activeIdx]
      if (t) {
        close({ restoreFocus: false })
        onSelect(t)
      }
    } else if (e.key === 'Escape') {
      close()
    }
  })

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close()
  })

  document.getElementById('search-trigger')?.addEventListener('click', open)

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault()
      if (backdrop.classList.contains('open')) close()
      else open()
    } else if (e.key === 'Escape' && backdrop.classList.contains('open')) {
      close()
    }
  })

  return { open, close }
}
