const PRESETS = [
  { id: 'red', label: 'Merah Resmi', hex: '#db1514', border: '#b91c1c' },
  { id: 'blue', label: 'Biru Resmi', hex: '#0b5ed7', border: '#0a4eb4' },
  { id: 'white', label: 'Putih', hex: '#ffffff', border: '#78716c' },
]

const SIZE_INFO = {
  '2x3': { label: '2×3 cm', px: '236 × 354 px', sheet: '16 foto / 4R' },
  '3x4': { label: '3×4 cm', px: '354 × 472 px', sheet: '9 foto / 4R' },
  '4x6': { label: '4×6 cm', px: '472 × 709 px', sheet: '4 foto / 4R' },
}

export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, waitForJob, getJobDownloadUrl, escapeHtml, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null
  let beforeUrl = null
  let selectedColor = '#db1514'

  root.innerHTML = `
    <div class="panel">
      <div id="pf-dz"></div>

      <div style="margin-top:14px">
        <div class="field" style="margin-bottom:12px">
          <label>Warna Latar Belakang</label>
          <div class="btn-row" id="pf-color-presets" style="flex-wrap:wrap;gap:8px;align-items:center">
            ${PRESETS.map((p) => `
              <button type="button" class="btn btn-sm pf-preset" data-color="${p.hex}" style="display:inline-flex;align-items:center;gap:7px;padding:6px 11px;border-width:1.5px;${p.hex === selectedColor ? 'border-color:var(--accent,#ea580c);box-shadow:0 0 0 2px rgba(249,115,22,0.16);font-weight:600;' : ''}">
                <span style="width:14px;height:14px;border-radius:4px;background:${p.hex};border:1px solid ${p.border};display:inline-block;flex-shrink:0"></span>
                <span>${p.label}</span>
              </button>
            `).join('')}
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;padding:3px 9px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface,var(--bg))">
              <span style="color:var(--text-muted,inherit)">Kustom</span>
              <input id="pf-color-custom" type="color" value="${selectedColor}" style="width:26px;height:24px;border:none;padding:0;background:transparent;cursor:pointer">
              <code id="pf-color-hex" style="font-size:12px;opacity:0.8">${selectedColor}</code>
            </label>
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:12px">
          <div class="field">
            <label for="pf-size">Ukuran Resmi (300 DPI)</label>
            <select id="pf-size" class="select">
              <option value="2x3">2×3 cm — 236 × 354 px (16 foto / lembar 4R)</option>
              <option value="3x4" selected>3×4 cm — 354 × 472 px (9 foto / lembar 4R)</option>
              <option value="4x6">4×6 cm — 472 × 709 px (4 foto / lembar 4R)</option>
            </select>
          </div>
          <div class="field">
            <label for="pf-format">Format Pas Foto</label>
            <select id="pf-format" class="select">
              <option value="jpg" selected>JPG (Kualitas 95 — Rekomendasi Cetak)</option>
              <option value="png">PNG (Lossless)</option>
            </select>
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:14px;margin-bottom:14px">
          <label class="checkbox-row"><input type="checkbox" id="pf-remove-bg" checked><span>Hapus background otomatis (AI offline)</span></label>
          <label class="checkbox-row"><input type="checkbox" id="pf-print-sheet" checked><span>Buat juga lembar cetak 4R siap print</span></label>
        </div>
      </div>

      <button type="button" class="btn btn-primary" id="pf-run">Buat Pas Foto</button>
    </div>

    <div class="panel hidden" id="pf-out"></div>
  `

  const presetBtns = Array.from(root.querySelectorAll('.pf-preset'))
  const customInput = root.querySelector('#pf-color-custom')
  const colorHexEl = root.querySelector('#pf-color-hex')

  function setColor(hex) {
    selectedColor = String(hex || '#db1514').toLowerCase()
    customInput.value = selectedColor
    colorHexEl.textContent = selectedColor
    presetBtns.forEach((b) => {
      const active = b.dataset.color.toLowerCase() === selectedColor
      b.style.borderColor = active ? 'var(--accent,#ea580c)' : ''
      b.style.boxShadow = active ? '0 0 0 2px rgba(249,115,22,0.16)' : ''
      b.style.fontWeight = active ? '600' : ''
    })
  }

  presetBtns.forEach((b) => {
    b.addEventListener('click', () => setColor(b.dataset.color))
  })
  customInput.addEventListener('input', () => setColor(customInput.value))

  const dz = createDropzone({
    accept: ['.png', '.jpg', '.jpeg', '.webp'],
    initialFiles: file ? [file] : [],
    label: 'Pilih foto wajah/setengah badan untuk dijadikan pas foto resmi',
    onChange: (files) => {
      file = files[0] || null
      if (beforeUrl) URL.revokeObjectURL(beforeUrl)
      beforeUrl = file ? URL.createObjectURL(file) : null
    },
  })
  root.querySelector('#pf-dz').appendChild(dz.el)
  if (file) beforeUrl = URL.createObjectURL(file)

  root.querySelector('#pf-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih foto terlebih dahulu.', 'error')
    const btn = e.currentTarget
    const origText = btn.textContent
    btn.disabled = true
    btn.textContent = 'Memproses Pas Foto...'
    try {
      const size = root.querySelector('#pf-size').value
      const outputFormat = root.querySelector('#pf-format').value
      const removeBg = root.querySelector('#pf-remove-bg').checked
      const printSheet = root.querySelector('#pf-print-sheet').checked

      const job = await submitJobFiles({
        toolId: 'image-pas-foto',
        files: [file],
        options: {
          size,
          bgColor: selectedColor,
          removeBg,
          printSheet,
          outputFormat,
        },
      })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const files = done.files || []
      const singleFile = files.find((f) => !f.name.includes('_cetak_4R')) || files[0]
      const sheetFile = files.find((f) => f.name.includes('_cetak_4R')) || null
      const meta = done.meta || {}
      const info = SIZE_INFO[meta.size || size] || SIZE_INFO['3x4']

      if (singleFile) {
        const singleUrl = getJobDownloadUrl(done.id, singleFile.name)
        const sheetUrl = sheetFile ? getJobDownloadUrl(done.id, sheetFile.name) : null
        const out = root.querySelector('#pf-out')
        out.classList.remove('hidden')

        out.innerHTML = `
          <div class="panel-title">Hasil Pas Foto (${escapeHtml(info.label)})</div>
          <div class="field-hint" style="margin-bottom:12px">
            Resolusi: <strong>${escapeHtml(meta.dimensions || info.px)}</strong> (300 DPI)
            &middot; Latar: <span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${escapeHtml(meta.bgColor || selectedColor)};border:1px solid #d6d3d1;vertical-align:middle;margin:0 3px"></span><code>${escapeHtml(meta.bgColor || selectedColor)}</code>
            ${sheetFile ? ` &middot; Lembar 4R: <strong>${escapeHtml(String(meta.sheetCount || ''))} foto</strong>` : ''}
          </div>

          <div class="compare-grid" style="margin-bottom:14px">
            <div class="compare-card">
              <div class="field-hint" style="margin-bottom:6px">Sebelum</div>
              ${beforeUrl ? `<img src="${beforeUrl}" alt="Foto sebelum">` : '<div class="field-hint">Tidak ada pratinjau</div>'}
            </div>
            <div class="compare-card">
              <div class="field-hint" style="margin-bottom:6px">Sesudah (${escapeHtml(info.label)})</div>
              <img src="${singleUrl}" alt="Hasil pas foto">
            </div>
          </div>

          <div class="btn-row" style="flex-wrap:wrap;gap:8px;margin-bottom:${sheetUrl ? '16px' : '0'}">
            <a class="btn btn-sm btn-primary" href="${singleUrl}" download="${escapeHtml(singleFile.displayName || singleFile.name)}">Unduh Pas Foto (${escapeHtml(outputFormat.toUpperCase())})</a>
            ${sheetUrl ? `<a class="btn btn-sm" href="${sheetUrl}" download="${escapeHtml(sheetFile.displayName || sheetFile.name)}">Unduh Lembar Cetak 4R (${escapeHtml(String(meta.sheetCount || ''))} foto)</a>` : ''}
          </div>

          ${sheetUrl ? `
            <div style="border:1px solid var(--border);border-radius:var(--radius-sm);padding:12px;background:var(--bg)">
              <div class="field-hint" style="margin-bottom:8px">Pratinjau Lembar Cetak 4R (1200 × 1800 px &middot; siap print tanpa resize)</div>
              <img src="${sheetUrl}" alt="Lembar cetak 4R" style="max-width:100%;max-height:360px;display:block;margin:0 auto;border:1px solid var(--border);border-radius:4px;background:#ffffff">
            </div>
          ` : ''}
        `
      }
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
      btn.textContent = origText
    }
  })

  return () => {
    if (beforeUrl) URL.revokeObjectURL(beforeUrl)
  }
}
