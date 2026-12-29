import { apiDelete, apiPostJson, copyText, escapeHtml, formatBytes, getJobDownloadUrl, refreshIcons } from '../api.js'
import { animateDrawerClose, animateDrawerOpen, pauseSmoothScroll, popElement, resumeSmoothScroll } from '../motion.js'
import { showToast } from './toast.js'
import { createFocusTrap } from './focus-trap.js'

const STATUS_LABELS = {
  queued: ['Antre', 'warn'],
  running: ['Proses', 'accent'],
  done: ['Selesai', 'browser'],
  failed: ['Gagal', 'danger'],
  cancelled: ['Batal', ''],
}

function formatTtl(expiresAt) {
  if (!expiresAt) return ''
  const leftSec = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))
  if (leftSec === 0) return 'Segera dihapus'
  const min = Math.floor(leftSec / 60)
  return `Terhapus otomatis dalam ${min}m ${leftSec % 60}d`
}

function getFileExt(name) {
  const m = String(name || '').toLowerCase().match(/(\.[a-z0-9]+)$/)
  return m ? m[1] : ''
}

export function initJobDrawer({ onJobUpdated, getTools, onChainFile } = {}) {
  const drawer = document.getElementById('job-drawer')
  const backdrop = document.getElementById('drawer-backdrop')
  const body = document.getElementById('drawer-body')
  const badge = document.getElementById('queue-badge')
  const queueTrigger = document.getElementById('queue-trigger')
  const closeDrawerBtn = document.getElementById('close-drawer-btn')
  const focusTrap = createFocusTrap(drawer)
  const jobs = new Map()
  let lastActiveCount = 0
  let openChainKey = null
  const canChain = typeof onChainFile === 'function' && typeof getTools === 'function'

  function getCompatibleTools(toolId, file) {
    const tools = getTools?.() || []
    const ext = getFileExt(file?.name) || getFileExt(file?.displayName)
    const matches = ext
      ? tools.filter((t) => {
          if (!t || t.id === toolId) return false
          const accepts = (t.accepts || []).map((a) => String(a).toLowerCase())
          return accepts.includes(ext)
        })
      : []
    if (matches.length) return matches.slice(0, 8)
    return tools
      .filter((t) => t && t.id !== toolId && (t.id === 'checksum-hash' || t.id === 'archive-zip'))
      .slice(0, 8)
  }

  function open() {
    pauseSmoothScroll()
    drawer.setAttribute('aria-hidden', 'false')
    queueTrigger?.setAttribute('aria-expanded', 'true')
    animateDrawerOpen(drawer, backdrop)
    render()
    focusTrap.activate(closeDrawerBtn)
  }

  function close({ restoreFocus = true } = {}) {
    openChainKey = null
    resumeSmoothScroll()
    drawer.setAttribute('aria-hidden', 'true')
    queueTrigger?.setAttribute('aria-expanded', 'false')
    animateDrawerClose(drawer, backdrop)
    focusTrap.deactivate({ restoreFocus })
  }

  function setJobs(list) {
    jobs.clear()
    for (const j of list || []) jobs.set(j.id, j)
    render()
  }

  function upsertJob(job) {
    const prev = jobs.get(job.id)
    jobs.set(job.id, job)
    render()
    if (prev && prev.status !== job.status) {
      if (job.status === 'done') showToast(`${job.toolName} selesai.`, 'success')
      else if (job.status === 'failed') showToast(`${job.toolName} gagal: ${job.error || ''}`, 'error', 5000)
    }
    onJobUpdated?.(job)
  }

  function render() {
    const list = [...jobs.values()].sort((a, b) => b.createdAt - a.createdAt)
    const activeCount = list.filter((j) => j.status === 'queued' || j.status === 'running').length
    badge.textContent = String(activeCount)
    badge.classList.toggle('hidden', activeCount === 0)
    if (activeCount > lastActiveCount) popElement(badge)
    lastActiveCount = activeCount

    if (!list.length) {
      body.innerHTML = '<div class="empty-state">Belum ada tugas yang berjalan.</div>'
      return
    }

    body.innerHTML = list
      .map((j) => {
        const [label, cls] = STATUS_LABELS[j.status] || [j.status, '']
        const isActive = j.status === 'queued' || j.status === 'running'
        const showChain = canChain && j.status === 'done'
        const filesHtml = (j.files || [])
          .map((f) => {
            const chainKey = `${j.id}::${f.name}`
            const isOpen = showChain && openChainKey === chainKey
            const menuHtml = isOpen
              ? (() => {
                  const targets = getCompatibleTools(j.toolId, f)
                  if (!targets.length) {
                    return '<div class="chain-menu"><span class="field-hint">Tidak ada tool lanjutan yang cocok.</span></div>'
                  }
                  return `<div class="chain-menu" role="menu" aria-label="Pilih tool lanjutan">
                    ${targets
                      .map(
                        (t) => `<button type="button" class="chain-option" role="menuitem" data-chain-target="${escapeHtml(t.id)}" data-chain-job="${escapeHtml(j.id)}" data-chain-file="${escapeHtml(f.name)}">
                          <i data-lucide="${escapeHtml(t.icon || 'arrow-right')}" aria-hidden="true"></i>
                          <span>${escapeHtml(t.name)}</span>
                        </button>`
                      )
                      .join('')}
                  </div>`
                })()
              : ''
            return `
          <div class="job-file-item">
            <div class="job-file-row">
              <a class="job-file-link" href="${getJobDownloadUrl(j.id, f.name)}" download="${escapeHtml(f.displayName || f.name)}">
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(f.displayName || f.name)}</span>
                <span class="file-size">${formatBytes(f.size)}</span>
              </a>
              ${
                showChain
                  ? `<button type="button" class="chain-trigger${isOpen ? ' active' : ''}" data-chain-job="${escapeHtml(j.id)}" data-chain-file="${escapeHtml(f.name)}" aria-expanded="${isOpen ? 'true' : 'false'}" title="Lanjut proses file ini ke tool lain">Lanjut &rarr;</button>`
                  : ''
              }
            </div>
            ${menuHtml}
          </div>`
          })
          .join('')

        const copyBtn = j.meta?.text
          ? `<button type="button" class="btn btn-sm" data-copy-job="${escapeHtml(j.id)}">Salin Teks</button>`
          : ''

        return `
        <div class="job-card" data-job-id="${escapeHtml(j.id)}">
          <div class="job-card-top">
            <span class="job-card-title">${escapeHtml(j.toolName)}</span>
            <span class="pill ${cls}">${escapeHtml(label)}</span>
          </div>
          <div class="progress">
            <div class="progress-fill ${j.status === 'done' ? 'done' : j.status === 'failed' ? 'failed' : ''}" style="width:${j.percent || 0}%"></div>
          </div>
          <div class="job-card-stage">
            ${escapeHtml(j.error || j.stage || '')}
            ${isActive ? ` (${j.percent || 0}%)` : ''}
          </div>
          ${j.status === 'done' && j.expiresAt ? `<div class="job-card-stage">${formatTtl(j.expiresAt)}</div>` : ''}
          ${filesHtml ? `<div class="job-files">${filesHtml}</div>` : ''}
          <div class="btn-row">
            ${isActive ? `<button type="button" class="btn btn-sm btn-danger" data-cancel-job="${escapeHtml(j.id)}">Batal</button>` : ''}
            ${copyBtn}
            ${!isActive ? `<button type="button" class="btn btn-sm" data-del-job="${escapeHtml(j.id)}">Hapus</button>` : ''}
          </div>
        </div>`
      })
      .join('')

    body.querySelectorAll('.chain-trigger').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = `${btn.dataset.chainJob}::${btn.dataset.chainFile}`
        openChainKey = openChainKey === key ? null : key
        render()
      })
    })
    body.querySelectorAll('.chain-option').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const jobId = btn.dataset.chainJob
        const fileName = btn.dataset.chainFile
        const targetId = btn.dataset.chainTarget
        const job = jobs.get(jobId)
        const fileMeta = job?.files?.find((f) => f.name === fileName)
        const targetTool = (getTools?.() || []).find((t) => t.id === targetId)
        if (!job || !fileMeta || !targetTool) return
        btn.disabled = true
        try {
          const res = await fetch(getJobDownloadUrl(job.id, fileMeta.name), {
            credentials: window.LOCALKIT_API_BASE ? 'include' : 'same-origin',
          })
          if (!res.ok) throw new Error(`Gagal mengambil file (${res.status})`)
          const blob = await res.blob()
          const fileObj = new File([blob], fileMeta.displayName || fileMeta.name, {
            type: fileMeta.mime || blob.type || 'application/octet-stream',
          })
          close({ restoreFocus: false })
          onChainFile(targetTool, fileObj)
        } catch (err) {
          btn.disabled = false
          showToast(err.message || 'Gagal meneruskan file.', 'error')
        }
      })
    })

    body.querySelectorAll('[data-cancel-job]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiPostJson(`/api/jobs/${btn.dataset.cancelJob}/cancel`, {})
        } catch (err) {
          showToast(err.message, 'error')
        }
      })
    })
    body.querySelectorAll('[data-del-job]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiDelete(`/api/jobs/${btn.dataset.delJob}`)
          if (openChainKey?.startsWith(`${btn.dataset.delJob}::`)) openChainKey = null
          jobs.delete(btn.dataset.delJob)
          render()
        } catch (err) {
          showToast(err.message, 'error')
        }
      })
    })
    body.querySelectorAll('[data-copy-job]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const j = jobs.get(btn.dataset.copyJob)
        if (j?.meta?.text && (await copyText(j.meta.text))) showToast('Teks disalin.', 'success')
      })
    })
    refreshIcons(body)
  }

  document.getElementById('queue-trigger')?.addEventListener('click', open)
  document.getElementById('close-drawer-btn')?.addEventListener('click', close)
  backdrop?.addEventListener('click', close)
  document.getElementById('clear-jobs-btn')?.addEventListener('click', async () => {
    try {
      await apiDelete('/api/jobs')
      for (const [id, j] of jobs) {
        if (j.status !== 'running' && j.status !== 'queued') jobs.delete(id)
      }
      render()
      showToast('Riwayat selesai dibersihkan.', 'success')
    } catch (err) {
      showToast(err.message, 'error')
    }
  })

  setInterval(() => {
    if (drawer.classList.contains('open')) render()
  }, 30_000)

  return { open, close, setJobs, upsertJob, getJob: (id) => jobs.get(id) }
}
