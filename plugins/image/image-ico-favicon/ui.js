import { formatBytes } from '/js/api.js'

export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, waitForJob, getJobDownloadUrl, escapeHtml, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="ico-dz"></div>
      <div class="btn-row" style="margin-top:12px">
        <button type="button" class="btn btn-primary" id="ico-run">Buat Favicon &amp; ICO</button>
      </div>
    </div>
    <div class="panel hidden" id="ico-out"></div>
  `

  const dz = createDropzone({
    accept: ['.png', '.jpg', '.jpeg', '.webp'],
    initialFiles: file ? [file] : [],
    label: 'Pilih gambar logo (disarankan rasio 1:1)',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#ico-dz').appendChild(dz.el)

  root.querySelector('#ico-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih gambar dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const job = await submitJobFiles({ toolId: 'image-ico-favicon', files: [file] })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const out = root.querySelector('#ico-out')
      out.classList.remove('hidden')
      out.innerHTML = `
        <div class="panel-title">Paket Favicon Siap</div>
        <div class="job-files">
          ${done.files
            .map(
              (f) => `<a class="job-file-link" href="${getJobDownloadUrl(done.id, f.name)}" download="${escapeHtml(f.name)}">
                <span>${escapeHtml(f.name)}</span>
                <span class="file-size">${formatBytes(f.size)}</span>
              </a>`
            )
            .join('')}
        </div>
      `
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
