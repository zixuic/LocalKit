export function mount(root, ctx) {
  const { status, escapeHtml, showToast, submitJobJson, waitForJob, getJobDownloadUrl, openJobDrawer } = ctx
  const voices = status?.voices || []
  const caps = status?.capabilities || {}

  root.innerHTML = `
    <div class="panel">
      <div class="field">
        <label for="tts-text">Teks untuk Dibacakan</label>
        <textarea id="tts-text" class="textarea prose" style="min-height:150px" placeholder="Ketik naskah atau paragraf di sini...">Halo! Selamat datang di LocalKit, web toolkit serbaguna tanpa iklan yang berjalan lokal.</textarea>
      </div>
      <div class="grid-3">
        <div class="field">
          <label for="tts-engine">Engine</label>
          <select id="tts-engine" class="select">
            <option value="auto">Otomatis (Terbaik Tersedia)</option>
            ${caps.piper ? '<option value="piper">Piper Neural TTS</option>' : ''}
            ${caps.sapi ? '<option value="sapi">Windows SAPI5</option>' : ''}
            ${caps.espeak ? '<option value="espeak">eSpeak-NG</option>' : ''}
          </select>
        </div>
        <div class="field">
          <label for="tts-voice">Suara</label>
          <select id="tts-voice" class="select">
            <option value="">Default Sistem</option>
            ${voices.map((v) => `<option value="${escapeHtml(v.id)}">${escapeHtml(v.name)} [${escapeHtml(v.culture)}]</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="tts-format">Format Output</label>
          <select id="tts-format" class="select">
            <option value="mp3">MP3 (Ringan)</option>
            <option value="wav">WAV (Lossless)</option>
          </select>
        </div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label for="tts-rate">Kecepatan: <span id="tts-rate-val">0</span></label>
          <input id="tts-rate" type="range" min="-6" max="6" value="0">
        </div>
        <div class="field">
          <label for="tts-vol">Volume: <span id="tts-vol-val">100</span>%</label>
          <input id="tts-vol" type="range" min="10" max="100" value="100">
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="tts-run">Buat Audio</button>
    </div>
    <div class="panel hidden" id="tts-out"></div>
  `

  const rateEl = root.querySelector('#tts-rate')
  const volEl = root.querySelector('#tts-vol')
  rateEl.addEventListener('input', () => { root.querySelector('#tts-rate-val').textContent = rateEl.value })
  volEl.addEventListener('input', () => { root.querySelector('#tts-vol-val').textContent = volEl.value })

  root.querySelector('#tts-run').addEventListener('click', async (e) => {
    const text = root.querySelector('#tts-text').value.trim()
    if (!text) return showToast('Masukkan teks terlebih dahulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const job = await submitJobJson({
        toolId: 'audio-tts',
        options: {
          text,
          engine: root.querySelector('#tts-engine').value,
          voice: root.querySelector('#tts-voice').value,
          format: root.querySelector('#tts-format').value,
          rate: Number(rateEl.value),
          volume: Number(volEl.value),
        },
      })
      openJobDrawer()
      const done = await waitForJob(job.id)
      const f = done.files[0]
      if (f) {
        const url = getJobDownloadUrl(done.id, f.name)
        const out = root.querySelector('#tts-out')
        out.classList.remove('hidden')
        out.innerHTML = `
          <div class="panel-title">Hasil Audio (${escapeHtml(done.meta?.engine || '')})</div>
          <audio controls src="${url}" style="width:100%;margin-bottom:10px"></audio>
          <a class="btn btn-sm btn-primary" href="${url}" download="${escapeHtml(f.displayName || f.name)}">Unduh ${escapeHtml(f.name)}</a>
        `
      }
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
