export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, openJobDrawer, prefillFiles } = ctx
  let files = [...prefillFiles]
  let mode = 'merge'

  root.innerHTML = `
    <div class="panel">
      <div class="tabs">
        <button type="button" class="tab-btn active" data-tab="merge">Gabung PDF</button>
        <button type="button" class="tab-btn" data-tab="extract">Ekstrak Rentang Halaman</button>
        <button type="button" class="tab-btn" data-tab="split-each">Pisah Tiap Halaman (ZIP)</button>
      </div>
      <div id="pms-dz"></div>
      <div id="pms-range-wrap" class="field hidden" style="margin-top:12px">
        <label for="pms-ranges">Rentang Halaman (contoh: 1-3, 5, 8-10)</label>
        <input id="pms-ranges" class="input" placeholder="1-3, 5">
      </div>
      <button type="button" class="btn btn-primary" id="pms-run" style="margin-top:12px">Proses PDF</button>
    </div>
  `

  const dz = createDropzone({
    accept: ['.pdf'],
    multiple: true,
    reorderable: true,
    initialFiles: files,
    label: 'Pilih file PDF (gunakan panah ↑↓ untuk mengatur urutan)',
    onChange: (next) => { files = next },
  })
  root.querySelector('#pms-dz').appendChild(dz.el)

  root.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.tab
      root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === btn))
      root.querySelector('#pms-range-wrap').classList.toggle('hidden', mode !== 'extract')
    })
  })

  root.querySelector('#pms-run').addEventListener('click', async (e) => {
    if (!files.length) return showToast('Pilih file PDF dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      await submitJobFiles({
        toolId: 'pdf-merge-split',
        files,
        options: { mode, ranges: root.querySelector('#pms-ranges').value },
      })
      showToast('Tugas PDF masuk antrean.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
