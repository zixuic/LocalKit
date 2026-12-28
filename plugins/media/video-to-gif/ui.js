export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="gif-dz"></div>
      <div class="grid-3" style="margin-top:12px">
        <div class="field"><label for="gif-start">Mulai (detik)</label><input id="gif-start" type="number" step="0.5" min="0" class="input" value="0"></div>
        <div class="field"><label for="gif-dur">Durasi (detik, maks 30)</label><input id="gif-dur" type="number" step="0.5" min="0.5" max="30" class="input" value="5"></div>
        <div class="field"><label for="gif-fmt">Format</label><select id="gif-fmt" class="select"><option value="gif">GIF (Palettegen)</option><option value="webp">WebP Animasi (Lebih Ringan)</option></select></div>
        <div class="field"><label for="gif-fps">FPS</label><input id="gif-fps" type="number" min="5" max="24" class="input" value="12"></div>
        <div class="field"><label for="gif-width">Lebar (px)</label><input id="gif-width" type="number" min="160" max="800" class="input" value="480"></div>
      </div>
      <button type="button" class="btn btn-primary" id="gif-run">Buat Animasi</button>
    </div>
  `

  const dz = createDropzone({
    accept: ['.mp4', '.mkv', '.webm', '.mov', '.avi'],
    initialFiles: file ? [file] : [],
    label: 'Pilih video untuk dijadikan GIF / WebP',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#gif-dz').appendChild(dz.el)

  root.querySelector('#gif-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih file video dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      await submitJobFiles({
        toolId: 'video-to-gif',
        files: [file],
        options: {
          start: Number(root.querySelector('#gif-start').value) || 0,
          duration: Number(root.querySelector('#gif-dur').value) || 5,
          fps: Number(root.querySelector('#gif-fps').value) || 12,
          width: Number(root.querySelector('#gif-width').value) || 480,
          format: root.querySelector('#gif-fmt').value,
        },
      })
      showToast('Pembuatan animasi masuk antrean.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
