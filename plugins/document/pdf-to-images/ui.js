export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="pti-dz"></div>
      <div class="grid-2" style="margin-top:12px">
        <div class="field">
          <label for="pti-fmt">Format Gambar</label>
          <select id="pti-fmt" class="select">
            <option value="png">PNG (Tajam untuk teks)</option>
            <option value="jpg">JPG (Ukuran kecil)</option>
          </select>
        </div>
        <div class="field">
          <label for="pti-dpi">Resolusi (DPI)</label>
          <select id="pti-dpi" class="select">
            <option value="72">72 DPI (Preview cepat)</option>
            <option value="150" selected>150 DPI (Seimbang)</option>
            <option value="200">200 DPI (Jernih)</option>
            <option value="300">300 DPI (Cetak)</option>
          </select>
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="pti-run">Render ke Gambar</button>
    </div>
  `

  const dz = createDropzone({
    accept: ['.pdf'],
    initialFiles: file ? [file] : [],
    label: 'Pilih file PDF',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#pti-dz').appendChild(dz.el)

  root.querySelector('#pti-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih file PDF dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      await submitJobFiles({
        toolId: 'pdf-to-images',
        files: [file],
        options: {
          format: root.querySelector('#pti-fmt').value,
          dpi: Number(root.querySelector('#pti-dpi').value),
        },
      })
      showToast('Render PDF masuk antrean.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
