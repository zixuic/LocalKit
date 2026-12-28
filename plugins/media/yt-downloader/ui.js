import { apiPostJson, formatDuration } from '/js/api.js'

export function mount(root, ctx) {
  const { escapeHtml, showToast, submitJobJson, openJobDrawer } = ctx

  root.innerHTML = `
    <div class="panel">
      <div class="field">
        <label for="yt-url">Tautan Video / Audio Publik</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input id="yt-url" class="input" style="flex:1;min-width:220px" placeholder="https://www.youtube.com/watch?v=...">
          <button type="button" class="btn" id="yt-probe">Cek Info</button>
        </div>
        <span class="field-hint">Hanya gunakan untuk konten yang Anda miliki haknya atau diizinkan untuk diunduh.</span>
      </div>

      <div id="yt-info" class="notice hidden"></div>

      <div class="grid-3">
        <div class="field">
          <label for="yt-mode">Mode</label>
          <select id="yt-mode" class="select">
            <option value="video">Video</option>
            <option value="audio">Audio saja</option>
          </select>
        </div>
        <div class="field">
          <label for="yt-format">Format</label>
          <select id="yt-format" class="select"></select>
        </div>
        <div class="field">
          <label for="yt-quality">Kualitas Maksimum</label>
          <select id="yt-quality" class="select"></select>
        </div>
      </div>

      <label class="checkbox-row" id="yt-sub-wrap" style="margin-bottom:12px">
        <input type="checkbox" id="yt-subs">
        <span>Sertakan subtitle (ID/EN jika tersedia)</span>
      </label>

      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="yt-go">Mulai Unduh</button>
      </div>
    </div>
  `

  const modeEl = root.querySelector('#yt-mode')
  const fmtEl = root.querySelector('#yt-format')
  const qualEl = root.querySelector('#yt-quality')
  const subWrap = root.querySelector('#yt-sub-wrap')

  function syncOptions() {
    if (modeEl.value === 'audio') {
      fmtEl.innerHTML = ['mp3', 'm4a', 'wav', 'flac'].map((f) => `<option value="${f}">${f.toUpperCase()}</option>`).join('')
      qualEl.innerHTML = ['128', '192', '256', '320'].map((q) => `<option value="${q}" ${q === '192' ? 'selected' : ''}>${q} kbps</option>`).join('')
      subWrap.classList.add('hidden')
    } else {
      fmtEl.innerHTML = ['mp4', 'mkv', 'webm'].map((f) => `<option value="${f}">${f.toUpperCase()}</option>`).join('')
      qualEl.innerHTML = [
        ['360', '360p'],
        ['480', '480p'],
        ['720', '720p (HD)'],
        ['1080', '1080p (Full HD)'],
        ['1440', '1440p (2K)'],
        ['2160', '2160p (4K)'],
      ].map(([v, l]) => `<option value="${v}" ${v === '720' ? 'selected' : ''}>${l}</option>`).join('')
      subWrap.classList.remove('hidden')
    }
  }
  modeEl.addEventListener('change', syncOptions)
  syncOptions()

  root.querySelector('#yt-probe').addEventListener('click', async (e) => {
    const url = root.querySelector('#yt-url').value.trim()
    if (!url) return showToast('Masukkan URL dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      const info = await apiPostJson('/api/tools/yt-downloader/probe', { url })
      const box = root.querySelector('#yt-info')
      box.innerHTML = `<strong>${escapeHtml(info.title)}</strong><div class="field-hint">${escapeHtml(info.uploader)} · Durasi ${formatDuration(info.duration)}</div>`
      box.classList.remove('hidden')
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })

  root.querySelector('#yt-go').addEventListener('click', async (e) => {
    const url = root.querySelector('#yt-url').value.trim()
    if (!url) return showToast('Masukkan URL terlebih dahulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      await submitJobJson({
        toolId: 'yt-downloader',
        options: {
          url,
          mode: modeEl.value,
          format: fmtEl.value,
          quality: qualEl.value,
          subtitles: root.querySelector('#yt-subs').checked,
        },
      })
      showToast('Tugas unduhan ditambahkan ke antrean.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
