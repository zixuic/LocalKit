export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="vconv-dz"></div>
      <div class="grid-2" style="margin-top:12px">
        <div class="field">
          <label for="vconv-fmt">Format Tujuan</label>
          <select id="vconv-fmt" class="select">
            <option value="mp4">MP4 (H.264 + AAC)</option>
            <option value="mkv">MKV</option>
            <option value="webm">WEBM (VP9 + Opus)</option>
            <option value="mov">MOV</option>
            <option value="avi">AVI</option>
          </select>
        </div>
        <div class="field" style="justify-content:center">
          <label class="checkbox-row"><input type="checkbox" id="vconv-mute"><span>Hapus audio (bisukan video)</span></label>
          <label class="checkbox-row"><input type="checkbox" id="vconv-strip" checked><span>Bersihkan metadata</span></label>
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="vconv-run">Konversi Video</button>
    </div>
  `

  const dz = createDropzone({
    accept: ['.mp4', '.mkv', '.webm', '.mov', '.avi', '.flv', '.mpeg'],
    initialFiles: file ? [file] : [],
    label: 'Pilih video untuk dikonversi',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#vconv-dz').appendChild(dz.el)

  root.querySelector('#vconv-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih file video dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      await submitJobFiles({
        toolId: 'video-convert',
        files: [file],
        options: {
          format: root.querySelector('#vconv-fmt').value,
          mute: root.querySelector('#vconv-mute').checked,
          stripMeta: root.querySelector('#vconv-strip').checked,
        },
      })
      showToast('Konversi video masuk antrean.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
