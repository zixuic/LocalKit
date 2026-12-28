export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, waitForJob, getJobDownloadUrl, escapeHtml, openJobDrawer, prefillFiles } = ctx
  let files = [...prefillFiles]

  root.innerHTML = `
    <div class="panel">
      <div id="wm-dz"></div>
      <div class="grid-3" style="margin-top:12px">
        <div class="field"><label for="wm-text">Teks Watermark</label><input id="wm-text" class="input" value="© LocalKit"></div>
        <div class="field">
          <label for="wm-pos">Posisi</label>
          <select id="wm-pos" class="select">
            <option value="bottom-right">Kanan Bawah</option>
            <option value="bottom-left">Kiri Bawah</option>
            <option value="center">Tengah</option>
            <option value="top-right">Kanan Atas</option>
            <option value="top-left">Kiri Atas</option>
            <option value="tiled">Tiled (Berulang)</option>
          </select>
        </div>
        <div class="field"><label for="wm-color">Warna</label><input id="wm-color" type="color" class="input" style="height:38px;padding:3px" value="#ffffff"></div>
        <div class="field"><label for="wm-size">Ukuran Font (px)</label><input id="wm-size" type="number" class="input" min="12" max="200" value="36"></div>
        <div class="field"><label for="wm-op">Opasitas: <span id="wm-op-v">50</span>%</label><input id="wm-op" type="range" min="10" max="100" value="50"></div>
      </div>
      <button type="button" class="btn btn-primary" id="wm-run">Terapkan Watermark</button>
    </div>
    <div class="panel hidden" id="wm-out"></div>
  `

  const op = root.querySelector('#wm-op')
  op.addEventListener('input', () => { root.querySelector('#wm-op-v').textContent = op.value })

  const dz = createDropzone({
    accept: ['.png', '.jpg', '.jpeg', '.webp'],
    multiple: true,
    initialFiles: files,
    label: 'Pilih satu atau banyak gambar',
    onChange: (next) => { files = next },
  })
  root.querySelector('#wm-dz').appendChild(dz.el)

  root.querySelector('#wm-run').addEventListener('click', async (e) => {
    if (!files.length) return showToast('Pilih gambar dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const job = await submitJobFiles({
        toolId: 'image-watermark',
        files,
        options: {
          text: root.querySelector('#wm-text').value,
          position: root.querySelector('#wm-pos').value,
          color: root.querySelector('#wm-color').value,
          fontSize: Number(root.querySelector('#wm-size').value) || 36,
          opacity: Number(op.value),
        },
      })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const f = done.files[0]
      if (f) {
        const out = root.querySelector('#wm-out')
        out.classList.remove('hidden')
        const url = getJobDownloadUrl(done.id, f.name)
        out.innerHTML = `<div class="panel-title">Hasil Watermark</div>${f.name.endsWith('.png') ? `<img src="${url}" alt="Pratinjau hasil watermark" style="max-width:100%;max-height:300px;border:1px solid var(--border);border-radius:6px;margin-bottom:10px;display:block">` : ''}<a class="btn btn-sm btn-primary" href="${url}" download="${escapeHtml(f.displayName || f.name)}">Unduh ${escapeHtml(f.name)}</a>`
      }
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
