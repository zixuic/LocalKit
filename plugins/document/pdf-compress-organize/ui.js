import { formatBytes } from '/js/api.js'

export function mount(root, ctx) {
  const { createDropzone, escapeHtml, showToast, submitJobFiles, waitForJob, getJobDownloadUrl, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="pco-dz"></div>
      <div class="grid-2" style="margin-top:12px">
        <div class="field">
          <label for="pco-rot">Putar Semua Halaman</label>
          <select id="pco-rot" class="select">
            <option value="0">Tidak diputar</option>
            <option value="90">90&deg; searah jarum jam</option>
            <option value="180">180&deg;</option>
            <option value="270">270&deg; (90&deg; kiri)</option>
          </select>
        </div>
        <div class="field">
          <label for="pco-del">Hapus Halaman (opsional, mis. 2, 4-5)</label>
          <input id="pco-del" class="input" placeholder="Kosongkan jika tidak ada">
        </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:16px;margin-bottom:14px">
        <label class="checkbox-row"><input type="checkbox" id="pco-comp" checked><span>Kompres stream (deflate + garbage clean)</span></label>
        <label class="checkbox-row"><input type="checkbox" id="pco-num"><span>Tambahkan nomor halaman di footer</span></label>
      </div>
      <button type="button" class="btn btn-primary" id="pco-run">Simpan PDF</button>
    </div>
    <div class="panel hidden" id="pco-out"></div>
  `

  const dz = createDropzone({
    accept: ['.pdf'],
    initialFiles: file ? [file] : [],
    label: 'Pilih file PDF',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#pco-dz').appendChild(dz.el)

  root.querySelector('#pco-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih PDF dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const job = await submitJobFiles({
        toolId: 'pdf-compress-organize',
        files: [file],
        options: {
          rotate: Number(root.querySelector('#pco-rot').value),
          deletePages: root.querySelector('#pco-del').value,
          compress: root.querySelector('#pco-comp').checked,
          addPageNumbers: root.querySelector('#pco-num').checked,
        },
      })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const f = done.files[0]
      const out = root.querySelector('#pco-out')
      out.classList.remove('hidden')
      out.innerHTML = `
        <div class="notice success">Ukuran: ${formatBytes(done.meta.inputSize)} &rarr; ${formatBytes(done.meta.outputSize)}</div>
        ${f ? `<a class="btn btn-sm btn-primary" href="${getJobDownloadUrl(done.id, f.name)}" download="${escapeHtml(f.name)}">Unduh PDF</a>` : ''}
      `
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
