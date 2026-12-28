import { formatBytes } from '/js/api.js'

export function mount(root, ctx) {
  const { createDropzone, escapeHtml, showToast, submitJobFiles, waitForJob, getJobDownloadUrl, openJobDrawer, prefillFiles } = ctx
  let files = [...prefillFiles]
  let mode = 'create'

  root.innerHTML = `
    <div class="panel">
      <div class="tabs">
        <button type="button" class="tab-btn active" data-tab="create">Buat ZIP</button>
        <button type="button" class="tab-btn" data-tab="extract">Ekstrak / Lihat Isi ZIP</button>
      </div>
      <div id="zip-dz"></div>
      <div id="zip-create-opts" class="grid-2" style="margin-top:12px">
        <div class="field">
          <label for="zip-name">Nama File ZIP</label>
          <input id="zip-name" class="input" value="arsip.zip">
        </div>
        <div class="field">
          <label for="zip-level">Level Kompresi (0–9)</label>
          <input id="zip-level" type="number" class="input" min="0" max="9" value="6">
        </div>
      </div>
      <div class="btn-row" style="margin-top:10px">
        <button type="button" class="btn btn-primary" id="zip-run">Proses</button>
      </div>
    </div>
    <div class="panel hidden" id="zip-out"></div>
  `

  const dz = createDropzone({
    multiple: true,
    initialFiles: files,
    label: 'Pilih satu atau beberapa file',
    onChange: (next) => { files = next },
  })
  root.querySelector('#zip-dz').appendChild(dz.el)

  root.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.tab
      root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === btn))
      root.querySelector('#zip-create-opts').classList.toggle('hidden', mode !== 'create')
    })
  })

  root.querySelector('#zip-run').addEventListener('click', async (e) => {
    if (!files.length) return showToast('Pilih file terlebih dahulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const options =
        mode === 'create'
          ? { mode: 'create', name: root.querySelector('#zip-name').value, level: Number(root.querySelector('#zip-level').value) }
          : { mode: 'extract' }
      const job = await submitJobFiles({ toolId: 'archive-zip', files, options })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const out = root.querySelector('#zip-out')
      out.classList.remove('hidden')
      out.innerHTML = `
        <div class="panel-title">Hasil (${done.files.length} file)</div>
        <div class="job-files">
          ${done.files
            .map(
              (f) => `<a class="job-file-link" href="${getJobDownloadUrl(done.id, f.name)}" download="${escapeHtml(f.displayName || f.name)}">
                <span>${escapeHtml(f.displayName || f.name)}</span>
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
