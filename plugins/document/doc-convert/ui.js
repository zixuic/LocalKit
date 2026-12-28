export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, submitJobJson, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null
  let mode = file ? 'file' : 'text'

  root.innerHTML = `
    <div class="panel">
      <div class="tabs">
        <button type="button" class="tab-btn ${mode === 'text' ? 'active' : ''}" data-tab="text">Tulis / Tempel</button>
        <button type="button" class="tab-btn ${mode === 'file' ? 'active' : ''}" data-tab="file">Upload File</button>
      </div>
      <div id="dc-tab-text" class="${mode === 'text' ? '' : 'hidden'}">
        <div class="field">
          <label for="dc-from">Format Input</label>
          <select id="dc-from" class="select">
            <option value="md" selected>Markdown</option>
            <option value="html">HTML</option>
            <option value="txt">Teks Polos</option>
          </select>
        </div>
        <div class="field">
          <label for="dc-text">Isi Dokumen</label>
          <textarea id="dc-text" class="textarea" style="min-height:190px"># Laporan Ringkas

Dibuat secara **offline** dengan LocalKit.

| Fitur | Status |
| :--- | :--- |
| PDF Export | Aktif |
| DOCX Export | Aktif |</textarea>
        </div>
      </div>
      <div id="dc-tab-file" class="${mode === 'file' ? '' : 'hidden'}">
        <div id="dc-dz"></div>
      </div>
      <div class="grid-2" style="margin-top:12px">
        <div class="field">
          <label for="dc-to">Format Output</label>
          <select id="dc-to" class="select">
            <option value="pdf" selected>PDF (A4 rapi)</option>
            <option value="docx">DOCX (Microsoft Word)</option>
            <option value="html">HTML</option>
            <option value="md">Markdown (.md)</option>
            <option value="txt">Teks Polos (.txt)</option>
          </select>
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="dc-run">Konversi Dokumen</button>
    </div>
  `

  const dz = createDropzone({
    accept: ['.md', '.markdown', '.html', '.htm', '.txt', '.docx'],
    initialFiles: file ? [file] : [],
    label: 'Pilih file MD, HTML, TXT, atau DOCX',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#dc-dz').appendChild(dz.el)

  root.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.tab
      root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === btn))
      root.querySelector('#dc-tab-text').classList.toggle('hidden', mode !== 'text')
      root.querySelector('#dc-tab-file').classList.toggle('hidden', mode !== 'file')
    })
  })

  root.querySelector('#dc-run').addEventListener('click', async (e) => {
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const to = root.querySelector('#dc-to').value
      if (mode === 'file') {
        if (!file) throw new Error('Pilih file dokumen dulu.')
        await submitJobFiles({ toolId: 'doc-convert', files: [file], options: { to } })
      } else {
        const text = root.querySelector('#dc-text').value
        if (!text.trim()) throw new Error('Teks dokumen kosong.')
        await submitJobJson({
          toolId: 'doc-convert',
          options: { fromFormat: root.querySelector('#dc-from').value, text, to },
        })
      }
      showToast('Konversi dokumen masuk antrean.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
