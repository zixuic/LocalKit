export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="an-dz"></div>
      <div class="grid-2" style="margin-top:12px">
        <div class="field">
          <label for="an-lufs">Target Loudness</label>
          <select id="an-lufs" class="select">
            <option value="-14">-14 LUFS (YouTube / Spotify)</option>
            <option value="-16" selected>-16 LUFS (Podcast / Standar)</option>
            <option value="-23">-23 LUFS (Broadcast TV)</option>
          </select>
        </div>
        <div class="field" style="justify-content:center">
          <label class="checkbox-row">
            <input type="checkbox" id="an-silence">
            <span>Potong bagian hening (&gt; 0.7 detik di bawah -40 dB)</span>
          </label>
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="an-run">Normalisasi Audio</button>
    </div>
  `

  const dz = createDropzone({
    accept: ['.mp3', '.wav', '.flac', '.m4a', '.ogg', '.opus'],
    initialFiles: file ? [file] : [],
    label: 'Pilih file audio untuk dinormalisasi',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#an-dz').appendChild(dz.el)

  root.querySelector('#an-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih file audio dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      await submitJobFiles({
        toolId: 'audio-normalize',
        files: [file],
        options: {
          lufs: Number(root.querySelector('#an-lufs').value),
          trimSilence: root.querySelector('#an-silence').checked,
        },
      })
      showToast('Normalisasi audio masuk antrean.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
