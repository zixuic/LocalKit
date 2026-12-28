export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, openJobDrawer, prefillFiles } = ctx
  let files = [...prefillFiles]

  root.innerHTML = `
    <div class="panel">
      <div id="itp-dz"></div>
      <div class="grid-3" style="margin-top:12px">
        <div class="field">
          <label for="itp-size">Ukuran Kertas</label>
          <select id="itp-size" class="select">
            <option value="a4" selected>A4</option>
            <option value="letter">Letter</option>
            <option value="fit">Sesuai Ukuran Gambar</option>
          </select>
        </div>
        <div class="field">
          <label for="itp-ori">Orientasi</label>
          <select id="itp-ori" class="select">
            <option value="portrait">Portrait (Tegak)</option>
            <option value="landscape">Landscape (Mendatar)</option>
          </select>
        </div>
        <div class="field">
          <label for="itp-margin">Margin (pt)</label>
          <input id="itp-margin" type="number" class="input" min="0" max="72" value="24">
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="itp-run">Buat PDF</button>
    </div>
  `

  const dz = createDropzone({
    accept: ['.png', '.jpg', '.jpeg', '.webp', '.bmp'],
    multiple: true,
    reorderable: true,
    initialFiles: files,
    label: 'Pilih satu atau banyak gambar (panah ↑↓ untuk urutan)',
    onChange: (next) => { files = next },
  })
  root.querySelector('#itp-dz').appendChild(dz.el)

  root.querySelector('#itp-run').addEventListener('click', async (e) => {
    if (!files.length) return showToast('Pilih gambar dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      await submitJobFiles({
        toolId: 'images-to-pdf',
        files,
        options: {
          pageSize: root.querySelector('#itp-size').value,
          orientation: root.querySelector('#itp-ori').value,
          margin: Number(root.querySelector('#itp-margin').value) || 0,
        },
      })
      showToast('Pembuatan PDF masuk antrean.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
