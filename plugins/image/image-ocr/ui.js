import { copyText } from '/js/api.js'

export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, waitForJob, getJobDownloadUrl, escapeHtml, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="ocr-dz"></div>
      <div class="btn-row" style="margin-top:12px">
        <button type="button" class="btn btn-primary" id="ocr-run">Ekstrak Teks (OCR)</button>
      </div>
    </div>
    <div class="panel hidden" id="ocr-out"></div>
  `

  const dz = createDropzone({
    accept: ['.png', '.jpg', '.jpeg', '.webp', '.bmp'],
    initialFiles: file ? [file] : [],
    label: 'Pilih gambar / screenshot berisi teks',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#ocr-dz').appendChild(dz.el)

  root.querySelector('#ocr-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih gambar dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const job = await submitJobFiles({ toolId: 'image-ocr', files: [file] })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const out = root.querySelector('#ocr-out')
      out.classList.remove('hidden')
      const txt = done.meta?.text || ''
      const f = done.files[0]
      out.innerHTML = `
        <div class="panel-title">Hasil Ekstraksi (${done.meta?.lines || 0} baris)</div>
        <textarea class="textarea prose" style="min-height:180px;margin-bottom:10px" id="ocr-txt" readonly>${escapeHtml(txt)}</textarea>
        <div class="btn-row">
          <button type="button" class="btn btn-sm btn-primary" id="ocr-copy">Salin Teks</button>
          ${f ? `<a class="btn btn-sm" href="${getJobDownloadUrl(done.id, f.name)}" download="${escapeHtml(f.name)}">Unduh TXT</a>` : ''}
        </div>
      `
      out.querySelector('#ocr-copy').addEventListener('click', async () => {
        if (await copyText(txt)) showToast('Teks disalin.', 'success')
      })
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
