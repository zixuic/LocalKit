export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, openJobDrawer, prefillFiles } = ctx
  let files = [...prefillFiles]

  root.innerHTML = `
    <div class="panel">
      <div id="vm-dz"></div>
      <div class="grid-2" style="margin-top:12px">
        <div class="field">
          <label for="vm-mode">Mode Penggabungan</label>
          <select id="vm-mode" class="select">
            <option value="fast">Cepat (codec &amp; resolusi sama)</option>
            <option value="normalize">Normalize Resolusi (aman beda sumber, video saja)</option>
          </select>
        </div>
        <div class="field hidden" id="vm-res-wrap">
          <label for="vm-res">Resolusi Target</label>
          <select id="vm-res" class="select">
            <option value="1280x720">1280×720 (HD)</option>
            <option value="1920x1080">1920×1080 (Full HD)</option>
            <option value="854x480">854×480 (SD)</option>
          </select>
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="vm-run">Gabung Video</button>
    </div>
  `

  const dz = createDropzone({
    accept: ['.mp4', '.mkv', '.webm', '.mov'],
    multiple: true,
    reorderable: true,
    initialFiles: files,
    label: 'Pilih 2+ video (gunakan panah ↑↓ untuk mengatur urutan)',
    onChange: (next) => { files = next },
  })
  root.querySelector('#vm-dz').appendChild(dz.el)

  const modeEl = root.querySelector('#vm-mode')
  modeEl.addEventListener('change', () => {
    root.querySelector('#vm-res-wrap').classList.toggle('hidden', modeEl.value !== 'normalize')
  })

  root.querySelector('#vm-run').addEventListener('click', async (e) => {
    if (files.length < 2) return showToast('Pilih minimal 2 file video.', 'error')
    const [width, height] = root.querySelector('#vm-res').value.split('x').map(Number)
    const btn = e.currentTarget
    btn.disabled = true
    try {
      await submitJobFiles({
        toolId: 'video-merge',
        files,
        options: { mode: modeEl.value, width, height },
      })
      showToast('Penggabungan video masuk antrean.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
