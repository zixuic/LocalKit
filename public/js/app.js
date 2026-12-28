import {
  apiGet,
  connectEvents,
  escapeHtml,
  getJobDownloadUrl,
  refreshIcons,
  submitJobFiles,
  submitJobJson,
} from './api.js'
import { showToast } from './components/toast.js'
import { createDropzone } from './components/dropzone.js'
import { initCommandPalette } from './components/command-palette.js'
import { initJobDrawer } from './components/job-drawer.js'
import { createFocusTrap } from './components/focus-trap.js'
import {
  animateBentoHero,
  animateCardLaunch,
  animateCardsOnScroll,
  animateFilterFlip,
  animateModalClose,
  animateModalOpen,
  animatePageEnter,
  animateToolEnter,
  animateToolPanels,
  attachCardInteractions,
  attachHeroSpotlight,
  attachMagnetic,
  hydrateToolIllustrations,
  initSmoothScroll,
  moveFilterGlider,
  popElement,
  refreshScrollTriggers,
  snapPress,
  triggerRouteWipe,
} from './motion.js'

const CATEGORY_META = {
  media: { idx: '01', label: 'Media & Video', icon: 'film', desc: 'Downloader video/audio, potong, kompres, konversi, gabung, GIF, dan inspeksi media.' },
  image: { idx: '02', label: 'Gambar & AI Lokal', icon: 'image', desc: 'Konversi, resize/crop, watermark, hapus background ONNX, OCR offline, favicon, dan EXIF.' },
  document: { idx: '03', label: 'Dokumen & PDF', icon: 'file-text', desc: 'Gabung/pisah/kompres PDF, PDF ke gambar, gambar ke PDF, ekstrak teks, DOCX/MD/HTML/XLSX.' },
  audio: { idx: '04', label: 'Audio & Suara', icon: 'headphones', desc: 'TTS offline, konversi/ekstrak audio, potong/gabung, kecepatan/pitch, dan normalisasi LUFS.' },
  utility: { idx: '05', label: 'Dev & Utilitas', icon: 'terminal', desc: 'Checksum MD5/SHA, QR Code, JSON/YAML/CSV, Base64, AES-256-GCM, Diff, Regex, UUID, ZIP.' },
}

const LS_FAVS = 'localkit_favs'
const LS_RECENT = 'localkit_recent'
const LS_THEME = 'localkit_theme_v3'
const LS_VIEW = 'localkit_view'

const state = {
  tools: [],
  status: null,
  favs: new Set(JSON.parse(localStorage.getItem(LS_FAVS) || '[]')),
  recent: JSON.parse(localStorage.getItem(LS_RECENT) || '[]'),
  homeFilter: 'all',
  homeQuery: '',
  onlyBrowser: false,
  viewMode: localStorage.getItem(LS_VIEW) === 'compact' ? 'compact' : 'grid',
  prefillFiles: null,
  pendingDropFiles: null,
  homeSmartDropzone: null,
  activeToolCleanup: null,
  cardInteractCleanup: null,
  scrollCleanup: null,
  heroCleanup: null,
  illusCleanup: null,
  activeToolListeners: new Set(),
}

const mainEl = document.getElementById('main')
const sidebarEl = document.getElementById('sidebar')
const sidebarBackdropEl = document.getElementById('sidebar-backdrop')
const mobileMenuBtn = document.getElementById('mobile-menu-btn')

function setSidebarOpen(open, { restoreFocus = false } = {}) {
  const isOpen = Boolean(open)
  sidebarEl?.classList.toggle('open', isOpen)
  sidebarBackdropEl?.classList.toggle('open', isOpen)
  sidebarBackdropEl?.setAttribute('aria-hidden', isOpen ? 'false' : 'true')
  mobileMenuBtn?.setAttribute('aria-expanded', isOpen ? 'true' : 'false')
  if (!isOpen && restoreFocus && mobileMenuBtn?.isConnected) {
    mobileMenuBtn.focus()
  }
}

const jobDrawer = initJobDrawer({
  onJobUpdated: (job) => {
    for (const cb of state.activeToolListeners) {
      try { cb(job) } catch {}
    }
  },
  getTools: () => state.tools,
  onChainFile: (tool, fileObj) => {
    state.prefillFiles = [fileObj]
    navigate(`#/tool/${tool.id}`)
    showToast(`File diteruskan ke ${tool.name}.`, 'success')
  },
})

const cmdPalette = initCommandPalette({
  getTools: () => state.tools,
  onSelect: (tool) => navigate(`#/tool/${tool.id}`),
})

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme)
  localStorage.setItem(LS_THEME, theme)
  const icon = document.getElementById('theme-icon')
  if (icon) {
    icon.setAttribute('data-lucide', theme === 'dark' ? 'sun' : 'moon')
    refreshIcons(document.getElementById('theme-toggle'))
  }
}

function toggleTheme(triggerEl) {
  const cur = document.documentElement.getAttribute('data-theme')
  applyTheme(cur === 'dark' ? 'light' : 'dark')
  snapPress(triggerEl || document.getElementById('theme-toggle'))
}

function initTheme() {
  localStorage.removeItem('localkit_theme')
  const saved = localStorage.getItem(LS_THEME)
  if (saved === 'dark' || saved === 'light') {
    applyTheme(saved)
  } else {
    // Default to Elegant White + Warm Orange light workbench
    applyTheme('light')
  }
  document.getElementById('theme-toggle')?.addEventListener('click', (e) => {
    toggleTheme(e.currentTarget)
  })
}

function toggleFav(toolId) {
  if (state.favs.has(toolId)) state.favs.delete(toolId)
  else state.favs.add(toolId)
  localStorage.setItem(LS_FAVS, JSON.stringify([...state.favs]))
}

function pushRecent(toolId) {
  state.recent = [toolId, ...state.recent.filter((id) => id !== toolId)].slice(0, 6)
  localStorage.setItem(LS_RECENT, JSON.stringify(state.recent))
}

function navigate(hash) {
  if (location.hash === hash) renderRoute()
  else location.hash = hash
  setSidebarOpen(false)
}

function updateSidebarCounts() {
  document.getElementById('count-all').textContent = String(state.tools.length)
  for (const cat of Object.keys(CATEGORY_META)) {
    const el = document.getElementById(`count-${cat}`)
    if (el) el.textContent = String(state.tools.filter((t) => t.category === cat).length)
  }
}

function updateActiveNav(hash) {
  document.querySelectorAll('.nav-item[data-nav]').forEach((btn) => {
    const target = btn.dataset.nav
    const isActive = hash === target || (target === '#/' && (hash === '' || hash === '#'))
    btn.classList.toggle('active', isActive)
    if (isActive) btn.setAttribute('aria-current', 'page')
    else btn.removeAttribute('aria-current')
  })
}

function toolIndexMap() {
  const map = new Map()
  state.tools.forEach((t, i) => map.set(t.id, String(i + 1).padStart(2, '0')))
  return map
}

function renderFooter() {
  const ttl = state.status?.limits?.resultTtlMinutes || 30
  const totalCount = state.tools.length
  return `
    <footer class="app-footer">
      <span><strong>LocalKit</strong> · Open-Source · ${totalCount} Tools · Zero Ads · Auto-TTL ${ttl}m</span>
      <a href="#/status">Status &amp; Privasi</a>
    </footer>`
}

function matchesHomeQuery(tool, rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase()
  if (!q) return true
  const hay = `${tool.name} ${tool.description} ${tool.id} ${tool.category} ${(tool.tags || []).join(' ')}`.toLowerCase()
  const terms = q.split(/\s+/).filter(Boolean)
  return terms.every((term) => hay.includes(term))
}

function renderToolCard(tool, idxMap, flipPrefix = '') {
  const isFav = state.favs.has(tool.id)
  const idx = idxMap?.get(tool.id) || '00'
  const flipId = flipPrefix + tool.id
  const catShort = CATEGORY_META[tool.category]?.label.split(' ')[0] || tool.category
  const catBadge = `<span class="pill cat-pill" data-cat="${escapeHtml(tool.category)}">${escapeHtml(catShort)}</span>`
  const engineBadge =
    tool.engine === 'browser'
      ? '<span class="pill browser">Browser</span>'
      : tool.offline
        ? '<span class="pill offline">Lokal</span>'
        : '<span class="pill accent">Online</span>'
  const availBadge = !tool.available
    ? `<span class="pill warn">Butuh ${escapeHtml(tool.missingRequirements[0])}</span>`
    : ''

  return `
  <div class="tool-card" data-category="${escapeHtml(tool.category)}" data-cat="${escapeHtml(tool.category)}" data-flip-id="${escapeHtml(flipId)}" data-open-tool="${escapeHtml(tool.id)}" role="button" tabindex="0">
    <div class="tool-illus-stage">
      <span class="tool-idx-badge">#${idx}</span>
      <button type="button" class="fav-btn ${isFav ? 'active' : ''}" data-fav-tool="${escapeHtml(tool.id)}" aria-label="Favorit ${escapeHtml(tool.name)}">
        <i data-lucide="star" aria-hidden="true"></i>
      </button>
      <div class="tool-illus-slot" data-illus-src="/assets/illustrations/${escapeHtml(tool.id)}.svg"></div>
    </div>
    <div class="tool-card-body">
      <h3>${escapeHtml(tool.name)}</h3>
      <p>${escapeHtml(tool.description)}</p>
      <div class="tool-card-meta">
        <div class="tool-card-badges">${catBadge}${engineBadge}${availBadge}</div>
        <span class="tool-open-cue" aria-hidden="true">Buka <i data-lucide="arrow-up-right" aria-hidden="true"></i></span>
      </div>
    </div>
  </div>`
}

function bindToolCards(container) {
  if (state.cardInteractCleanup) {
    state.cardInteractCleanup()
    state.cardInteractCleanup = null
  }
  container.querySelectorAll('[data-open-tool]').forEach((card) => {
    const open = (e) => {
      if (e.target.closest('[data-fav-tool]')) return
      animateCardLaunch(card)
      navigate(`#/tool/${card.dataset.openTool}`)
    }
    card.addEventListener('click', open)
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        open(e)
      }
    })
  })
  container.querySelectorAll('[data-fav-tool]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation()
      toggleFav(btn.dataset.favTool)
      btn.classList.toggle('active', state.favs.has(btn.dataset.favTool))
      popElement(btn)
    })
  })
  state.cardInteractCleanup = attachCardInteractions(container)
}

function renderCatalogSections(catalogHost, idxMap, { useScrollReveal = false } = {}) {
  if (state.scrollCleanup) {
    try { state.scrollCleanup() } catch {}
    state.scrollCleanup = null
  }

  const filter = state.homeFilter
  const onlyB = state.onlyBrowser
  const query = state.homeQuery.trim()
  const hasRefine = filter !== 'all' || onlyB || Boolean(query)
  const matchesFilter = (t) =>
    (filter === 'all' || t.category === filter) &&
    (!onlyB || t.engine === 'browser') &&
    matchesHomeQuery(t, query)

  const favTools = !hasRefine ? state.tools.filter((t) => state.favs.has(t.id)) : []
  const recentTools =
    !hasRefine && !favTools.length
      ? state.recent.map((id) => state.tools.find((t) => t.id === id)).filter(Boolean)
      : []

  const compactCls = state.viewMode === 'compact' ? ' compact-view' : ''
  let html = ''
  if (favTools.length) {
    html += `
      <div class="section-header">
        <h2><i data-lucide="star" aria-hidden="true"></i>Favorit</h2>
        <span class="section-rule" aria-hidden="true"></span>
        <span class="section-index">${favTools.length} pinned</span>
      </div>
      <div class="tool-grid${compactCls}">${favTools.map((t) => renderToolCard(t, idxMap, 'fav-')).join('')}</div>`
  } else if (recentTools.length) {
    html += `
      <div class="section-header">
        <h2><i data-lucide="history" aria-hidden="true"></i>Terakhir Dibuka</h2>
        <span class="section-rule" aria-hidden="true"></span>
        <span class="section-index">${recentTools.length} recent</span>
      </div>
      <div class="tool-grid${compactCls}">${recentTools.map((t) => renderToolCard(t, idxMap, 'recent-')).join('')}</div>`
  }

  let shownTotal = 0
  for (const [cat, meta] of Object.entries(CATEGORY_META)) {
    const list = state.tools.filter((t) => t.category === cat && matchesFilter(t))
    if (!list.length) continue
    shownTotal += list.length
    html += `
      <div class="section-header" data-category="${cat}">
        <h2><i data-lucide="${meta.icon}" aria-hidden="true"></i>${escapeHtml(meta.label)}</h2>
        <span class="section-rule" aria-hidden="true"></span>
        <span class="section-index">${meta.idx} · ${list.length}</span>
      </div>
      <div class="tool-grid${compactCls}">${list.map((t) => renderToolCard(t, idxMap)).join('')}</div>`
  }

  const countEl = document.getElementById('filter-result-count')
  if (countEl) {
    countEl.textContent = hasRefine
      ? `${shownTotal} / ${state.tools.length} tool`
      : `${state.tools.length} tool`
  }

  if (!shownTotal) {
    html = query
      ? `<div class="panel"><div class="empty-state">Tidak ada tool yang cocok dengan "${escapeHtml(query)}".</div></div>`
      : '<div class="panel"><div class="empty-state">Tidak ada tool pada filter ini. Coba matikan filter "Browser Instan" atau pilih kategori lain.</div></div>'
  }

  catalogHost.innerHTML = html
  bindToolCards(catalogHost)
  refreshIcons(catalogHost)
  if (state.illusCleanup) {
    try { state.illusCleanup() } catch {}
  }
  state.illusCleanup = hydrateToolIllustrations(catalogHost)
  if (useScrollReveal) {
    state.scrollCleanup = animateCardsOnScroll(catalogHost)
  }
  refreshScrollTriggers()
}

function findSmartMatches(files) {
  const exts = [...new Set((files || []).map((f) => {
    const m = f.name.toLowerCase().match(/(\.[a-z0-9]+)$/)
    return m ? m[1] : ''
  }).filter(Boolean))]
  const matches = state.tools.filter((t) =>
    (t.accepts || []).some((a) => exts.includes(a.toLowerCase()) || a === '*/*')
  )
  return { exts, matches }
}

function applyViewMode(mode, { persist = true, triggerEl = null } = {}) {
  state.viewMode = mode === 'compact' ? 'compact' : 'grid'
  if (persist) localStorage.setItem(LS_VIEW, state.viewMode)
  const isCompact = state.viewMode === 'compact'
  mainEl.querySelectorAll('.tool-grid').forEach((grid) => {
    grid.classList.toggle('compact-view', isCompact)
  })
  mainEl.querySelectorAll('.view-toggle [data-view]').forEach((btn) => {
    const active = btn.dataset.view === state.viewMode
    btn.classList.toggle('active', active)
    btn.setAttribute('aria-pressed', active ? 'true' : 'false')
  })
  if (triggerEl) snapPress(triggerEl)
}

function renderHome() {
  state.homeQuery = ''
  const idxMap = toolIndexMap()
  const ttl = state.status?.limits?.resultTtlMinutes || 30
  const browserCount = state.tools.filter((t) => t.engine === 'browser').length
  const totalCount = state.tools.length
  const quickIds = ['yt-downloader', 'image-remove-bg', 'pdf-merge-split', 'checksum-hash']
  const quickLabels = {
    'yt-downloader': 'Downloader',
    'image-remove-bg': 'Remove BG',
    'pdf-merge-split': 'Gabung PDF',
    'checksum-hash': 'Checksum',
  }
  const quickTools = quickIds.map((id) => state.tools.find((t) => t.id === id)).filter(Boolean)

  mainEl.innerHTML = `
    <section class="bento-hero">
      <div class="hero-editorial">
        <div>
          <div class="hero-eyebrow">
            <span class="hero-eyebrow-line"></span>
            <span>LocalKit · Open-Source Utility Workbench</span>
          </div>
          <h1>Satu meja kerja tenang untuk <span class="accent-word">semua file</span> Anda.</h1>
          <p>Konversi video, audio, gambar, PDF, dokumen, TTS offline, Remove Background, OCR, hingga utilitas developer — tanpa iklan dan tanpa akun.</p>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary" id="hero-explore-btn">
              <span>Jelajahi ${totalCount} Tool</span>
              <i data-lucide="arrow-down" aria-hidden="true"></i>
            </button>
            <button type="button" class="btn" id="hero-cmd-btn">
              <i data-lucide="search" aria-hidden="true"></i>
              <span>Cari Cepat</span>
              <span class="kbd">Ctrl K</span>
            </button>
          </div>
          <div class="quick-launch-row" aria-label="Pintasan tool populer">
            ${quickTools.map((t) => `<button type="button" class="quick-launch-pill" data-quick-tool="${escapeHtml(t.id)}"><i data-lucide="${escapeHtml(t.icon)}" aria-hidden="true"></i><span>${escapeHtml(quickLabels[t.id] || t.name.split('(')[0].trim())}</span></button>`).join('')}
          </div>
        </div>

        <div class="hero-spec-strip">
          <span><strong>${totalCount}</strong> Tool Modular</span>
          <span><strong>${browserCount}</strong> Browser Instan</span>
          <span><strong>${ttl}m</strong> Auto-Hapus</span>
          <span><strong>0</strong> Iklan</span>
        </div>
      </div>

      <div class="hero-dropbay">
        <div class="dropbay-header">
          <span class="dropbay-header-dot"><span class="status-dot"></span>Smart Router</span>
          <span>Deteksi Otomatis</span>
        </div>
        <div id="smart-dropzone-host"></div>
        <div class="dropbay-footer">
          ${['MP4', 'PDF', 'PNG', 'DOCX', 'XLSX', 'ZIP'].map((ext) => `<span class="format-chip">${ext}</span>`).join('')}
        </div>
      </div>
    </section>

    <div id="smart-suggest" class="panel hidden">
      <div class="panel-title" id="smart-suggest-title">Saran tool untuk file Anda</div>
      <div class="suggest-results" id="smart-suggest-list"></div>
    </div>

    <div class="filter-bar" id="filter-bar" role="region" aria-label="Filter katalog tool">
      <div class="filter-pills has-glider">
        <span class="filter-glider" aria-hidden="true"></span>
        <button type="button" class="filter-chip ${state.homeFilter === 'all' ? 'active' : ''}" data-filter="all">
          Semua <span class="chip-count">${totalCount}</span>
        </button>
        ${Object.entries(CATEGORY_META)
          .map(([cat, meta]) => {
            const c = state.tools.filter((t) => t.category === cat).length
            return `<button type="button" class="filter-chip ${state.homeFilter === cat ? 'active' : ''}" data-filter="${cat}">
              ${escapeHtml(meta.label.split(' ')[0])} <span class="chip-count">${c}</span>
            </button>`
          })
          .join('')}
      </div>
      <div class="filter-controls filter-bar-right">
        <div class="inline-filter-wrap">
          <i data-lucide="search" aria-hidden="true"></i>
          <input id="home-inline-search" class="input inline-filter-input" type="search" placeholder="Saring cepat..." autocomplete="off" aria-label="Saring cepat katalog tool">
          <button type="button" id="inline-clear-btn" class="inline-clear-btn hidden" aria-label="Hapus pencarian" title="Hapus pencarian">
            <i data-lucide="x" aria-hidden="true"></i>
          </button>
        </div>
        <span id="filter-result-count" class="filter-result-count" aria-live="polite">${totalCount} tool</span>
        <button type="button" class="toggle-chip ${state.onlyBrowser ? 'active' : ''}" id="toggle-browser-only">
          <i data-lucide="zap" aria-hidden="true"></i>
          <span>Browser Instan (${browserCount})</span>
        </button>
        <div class="view-toggle" role="group" aria-label="Mode tampilan katalog">
          <button type="button" class="view-toggle-btn ${state.viewMode === 'grid' ? 'active' : ''}" data-view="grid" aria-pressed="${state.viewMode === 'grid' ? 'true' : 'false'}" aria-label="Tampilan grid" title="Tampilan grid">
            <i data-lucide="layout-grid" aria-hidden="true"></i>
          </button>
          <button type="button" class="view-toggle-btn ${state.viewMode === 'compact' ? 'active' : ''}" data-view="compact" aria-pressed="${state.viewMode === 'compact' ? 'true' : 'false'}" aria-label="Tampilan ringkas" title="Tampilan ringkas">
            <i data-lucide="list" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    </div>

    <div id="home-catalog"></div>
    ${renderFooter()}
  `

  const host = document.getElementById('smart-dropzone-host')
  const suggestBox = document.getElementById('smart-suggest')
  const suggestList = document.getElementById('smart-suggest-list')
  const suggestTitle = document.getElementById('smart-suggest-title')
  const catalogHost = document.getElementById('home-catalog')
  const pillsEl = mainEl.querySelector('.filter-pills')
  const inlineSearchEl = document.getElementById('home-inline-search')
  const inlineClearBtn = document.getElementById('inline-clear-btn')

  document.getElementById('hero-explore-btn')?.addEventListener('click', () => {
    document.getElementById('filter-bar')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
  document.getElementById('hero-cmd-btn')?.addEventListener('click', () => {
    cmdPalette.open()
  })
  mainEl.querySelectorAll('[data-quick-tool]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(`#/tool/${btn.dataset.quickTool}`))
  })

  const dz = createDropzone({
    multiple: true,
    label: 'Seret file apa saja ke sini',
    hint: 'Otomatis menyarankan tool paling cocok & meneruskan file',
    onChange: (files) => {
      if (!files.length) {
        suggestBox.classList.add('hidden')
        return
      }
      const { exts, matches } = findSmartMatches(files)
      suggestTitle.textContent = `Saran tool untuk ${files.length} file (${exts.join(', ') || 'semua format'})`
      suggestList.innerHTML = matches.length
        ? matches
            .slice(0, 12)
            .map(
              (t) => `<button type="button" class="btn btn-sm" data-category="${escapeHtml(t.category)}" data-cat="${escapeHtml(t.category)}" data-pick-tool="${escapeHtml(t.id)}">
                <i data-lucide="${escapeHtml(t.icon)}" aria-hidden="true"></i>${escapeHtml(t.name)}
              </button>`
            )
            .join('')
        : '<span class="field-hint">Tidak ada saran khusus. Gunakan Checksum atau Arsip ZIP.</span>'
      suggestBox.classList.remove('hidden')
      suggestList.querySelectorAll('[data-pick-tool]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.prefillFiles = files
          navigate(`#/tool/${btn.dataset.pickTool}`)
        })
      })
      refreshIcons(suggestList)
    },
  })
  host.appendChild(dz.el)
  state.homeSmartDropzone = dz

  mainEl.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.homeFilter = btn.dataset.filter
      mainEl.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('active', b === btn))
      snapPress(btn)
      moveFilterGlider(pillsEl, btn, false)
      animateFilterFlip(catalogHost, () => renderCatalogSections(catalogHost, idxMap, { useScrollReveal: false }))
    })
  })

  inlineSearchEl?.addEventListener('input', (e) => {
    state.homeQuery = e.target.value
    inlineClearBtn?.classList.toggle('hidden', !state.homeQuery.length)
    renderCatalogSections(catalogHost, idxMap, { useScrollReveal: false })
  })

  inlineClearBtn?.addEventListener('click', () => {
    if (inlineSearchEl) {
      inlineSearchEl.value = ''
      inlineSearchEl.focus()
    }
    state.homeQuery = ''
    inlineClearBtn.classList.add('hidden')
    snapPress(inlineClearBtn)
    renderCatalogSections(catalogHost, idxMap, { useScrollReveal: false })
  })

  mainEl.querySelector('#toggle-browser-only')?.addEventListener('click', (e) => {
    state.onlyBrowser = !state.onlyBrowser
    e.currentTarget.classList.toggle('active', state.onlyBrowser)
    snapPress(e.currentTarget)
    animateFilterFlip(catalogHost, () => renderCatalogSections(catalogHost, idxMap, { useScrollReveal: false }))
  })

  mainEl.querySelectorAll('.view-toggle [data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyViewMode(btn.dataset.view, { persist: true, triggerEl: btn })
    })
  })

  refreshIcons(mainEl)
  window.lucide?.createIcons?.({ root: mainEl })
  const activeChip = pillsEl?.querySelector('.filter-chip.active')
  if (pillsEl && activeChip) {
    moveFilterGlider(pillsEl, activeChip, true)
  }
  const onResizeGlider = () => {
    const curActive = pillsEl?.querySelector('.filter-chip.active')
    if (pillsEl && curActive) moveFilterGlider(pillsEl, curActive, true)
  }
  window.addEventListener('resize', onResizeGlider)
  const rawHeroCleanup = animateBentoHero(mainEl)
  const exploreMagCleanup = attachMagnetic(document.getElementById('hero-explore-btn'), 3.5)
  const spotlightCleanup = attachHeroSpotlight(mainEl)
  state.heroCleanup = () => {
    window.removeEventListener('resize', onResizeGlider)
    if (typeof rawHeroCleanup === 'function') rawHeroCleanup()
    if (typeof exploreMagCleanup === 'function') exploreMagCleanup()
    if (typeof spotlightCleanup === 'function') spotlightCleanup()
  }
  renderCatalogSections(catalogHost, idxMap, { useScrollReveal: true })

  if (state.pendingDropFiles?.length) {
    const pending = state.pendingDropFiles
    state.pendingDropFiles = null
    dz.setFiles(pending)
    suggestBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }
}

function renderCategory(cat) {
  const meta = CATEGORY_META[cat]
  if (!meta) return renderHome()
  const idxMap = toolIndexMap()
  const list = state.tools.filter((t) => t.category === cat)
  mainEl.innerHTML = `
    <div class="breadcrumb"><a href="#/">Beranda</a> <span>/</span> <span>${escapeHtml(meta.label)}</span></div>
    <div class="tool-header" data-category="${escapeHtml(cat)}">
      <div class="tool-header-left">
        <div class="tool-header-icon"><i data-lucide="${meta.icon}" aria-hidden="true"></i></div>
        <div>
          <h1>${escapeHtml(meta.label)}</h1>
          <p>${escapeHtml(meta.desc)}</p>
          <div class="hero-badges">
            <span class="pill">Kategori ${meta.idx}</span>
            <span class="pill offline">${list.length} Tool</span>
          </div>
        </div>
      </div>
    </div>
    <div class="tool-grid${state.viewMode === 'compact' ? ' compact-view' : ''}">${list.map((t) => renderToolCard(t, idxMap)).join('')}</div>
    ${renderFooter()}
  `
  bindToolCards(mainEl)
  refreshIcons(mainEl)
  state.illusCleanup = hydrateToolIllustrations(mainEl)
  animateToolEnter(mainEl)
  state.scrollCleanup = animateCardsOnScroll(mainEl)
  refreshScrollTriggers()
}

async function renderStatus() {
  try {
    state.status = await apiGet('/api/system/status')
  } catch {}
  const st = state.status || { capabilities: {}, versions: {}, limits: {}, voices: [] }
  const caps = st.capabilities || {}
  const ver = st.versions || {}
  const lim = st.limits || {}

  const rows = [
    ['Node.js Runtime', caps.node, ver.node || '-'],
    ['FFmpeg', caps.ffmpeg, ver.ffmpeg || 'Tidak terdeteksi'],
    ['FFprobe', caps.ffprobe, ver.ffprobe || 'Tidak terdeteksi'],
    ['Python Core (.venv)', caps.python, ver.python || 'Tidak terdeteksi'],
    ['yt-dlp (Downloader)', caps.ytdlp, caps.ytdlp ? 'Siap' : 'Belum terpasang'],
    ['Pillow (Gambar)', caps.pillow, caps.pillow ? 'Siap' : 'Belum terpasang'],
    ['PyMuPDF & pypdf (PDF)', caps.pymupdf && caps.pypdf, caps.pymupdf ? 'Siap' : 'Belum terpasang'],
    ['python-docx & openpyxl', caps.docx && caps.openpyxl, caps.docx ? 'Siap' : 'Belum terpasang'],
    ['TTS (SAPI5 / eSpeak / Piper)', caps.tts, `${(st.voices || []).length} suara terdeteksi`],
    ['Remove Background (rembg ONNX)', caps.rembg, caps.rembg ? 'Siap offline' : 'Opsional: npm run setup:ai -- rembg'],
    ['OCR Offline (RapidOCR ONNX)', caps.ocr, caps.ocr ? 'Siap offline' : 'Opsional: npm run setup:ai -- ocr'],
    ['Piper Neural TTS', caps.piper, caps.piper ? 'Siap offline' : 'Opsional: npm run setup:ai -- piper'],
  ]

  mainEl.innerHTML = `
    <div class="breadcrumb"><a href="#/">Beranda</a> <span>/</span> <span>Status &amp; Privasi</span></div>
    <div class="tool-header">
      <div class="tool-header-left">
        <div class="tool-header-icon"><i data-lucide="shield-check" aria-hidden="true"></i></div>
        <div>
          <h1>Status Server, Modul &amp; Privasi</h1>
          <p>Transparansi penuh tentang cara LocalKit memproses dan melindungi file Anda.</p>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="panel">
        <div class="panel-title">Privasi &amp; Batas Sistem</div>
        <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--fg-secondary)">
          <li><strong>Tanpa iklan, tanpa akun, tanpa pelacak pihak ketiga.</strong></li>
          <li><strong>Isolasi sesi otomatis:</strong> Cookie sesi bertanda tangan (HMAC-SHA256) mencegah pengguna lain mengakses hasil Anda.</li>
          <li><strong>Hapus otomatis (TTL):</strong> Input langsung dibersihkan setelah proses selesai; hasil dihapus permanen dalam <strong>${lim.resultTtlMinutes || 30} menit</strong>.</li>
          <li><strong>Batas unggahan:</strong> Maks. ${lim.maxUploadMb || 512} MB/file, ${lim.maxFilesPerJob || 20} file/tugas.</li>
          <li><strong>Antrean adil:</strong> Maks. ${lim.maxConcurrency || 1} tugas berat aktif bersamaan per worker.</li>
          <li><strong>Mode Browser Instan:</strong> AES-256-GCM, QR, JSON/YAML/CSV, Base64, Diff, Regex, UUID/Password, dan Checksum diproses 100% di browser.</li>
        </ul>
      </div>

      <div class="panel">
        <div class="panel-title">Pasang Modul AI Opsional (Admin / Self-Host)</div>
        <p class="field-hint" style="margin-top:0">Pengunjung publik tidak dapat memasang paket dari browser. Admin dapat mengaktifkannya lewat terminal:</p>
        <pre class="mono-output" style="margin:8px 0">npm run setup:ai -- rembg
npm run setup:ai -- ocr
npm run setup:ai -- piper
npm run setup:ai -- all</pre>
        <p class="field-hint">Setelah terpasang, cek dengan <code>npm run doctor</code> dan mulai ulang server.</p>
      </div>
    </div>

    <div class="panel">
      <div class="panel-title">Status Engine &amp; Library (${state.tools.length} Plugin Aktif)</div>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead><tr><th>Komponen</th><th>Status</th><th>Info / Keterangan</th></tr></thead>
          <tbody>
            ${rows
              .map(
                ([name, ok, info]) => `
              <tr>
                <td><strong>${escapeHtml(name)}</strong></td>
                <td><span class="pill ${ok ? 'browser' : 'warn'}">${ok ? 'Aktif' : 'Belum'}</span></td>
                <td style="font-family:var(--font-mono);font-size:12px">${escapeHtml(info)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `
  refreshIcons(mainEl)
  animatePageEnter(mainEl)
}

async function renderTool(toolId) {
  const tool = state.tools.find((t) => t.id === toolId)
  if (!tool) {
    mainEl.innerHTML = `<div class="panel"><div class="notice danger">Tool "${escapeHtml(toolId)}" tidak ditemukan.</div><a href="#/" class="btn">Kembali ke Beranda</a></div>`
    return
  }

  pushRecent(tool.id)
  const catMeta = CATEGORY_META[tool.category] || { label: tool.category }
  const isFav = state.favs.has(tool.id)
  const engineLabel =
    tool.engine === 'browser'
      ? 'Diproses di Browser (0 KB upload)'
      : tool.offline
        ? 'Diproses di Server Lokal / VPS (Auto-TTL)'
        : 'Membutuhkan akses internet ke sumber'

  mainEl.innerHTML = `
    <div class="breadcrumb">
      <a href="#/">Beranda</a> <span>/</span>
      <a href="#/category/${escapeHtml(tool.category)}">${escapeHtml(catMeta.label)}</a> <span>/</span>
      <span>${escapeHtml(tool.name)}</span>
    </div>
    <div class="tool-header" data-category="${escapeHtml(tool.category)}">
      <div class="tool-header-left">
        <div class="tool-header-icon"><i data-lucide="${escapeHtml(tool.icon)}" aria-hidden="true"></i></div>
        <div>
          <h1>${escapeHtml(tool.name)}</h1>
          <p>${escapeHtml(tool.description)}</p>
          <div class="hero-badges">
            <span class="pill ${tool.engine === 'browser' ? 'browser' : tool.offline ? 'offline' : 'accent'}">${escapeHtml(engineLabel)}</span>
            ${!tool.available ? `<span class="pill warn">Butuh: ${escapeHtml(tool.missingRequirements.join(', '))}</span>` : ''}
          </div>
        </div>
      </div>
      <div class="tool-header-right">
        <div class="tool-header-illus" aria-hidden="true">
          <div class="tool-illus-slot" data-illus-src="/assets/illustrations/${escapeHtml(tool.id)}.svg"></div>
        </div>
        <button type="button" class="btn btn-sm" id="tool-fav-btn">
          <i data-lucide="star" aria-hidden="true"></i><span>${isFav ? 'Difavoritkan' : 'Favorit'}</span>
        </button>
      </div>
    </div>
    ${
      !tool.available
        ? `<div class="notice warn">Modul <strong>${escapeHtml(tool.missingRequirements.join(', '))}</strong> belum terpasang di server ini. Lihat panduan aktivasi di <a href="#/status">Status &amp; Privasi</a>.</div>`
        : ''
    }
    <div id="plugin-root"><div class="empty-state">Memuat antarmuka tool...</div></div>
  `
  refreshIcons(mainEl)
  state.illusCleanup = hydrateToolIllustrations(mainEl)
  animateToolEnter(mainEl)

  document.getElementById('tool-fav-btn')?.addEventListener('click', (e) => {
    const btn = e.currentTarget
    toggleFav(tool.id)
    const active = state.favs.has(tool.id)
    btn.querySelector('span').textContent = active ? 'Difavoritkan' : 'Favorit'
    popElement(btn)
  })

  const root = document.getElementById('plugin-root')
  const prefillFiles = state.prefillFiles
  state.prefillFiles = null

  try {
    const mod = await import(tool.uiUrl)
    root.innerHTML = ''
    const ctx = {
      tool,
      status: state.status,
      prefillFiles: prefillFiles || [],
      createDropzone,
      showToast,
      escapeHtml,
      refreshIcons,
      submitJobFiles,
      submitJobJson,
      openJobDrawer: () => jobDrawer.open(),
      getJobDownloadUrl,
      onJobUpdate: (cb) => {
        state.activeToolListeners.add(cb)
        return () => state.activeToolListeners.delete(cb)
      },
      waitForJob: (jobId) =>
        new Promise((resolve, reject) => {
          const cur = jobDrawer.getJob(jobId)
          if (cur && cur.status === 'done') return resolve(cur)
          if (cur && (cur.status === 'failed' || cur.status === 'cancelled')) {
            return reject(new Error(cur.error || 'Tugas dibatalkan.'))
          }
          const off = ctx.onJobUpdate((j) => {
            if (j.id !== jobId) return
            if (j.status === 'done') {
              off()
              resolve(j)
            } else if (j.status === 'failed' || j.status === 'cancelled') {
              off()
              reject(new Error(j.error || 'Tugas dibatalkan.'))
            }
          })
        }),
    }
    const maybeCleanup = await mod.mount(root, ctx)
    if (typeof maybeCleanup === 'function') state.activeToolCleanup = maybeCleanup
    refreshIcons(root)
    animateToolPanels(root)
  } catch (err) {
    root.innerHTML = `<div class="notice danger">Gagal memuat tool: ${escapeHtml(err.message)}</div>`
  }
}

let _hasRenderedOnce = false
async function renderRoute() {
  if (_hasRenderedOnce) {
    window.scrollTo({ top: 0, behavior: 'instant' })
    triggerRouteWipe()
  }
  _hasRenderedOnce = true
  if (state.activeToolCleanup) {
    try { state.activeToolCleanup() } catch {}
    state.activeToolCleanup = null
  }
  if (state.cardInteractCleanup) {
    try { state.cardInteractCleanup() } catch {}
    state.cardInteractCleanup = null
  }
  if (state.scrollCleanup) {
    try { state.scrollCleanup() } catch {}
    state.scrollCleanup = null
  }
  if (state.heroCleanup) {
    try { state.heroCleanup() } catch {}
    state.heroCleanup = null
  }
  if (state.illusCleanup) {
    try { state.illusCleanup() } catch {}
    state.illusCleanup = null
  }
  state.activeToolListeners.clear()
  state.homeSmartDropzone = null

  const hash = location.hash || '#/'
  updateActiveNav(hash)

  let result
  if (hash === '#' || hash === '#/' || hash === '') result = renderHome()
  else if (hash === '#/status') result = await renderStatus()
  else {
    const catMatch = hash.match(/^#\/category\/([a-z]+)$/)
    if (catMatch) result = renderCategory(catMatch[1])
    else {
      const toolMatch = hash.match(/^#\/tool\/([a-z0-9-]+)$/)
      if (toolMatch) result = await renderTool(toolMatch[1])
      else result = renderHome()
    }
  }
  refreshScrollTriggers()
  return result
}

function isTypingTarget(el) {
  if (!el) return false
  const tag = el.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return Boolean(el.isContentEditable)
}

function initShortcutsModal() {
  const backdrop = document.getElementById('shortcuts-backdrop')
  const modal = document.getElementById('shortcuts-modal') || backdrop?.querySelector('.shortcuts-modal')
  const trigger = document.getElementById('shortcuts-trigger')
  const closeBtn = document.getElementById('close-shortcuts-btn')
  const focusTrap = createFocusTrap(modal)

  const isOpen = () => Boolean(backdrop?.classList.contains('open'))

  const open = () => {
    if (!backdrop) return
    backdrop.setAttribute('aria-hidden', 'false')
    trigger?.setAttribute('aria-expanded', 'true')
    if (modal) animateModalOpen(backdrop, modal)
    else backdrop.classList.add('open')
    focusTrap.activate(closeBtn)
  }

  const close = ({ restoreFocus = true } = {}) => {
    if (!backdrop || !isOpen()) return
    backdrop.setAttribute('aria-hidden', 'true')
    trigger?.setAttribute('aria-expanded', 'false')
    if (modal) animateModalClose(backdrop, modal)
    else backdrop.classList.remove('open')
    focusTrap.deactivate({ restoreFocus })
  }

  const toggle = () => {
    if (isOpen()) close()
    else open()
  }

  trigger?.addEventListener('click', (e) => {
    snapPress(e.currentTarget)
    toggle()
  })
  closeBtn?.addEventListener('click', close)
  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) close()
  })

  return { open, close, toggle, isOpen }
}

function initGlobalShortcuts(shortcutsModal) {
  const drawerEl = document.getElementById('job-drawer')
  const cmdBackdrop = document.getElementById('cmd-backdrop')

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (shortcutsModal.isOpen()) {
        shortcutsModal.close()
        return
      }
      if (cmdBackdrop?.classList.contains('open')) {
        // Handled cleanly by command-palette.js
        return
      }
      if (drawerEl?.classList.contains('open')) {
        jobDrawer.close()
      }
      if (sidebarEl?.classList.contains('open')) {
        setSidebarOpen(false, { restoreFocus: true })
      }
      return
    }

    if (isTypingTarget(e.target)) return
    if (e.ctrlKey || e.metaKey || e.altKey) return

    if (e.key === '/') {
      e.preventDefault()
      shortcutsModal.close()
      const hash = location.hash || '#/'
      const isHome = hash === '#' || hash === '#/' || hash === ''
      const inlineInput = document.getElementById('home-inline-search')
      if (isHome && inlineInput) {
        inlineInput.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
        inlineInput.focus()
        inlineInput.select?.()
      } else {
        cmdPalette.open()
      }
      return
    }

    if (e.key === 'j' || e.key === 'J') {
      e.preventDefault()
      shortcutsModal.close()
      if (drawerEl?.classList.contains('open')) jobDrawer.close()
      else jobDrawer.open()
      return
    }

    if (e.key === 'd' || e.key === 'D') {
      e.preventDefault()
      toggleTheme(document.getElementById('theme-toggle'))
      return
    }

    if (e.key === '?') {
      e.preventDefault()
      shortcutsModal.toggle()
    }
  })
}

function hasDraggedFiles(e) {
  const types = e.dataTransfer?.types
  if (!types) return false
  return [...types].includes('Files')
}

function routeGlobalDroppedFiles(files) {
  if (!files?.length) return
  const { matches } = findSmartMatches(files)
  const msg = matches.length
    ? `${files.length} file siap dirutekan. Cocok: ${matches[0].name}${matches.length > 1 ? ` (+${matches.length - 1} lainnya)` : ''}.`
    : `${files.length} file ditambahkan ke Smart Router.`
  showToast(msg, matches.length ? 'success' : 'info')

  const hash = location.hash || '#/'
  const isHome = hash === '#' || hash === '#/' || hash === ''
  if (isHome && state.homeSmartDropzone) {
    state.homeSmartDropzone.setFiles(files)
    document.getElementById('smart-suggest')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  } else {
    state.pendingDropFiles = files
    navigate('#/')
  }
}

function initGlobalDropOverlay() {
  const overlay = document.getElementById('global-drop-overlay')
  if (!overlay) return
  let dragDepth = 0

  const show = () => {
    overlay.classList.remove('hidden')
    overlay.setAttribute('aria-hidden', 'false')
  }
  const hide = () => {
    overlay.classList.add('hidden')
    overlay.setAttribute('aria-hidden', 'true')
  }
  const reset = () => {
    dragDepth = 0
    hide()
  }

  window.addEventListener('dragenter', (e) => {
    if (!hasDraggedFiles(e)) return
    dragDepth += 1
    if (e.target?.closest?.('.dropzone')) {
      hide()
      return
    }
    show()
  })

  window.addEventListener('dragover', (e) => {
    if (!hasDraggedFiles(e)) return
    if (e.target?.closest?.('.dropzone')) {
      hide()
      return
    }
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    show()
  })

  window.addEventListener('dragleave', (e) => {
    if (!hasDraggedFiles(e)) return
    dragDepth = Math.max(0, dragDepth - 1)
    if (dragDepth === 0 || (!e.relatedTarget && e.clientX === 0 && e.clientY === 0)) {
      reset()
    }
  })

  window.addEventListener('drop', (e) => {
    reset()
    if (!hasDraggedFiles(e)) return
    if (e.target?.closest?.('.dropzone')) return
    e.preventDefault()
    const files = [...(e.dataTransfer?.files || [])]
    if (files.length) routeGlobalDroppedFiles(files)
  })

  window.addEventListener('dragend', reset)
  window.addEventListener('blur', reset)
}

async function bootstrap() {
  initTheme()
  initSmoothScroll()
  refreshIcons(document)
  attachMagnetic(document.getElementById('search-trigger'), 2.5)
  const shortcutsModal = initShortcutsModal()
  initGlobalShortcuts(shortcutsModal)
  initGlobalDropOverlay()

  document.querySelectorAll('.nav-item[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav))
  })
  document.querySelector('.skip-link')?.addEventListener('click', (e) => {
    e.preventDefault()
    mainEl?.focus()
    mainEl?.scrollIntoView({ block: 'start' })
  })
  mobileMenuBtn?.addEventListener('click', () => {
    setSidebarOpen(!sidebarEl?.classList.contains('open'))
  })
  sidebarBackdropEl?.addEventListener('click', () => {
    setSidebarOpen(false, { restoreFocus: true })
  })
  window.addEventListener('hashchange', renderRoute)

  try {
    const [toolsRes, statusRes, jobsRes] = await Promise.all([
      apiGet('/api/tools'),
      apiGet('/api/system/status'),
      apiGet('/api/jobs'),
    ])
    state.tools = toolsRes.tools || []
    state.status = statusRes
    jobDrawer.setJobs(jobsRes.jobs || [])
    updateSidebarCounts()

    const statusLabel = document.getElementById('status-label')
    const statusDot = document.getElementById('status-dot')
    const missingCore = !statusRes.capabilities?.ffmpeg || !statusRes.capabilities?.python
    if (statusLabel) statusLabel.textContent = missingCore ? 'Terbatas' : `${state.tools.length} Ready`
    if (statusDot) statusDot.classList.toggle('warn', missingCore)

    connectEvents((job) => jobDrawer.upsertJob(job))
    await renderRoute()
  } catch (err) {
    mainEl.innerHTML = `<div class="notice danger">Gagal terhubung ke server LocalKit: ${escapeHtml(err.message)}</div>`
    showToast(err.message, 'error')
  }
}

bootstrap()
