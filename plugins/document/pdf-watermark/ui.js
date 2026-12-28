import { formatBytes } from '/js/api.js'

const PRESETS = ['CONFIDENTIAL', 'DRAFT', 'COPY', 'RAHASIA', 'LUNAS']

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

  root.innerHTML = `
    <style>
      .pwm-layout-grid { display: grid; grid-template-columns: minmax(0, 1fr) 168px; gap: 20px; align-items: start; margin-top: 18px; }
      @media (max-width: 680px) { .pwm-layout-grid { grid-template-columns: 1fr; } }
    </style>
    <div class="panel">
      <div id="pwm-dz"></div>

      <div class="pwm-layout-grid">
        <div style="min-width:0;display:flex;flex-direction:column;gap:14px">
          <div class="field">
            <label for="pwm-text">Teks Watermark</label>
            <input id="pwm-text" class="input" type="text" maxlength="80" value="CONFIDENTIAL" placeholder="Contoh: CONFIDENTIAL">
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px" role="group" aria-label="Preset teks watermark">
              ${PRESETS.map((p, idx) => `
                <button
                  type="button"
                  class="btn btn-sm"
                  data-preset="${escapeHtml(p)}"
                  aria-pressed="${idx === 0 ? 'true' : 'false'}"
                  style="padding:4px 9px;font-size:11px;font-family:var(--font-mono);font-weight:700;${idx === 0 ? 'background:var(--accent-soft,var(--primary-soft));border-color:var(--accent,var(--primary));color:var(--ink,var(--fg));' : ''}"
                >${escapeHtml(p)}</button>
              `).join('')}
            </div>
          </div>

          <div class="grid-2">
            <div class="field">
              <label for="pwm-color">Warna</label>
              <div style="display:flex;align-items:center;gap:8px">
                <input id="pwm-color" type="color" value="#1473e6" style="width:42px;height:36px;padding:2px;border:2px solid var(--border-strong,var(--border));border-radius:var(--radius-sm,6px);background:var(--surface,var(--bg-surface));cursor:pointer">
                <span id="pwm-color-val" style="font-family:var(--font-mono);font-size:12px;color:var(--muted,var(--fg-muted))">#1473e6</span>
              </div>
            </div>

            <div class="field">
              <label for="pwm-layout">Tata Letak</label>
              <select id="pwm-layout" class="select">
                <option value="center" selected>Tengah (tunggal)</option>
                <option value="tile">Ubin (pola berulang)</option>
                <option value="header_footer">Header &amp; Footer</option>
              </select>
            </div>
          </div>

          <div class="grid-2">
            <div class="field">
              <label for="pwm-opacity">Opasitas: <span id="pwm-opacity-val" style="font-family:var(--font-mono);color:var(--accent,var(--primary))">22%</span></label>
              <input id="pwm-opacity" type="range" min="0.05" max="0.85" step="0.01" value="0.22" style="width:100%;accent-color:var(--accent,var(--primary))">
            </div>

            <div class="field">
              <label for="pwm-size">Ukuran Font: <span id="pwm-size-val" style="font-family:var(--font-mono);color:var(--accent,var(--primary))">52pt</span></label>
              <input id="pwm-size" type="range" min="18" max="110" step="1" value="52" style="width:100%;accent-color:var(--accent,var(--primary))">
            </div>
          </div>

          <div class="field" id="pwm-angle-wrap">
            <label for="pwm-angle">Kemiringan: <span id="pwm-angle-val" style="font-family:var(--font-mono);color:var(--accent,var(--primary))">-35°</span></label>
            <input id="pwm-angle" type="range" min="-60" max="60" step="1" value="-35" style="width:100%;accent-color:var(--accent,var(--primary))">
            <div class="field-hint hidden" id="pwm-angle-hint">Mode Header &amp; Footer selalu ditampilkan mendatar (0°).</div>
          </div>

          <div class="grid-2">
            <div class="field">
              <label for="pwm-pages">Target Halaman</label>
              <select id="pwm-pages" class="select">
                <option value="all" selected>Semua halaman</option>
                <option value="first">Halaman pertama</option>
                <option value="last">Halaman terakhir</option>
                <option value="custom">Kustom (rentang)</option>
              </select>
            </div>

            <div class="field hidden" id="pwm-range-wrap">
              <label for="pwm-page-range">Rentang Halaman</label>
              <input id="pwm-page-range" class="input" type="text" placeholder="Contoh: 1-3,5">
            </div>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;align-items:center;gap:6px" aria-live="polite">
          <div
            id="pwm-preview"
            aria-label="Pratinjau halaman A4 dengan watermark"
            style="position:relative;width:154px;height:218px;border:2px solid var(--border-strong,var(--ink,var(--border)));border-radius:4px;background:var(--surface,var(--bg-surface,#ffffff));overflow:hidden;box-shadow:3px 3px 0 var(--shadow-color,#cbd8ec);box-sizing:border-box;"
          >
            <div aria-hidden="true" style="position:absolute;inset:18px 14px;display:flex;flex-direction:column;gap:8px;pointer-events:none;opacity:0.45;">
              <div style="height:5px;width:62%;background:var(--ink,var(--fg,#1e293b));border-radius:1px;opacity:0.45;"></div>
              <div style="height:3px;width:100%;background:var(--muted,var(--fg-muted,#64748b));border-radius:1px;opacity:0.35;margin-top:4px;"></div>
              <div style="height:3px;width:92%;background:var(--muted,var(--fg-muted,#64748b));border-radius:1px;opacity:0.35;"></div>
              <div style="height:3px;width:96%;background:var(--muted,var(--fg-muted,#64748b));border-radius:1px;opacity:0.35;"></div>
              <div style="height:3px;width:78%;background:var(--muted,var(--fg-muted,#64748b));border-radius:1px;opacity:0.35;"></div>
              <div style="height:3px;width:100%;background:var(--muted,var(--fg-muted,#64748b));border-radius:1px;opacity:0.35;margin-top:10px;"></div>
              <div style="height:3px;width:88%;background:var(--muted,var(--fg-muted,#64748b));border-radius:1px;opacity:0.35;"></div>
              <div style="height:3px;width:94%;background:var(--muted,var(--fg-muted,#64748b));border-radius:1px;opacity:0.35;"></div>
              <div style="height:3px;width:66%;background:var(--muted,var(--fg-muted,#64748b));border-radius:1px;opacity:0.35;"></div>
              <div style="height:3px;width:98%;background:var(--muted,var(--fg-muted,#64748b));border-radius:1px;opacity:0.35;margin-top:10px;"></div>
              <div style="height:3px;width:85%;background:var(--muted,var(--fg-muted,#64748b));border-radius:1px;opacity:0.35;"></div>
              <div style="height:3px;width:91%;background:var(--muted,var(--fg-muted,#64748b));border-radius:1px;opacity:0.35;"></div>
              <div style="height:3px;width:54%;background:var(--muted,var(--fg-muted,#64748b));border-radius:1px;opacity:0.35;"></div>
            </div>
            <div id="pwm-preview-layer" style="position:absolute;inset:0;pointer-events:none;overflow:hidden;"></div>
          </div>
          <span style="font-size:11px;color:var(--muted,var(--fg-muted));font-weight:600">Pratinjau A4 langsung</span>
        </div>
      </div>

      <div style="margin-top:18px">
        <button type="button" class="btn btn-primary" id="pwm-run">Pasang Watermark PDF</button>
      </div>
    </div>

    <div class="panel hidden" id="pwm-out"></div>
  `

  const dz = createDropzone({
    accept: ['.pdf'],
    initialFiles: pdfFile ? [pdfFile] : [],
    label: 'Pilih file PDF yang akan diberi watermark',
    onChange: (files) => { pdfFile = files[0] || null },
  })
  root.querySelector('#pwm-dz').appendChild(dz.el)

  const textInput = root.querySelector('#pwm-text')
  const colorInput = root.querySelector('#pwm-color')
  const colorVal = root.querySelector('#pwm-color-val')
  const layoutSel = root.querySelector('#pwm-layout')
  const opacityInput = root.querySelector('#pwm-opacity')
  const opacityVal = root.querySelector('#pwm-opacity-val')
  const sizeInput = root.querySelector('#pwm-size')
  const sizeVal = root.querySelector('#pwm-size-val')
  const angleInput = root.querySelector('#pwm-angle')
  const angleVal = root.querySelector('#pwm-angle-val')
  const angleHint = root.querySelector('#pwm-angle-hint')
  const pagesSel = root.querySelector('#pwm-pages')
  const rangeWrap = root.querySelector('#pwm-range-wrap')
  const rangeInput = root.querySelector('#pwm-page-range')
  const previewLayer = root.querySelector('#pwm-preview-layer')
  const presetBtns = [...root.querySelectorAll('[data-preset]')]

  function syncPresetHighlight() {
    const cur = textInput.value.trim().toUpperCase()
    presetBtns.forEach((b) => {
      const active = b.dataset.preset.toUpperCase() === cur
      b.setAttribute('aria-pressed', active ? 'true' : 'false')
      b.style.background = active ? 'var(--accent-soft,var(--primary-soft))' : ''
      b.style.borderColor = active ? 'var(--accent,var(--primary))' : ''
      b.style.color = active ? 'var(--ink,var(--fg))' : ''
    })
  }

  function updatePreview() {
    const rawText = textInput.value.trim()
    const label = rawText || 'WATERMARK'
    const color = colorInput.value || '#1473e6'
    const opacity = Math.max(0.05, Math.min(0.85, Number(opacityInput.value) || 0.22))
    const fontSizePt = Math.max(18, Math.min(110, Number(sizeInput.value) || 52))
    const angle = Math.max(-60, Math.min(60, Number(angleInput.value) || 0))
    const layout = layoutSel.value

    colorVal.textContent = color.toLowerCase()
    opacityVal.textContent = `${Math.round(opacity * 100)}%`
    sizeVal.textContent = `${Math.round(fontSizePt)}pt`
    angleVal.textContent = `${Math.round(angle)}°`

    const isHeaderFooter = layout === 'header_footer'
    angleInput.disabled = isHeaderFooter
    angleHint.classList.toggle('hidden', !isHeaderFooter)

    // Mini A4 is 154px wide vs real A4 595pt (~0.259x scale)
    const previewScale = 154 / 595
    const safeText = escapeHtml(label)

    if (layout === 'tile') {
      const tilePx = Math.max(7, Math.min(18, fontSizePt * 0.62 * previewScale))
      const items = []
      const rows = 5
      const cols = 3
      for (let r = 0; r < rows; r += 1) {
        const topPct = 10 + r * 20
        const shift = r % 2 === 1 ? 18 : 0
        for (let c = 0; c < cols; c += 1) {
          const leftPct = 16 + c * 36 + (shift - 9)
          items.push(
            `<span style="position:absolute;top:${topPct}%;left:${leftPct}%;transform:translate(-50%,-50%) rotate(${angle}deg);font-size:${tilePx.toFixed(1)}px;font-weight:800;font-family:Arial,Helvetica,sans-serif;line-height:1;letter-spacing:0.04em;white-space:nowrap;color:${color};opacity:${opacity};">${safeText}</span>`
          )
        }
      }
      previewLayer.innerHTML = items.join('')
    } else if (layout === 'header_footer') {
      const hfPx = Math.max(6.5, Math.min(15, fontSizePt * 0.55 * previewScale))
      const common = `position:absolute;left:50%;transform:translateX(-50%);font-size:${hfPx.toFixed(1)}px;font-weight:800;font-family:Arial,Helvetica,sans-serif;line-height:1;letter-spacing:0.05em;white-space:nowrap;max-width:90%;overflow:hidden;text-overflow:ellipsis;color:${color};opacity:${opacity};`
      previewLayer.innerHTML = `
        <span style="${common}top:6px;">${safeText}</span>
        <span style="${common}bottom:6px;">${safeText}</span>
      `
    } else {
      const centerPx = Math.max(7, Math.min(28, fontSizePt * previewScale))
      previewLayer.innerHTML = `
        <span style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) rotate(${angle}deg);font-size:${centerPx.toFixed(1)}px;font-weight:800;font-family:Arial,Helvetica,sans-serif;line-height:1;letter-spacing:0.04em;white-space:nowrap;color:${color};opacity:${opacity};">${safeText}</span>
      `
    }

    syncPresetHighlight()
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      textInput.value = btn.dataset.preset
      updatePreview()
    })
  })

  textInput.addEventListener('input', updatePreview)
  colorInput.addEventListener('input', updatePreview)
  layoutSel.addEventListener('change', updatePreview)
  opacityInput.addEventListener('input', updatePreview)
  sizeInput.addEventListener('input', updatePreview)
  angleInput.addEventListener('input', updatePreview)

  pagesSel.addEventListener('change', () => {
    rangeWrap.classList.toggle('hidden', pagesSel.value !== 'custom')
  })

  updatePreview()

  root.querySelector('#pwm-run').addEventListener('click', async (e) => {
    const btn = e.currentTarget
    if (!pdfFile) return showToast('Pilih file PDF terlebih dahulu.', 'error')

    const text = textInput.value.trim()
    if (!text) return showToast('Teks watermark wajib diisi.', 'error')

    const pageMode = pagesSel.value
    const pageRange = rangeInput.value.trim()
    if (pageMode === 'custom' && !pageRange) {
      return showToast('Masukkan rentang halaman (contoh: 1-3,5).', 'error')
    }

    btn.disabled = true
    try {
      const job = await submitJobFiles({
        toolId: 'pdf-watermark',
        files: [pdfFile],
        options: {
          text: text.slice(0, 80),
          color: colorInput.value || '#1473e6',
          opacity: Number(opacityInput.value) || 0.22,
          angle: Number(angleInput.value) || -35,
          fontSize: Number(sizeInput.value) || 52,
          layout: layoutSel.value,
          pages: pageMode,
          pageRange,
        },
      })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const f = done.files[0]
      const out = root.querySelector('#pwm-out')
      out.classList.remove('hidden')
      out.innerHTML = `
        <div class="notice success">Watermark "${escapeHtml(done.meta.text)}" berhasil diterapkan ke ${escapeHtml(done.meta.pagesWatermarked)} dari ${escapeHtml(done.meta.pagesTotal)} halaman${f?.size ? ` (${formatBytes(f.size)})` : ''}.</div>
        ${f ? `<a class="btn btn-sm btn-primary" href="${getJobDownloadUrl(done.id, f.name)}" download="${escapeHtml(f.name)}">Unduh PDF Ber-Watermark</a>` : ''}
      `
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
