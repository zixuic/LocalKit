export function getApiBase() {
  return String(window.LOCALKIT_API_BASE || '').trim().replace(/\/+$/, '')
}

export function apiUrl(path) {
  const base = getApiBase()
  if (!base) return path
  return `${base}${path.startsWith('/') ? path : `/${path}`}`
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0
  if (n < 1024) return `${n} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = n / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(v >= 10 ? 1 : 2)} ${units[i]}`
}

export function formatDuration(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
  return `${m}:${String(r).padStart(2, '0')}`
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}

export async function apiGet(path) {
  const res = await fetch(apiUrl(path), { credentials: getApiBase() ? 'include' : 'same-origin' })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
    throw new Error(err.error || `HTTP ${res.status}`)
  }
  return res.json()
}

export async function apiPostJson(path, body) {
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    credentials: getApiBase() ? 'include' : 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-LocalKit': '1' },
    body: JSON.stringify(body || {}),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
  return data
}

export async function apiDelete(path) {
  const res = await fetch(apiUrl(path), {
    method: 'DELETE',
    credentials: getApiBase() ? 'include' : 'same-origin',
    headers: { 'X-LocalKit': '1' },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
  return data
}

export function submitJobFiles({ toolId, files = [], options = {}, onUploadProgress }) {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    form.append('toolId', toolId)
    form.append('options', JSON.stringify(options))
    for (const file of files) {
      form.append('files', file, file.name)
    }

    const xhr = new XMLHttpRequest()
    xhr.open('POST', apiUrl('/api/jobs'), true)
    xhr.withCredentials = true
    xhr.setRequestHeader('X-LocalKit', '1')
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onUploadProgress) {
        onUploadProgress(Math.round((ev.loaded / ev.total) * 100))
      }
    }
    xhr.onload = () => {
      let data = {}
      try { data = JSON.parse(xhr.responseText || '{}') } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(data.job)
      else reject(new Error(data.error || `Upload gagal (HTTP ${xhr.status})`))
    }
    xhr.onerror = () => reject(new Error('Koneksi ke server gagal.'))
    xhr.send(form)
  })
}

export async function submitJobJson({ toolId, options = {} }) {
  const data = await apiPostJson('/api/jobs', { toolId, options })
  return data.job
}

export function connectEvents(onJob) {
  let es = null
  let closed = false
  let retryTimer = null

  const open = () => {
    if (closed) return
    es = new EventSource(apiUrl('/api/events'), { withCredentials: true })
    es.addEventListener('job', (ev) => {
      try {
        onJob(JSON.parse(ev.data))
      } catch {}
    })
    es.onerror = () => {
      es?.close()
      if (!closed) {
        retryTimer = setTimeout(open, 2500)
      }
    }
  }
  open()

  return () => {
    closed = true
    clearTimeout(retryTimer)
    es?.close()
  }
}

export function getJobDownloadUrl(jobId, filename) {
  return apiUrl(`/api/jobs/${encodeURIComponent(jobId)}/download/${encodeURIComponent(filename)}`)
}

export function refreshIcons(root = document) {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    try {
      window.lucide.createIcons({ root })
    } catch {
      window.lucide.createIcons()
    }
  }
}
