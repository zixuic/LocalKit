import { formatBytes, formatDuration } from '/js/api.js'

export function mount(root, ctx) {
  const { createDropzone, escapeHtml, showToast, submitJobFiles, waitForJob, getJobDownloadUrl, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="mi-dz"></div>
      <div class="btn-row" style="margin-top:12px">
        <button type="button" class="btn btn-primary" id="mi-run">Periksa Metadata</button>
      </div>
    </div>
    <div class="panel hidden" id="mi-out"></div>
  `

  const dz = createDropzone({
    accept: ['.mp4', '.mkv', '.webm', '.mov', '.avi', '.mp3', '.wav', '.flac', '.m4a', '.ogg', '.opus'],
    initialFiles: file ? [file] : [],
    label: 'Pilih file video atau audio untuk diinspeksi',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#mi-dz').appendChild(dz.el)

  root.querySelector('#mi-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih file media dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const job = await submitJobFiles({ toolId: 'media-inspect', files: [file] })
      const done = await waitForJob(job.id)
      const s = done.meta.summary
      const out = root.querySelector('#mi-out')
      out.classList.remove('hidden')
      out.innerHTML = `
        <div class="panel-title">Ringkasan Media</div>
        <div class="grid-3" style="margin-bottom:12px">
          <div><div class="field-hint">Format</div><strong>${escapeHtml(s.format)}</strong></div>
          <div><div class="field-hint">Durasi</div><strong>${formatDuration(s.duration)}</strong></div>
          <div><div class="field-hint">Ukuran / Bitrate</div><strong>${formatBytes(s.size)} · ${Math.round(s.bitrate / 1000)} kbps</strong></div>
        </div>
        <div class="data-table-wrap" style="margin-bottom:12px">
          <table class="data-table">
            <thead><tr><th>Stream</th><th>Codec</th><th>Detail</th></tr></thead>
            <tbody>
              ${s.streams.map((st) => `<tr><td>${escapeHtml(st.type)}</td><td>${escapeHtml(st.codec)}</td><td>${escapeHtml(st.detail)}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
        ${done.files[0] ? `<a class="btn btn-sm" href="${getJobDownloadUrl(done.id, done.files[0].name)}" download="media-info.json">Unduh JSON Lengkap</a>` : ''}
      `
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
