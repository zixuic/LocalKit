export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null
  let objUrl = null

  root.innerHTML = `
    <div class="panel">
      <div id="vt-dz"></div>
      <div id="vt-player-wrap" class="hidden" style="margin-top:12px">
        <video id="vt-video" class="preview-media" controls style="width:100%"></video>
        <div class="btn-row" style="margin-top:8px">
          <button type="button" class="btn btn-sm" id="vt-mark-start">Set Mulai dari Posisi</button>
          <button type="button" class="btn btn-sm" id="vt-mark-end">Set Akhir dari Posisi</button>
        </div>
      </div>
      <div class="grid-2" style="margin-top:12px">
        <div class="field">
          <label for="vt-start">Mulai (detik)</label>
          <input id="vt-start" type="number" step="0.1" min="0" class="input" value="0">
        </div>
        <div class="field">
          <label for="vt-end">Akhir (detik, 0 = sampai selesai)</label>
          <input id="vt-end" type="number" step="0.1" min="0" class="input" value="0">
        </div>
      </div>
      <label class="checkbox-row" style="margin-bottom:12px">
        <input type="checkbox" id="vt-accurate">
        <span>Mode akurat frame (re-encode ke MP4 H.264 — lebih lambat dari Stream Copy)</span>
      </label>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="vt-run">Potong Video</button>
      </div>
    </div>
  `

  const videoEl = root.querySelector('#vt-video')
  const wrapEl = root.querySelector('#vt-player-wrap')
  function loadPreview(f) {
    if (objUrl) URL.revokeObjectURL(objUrl)
    objUrl = null
    if (!f) { wrapEl.classList.add('hidden'); return }
    objUrl = URL.createObjectURL(f)
    videoEl.src = objUrl
    wrapEl.classList.remove('hidden')
  }

  const dz = createDropzone({
    accept: ['.mp4', '.mkv', '.webm', '.mov', '.avi'],
    initialFiles: file ? [file] : [],
    label: 'Pilih video untuk dipotong',
    onChange: (files) => {
      file = files[0] || null
      loadPreview(file)
    },
  })
  root.querySelector('#vt-dz').appendChild(dz.el)
  if (file) loadPreview(file)

  root.querySelector('#vt-mark-start').addEventListener('click', () => {
    root.querySelector('#vt-start').value = videoEl.currentTime.toFixed(1)
  })
  root.querySelector('#vt-mark-end').addEventListener('click', () => {
    root.querySelector('#vt-end').value = videoEl.currentTime.toFixed(1)
  })
  root.querySelector('#vt-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih video dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      await submitJobFiles({
        toolId: 'video-trim-cut',
        files: [file],
        options: {
          start: Number(root.querySelector('#vt-start').value) || 0,
          end: Number(root.querySelector('#vt-end').value) || 0,
          accurate: root.querySelector('#vt-accurate').checked,
        },
      })
      showToast('Video masuk antrean pemotongan.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })

  return () => { if (objUrl) URL.revokeObjectURL(objUrl) }
}
