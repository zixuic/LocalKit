export function mount(root, ctx) {
  const { createDropzone, escapeHtml, showToast, submitJobFiles, waitForJob, getJobDownloadUrl, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="tc-dz"></div>
      <div class="grid-2" style="margin-top:12px">
        <div class="field">
          <label for="tc-to">Format Tujuan</label>
          <select id="tc-to" class="select">
            <option value="csv">CSV</option>
            <option value="xlsx">Excel (.xlsx)</option>
            <option value="json">JSON</option>
            <option value="md">Markdown Table (.md)</option>
          </select>
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="tc-run">Konversi Tabel</button>
    </div>
    <div class="panel hidden" id="tc-out"></div>
  `

  const dz = createDropzone({
    accept: ['.xlsx', '.csv', '.json'],
    initialFiles: file ? [file] : [],
    label: 'Pilih file XLSX, CSV, atau JSON',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#tc-dz').appendChild(dz.el)

  root.querySelector('#tc-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih file tabel dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const job = await submitJobFiles({
        toolId: 'table-convert',
        files: [file],
        options: { to: root.querySelector('#tc-to').value },
      })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const f = done.files[0]
      const preview = done.meta?.preview || []
      const out = root.querySelector('#tc-out')
      out.classList.remove('hidden')
      out.innerHTML = `
        <div class="panel-title">Preview (${done.meta?.rows || 0} baris)</div>
        ${f ? `<div style="margin-bottom:10px"><a class="btn btn-sm btn-primary" href="${getJobDownloadUrl(done.id, f.name)}" download="${escapeHtml(f.name)}">Unduh ${escapeHtml(f.name)}</a></div>` : ''}
        <div class="data-table-wrap">
          <table class="data-table">
            ${preview.length ? `<thead><tr>${preview[0].map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead><tbody>${preview.slice(1).map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody>` : ''}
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
