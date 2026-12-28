export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="vc-dz"></div>
      <div class="grid-2" style="margin-top:12px">
        <div class="field">
          <label for="vc-crf">Preset Kualitas (CRF)</label>
          <select id="vc-crf" class="select">
            <option value="22">Tinggi (CRF 22 — ukuran sedang)</option>
            <option value="26" selected>Seimbang (CRF 26 — direkomendasikan)</option>
            <option value="30">Kecil (CRF 30 — hemat kuota/WA)</option>
            <option value="33">Ekstra Kecil (CRF 33)</option>
          </select>
        </div>
        <div class="field">
          <label for="vc-height">Batas Resolusi</label>
          <select id="vc-height" class="select">
            <option value="0">Asli</option>
            <option value="1080">Maks. 1080p</option>
            <option value="720" selected>Maks. 720p</option>
            <option value="480">Maks. 480p</option>
          </select>
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="vc-run">Kompres Video</button>
    </div>
  `

  const dz = createDropzone({
    accept: ['.mp4', '.mkv', '.webm', '.mov', '.avi'],
    initialFiles: file ? [file] : [],
    label: 'Pilih video untuk dikompres',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#vc-dz').appendChild(dz.el)

  root.querySelector('#vc-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih file video dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      await submitJobFiles({
        toolId: 'video-compress',
        files: [file],
        options: {
          crf: Number(root.querySelector('#vc-crf').value),
          maxHeight: Number(root.querySelector('#vc-height').value),
        },
      })
      showToast('Video masuk antrean kompresi.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
