export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, openJobDrawer, prefillFiles } = ctx
  let files = [...prefillFiles]
  let mode = 'trim'
  let objUrl = null

  root.innerHTML = `
    <div class="panel">
      <div class="tabs">
        <button type="button" class="tab-btn active" data-tab="trim">Potong Audio</button>
        <button type="button" class="tab-btn" data-tab="merge">Gabung Audio</button>
      </div>
      <div id="atm-dz"></div>
      <div id="atm-trim-opts" style="margin-top:12px">
        <audio id="atm-player" controls class="hidden" style="width:100%;margin-bottom:10px"></audio>
        <div class="grid-3">
          <div class="field"><label for="atm-start">Mulai (detik)</label><input id="atm-start" type="number" step="0.1" min="0" class="input" value="0"></div>
          <div class="field"><label for="atm-end">Akhir (detik, 0 = selesai)</label><input id="atm-end" type="number" step="0.1" min="0" class="input" value="0"></div>
          <div class="field"><label for="atm-fade">Fade In/Out (detik)</label><input id="atm-fade" type="number" step="0.2" min="0" max="5" class="input" value="0"></div>
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="atm-run" style="margin-top:8px">Proses Audio</button>
    </div>
  `

  const player = root.querySelector('#atm-player')
  const dz = createDropzone({
    accept: ['.mp3', '.wav', '.flac', '.m4a', '.ogg', '.opus'],
    multiple: true,
    reorderable: true,
    initialFiles: files,
    label: 'Pilih 1 file (potong) atau 2+ file (gabung)',
    onChange: (next) => {
      files = next
      if (objUrl) URL.revokeObjectURL(objUrl)
      if (files[0] && mode === 'trim') {
        objUrl = URL.createObjectURL(files[0])
        player.src = objUrl
        player.classList.remove('hidden')
      } else {
        player.classList.add('hidden')
      }
    },
  })
  root.querySelector('#atm-dz').appendChild(dz.el)

  root.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.tab
      root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === btn))
      root.querySelector('#atm-trim-opts').classList.toggle('hidden', mode !== 'trim')
    })
  })

  root.querySelector('#atm-run').addEventListener('click', async (e) => {
    if (!files.length) return showToast('Pilih file audio dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      await submitJobFiles({
        toolId: 'audio-trim-merge',
        files,
        options: {
          mode,
          start: Number(root.querySelector('#atm-start').value) || 0,
          end: Number(root.querySelector('#atm-end').value) || 0,
          fade: Number(root.querySelector('#atm-fade').value) || 0,
        },
      })
      showToast('Proses audio masuk antrean.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })

  return () => { if (objUrl) URL.revokeObjectURL(objUrl) }
}
