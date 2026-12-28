import { formatBytes, escapeHtml, refreshIcons } from '../api.js'

export function createDropzone({
  accept = [],
  multiple = false,
  label = 'Seret & lepas file di sini, atau klik untuk memilih',
  hint = '',
  reorderable = false,
  initialFiles = [],
  onChange,
}) {
  const files = [...initialFiles]
  const wrapper = document.createElement('div')
  const acceptAttr = accept.length ? accept.join(',') : ''
  const defaultHint = hint || (accept.length ? `Format: ${accept.join(', ')}` : 'Semua format file didukung')

  wrapper.innerHTML = `
    <div class="dropzone" tabindex="0" role="button" aria-label="${escapeHtml(label)}">
      <span class="dropzone-icon-wrap"><i data-lucide="upload-cloud" aria-hidden="true"></i></span>
      <strong>${escapeHtml(label)}</strong>
      <span>${escapeHtml(defaultHint)}</span>
      <input type="file" ${acceptAttr ? `accept="${escapeHtml(acceptAttr)}"` : ''} ${multiple ? 'multiple' : ''} class="hidden">
    </div>
    <div class="file-list"></div>
  `

  const zone = wrapper.querySelector('.dropzone')
  const input = wrapper.querySelector('input[type="file"]')
  const listEl = wrapper.querySelector('.file-list')
  const urls = new Map()

  function emit() {
    renderList()
    onChange?.([...files])
  }

  function addFiles(fileList) {
    const incoming = [...(fileList || [])]
    if (!incoming.length) return
    if (!multiple) {
      for (const u of urls.values()) URL.revokeObjectURL(u)
      urls.clear()
      files.length = 0
      files.push(incoming[0])
    } else {
      for (const f of incoming) files.push(f)
    }
    emit()
  }

  function renderList() {
    listEl.innerHTML = ''
    files.forEach((f, idx) => {
      const item = document.createElement('div')
      item.className = 'file-item'
      const isImg = f.type?.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name)
      let thumbHtml = '<i data-lucide="file" aria-hidden="true" style="width:18px;height:18px;color:var(--primary);flex-shrink:0"></i>'
      if (isImg) {
        if (!urls.has(f)) urls.set(f, URL.createObjectURL(f))
        thumbHtml = `<img class="file-thumb" src="${urls.get(f)}" alt="">`
      }
      item.innerHTML = `
        <div class="file-item-info">
          ${thumbHtml}
          <div style="min-width:0">
            <div class="file-name">${escapeHtml(f.name)}</div>
            <div class="file-size">${formatBytes(f.size)}</div>
          </div>
        </div>
        <div class="btn-row">
          ${reorderable && idx > 0 ? '<button type="button" class="btn btn-sm" data-act="up" title="Naik">&uarr;</button>' : ''}
          ${reorderable && idx < files.length - 1 ? '<button type="button" class="btn btn-sm" data-act="down" title="Turun">&darr;</button>' : ''}
          <button type="button" class="btn btn-sm btn-danger" data-act="rm" title="Hapus">Hapus</button>
        </div>
      `
      item.querySelector('[data-act="rm"]').addEventListener('click', () => {
        const u = urls.get(f)
        if (u) {
          URL.revokeObjectURL(u)
          urls.delete(f)
        }
        files.splice(idx, 1)
        emit()
      })
      item.querySelector('[data-act="up"]')?.addEventListener('click', () => {
        ;[files[idx - 1], files[idx]] = [files[idx], files[idx - 1]]
        emit()
      })
      item.querySelector('[data-act="down"]')?.addEventListener('click', () => {
        ;[files[idx + 1], files[idx]] = [files[idx], files[idx + 1]]
        emit()
      })
      listEl.appendChild(item)
    })
    refreshIcons(listEl)
  }

  zone.addEventListener('click', () => input.click())
  zone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      input.click()
    }
  })
  input.addEventListener('change', () => {
    addFiles(input.files)
    input.value = ''
  })
  zone.addEventListener('dragover', (e) => {
    e.preventDefault()
    zone.classList.add('dragover')
  })
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'))
  zone.addEventListener('drop', (e) => {
    e.preventDefault()
    zone.classList.remove('dragover')
    addFiles(e.dataTransfer?.files)
  })

  if (files.length) renderList()
  refreshIcons(wrapper)

  return {
    el: wrapper,
    getFiles: () => [...files],
    setFiles: (next) => {
      files.length = 0
      if (next?.length) files.push(...(multiple ? next : [next[0]]))
      emit()
    },
    clear: () => {
      for (const u of urls.values()) URL.revokeObjectURL(u)
      urls.clear()
      files.length = 0
      emit()
    },
  }
}
