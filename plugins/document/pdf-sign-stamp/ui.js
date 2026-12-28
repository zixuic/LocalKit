import { formatBytes } from '/js/api.js'

const INK_SWATCHES = [
  { color: '#1c1917', label: 'Hitam' },
  { color: '#1e3a8a', label: 'Biru Navy' },
  { color: '#7c2d12', label: 'Cokelat Tinta' },
]

export function mount(root, ctx) {
  const {
    createDropzone,
    escapeHtml,
    showToast,
    submitJobFiles,
    waitForJob,
    getJobDownloadUrl,
    openJobDrawer,
    prefillFiles,
  } = ctx

  let pdfFile = prefillFiles[0] || null
  let sigFile = null
  let sourceMode = 'draw'
  let inkColor = INK_SWATCHES[0].color
  let strokeWidth = 3
  let hasDrawing = false
  let isDrawing = false
  let lastPt = null

  root.innerHTML = `
    <div class="panel">
      <div id="pss-pdf-dz"></div>

      <div style="margin-top:18px">
        <div class="tabs" role="tablist" aria-label="Sumber tanda tangan atau stempel">
          <button type="button" class="tab-btn active" role="tab" aria-selected="true" data-mode="draw">Gambar Tanda Tangan</button>
          <button type="button" class="tab-btn" role="tab" aria-selected="false" data-mode="upload">Unggah PNG Stempel</button>
        </div>

        <div id="pss-draw-pane">
          <div style="position:relative;border:1px solid var(--border);border-radius:var(--radius-sm,10px);overflow:hidden;background-color:rgba(255,255,255,0.94);background-image:linear-gradient(to right,rgba(124,45,18,0.06) 1px,transparent 1px),linear-gradient(to bottom,rgba(124,45,18,0.06) 1px,transparent 1px);background-size:20px 20px;">
            <canvas id="pss-canvas" width="520" height="170" style="display:block;width:100%;height:170px;cursor:crosshair;touch-action:none;"></canvas>
            <div id="pss-canvas-guide" style="pointer-events:none;position:absolute;left:24px;right:24px;bottom:34px;border-bottom:1.5px dashed rgba(124,45,18,0.22);display:flex;justify-content:center;">
              <span style="transform:translateY(18px);font-size:11px;color:#78716c;letter-spacing:0.02em;">Goreskan tanda tangan di atas garis ini</span>
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-top:10px">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:14px">
              <div style="display:flex;align-items:center;gap:8px" role="group" aria-label="Warna tinta">
                <span style="font-size:12px;font-weight:600;color:var(--fg-secondary)">Tinta:</span>
                ${INK_SWATCHES.map((s, idx) => `
                  <button
                    type="button"
                    data-color="${s.color}"
                    title="${escapeHtml(s.label)}"
                    aria-label="Warna tinta ${escapeHtml(s.label)}"
                    aria-pressed="${idx === 0 ? 'true' : 'false'}"
                    style="width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;border:0;background:transparent;cursor:pointer;padding:0;"
                  ><span data-swatch-dot style="width:26px;height:26px;border-radius:999px;border:2px solid ${idx === 0 ? 'var(--primary)' : 'rgba(28,25,23,0.22)'};background:${s.color};box-shadow:${idx === 0 ? '0 0 0 2px var(--primary-soft)' : 'none'};transition:transform 0.12s ease,border-color 0.12s ease;"></span></button>
                `).join('')}
              </div>

              <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:var(--fg-secondary)">
                <span>Tebal:</span>
                <input id="pss-stroke" type="range" min="1.5" max="8" step="0.5" value="3" style="width:96px;accent-color:var(--primary)">
                <span id="pss-stroke-val" style="font-family:var(--font-mono);font-size:11.5px;min-width:34px;color:var(--fg-muted)">3.0px</span>
              </label>
            </div>

            <button type="button" class="btn btn-sm" id="pss-clear">Hapus</button>
          </div>
        </div>

        <div id="pss-upload-pane" class="hidden">
          <div id="pss-sig-dz"></div>
          <div class="field-hint" style="margin-top:6px">Gunakan PNG atau WEBP berlatar transparan agar hasil stempel atau tanda tangan menyatu rapi dengan dokumen.</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:minmax(0,1fr) 92px;gap:16px;align-items:start;margin-top:18px">
        <div style="min-width:0">
          <div class="grid-2">
            <div class="field">
              <label for="pss-page-mode">Target Halaman</label>
              <select id="pss-page-mode" class="select">
                <option value="last" selected>Halaman terakhir</option>
                <option value="first">Halaman pertama</option>
                <option value="all">Semua halaman</option>
                <option value="specific">Halaman tertentu</option>
              </select>
            </div>

            <div class="field">
              <label for="pss-position">Posisi</label>
              <select id="pss-position" class="select">
                <option value="bottom-right" selected>Kanan bawah</option>
                <option value="bottom-left">Kiri bawah</option>
                <option value="bottom-center">Tengah bawah</option>
                <option value="top-right">Kanan atas</option>
                <option value="top-left">Kiri atas</option>
                <option value="custom">Kustom (X / Y %)</option>
              </select>
            </div>
          </div>

          <div class="grid-2" style="margin-top:10px">
            <div class="field hidden" id="pss-page-num-wrap">
              <label for="pss-page-num">Nomor Halaman</label>
              <input id="pss-page-num" class="input" type="number" min="1" step="1" value="1">
            </div>

            <div class="field" id="pss-width-wrap" style="grid-column:1 / -1">
              <label for="pss-width">Lebar Tanda Tangan: <span id="pss-width-val" style="font-family:var(--font-mono);color:var(--primary)">24%</span> halaman</label>
              <input id="pss-width" type="range" min="8" max="60" step="1" value="24" style="width:100%;accent-color:var(--primary)">
            </div>
          </div>

          <div class="grid-2 hidden" id="pss-custom-xy" style="margin-top:10px">
            <div class="field">
              <label for="pss-x">Posisi X (% dari kiri)</label>
              <input id="pss-x" class="input" type="number" min="0" max="95" step="1" value="65">
            </div>
            <div class="field">
              <label for="pss-y">Posisi Y (% dari atas)</label>
              <input id="pss-y" class="input" type="number" min="0" max="95" step="1" value="80">
            </div>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;align-items:center;gap:5px;padding-top:2px" aria-hidden="true">
          <div id="pss-preview-page" style="position:relative;width:78px;height:110px;border-radius:6px;background:var(--bg-surface-2);border:1.5px solid var(--border-hover);overflow:hidden;box-shadow:var(--shadow-xs,0 1px 2px rgba(124,45,18,0.06))">
            <div style="position:absolute;top:12px;left:10px;right:10px;height:3px;border-radius:2px;background:var(--border-hover)"></div>
            <div style="position:absolute;top:21px;left:10px;right:18px;height:2.5px;border-radius:2px;background:var(--border)"></div>
            <div style="position:absolute;top:28px;left:10px;right:14px;height:2.5px;border-radius:2px;background:var(--border)"></div>
            <div style="position:absolute;top:35px;left:10px;right:24px;height:2.5px;border-radius:2px;background:var(--border)"></div>
            <div id="pss-preview-mark" style="position:absolute;height:9px;border-radius:2px;background:var(--primary-soft);border:1.5px solid var(--primary);box-sizing:border-box;transition:all 0.16s ease;"></div>
          </div>
          <span style="font-size:10.5px;color:var(--fg-muted)">Pratinjau posisi</span>
        </div>
      </div>

      <div style="margin-top:16px">
        <button type="button" class="btn btn-primary" id="pss-run">Bubuhkan ke PDF</button>
      </div>
    </div>

    <div class="panel hidden" id="pss-out"></div>
  `

  const pdfDz = createDropzone({
    accept: ['.pdf'],
    initialFiles: pdfFile ? [pdfFile] : [],
    label: 'Pilih file PDF yang akan ditandatangani',
    onChange: (files) => { pdfFile = files[0] || null },
  })
  root.querySelector('#pss-pdf-dz').appendChild(pdfDz.el)

  const sigDz = createDropzone({
    accept: ['.png', '.webp'],
    label: 'Unggah stempel atau tanda tangan transparan',
    hint: 'Format: .png, .webp (latar transparan disarankan)',
    onChange: (files) => { sigFile = files[0] || null },
  })
  root.querySelector('#pss-sig-dz').appendChild(sigDz.el)

  // Tabs switching
  const tabButtons = [...root.querySelectorAll('.tab-btn')]
  const drawPane = root.querySelector('#pss-draw-pane')
  const uploadPane = root.querySelector('#pss-upload-pane')

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      sourceMode = btn.dataset.mode
      tabButtons.forEach((b) => {
        const active = b === btn
        b.classList.toggle('active', active)
        b.setAttribute('aria-selected', active ? 'true' : 'false')
      })
      drawPane.classList.toggle('hidden', sourceMode !== 'draw')
      uploadPane.classList.toggle('hidden', sourceMode !== 'upload')
    })
  })

  // Signature canvas setup
  const canvas = root.querySelector('#pss-canvas')
  const guide = root.querySelector('#pss-canvas-guide')
  const ctx2d = canvas.getContext('2d')

  function getCanvasPoint(ev) {
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height
    return {
      x: (ev.clientX - rect.left) * scaleX,
      y: (ev.clientY - rect.top) * scaleY,
    }
  }

  function applyStrokeStyle() {
    ctx2d.strokeStyle = inkColor
    ctx2d.fillStyle = inkColor
    ctx2d.lineWidth = strokeWidth
    ctx2d.lineCap = 'round'
    ctx2d.lineJoin = 'round'
  }

  function startDraw(ev) {
    if (ev.button !== undefined && ev.button !== 0 && ev.pointerType === 'mouse') return
    ev.preventDefault()
    canvas.setPointerCapture?.(ev.pointerId)
    isDrawing = true
    const pt = getCanvasPoint(ev)
    lastPt = pt
    applyStrokeStyle()
    ctx2d.beginPath()
    ctx2d.arc(pt.x, pt.y, strokeWidth / 2, 0, Math.PI * 2)
    ctx2d.fill()
    hasDrawing = true
    guide.style.opacity = '0'
  }

  function moveDraw(ev) {
    if (!isDrawing) return
    ev.preventDefault()
    const pt = getCanvasPoint(ev)
    applyStrokeStyle()
    ctx2d.beginPath()
    ctx2d.moveTo(lastPt.x, lastPt.y)
    const midX = (lastPt.x + pt.x) / 2
    const midY = (lastPt.y + pt.y) / 2
    ctx2d.quadraticCurveTo(lastPt.x, lastPt.y, midX, midY)
    ctx2d.lineTo(pt.x, pt.y)
    ctx2d.stroke()
    lastPt = pt
    hasDrawing = true
  }

  function endDraw(ev) {
    if (!isDrawing) return
    isDrawing = false
    lastPt = null
    if (ev?.pointerId !== undefined) {
      try { canvas.releasePointerCapture?.(ev.pointerId) } catch {}
    }
  }

  canvas.addEventListener('pointerdown', startDraw)
  canvas.addEventListener('pointermove', moveDraw)
  canvas.addEventListener('pointerup', endDraw)
  canvas.addEventListener('pointercancel', endDraw)
  canvas.addEventListener('pointerleave', endDraw)

  // Color swatches
  const swatchBtns = [...root.querySelectorAll('[data-color]')]
  swatchBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      inkColor = btn.dataset.color
      swatchBtns.forEach((b) => {
        const active = b === btn
        b.setAttribute('aria-pressed', active ? 'true' : 'false')
        const dot = b.querySelector('[data-swatch-dot]')
        if (dot) {
          dot.style.borderColor = active ? 'var(--primary)' : 'rgba(28,25,23,0.22)'
          dot.style.boxShadow = active ? '0 0 0 2px var(--primary-soft)' : 'none'
        }
      })
    })
  })

  // Stroke width slider
  const strokeInput = root.querySelector('#pss-stroke')
  const strokeVal = root.querySelector('#pss-stroke-val')
  strokeInput.addEventListener('input', () => {
    strokeWidth = Number(strokeInput.value) || 3
    strokeVal.textContent = `${strokeWidth.toFixed(1)}px`
  })

  // Clear button
  root.querySelector('#pss-clear').addEventListener('click', () => {
    ctx2d.clearRect(0, 0, canvas.width, canvas.height)
    hasDrawing = false
    guide.style.opacity = '1'
  })

  // Controls visibility & mini preview
  const pageModeSel = root.querySelector('#pss-page-mode')
  const pageNumWrap = root.querySelector('#pss-page-num-wrap')
  const pageNumInput = root.querySelector('#pss-page-num')
  const posSel = root.querySelector('#pss-position')
  const customXyWrap = root.querySelector('#pss-custom-xy')
  const widthInput = root.querySelector('#pss-width')
  const widthVal = root.querySelector('#pss-width-val')
  const xInput = root.querySelector('#pss-x')
  const yInput = root.querySelector('#pss-y')
  const previewMark = root.querySelector('#pss-preview-mark')

  function updatePreview() {
    const pos = posSel.value
    const wPct = Math.max(8, Math.min(60, Number(widthInput.value) || 24))
    widthVal.textContent = `${wPct}%`
    const hPx = Math.max(6, Math.round((wPct / 100) * 78 * 0.36))
    const marginPx = 6

    previewMark.style.width = `${wPct}%`
    previewMark.style.height = `${hPx}px`
    previewMark.style.left = ''
    previewMark.style.right = ''
    previewMark.style.top = ''
    previewMark.style.bottom = ''
    previewMark.style.transform = ''

    if (pos === 'bottom-left') {
      previewMark.style.left = `${marginPx}px`
      previewMark.style.bottom = `${marginPx}px`
    } else if (pos === 'bottom-center') {
      previewMark.style.left = '50%'
      previewMark.style.bottom = `${marginPx}px`
      previewMark.style.transform = 'translateX(-50%)'
    } else if (pos === 'top-right') {
      previewMark.style.right = `${marginPx}px`
      previewMark.style.top = `${marginPx}px`
    } else if (pos === 'top-left') {
      previewMark.style.left = `${marginPx}px`
      previewMark.style.top = `${marginPx}px`
    } else if (pos === 'custom') {
      const xp = Math.max(0, Math.min(95, Number(xInput.value) || 0))
      const yp = Math.max(0, Math.min(95, Number(yInput.value) || 0))
      const maxLeft = Math.max(0, 78 - (wPct / 100) * 78)
      const maxTop = Math.max(0, 110 - hPx)
      previewMark.style.left = `${Math.min(maxLeft, (xp / 100) * 78)}px`
      previewMark.style.top = `${Math.min(maxTop, (yp / 100) * 110)}px`
    } else {
      previewMark.style.right = `${marginPx}px`
      previewMark.style.bottom = `${marginPx}px`
    }
  }

  pageModeSel.addEventListener('change', () => {
    const isSpecific = pageModeSel.value === 'specific'
    pageNumWrap.classList.toggle('hidden', !isSpecific)
    root.querySelector('#pss-width-wrap').style.gridColumn = isSpecific ? 'auto' : '1 / -1'
  })

  posSel.addEventListener('change', () => {
    customXyWrap.classList.toggle('hidden', posSel.value !== 'custom')
    updatePreview()
  })

  widthInput.addEventListener('input', updatePreview)
  xInput.addEventListener('input', updatePreview)
  yInput.addEventListener('input', updatePreview)
  updatePreview()

  // Submit handler
  root.querySelector('#pss-run').addEventListener('click', async (e) => {
    const btn = e.currentTarget
    if (!pdfFile) return showToast('Pilih file PDF terlebih dahulu.', 'error')

    const files = [pdfFile]
    const options = {
      pageMode: pageModeSel.value,
      pageNumber: Math.max(1, Number(pageNumInput.value) || 1),
      position: posSel.value,
      widthPercent: Number(widthInput.value) || 24,
      xPercent: Math.max(0, Math.min(95, Number(xInput.value) || 0)),
      yPercent: Math.max(0, Math.min(95, Number(yInput.value) || 0)),
    }

    if (sourceMode === 'draw') {
      if (!hasDrawing) return showToast('Gambar tanda tangan di canvas terlebih dahulu.', 'error')
      options.signatureDataUrl = canvas.toDataURL('image/png')
    } else {
      if (!sigFile) return showToast('Unggah file PNG atau WEBP stempel/tanda tangan.', 'error')
      files.push(sigFile)
    }

    btn.disabled = true
    try {
      const job = await submitJobFiles({
        toolId: 'pdf-sign-stamp',
        files,
        options,
      })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const f = done.files[0]
      const out = root.querySelector('#pss-out')
      out.classList.remove('hidden')
      out.innerHTML = `
        <div class="notice success">Berhasil dibubuhkan ke ${escapeHtml(done.meta.pagesSigned)} dari ${escapeHtml(done.meta.totalPages)} halaman PDF${f?.size ? ` (${formatBytes(f.size)})` : ''}.</div>
        ${f ? `<a class="btn btn-sm btn-primary" href="${getJobDownloadUrl(done.id, f.name)}" download="${escapeHtml(f.name)}">Unduh PDF Bertanda Tangan</a>` : ''}
      `
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
