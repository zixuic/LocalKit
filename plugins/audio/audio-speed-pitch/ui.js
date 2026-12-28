export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="asp-dz"></div>
      <div class="grid-3" style="margin-top:12px">
        <div class="field">
          <label for="asp-speed">Kecepatan: <span id="asp-speed-v">1.0</span>x</label>
          <input id="asp-speed" type="range" min="0.5" max="2.0" step="0.05" value="1.0">
        </div>
        <div class="field">
          <label for="asp-pitch">Pitch: <span id="asp-pitch-v">0</span> semitone</label>
          <input id="asp-pitch" type="range" min="-12" max="12" step="1" value="0">
        </div>
        <div class="field">
          <label for="asp-vol">Volume: <span id="asp-vol-v">0</span> dB</label>
          <input id="asp-vol" type="range" min="-20" max="20" step="1" value="0">
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="asp-run">Terapkan Efek</button>
    </div>
  `

  const dz = createDropzone({
    accept: ['.mp3', '.wav', '.flac', '.m4a', '.ogg', '.opus'],
    initialFiles: file ? [file] : [],
    label: 'Pilih file audio',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#asp-dz').appendChild(dz.el)

  const sp = root.querySelector('#asp-speed')
  const pi = root.querySelector('#asp-pitch')
  const vo = root.querySelector('#asp-vol')
  sp.addEventListener('input', () => { root.querySelector('#asp-speed-v').textContent = sp.value })
  pi.addEventListener('input', () => { root.querySelector('#asp-pitch-v').textContent = pi.value })
  vo.addEventListener('input', () => { root.querySelector('#asp-vol-v').textContent = vo.value })

  root.querySelector('#asp-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih file audio dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      await submitJobFiles({
        toolId: 'audio-speed-pitch',
        files: [file],
        options: { speed: Number(sp.value), pitch: Number(pi.value), volumeDb: Number(vo.value) },
      })
      showToast('Audio masuk antrean pemrosesan.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
