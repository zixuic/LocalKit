const SAMPLE_SRT = `1
00:00:01,000 --> 00:00:04,200
Halo, selamat datang di LocalKit!

2
00:00:04,800 --> 00:00:08,500
<i>Subtitle ini diproses 100% offline.</i>`

const VIDEO_EXTS = new Set(['.mkv', '.mp4', '.webm', '.mov'])

function isVideoFile(file) {
  if (!file?.name) return false
  const idx = file.name.lastIndexOf('.')
  if (idx === -1) return false
  return VIDEO_EXTS.has(file.name.slice(idx).toLowerCase())
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  document.execCommand('copy')
  ta.remove()
}

export function mount(root, ctx) {
  const {
    createDropzone,
    escapeHtml,
    refreshIcons,
    showToast,
    submitJobFiles,
    submitJobJson,
    waitForJob,
    getJobDownloadUrl,
    prefillFiles,
  } = ctx

  const firstPrefill = prefillFiles[0] || null
  let mode = firstPrefill && isVideoFile(firstPrefill) ? 'extract' : 'convert'
  let subFile = mode === 'convert' ? firstPrefill : null
  let videoFile = mode === 'extract' ? firstPrefill : null
  let lastPreviewText = ''

  root.innerHTML = `
    <div class="panel">
      <div class="tabs">
        <button type="button" class="tab-btn ${mode === 'convert' ? 'active' : ''}" data-mode="convert">Konversi &amp; Geser Waktu</button>
        <button type="button" class="tab-btn ${mode === 'extract' ? 'active' : ''}" data-mode="extract">Ekstrak dari Video</button>
      </div>

      <div id="sub-pane-convert" class="${mode === 'convert' ? '' : 'hidden'}">
        <div id="sub-dz"></div>
        <div class="field" style="margin-top:12px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px">
            <label for="sub-text" style="margin:0">Atau tempel teks subtitle (SRT / WebVTT)</label>
            <button type="button" class="btn btn-sm" id="sub-load-sample">Muat Contoh</button>
          </div>
          <textarea id="sub-text" class="textarea mono-output" style="min-height:150px" placeholder="${escapeHtml(SAMPLE_SRT)}"></textarea>
          <div class="field-hint">Jika file diunggah di atas, file akan diprioritaskan daripada teks yang ditempel.</div>
        </div>
      </div>

      <div id="sub-pane-extract" class="${mode === 'extract' ? '' : 'hidden'}">
        <div id="sub-video-dz"></div>
        <div class="field" style="margin-top:12px;max-width:240px">
          <label for="sub-track">Indeks Track Subtitle</label>
          <input type="number" id="sub-track" class="input" min="0" step="1" value="0" />
          <div class="field-hint">Mulai dari 0. Daftar track lengkap ditampilkan setelah proses ekstraksi.</div>
        </div>
      </div>

      <div class="grid-3" style="margin-top:14px;align-items:end">
        <div class="field">
          <label for="sub-format">Format Output</label>
          <select id="sub-format" class="select">
            <option value="srt" selected>SRT (.srt)</option>
            <option value="vtt">WebVTT (.vtt)</option>
            <option value="txt">Teks Polos (.txt)</option>
          </select>
        </div>

        <div class="field">
          <label for="sub-shift">Geser Waktu (detik)</label>
          <input type="number" id="sub-shift" class="input" step="0.1" value="0" />
          <div class="btn-row" style="margin-top:6px;gap:6px">
            <button type="button" class="btn btn-sm" data-nudge="-1">-1s</button>
            <button type="button" class="btn btn-sm" data-nudge="-0.5">-0.5s</button>
            <button type="button" class="btn btn-sm" data-nudge="0.5">+0.5s</button>
            <button type="button" class="btn btn-sm" data-nudge="1">+1s</button>
          </div>
        </div>

        <div class="field">
          <label class="checkbox-row" for="sub-strip" style="cursor:pointer;margin-bottom:8px">
            <input type="checkbox" id="sub-strip" checked />
            <span>Hapus tag HTML/styling</span>
          </label>
        </div>
      </div>

      <div class="btn-row" style="margin-top:14px">
        <button type="button" class="btn btn-primary" id="sub-run">
          <i data-lucide="subtitles" aria-hidden="true"></i>
          <span id="sub-run-label">${mode === 'extract' ? 'Ekstrak Subtitle' : 'Konversi Subtitle'}</span>
        </button>
      </div>
    </div>

    <div class="panel hidden" id="sub-out"></div>
  `

  const subDz = createDropzone({
    accept: ['.srt', '.vtt', '.ass', '.ssa'],
    initialFiles: subFile ? [subFile] : [],
    label: 'Pilih file subtitle (.srt, .vtt, .ass, .ssa)',
    onChange: (files) => {
      subFile = files[0] || null
    },
  })
  root.querySelector('#sub-dz').appendChild(subDz.el)

  const videoDz = createDropzone({
    accept: ['.mkv', '.mp4', '.webm', '.mov'],
    initialFiles: videoFile ? [videoFile] : [],
    label: 'Pilih file video (.mkv, .mp4, .webm, .mov)',
    onChange: (files) => {
      videoFile = files[0] || null
    },
  })
  root.querySelector('#sub-video-dz').appendChild(videoDz.el)

  const runLabel = root.querySelector('#sub-run-label')
  const paneConvert = root.querySelector('#sub-pane-convert')
  const paneExtract = root.querySelector('#sub-pane-extract')
  const shiftInput = root.querySelector('#sub-shift')
  const trackInput = root.querySelector('#sub-track')
  const textArea = root.querySelector('#sub-text')
  const outPanel = root.querySelector('#sub-out')

  root.querySelectorAll('[data-mode]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      mode = tabBtn.dataset.mode
      root.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('active', b === tabBtn))
      paneConvert.classList.toggle('hidden', mode !== 'convert')
      paneExtract.classList.toggle('hidden', mode !== 'extract')
      runLabel.textContent = mode === 'extract' ? 'Ekstrak Subtitle' : 'Konversi Subtitle'
    })
  })

  root.querySelector('#sub-load-sample').addEventListener('click', () => {
    textArea.value = SAMPLE_SRT
    textArea.focus()
  })

  root.querySelectorAll('[data-nudge]').forEach((nudgeBtn) => {
    nudgeBtn.addEventListener('click', () => {
      const cur = Number.parseFloat(shiftInput.value)
      const delta = Number.parseFloat(nudgeBtn.dataset.nudge)
      const next = (Number.isFinite(cur) ? cur : 0) + (Number.isFinite(delta) ? delta : 0)
      shiftInput.value = String(Math.round(next * 10) / 10)
    })
  })

  root.querySelector('#sub-run').addEventListener('click', async (e) => {
    const btn = e.currentTarget
    const targetFormat = root.querySelector('#sub-format').value
    const parsedShift = Number.parseFloat(shiftInput.value)
    const shiftSeconds = Number.isFinite(parsedShift) ? parsedShift : 0
    const stripTags = root.querySelector('#sub-strip').checked
    const options = { mode, targetFormat, shiftSeconds, stripTags }

    btn.disabled = true
    try {
      let job
      if (mode === 'extract') {
        if (!videoFile) throw new Error('Pilih file video terlebih dahulu.')
        const rawTrack = Number.parseInt(trackInput.value, 10)
        options.trackIndex = Number.isFinite(rawTrack) && rawTrack >= 0 ? rawTrack : 0
        job = await submitJobFiles({ toolId: 'media-subtitle', files: [videoFile], options })
      } else if (subFile) {
        job = await submitJobFiles({ toolId: 'media-subtitle', files: [subFile], options })
      } else {
        const subtitleText = textArea.value
        if (!subtitleText.trim()) throw new Error('Unggah file subtitle atau tempel teks subtitle terlebih dahulu.')
        job = await submitJobJson({ toolId: 'media-subtitle', options: { ...options, subtitleText } })
      }

      const done = await waitForJob(job.id)
      const meta = done.meta || {}
      const outFile = done.files?.[0]
      lastPreviewText = meta.preview || ''

      const tracksHtml = Array.isArray(meta.tracks) && meta.tracks.length
        ? `
          <div class="data-table-wrap" style="margin-bottom:12px">
            <table class="data-table">
              <thead><tr><th>Track</th><th>Bahasa</th><th>Codec</th><th>Judul</th><th>Aksi</th></tr></thead>
              <tbody>
                ${meta.tracks.map((tr) => `
                  <tr>
                    <td>#${escapeHtml(String(tr.index))}${tr.index === meta.extractedTrack ? ' (aktif)' : ''}</td>
                    <td>${escapeHtml(tr.language)}</td>
                    <td>${escapeHtml(tr.codec)}</td>
                    <td>${escapeHtml(tr.title || '-')}</td>
                    <td><button type="button" class="btn btn-sm" data-pick-track="${escapeHtml(String(tr.index))}">Pilih</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `
        : ''

      outPanel.classList.remove('hidden')
      outPanel.innerHTML = `
        <div class="panel-title">Hasil Subtitle</div>
        <div class="grid-3" style="margin-bottom:12px">
          <div><div class="field-hint">Format</div><strong>${escapeHtml(String(meta.format || targetFormat).toUpperCase())}</strong></div>
          <div><div class="field-hint">Jumlah Cue</div><strong>${escapeHtml(String(meta.cueCount ?? 0))}</strong></div>
          <div><div class="field-hint">Geser Waktu</div><strong>${escapeHtml(String(meta.shiftSeconds ?? shiftSeconds))} dtk</strong></div>
        </div>
        ${tracksHtml}
        <div class="btn-row" style="margin-bottom:10px">
          <button type="button" class="btn btn-sm" id="sub-copy">
            <i data-lucide="copy" aria-hidden="true"></i>
            <span>Salin Teks</span>
          </button>
          ${outFile ? `<a class="btn btn-sm btn-primary" href="${getJobDownloadUrl(done.id, outFile.name)}" download="${escapeHtml(outFile.name)}"><i data-lucide="download" aria-hidden="true"></i><span>Unduh File</span></a>` : ''}
        </div>
        <pre class="mono-output" style="max-height:320px;overflow:auto;white-space:pre-wrap">${escapeHtml(lastPreviewText)}</pre>
      `

      outPanel.querySelectorAll('[data-pick-track]').forEach((pickBtn) => {
        pickBtn.addEventListener('click', () => {
          trackInput.value = pickBtn.dataset.pickTrack
          showToast(`Track #${pickBtn.dataset.pickTrack} dipilih. Klik Ekstrak Subtitle untuk memuat ulang.`, 'success')
        })
      })

      outPanel.querySelector('#sub-copy')?.addEventListener('click', async () => {
        try {
          await copyText(lastPreviewText)
          showToast('Teks subtitle disalin ke clipboard.', 'success')
        } catch {
          showToast('Gagal menyalin teks ke clipboard.', 'error')
        }
      })

      refreshIcons?.(outPanel)
      showToast('Subtitle berhasil diproses.', 'success')
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })

  refreshIcons?.(root)
}
