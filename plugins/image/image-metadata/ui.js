export function mount(root, ctx) {
  const { createDropzone, escapeHtml, showToast, submitJobFiles, waitForJob, getJobDownloadUrl, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="ex-dz"></div>
      <label class="checkbox-row" style="margin:12px 0">
        <input type="checkbox" id="ex-strip" checked>
        <span>Buat salinan gambar bersih tanpa metadata EXIF / GPS</span>
      </label>
      <button type="button" class="btn btn-primary" id="ex-run">Periksa &amp; Bersihkan</button>
    </div>
    <div class="panel hidden" id="ex-out"></div>
  `

  const dz = createDropzone({
    accept: ['.jpg', '.jpeg', '.png', '.webp', '.tiff'],
    initialFiles: file ? [file] : [],
    label: 'Pilih foto untuk memeriksa EXIF',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#ex-dz').appendChild(dz.el)

  root.querySelector('#ex-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih gambar dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const job = await submitJobFiles({
        toolId: 'image-metadata',
        files: [file],
        options: { strip: root.querySelector('#ex-strip').checked },
      })
      const done = await waitForJob(job.id)
      const entries = Object.entries(done.meta?.exif || {})
      const out = root.querySelector('#ex-out')
      out.classList.remove('hidden')
      out.innerHTML = `
        <div class="panel-title">Metadata (${entries.length} tag EXIF ditemukan)</div>
        ${done.files[0] ? `<div style="margin-bottom:12px"><a class="btn btn-sm btn-primary" href="${getJobDownloadUrl(done.id, done.files[0].name)}" download="${escapeHtml(done.files[0].name)}">Unduh Salinan Bersih</a></div>` : ''}
        <div class="data-table-wrap">
          <table class="data-table">
            <thead><tr><th>Tag</th><th>Nilai</th></tr></thead>
            <tbody>
              <tr><td>Format / Ukuran</td><td>${escapeHtml(done.meta?.info?.format)} · ${escapeHtml(done.meta?.info?.size)}</td></tr>
              ${entries.length ? entries.map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`).join('') : '<tr><td colspan="2">Tidak ada tag EXIF tambahan.</td></tr>'}
            </tbody>
          </table>
        </div>
      `
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
