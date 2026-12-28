export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, waitForJob, getJobDownloadUrl, escapeHtml, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null
  let beforeUrl = null

  root.innerHTML = `
    <div class="panel">
      <div id="rbg-dz"></div>
      <div class="grid-3" style="margin-top:12px">
        <div class="field">
          <label for="rbg-model">Model ONNX</label>
          <select id="rbg-model" class="select">
            <option value="u2netp" selected>u2netp (Ringan &amp; Cepat — ~4.7 MB)</option>
            <option value="isnet-general-use">isnet-general-use (Detail lebih halus)</option>
            <option value="u2net">u2net (Klasik)</option>
          </select>
        </div>
        <div class="field">
          <label for="rbg-bgmode">Latar Belakang Baru</label>
          <select id="rbg-bgmode" class="select">
            <option value="transparent" selected>Transparan (PNG)</option>
            <option value="solid">Warna Solid</option>
          </select>
        </div>
        <div class="field hidden" id="rbg-color-wrap">
          <label for="rbg-color">Warna Latar</label>
          <input id="rbg-color" type="color" class="input" style="height:38px;padding:3px" value="#ffffff">
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="rbg-run">Hapus Background</button>
    </div>
    <div class="panel hidden" id="rbg-out"></div>
  `

  const bgMode = root.querySelector('#rbg-bgmode')
  bgMode.addEventListener('change', () => {
    root.querySelector('#rbg-color-wrap').classList.toggle('hidden', bgMode.value !== 'solid')
  })

  const dz = createDropzone({
    accept: ['.png', '.jpg', '.jpeg', '.webp'],
    initialFiles: file ? [file] : [],
    label: 'Pilih foto untuk dihapus latar belakangnya',
    onChange: (files) => {
      file = files[0] || null
      if (beforeUrl) URL.revokeObjectURL(beforeUrl)
      beforeUrl = file ? URL.createObjectURL(file) : null
    },
  })
  root.querySelector('#rbg-dz').appendChild(dz.el)
  if (file) beforeUrl = URL.createObjectURL(file)

  root.querySelector('#rbg-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih gambar dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const job = await submitJobFiles({
        toolId: 'image-remove-bg',
        files: [file],
        options: {
          model: root.querySelector('#rbg-model').value,
          bgMode: bgMode.value,
          bgColor: root.querySelector('#rbg-color').value,
        },
      })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const f = done.files[0]
      if (f) {
        const afterUrl = getJobDownloadUrl(done.id, f.name)
        const out = root.querySelector('#rbg-out')
        out.classList.remove('hidden')
        out.innerHTML = `
          <div class="panel-title">Perbandingan Sebelum &amp; Sesudah</div>
          <div class="compare-grid" style="margin-bottom:12px">
            <div class="compare-card"><div class="field-hint" style="margin-bottom:6px">Sebelum</div>${beforeUrl ? `<img src="${beforeUrl}" alt="sebelum">` : ''}</div>
            <div class="compare-card"><div class="field-hint" style="margin-bottom:6px">Sesudah</div><img src="${afterUrl}" alt="sesudah"></div>
          </div>
          <a class="btn btn-sm btn-primary" href="${afterUrl}" download="${escapeHtml(f.displayName || f.name)}">Unduh PNG</a>
        `
      }
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })

  return () => { if (beforeUrl) URL.revokeObjectURL(beforeUrl) }
}
