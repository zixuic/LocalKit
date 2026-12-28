import { copyText } from '/js/api.js'

export function mount(root, ctx) {
  const { createDropzone, escapeHtml, showToast, submitJobFiles, waitForJob, getJobDownloadUrl, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="pet-dz"></div>
      <div class="field" style="margin-top:12px">
        <label for="pet-mode">Mode Ekstraksi</label>
        <select id="pet-mode" class="select">
          <option value="text">Teks Biasa (.txt)</option>
          <option value="md">Teks terformat Markdown (.md)</option>
          <option value="images">Semua Gambar Tertanam (.zip)</option>
        </select>
      </div>
      <button type="button" class="btn btn-primary" id="pet-run">Ekstrak</button>
    </div>
    <div class="panel hidden" id="pet-out"></div>
  `

  const dz = createDropzone({
    accept: ['.pdf'],
    initialFiles: file ? [file] : [],
    label: 'Pilih file PDF',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#pet-dz').appendChild(dz.el)

  root.querySelector('#pet-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih file PDF dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const job = await submitJobFiles({
        toolId: 'pdf-extract-text',
        files: [file],
        options: { mode: root.querySelector('#pet-mode').value },
      })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const f = done.files[0]
      const out = root.querySelector('#pet-out')
      out.classList.remove('hidden')
      if (done.meta?.text !== undefined) {
        out.innerHTML = `
          <div class="panel-title">Hasil Ekstraksi (${done.meta.pages} halaman)</div>
          <textarea class="textarea prose" style="min-height:200px;margin-bottom:10px" readonly>${escapeHtml(done.meta.text)}</textarea>
          <div class="btn-row">
            <button type="button" class="btn btn-sm btn-primary" id="pet-copy">Salin Teks</button>
            ${f ? `<a class="btn btn-sm" href="${getJobDownloadUrl(done.id, f.name)}" download="${escapeHtml(f.name)}">Unduh ${escapeHtml(f.name)}</a>` : ''}
          </div>
        `
        out.querySelector('#pet-copy').addEventListener('click', async () => {
          if (await copyText(done.meta.text)) showToast('Teks disalin.', 'success')
        })
      } else if (f) {
        out.innerHTML = `<div class="notice success">Berhasil mengekstrak ${done.meta?.images || 0} gambar.</div><a class="btn btn-sm btn-primary" href="${getJobDownloadUrl(done.id, f.name)}" download="${escapeHtml(f.name)}">Unduh ZIP</a>`
      }
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
