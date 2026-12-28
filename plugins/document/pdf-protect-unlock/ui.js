import { formatBytes } from '/js/api.js'

const EYE_OPEN_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>`
const EYE_OFF_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></svg>`

function renderPasswordField(id, label, placeholder, autocomplete, hint = '') {
  return `
    <div class="field">
      <label for="${id}">${label}</label>
      <div style="display:flex;align-items:stretch;gap:6px">
        <input id="${id}" class="input" type="password" placeholder="${placeholder}" autocomplete="${autocomplete}" style="flex:1;min-width:0">
        <button type="button" class="btn btn-sm" data-pw-toggle="${id}" aria-label="Tampilkan password" aria-pressed="false" title="Tampilkan / Sembunyikan" style="display:inline-flex;align-items:center;justify-content:center;padding:0 10px;flex-shrink:0">
          ${EYE_OPEN_SVG}
        </button>
      </div>
      ${hint ? `<div class="field-hint" style="margin-top:4px">${hint}</div>` : ''}
    </div>
  `
}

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
  let mode = 'protect'

  root.innerHTML = `
    <div class="panel">
      <div id="ppu-dz"></div>

      <div style="margin-top:18px">
        <div class="tabs" role="tablist" aria-label="Mode keamanan PDF">
          <button type="button" class="tab-btn active" role="tab" aria-selected="true" data-mode="protect">Kunci PDF (AES-256)</button>
          <button type="button" class="tab-btn" role="tab" aria-selected="false" data-mode="unlock">Buka Password PDF</button>
        </div>

        <div id="ppu-protect-pane" style="margin-top:14px">
          <div class="grid-2">
            ${renderPasswordField(
              'ppu-user-pw',
              'Password Buka Dokumen',
              'Masukkan password untuk membuka PDF',
              'new-password'
            )}
            ${renderPasswordField(
              'ppu-owner-pw',
              'Password Pemilik (Opsional)',
              'Kosongkan jika sama dengan password buka',
              'new-password'
            )}
          </div>

          <div class="grid-2" style="margin-top:12px">
            <div class="field">
              <label for="ppu-algo">Algoritma Enkripsi</label>
              <select id="ppu-algo" class="select">
                <option value="aes256" selected>AES-256 (Direkomendasikan)</option>
                <option value="aes128">AES-128</option>
              </select>
            </div>
            <div class="field" style="display:flex;align-items:flex-end">
              <div class="notice" style="width:100%;margin:0;padding:8px 10px;font-size:12px">
                Jika hanya password pemilik diisi, PDF tetap bisa dibuka tanpa prompt namun izin dokumen dibatasi.
              </div>
            </div>
          </div>

          <div class="field" style="margin-top:14px">
            <label>Izin Akses Dokumen</label>
            <div class="grid-2" style="margin-top:6px;gap:8px">
              <label class="checkbox-row">
                <input id="ppu-perm-print" type="checkbox" checked>
                <span>Izinkan Cetak</span>
              </label>
              <label class="checkbox-row">
                <input id="ppu-perm-copy" type="checkbox">
                <span>Izinkan Salin Teks</span>
              </label>
              <label class="checkbox-row">
                <input id="ppu-perm-annotate" type="checkbox">
                <span>Izinkan Anotasi/Komentar</span>
              </label>
              <label class="checkbox-row">
                <input id="ppu-perm-modify" type="checkbox">
                <span>Izinkan Edit Dokumen</span>
              </label>
            </div>
          </div>
        </div>

        <div id="ppu-unlock-pane" class="hidden" style="margin-top:14px">
          ${renderPasswordField(
            'ppu-unlock-pw',
            'Password PDF Saat Ini',
            'Masukkan password untuk membuka kunci PDF',
            'current-password',
            'Password hanya diproses secara lokal di perangkat ini dan tidak dikirim ke mana pun.'
          )}
        </div>
      </div>

      <div style="margin-top:18px;display:flex;flex-wrap:wrap;align-items:center;gap:10px">
        <button type="button" class="btn btn-primary" id="ppu-run">Kunci PDF Sekarang</button>
      </div>
    </div>

    <div class="panel hidden" id="ppu-out"></div>
  `

  const dz = createDropzone({
    accept: ['.pdf'],
    initialFiles: pdfFile ? [pdfFile] : [],
    label: 'Pilih file PDF yang ingin dikunci atau dibuka',
    onChange: (files) => { pdfFile = files[0] || null },
  })
  root.querySelector('#ppu-dz').appendChild(dz.el)

  // Tabs
  const tabBtns = [...root.querySelectorAll('.tab-btn')]
  const protectPane = root.querySelector('#ppu-protect-pane')
  const unlockPane = root.querySelector('#ppu-unlock-pane')
  const runBtn = root.querySelector('#ppu-run')
  const outPanel = root.querySelector('#ppu-out')

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.mode
      tabBtns.forEach((b) => {
        const active = b === btn
        b.classList.toggle('active', active)
        b.setAttribute('aria-selected', active ? 'true' : 'false')
      })
      protectPane.classList.toggle('hidden', mode !== 'protect')
      unlockPane.classList.toggle('hidden', mode !== 'unlock')
      runBtn.textContent = mode === 'protect' ? 'Kunci PDF Sekarang' : 'Buka Password PDF'
      outPanel.classList.add('hidden')
      outPanel.innerHTML = ''
    })
  })

  // Password show/hide toggles
  root.querySelectorAll('[data-pw-toggle]').forEach((toggleBtn) => {
    toggleBtn.addEventListener('click', () => {
      const targetId = toggleBtn.dataset.pwToggle
      const input = root.querySelector(`#${targetId}`)
      if (!input) return
      const showing = input.type === 'text'
      input.type = showing ? 'password' : 'text'
      toggleBtn.setAttribute('aria-pressed', showing ? 'false' : 'true')
      toggleBtn.setAttribute('aria-label', showing ? 'Tampilkan password' : 'Sembunyikan password')
      toggleBtn.innerHTML = showing ? EYE_OPEN_SVG : EYE_OFF_SVG
    })
  })

  // Submit handler
  runBtn.addEventListener('click', async (e) => {
    const btn = e.currentTarget
    if (!pdfFile) return showToast('Pilih file PDF terlebih dahulu.', 'error')

    let options
    if (mode === 'protect') {
      const userPassword = root.querySelector('#ppu-user-pw').value
      const ownerPassword = root.querySelector('#ppu-owner-pw').value
      if (!userPassword && !ownerPassword) {
        return showToast('Masukkan password buka dokumen atau password pemilik.', 'error')
      }
      options = {
        mode: 'protect',
        userPassword,
        ownerPassword,
        algorithm: root.querySelector('#ppu-algo').value,
        allowPrint: root.querySelector('#ppu-perm-print').checked,
        allowCopy: root.querySelector('#ppu-perm-copy').checked,
        allowAnnotate: root.querySelector('#ppu-perm-annotate').checked,
        allowModify: root.querySelector('#ppu-perm-modify').checked,
      }
    } else {
      const password = root.querySelector('#ppu-unlock-pw').value
      if (!password) {
        return showToast('Masukkan password PDF terlebih dahulu.', 'error')
      }
      options = {
        mode: 'unlock',
        password,
      }
    }

    btn.disabled = true
    try {
      const job = await submitJobFiles({
        toolId: 'pdf-protect-unlock',
        files: [pdfFile],
        options,
      })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const f = done.files[0]
      const meta = done.meta || {}
      outPanel.classList.remove('hidden')

      if (meta.mode === 'protect') {
        outPanel.innerHTML = `
          <div class="result-box">
            <div class="notice success">PDF berhasil dikunci dengan ${escapeHtml(meta.algorithm || 'AES-256')} (${escapeHtml(meta.pages)} halaman${f?.size ? `, ${formatBytes(f.size)}` : ''}).</div>
            ${f ? `<a class="btn btn-sm btn-primary" href="${getJobDownloadUrl(done.id, f.name)}" download="${escapeHtml(f.name)}">Unduh PDF Terkunci</a>` : ''}
          </div>
        `
      } else {
        const statusMsg = meta.wasEncrypted
          ? `Password berhasil dibuka (${escapeHtml(meta.pages)} halaman${f?.size ? `, ${formatBytes(f.size)}` : ''}).`
          : `PDF ini tidak terenkripsi. Salinan tanpa password siap diunduh (${escapeHtml(meta.pages)} halaman${f?.size ? `, ${formatBytes(f.size)}` : ''}).`
        outPanel.innerHTML = `
          <div class="result-box">
            <div class="notice success">${statusMsg}</div>
            ${f ? `<a class="btn btn-sm btn-primary" href="${getJobDownloadUrl(done.id, f.name)}" download="${escapeHtml(f.name)}">Unduh PDF Terbuka</a>` : ''}
          </div>
        `
      }
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
