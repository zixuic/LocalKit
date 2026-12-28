import { formatBytes } from '/js/api.js'

export function mount(root, ctx) {
  const { createDropzone, escapeHtml, showToast, submitJobFiles, waitForJob, getJobDownloadUrl, openJobDrawer, prefillFiles } = ctx
  let files = [...prefillFiles]

  root.innerHTML = `
    <div class="panel">
      <div id="icc-dz"></div>
      <div class="grid-2" style="margin-top:12px">
        <div class="field">
          <label for="icc-fmt">Format Output</label>
          <select id="icc-fmt" class="select">
            <option value="webp" selected>WEBP (Ukuran terkecil &amp; tajam)</option>
            <option value="jpg">JPG</option>
            <option value="png">PNG (Lossless)</option>
            <option value="bmp">BMP</option>
            <option value="tiff">TIFF</option>
          </select>
        </div>
        <div class="field">
          <label for="icc-q">Kualitas: <span id="icc-qv">82</span>%</label>
          <input id="icc-q" type="range" min="10" max="100" value="82">
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="icc-run">Konversi &amp; Kompres</button>
    </div>
    <div class="panel hidden" id="icc-out"></div>
  `

  const qEl = root.querySelector('#icc-q')
  qEl.addEventListener('input', () => { root.querySelector('#icc-qv').textContent = qEl.value })

  const dz = createDropzone({
    accept: ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.bmp', '.tiff'],
    multiple: true,
    initialFiles: files,
    label: 'Pilih satu atau banyak gambar',
    onChange: (next) => { files = next },
  })
  root.querySelector('#icc-dz').appendChild(dz.el)

  root.querySelector('#icc-run').addEventListener('click', async (e) => {
    if (!files.length) return showToast('Pilih gambar dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const job = await submitJobFiles({
        toolId: 'image-convert-compress',
        files,
        options: { format: root.querySelector('#icc-fmt').value, quality: Number(qEl.value) },
      })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const f = done.files[0]
      const out = root.querySelector('#icc-out')
      out.classList.remove('hidden')
      const pct = done.meta.inputSize > 0 ? Math.round((1 - done.meta.outputSize / done.meta.inputSize) * 100) : 0
      out.innerHTML = `
        <div class="panel-title">Selesai (${done.meta.count} gambar)</div>
        <div class="notice success">Total ukuran: ${formatBytes(done.meta.inputSize)} &rarr; ${formatBytes(done.meta.outputSize)} (${pct >= 0 ? `hemat ${pct}%` : `+${-pct}%`})</div>
        ${f ? `<a class="btn btn-sm btn-primary" href="${getJobDownloadUrl(done.id, f.name)}" download="${escapeHtml(f.displayName || f.name)}">Unduh ${escapeHtml(f.name)}</a>` : ''}
      `
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
