import { downloadBlob, formatBytes } from '/js/api.js'

const VIDEO_MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
]

const AUDIO_MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
]

function pickMimeType(mode) {
  if (typeof window.MediaRecorder === 'undefined' || typeof window.MediaRecorder.isTypeSupported !== 'function') {
    return ''
  }
  const list = mode === 'audio' ? AUDIO_MIME_CANDIDATES : VIDEO_MIME_CANDIDATES
  for (const mime of list) {
    try {
      if (window.MediaRecorder.isTypeSupported(mime)) return mime
    } catch {}
  }
  return ''
}

function formatTimer(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
  }
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}

function buildFilename(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  const stamp =
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  return `localkit-rekaman-${stamp}.webm`
}

function formatShortCodec(mime) {
  if (!mime) return 'WEBM'
  const lower = String(mime).toLowerCase()
  const base = lower.split(';')[0] || 'video/webm'
  const ext = base.includes('/') ? base.split('/')[1].toUpperCase() : 'WEBM'
  const match = lower.match(/codecs=([^;]+)/)
  if (!match) return ext
  return `${ext} (${match[1].replaceAll('"', '').trim().toUpperCase()})`
}

function friendlyMediaError(err, mode) {
  const name = err?.name || ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return mode === 'audio'
      ? 'Izin mikrofon ditolak atau dibatalkan. Silakan izinkan akses mikrofon di browser lalu coba lagi.'
      : 'Izin rekam layar ditolak atau dibatalkan. Pilih jendela, layar, atau tab browser untuk mulai merekam.'
  }
  if (name === 'AbortError') {
    return 'Pemilihan sumber rekaman dibatalkan.'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return mode === 'audio'
      ? 'Tidak ada perangkat mikrofon yang terdeteksi pada perangkat ini.'
      : 'Sumber layar atau audio tidak ditemukan pada perangkat ini.'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return mode === 'audio'
      ? 'Mikrofon sedang digunakan oleh aplikasi lain atau tidak dapat dibaca.'
      : 'Gagal membaca sumber layar. Pastikan tidak diblokir oleh pengaturan sistem.'
  }
  if (name === 'SecurityError') {
    return 'Fitur rekam membutuhkan konteks aman (localhost atau HTTPS).'
  }
  return err?.message || 'Gagal memulai perekaman. Periksa izin browser Anda.'
}

export function mount(root, ctx) {
  const { escapeHtml, showToast, refreshIcons } = ctx
  const updateIcons = () => {
    if (typeof refreshIcons === 'function') refreshIcons(root)
  }

  let mode = 'screen' // 'screen' | 'audio'
  let recState = 'idle' // 'idle' | 'recording' | 'paused'
  let disposed = false

  let mediaRecorder = null
  let recordedChunks = []
  let activeStreams = []
  let audioCtx = null
  let analyser = null
  let analyserData = null
  let meterActive = false
  let rafId = 0

  let timerId = 0
  let elapsedMs = 0
  let segmentStartMs = 0
  let chosenMime = ''
  let activeModeForRecording = 'screen'

  let resultBlob = null
  let resultUrl = ''
  let resultFilename = ''

  root.innerHTML = `
    <style>
      .mr-root { display: flex; flex-direction: column; gap: 16px; }
      .mr-opts-box {
        border: 1px solid var(--border-soft);
        border-radius: var(--radius-md);
        padding: 14px;
        background: var(--bg-surface-alt);
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .mr-check-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 14px 20px;
        align-items: center;
      }
      .mr-check {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: var(--text-sm);
        font-weight: 500;
        color: var(--ink);
        cursor: pointer;
        user-select: none;
      }
      .mr-check input[type='checkbox'] {
        width: 17px;
        height: 17px;
        accent-color: var(--primary);
        cursor: pointer;
      }
      .mr-stage {
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        background: var(--bg-surface-alt);
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .mr-telemetry {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .mr-status-wrap {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .mr-pill {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 4px 10px;
        border: 1px solid var(--border-mid, var(--border));
        border-radius: var(--radius-sm);
        font-family: var(--font-mono);
        font-size: var(--text-micro);
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        background: var(--bg-elevated);
        color: var(--ink);
      }
      .mr-pill-dot {
        width: 8px;
        height: 8px;
        border-radius: 999px;
        background: var(--ink-subtle);
      }
      .mr-pill[data-state='recording'] {
        background: var(--err-bg);
        color: var(--err-fg);
        border-color: var(--err-border);
      }
      .mr-pill[data-state='recording'] .mr-pill-dot {
        background: var(--err-fg);
      }
      .mr-pill[data-state='paused'] {
        background: var(--warn-bg);
        color: var(--warn-fg);
        border-color: var(--warn-border);
      }
      .mr-pill[data-state='paused'] .mr-pill-dot {
        background: var(--warn-fg);
      }
      .mr-timer {
        font-family: var(--font-mono);
        font-size: 1.35rem;
        font-weight: 700;
        letter-spacing: 0.06em;
        color: var(--lcd-fg, var(--ink));
        padding: 5px 13px;
        border: 1px solid var(--border);
        border-radius: var(--radius-sm);
        background: var(--lcd-bg, var(--bg-elevated));
        font-variant-numeric: tabular-nums;
      }
      .mr-meter-wrap {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .mr-meter-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: var(--text-xs);
        font-weight: 600;
        color: var(--ink-muted);
      }
      .mr-meter-canvas {
        width: 100%;
        height: 44px;
        display: block;
        border: 1px solid var(--border);
        border-radius: var(--radius-sm);
        background: var(--bg-elevated);
      }
      .mr-result-card {
        border: 1px solid var(--border);
        border-radius: var(--radius-md);
        background: var(--bg-elevated);
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .mr-result-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .mr-result-badges {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .mr-meta-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 9px;
        border: 1px solid var(--border-mid, var(--border));
        border-radius: var(--radius-sm);
        background: var(--bg-subtle);
        color: var(--ink);
        font-family: var(--font-mono);
        font-size: var(--text-xs);
        font-weight: 600;
      }
      .mr-audio-preview {
        width: 100%;
        display: block;
      }
      .mr-local-note {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: var(--text-xs);
        color: var(--ink-muted);
      }
      .mr-local-note svg { width: 14px; height: 14px; flex-shrink: 0; }
      .mr-error-inline { display: flex; align-items: flex-start; gap: 8px; }
      .mr-error-inline svg { width: 16px; height: 16px; flex-shrink: 0; margin-top: 2px; }
    </style>

    <div class="panel mr-root">
      <div class="tabs" role="tablist" aria-label="Mode Perekaman">
        <button type="button" class="tab-btn active" role="tab" aria-selected="true" data-mode="screen">
          <i data-lucide="monitor" aria-hidden="true"></i>
          <span>Rekam Layar</span>
        </button>
        <button type="button" class="tab-btn" role="tab" aria-selected="false" data-mode="audio">
          <i data-lucide="mic" aria-hidden="true"></i>
          <span>Rekam Audio Saja</span>
        </button>
      </div>

      <div id="mr-error" class="notice danger mr-error-inline hidden" role="alert"></div>

      <div id="mr-screen-opts" class="mr-opts-box">
        <div class="grid-2" style="align-items:end">
          <div class="field" style="margin-bottom:0">
            <label for="mr-fps">Frame Rate Video</label>
            <select id="mr-fps" class="select">
              <option value="30" selected>30 fps (Seimbang)</option>
              <option value="60">60 fps (Halus)</option>
              <option value="15">15 fps (Hemat Ukuran)</option>
            </select>
          </div>
          <div class="mr-check-grid" style="padding-bottom:8px">
            <label class="mr-check" for="mr-sys-audio">
              <input type="checkbox" id="mr-sys-audio" checked>
              <span>Rekam audio tab/sistem</span>
            </label>
            <label class="mr-check" for="mr-mix-mic">
              <input type="checkbox" id="mr-mix-mic">
              <span>Campur suara mikrofon</span>
            </label>
          </div>
        </div>
      </div>

      <div id="mr-audio-opts" class="mr-opts-box hidden">
        <div class="mr-check-grid">
          <label class="mr-check" for="mr-noise-supp">
            <input type="checkbox" id="mr-noise-supp" checked>
            <span>Peredam gema &amp; bising mikrofon (echoCancellation / noiseSuppression)</span>
          </label>
        </div>
      </div>

      <div class="mr-stage">
        <div class="mr-telemetry">
          <div class="mr-status-wrap">
            <span id="mr-status" class="mr-pill" data-state="idle">
              <span class="mr-pill-dot" aria-hidden="true"></span>
              <span id="mr-status-text">Siap</span>
            </span>
            <span class="mr-local-note">
              <i data-lucide="shield-check" aria-hidden="true"></i>
              <span>100% lokal di browser (0 KB unggah)</span>
            </span>
          </div>
          <div id="mr-timer" class="mr-timer" aria-live="off">00:00</div>
        </div>

        <div class="mr-meter-wrap">
          <div class="mr-meter-head">
            <span style="display:inline-flex;align-items:center;gap:5px">
              <i data-lucide="volume-2" aria-hidden="true" style="width:14px;height:14px"></i>
              <span>Meter Level Audio</span>
            </span>
            <span id="mr-meter-label">Menunggu</span>
          </div>
          <canvas id="mr-meter" class="mr-meter-canvas" height="44" aria-label="Meter level audio langsung"></canvas>
        </div>

        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="mr-start">
            <i data-lucide="circle-dot" aria-hidden="true"></i>
            <span>Mulai Rekam</span>
          </button>
          <button type="button" class="btn" id="mr-pause" disabled>
            <i data-lucide="pause" aria-hidden="true"></i>
            <span>Jeda</span>
          </button>
          <button type="button" class="btn btn-danger" id="mr-stop" disabled>
            <i data-lucide="square" aria-hidden="true"></i>
            <span>Hentikan</span>
          </button>
        </div>
      </div>

      <div id="mr-result" class="mr-result-card hidden">
        <div class="mr-result-head">
          <div class="panel-title" style="margin:0">Hasil Rekaman</div>
          <div id="mr-result-badges" class="mr-result-badges"></div>
        </div>
        <div id="mr-preview-slot"></div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="mr-download">
            <i data-lucide="download" aria-hidden="true"></i>
            <span>Unduh Rekaman</span>
          </button>
          <button type="button" class="btn" id="mr-reset">
            <i data-lucide="rotate-ccw" aria-hidden="true"></i>
            <span>Rekam Ulang</span>
          </button>
        </div>
      </div>
    </div>
  `

  const tabBtns = Array.from(root.querySelectorAll('.tab-btn[data-mode]'))
  const screenOptsEl = root.querySelector('#mr-screen-opts')
  const audioOptsEl = root.querySelector('#mr-audio-opts')
  const fpsSel = root.querySelector('#mr-fps')
  const sysAudioChk = root.querySelector('#mr-sys-audio')
  const mixMicChk = root.querySelector('#mr-mix-mic')
  const noiseSuppChk = root.querySelector('#mr-noise-supp')

  const errorEl = root.querySelector('#mr-error')
  const statusEl = root.querySelector('#mr-status')
  const statusTextEl = root.querySelector('#mr-status-text')
  const timerEl = root.querySelector('#mr-timer')
  const meterLabelEl = root.querySelector('#mr-meter-label')
  const meterCanvas = root.querySelector('#mr-meter')
  const meterCtx = meterCanvas.getContext('2d')

  const startBtn = root.querySelector('#mr-start')
  const pauseBtn = root.querySelector('#mr-pause')
  const stopBtn = root.querySelector('#mr-stop')

  const resultEl = root.querySelector('#mr-result')
  const resultBadgesEl = root.querySelector('#mr-result-badges')
  const previewSlotEl = root.querySelector('#mr-preview-slot')
  const downloadBtn = root.querySelector('#mr-download')
  const resetBtn = root.querySelector('#mr-reset')

  function showError(msg) {
    if (!msg) {
      errorEl.classList.add('hidden')
      errorEl.innerHTML = ''
      return
    }
    errorEl.innerHTML = `<i data-lucide="alert-circle" aria-hidden="true"></i><span>${escapeHtml(msg)}</span>`
    errorEl.classList.remove('hidden')
    updateIcons()
  }

  function clearError() {
    showError('')
  }

  function checkSupportForMode(targetMode) {
    if (typeof window.MediaRecorder === 'undefined') {
      return 'Browser ini belum mendukung API MediaRecorder. Gunakan Chrome, Edge, atau Firefox versi terbaru.'
    }
    if (targetMode === 'screen') {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        return 'Browser ini tidak mendukung perekaman layar (getDisplayMedia). Coba gunakan Chrome atau Edge desktop.'
      }
    } else {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        return 'Browser ini tidak mendukung akses mikrofon (getUserMedia). Pastikan menggunakan localhost atau HTTPS.'
      }
    }
    return ''
  }

  function getCssToken(name, fallback) {
    const val = getComputedStyle(root).getPropertyValue(name).trim()
    return val || fallback
  }

  function resizeMeterCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const cssW = Math.max(220, Math.floor(meterCanvas.getBoundingClientRect().width || 480))
    const cssH = 44
    if (meterCanvas.width !== cssW * dpr || meterCanvas.height !== cssH * dpr) {
      meterCanvas.width = cssW * dpr
      meterCanvas.height = cssH * dpr
    }
    meterCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
    return { w: cssW, h: cssH }
  }

  function drawMeterBars(level, isMutedLabel = false) {
    const { w, h } = resizeMeterCanvas()
    const bg = getCssToken('--bg-elevated', '#ffffff')
    const track = getCssToken('--bg-subtle', '#eff6ff')
    const ink = getCssToken('--border', '#3b4b66')
    const ok = getCssToken('--ok-fg', '#007a4d')
    const warn = getCssToken('--warn-fg', '#8f5400')
    const err = getCssToken('--err-fg', '#c9252d')

    meterCtx.clearRect(0, 0, w, h)
    meterCtx.fillStyle = bg
    meterCtx.fillRect(0, 0, w, h)

    const padX = 10
    const padY = 10
    const gap = 4
    const innerW = w - padX * 2
    const barH = h - padY * 2
    const segCount = Math.max(16, Math.min(36, Math.floor(innerW / 14)))
    const segW = (innerW - gap * (segCount - 1)) / segCount
    const activeCount = Math.round(Math.max(0, Math.min(1, level)) * segCount)

    for (let i = 0; i < segCount; i++) {
      const x = padX + i * (segW + gap)
      if (!isMutedLabel && i < activeCount) {
        const ratio = (i + 1) / segCount
        meterCtx.fillStyle = ratio > 0.84 ? err : ratio > 0.62 ? warn : ok
      } else {
        meterCtx.fillStyle = track
      }
      meterCtx.fillRect(x, padY, segW, barH)
      meterCtx.strokeStyle = ink
      meterCtx.lineWidth = 1
      meterCtx.strokeRect(x + 0.5, padY + 0.5, Math.max(1, segW - 1), Math.max(1, barH - 1))
    }
  }

  function stopMeterLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
  }

  function startMeterLoop() {
    stopMeterLoop()
    if (!analyser || !meterActive || recState !== 'recording') return
    const tick = () => {
      if (disposed || recState !== 'recording' || !analyser || !meterActive) {
        rafId = 0
        return
      }
      analyser.getByteTimeDomainData(analyserData)
      let sumSq = 0
      for (let i = 0; i < analyserData.length; i++) {
        const norm = (analyserData[i] - 128) / 128
        sumSq += norm * norm
      }
      const rms = Math.sqrt(sumSq / analyserData.length)
      const level = Math.min(1, rms * 3.1)
      drawMeterBars(level)
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
  }

  function getElapsedSec() {
    const extra = recState === 'recording' && segmentStartMs > 0 ? Date.now() - segmentStartMs : 0
    return (elapsedMs + extra) / 1000
  }

  function stopTimer() {
    if (timerId) {
      clearInterval(timerId)
      timerId = 0
    }
  }

  function startTimer() {
    stopTimer()
    timerEl.textContent = formatTimer(getElapsedSec())
    timerId = window.setInterval(() => {
      timerEl.textContent = formatTimer(getElapsedSec())
    }, 250)
  }

  function setStatus(nextState) {
    recState = nextState
    statusEl.dataset.state = nextState
    if (nextState === 'recording') {
      statusTextEl.textContent = 'Merekam'
      startBtn.disabled = true
      pauseBtn.disabled = false
      stopBtn.disabled = false
      pauseBtn.innerHTML = `<i data-lucide="pause" aria-hidden="true"></i><span>Jeda</span>`
      meterLabelEl.textContent = meterActive ? 'Aktif' : 'Tanpa trek audio'
    } else if (nextState === 'paused') {
      statusTextEl.textContent = 'Dijeda'
      startBtn.disabled = true
      pauseBtn.disabled = false
      stopBtn.disabled = false
      pauseBtn.innerHTML = `<i data-lucide="play" aria-hidden="true"></i><span>Lanjutkan</span>`
      meterLabelEl.textContent = 'Dijeda'
    } else {
      statusTextEl.textContent = 'Siap'
      startBtn.disabled = false
      pauseBtn.disabled = true
      stopBtn.disabled = true
      pauseBtn.innerHTML = `<i data-lucide="pause" aria-hidden="true"></i><span>Jeda</span>`
      meterLabelEl.textContent = 'Menunggu'
    }

    const lockControls = nextState !== 'idle'
    for (const btn of tabBtns) btn.disabled = lockControls
    fpsSel.disabled = lockControls
    sysAudioChk.disabled = lockControls
    mixMicChk.disabled = lockControls
    noiseSuppChk.disabled = lockControls
    updateIcons()
  }

  function revokeResultUrl() {
    if (resultUrl) {
      URL.revokeObjectURL(resultUrl)
      resultUrl = ''
    }
    resultBlob = null
    resultFilename = ''
  }

  function hideResult() {
    previewSlotEl.innerHTML = ''
    resultBadgesEl.innerHTML = ''
    resultEl.classList.add('hidden')
    revokeResultUrl()
  }

  function stopAllStreams() {
    for (const s of activeStreams) {
      try {
        for (const t of s.getTracks()) t.stop()
      } catch {}
    }
    activeStreams = []
  }

  function closeAudioContext() {
    analyser = null
    analyserData = null
    meterActive = false
    if (audioCtx) {
      const ctxToClose = audioCtx
      audioCtx = null
      try {
        ctxToClose.close().catch(() => {})
      } catch {}
    }
  }

  function teardownCapture() {
    stopMeterLoop()
    stopTimer()
    stopAllStreams()
    closeAudioContext()
    drawMeterBars(0, true)
  }

  function renderResult(blob, durationSec, mime, recMode) {
    revokeResultUrl()
    resultBlob = blob
    resultFilename = buildFilename(new Date())
    resultUrl = URL.createObjectURL(blob)

    const sizeText = formatBytes(blob.size)
    const durText = formatTimer(durationSec)
    const fmtText = formatShortCodec(mime || blob.type)

    resultBadgesEl.innerHTML = `
      <span class="mr-meta-badge">Durasi: ${escapeHtml(durText)}</span>
      <span class="mr-meta-badge">Ukuran: ${escapeHtml(sizeText)}</span>
      <span class="mr-meta-badge">Format: ${escapeHtml(fmtText)}</span>
    `

    if (recMode === 'audio') {
      previewSlotEl.innerHTML = `<audio class="mr-audio-preview" controls src="${escapeHtml(resultUrl)}"></audio>`
    } else {
      previewSlotEl.innerHTML = `<video class="preview-media" controls playsinline src="${escapeHtml(resultUrl)}"></video>`
    }

    resultEl.classList.remove('hidden')
    updateIcons()
  }

  function switchMode(nextMode) {
    if (recState !== 'idle' || nextMode === mode) return
    mode = nextMode
    for (const btn of tabBtns) {
      const active = btn.dataset.mode === mode
      btn.classList.toggle('active', active)
      btn.setAttribute('aria-selected', active ? 'true' : 'false')
    }
    screenOptsEl.classList.toggle('hidden', mode !== 'screen')
    audioOptsEl.classList.toggle('hidden', mode !== 'audio')
    const supportErr = checkSupportForMode(mode)
    if (supportErr) showError(supportErr)
    else clearError()
  }

  async function setupAudioMixing(displayAudioTracks, micAudioTracks) {
    if (displayAudioTracks.length === 0 && micAudioTracks.length === 0) {
      meterActive = false
      return null
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) {
      meterActive = false
      return micAudioTracks[0] || displayAudioTracks[0] || null
    }

    audioCtx = new AudioCtx()
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {})
    }

    const dest = audioCtx.createMediaStreamDestination()
    analyser = audioCtx.createAnalyser()
    analyser.fftSize = 256
    analyser.smoothingTimeConstant = 0.72
    analyserData = new Uint8Array(analyser.frequencyBinCount)

    const sources = []
    if (displayAudioTracks.length > 0) {
      sources.push(audioCtx.createMediaStreamSource(new MediaStream(displayAudioTracks)))
    }
    if (micAudioTracks.length > 0) {
      sources.push(audioCtx.createMediaStreamSource(new MediaStream(micAudioTracks)))
    }
    for (const src of sources) {
      src.connect(dest)
      src.connect(analyser)
    }

    meterActive = true
    return dest.stream.getAudioTracks()[0] || null
  }

  async function startRecording() {
    clearError()
    const supportErr = checkSupportForMode(mode)
    if (supportErr) {
      showError(supportErr)
      return
    }

    hideResult()
    startBtn.disabled = true
    elapsedMs = 0
    segmentStartMs = 0
    recordedChunks = []
    activeModeForRecording = mode

    let displayStream = null
    let micStream = null

    try {
      if (mode === 'screen') {
        const fps = Number(fpsSel.value) || 30
        const wantSysAudio = !!sysAudioChk.checked
        const wantMic = !!mixMicChk.checked

        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: { frameRate: { ideal: fps, max: fps } },
          audio: wantSysAudio,
        })
        activeStreams.push(displayStream)

        if (disposed) {
          teardownCapture()
          return
        }

        if (wantMic) {
          if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
            try {
              micStream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true },
                video: false,
              })
              activeStreams.push(micStream)
            } catch (micErr) {
              const msg = 'Mikrofon tidak dapat diakses; melanjutkan rekaman layar tanpa suara mikrofon.'
              showError(msg)
              if (typeof showToast === 'function') showToast(msg, 'error')
            }
          } else {
            const msg = 'Mikrofon tidak didukung di browser ini; merekam tanpa suara mikrofon.'
            showError(msg)
          }
        }

        if (disposed) {
          teardownCapture()
          return
        }

        const videoTracks = displayStream.getVideoTracks()
        const displayAudioTracks = wantSysAudio ? displayStream.getAudioTracks() : []
        const micAudioTracks = micStream ? micStream.getAudioTracks() : []

        const mixedAudioTrack = await setupAudioMixing(displayAudioTracks, micAudioTracks)
        const combinedTracks = [...videoTracks]
        if (mixedAudioTrack) combinedTracks.push(mixedAudioTrack)

        const recordStream = new MediaStream(combinedTracks)
        chosenMime = pickMimeType('screen')
        mediaRecorder = chosenMime
          ? new MediaRecorder(recordStream, { mimeType: chosenMime })
          : new MediaRecorder(recordStream)

        // Stop gracefully when user clicks browser's native "Stop sharing" button
        for (const vt of videoTracks) {
          vt.addEventListener('ended', () => {
            if (!disposed && mediaRecorder && mediaRecorder.state !== 'inactive') {
              stopRecording()
            }
          })
        }
      } else {
        const suppress = !!noiseSuppChk.checked
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: suppress,
            noiseSuppression: suppress,
          },
          video: false,
        })
        activeStreams.push(micStream)

        if (disposed) {
          teardownCapture()
          return
        }

        const micAudioTracks = micStream.getAudioTracks()
        const audioTrack = await setupAudioMixing([], micAudioTracks)
        const recordStream = new MediaStream(audioTrack ? [audioTrack] : micAudioTracks)

        chosenMime = pickMimeType('audio')
        mediaRecorder = chosenMime
          ? new MediaRecorder(recordStream, { mimeType: chosenMime })
          : new MediaRecorder(recordStream)
      }

      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data)
      }

      mediaRecorder.onerror = (ev) => {
        const errMsg = ev?.error?.message || 'Terjadi gangguan saat merekam media.'
        showError(errMsg)
        stopRecording()
      }

      mediaRecorder.onstop = () => {
        const finalSec = getElapsedSec()
        const resolvedMime =
          (mediaRecorder && mediaRecorder.mimeType) ||
          chosenMime ||
          recordedChunks[0]?.type ||
          (activeModeForRecording === 'audio' ? 'audio/webm' : 'video/webm')
        const chunks = recordedChunks
        recordedChunks = []
        mediaRecorder = null
        teardownCapture()

        if (disposed) return

        setStatus('idle')
        timerEl.textContent = formatTimer(finalSec)

        if (chunks.length > 0) {
          const blob = new Blob(chunks, { type: resolvedMime })
          renderResult(blob, finalSec, resolvedMime, activeModeForRecording)
          if (typeof showToast === 'function') showToast('Rekaman selesai dan siap diunduh.', 'success')
        } else {
          showError('Tidak ada data rekaman yang tersimpan.')
        }
      }

      segmentStartMs = Date.now()
      mediaRecorder.start(250)
      setStatus('recording')
      startTimer()
      if (meterActive) {
        startMeterLoop()
      } else {
        drawMeterBars(0, true)
      }
    } catch (err) {
      teardownCapture()
      if (!disposed) {
        setStatus('idle')
        timerEl.textContent = '00:00'
        showError(friendlyMediaError(err, mode))
      }
    }
  }

  function togglePause() {
    if (!mediaRecorder || mediaRecorder.state === 'inactive') return
    try {
      if (mediaRecorder.state === 'recording') {
        mediaRecorder.pause()
        elapsedMs += Date.now() - segmentStartMs
        stopTimer()
        stopMeterLoop()
        drawMeterBars(0, true)
        setStatus('paused')
        timerEl.textContent = formatTimer(elapsedMs / 1000)
      } else if (mediaRecorder.state === 'paused') {
        mediaRecorder.resume()
        segmentStartMs = Date.now()
        setStatus('recording')
        startTimer()
        if (meterActive) startMeterLoop()
      }
    } catch (err) {
      showError(err?.message || 'Gagal menjeda atau melanjutkan rekaman.')
    }
  }

  function stopRecording() {
    if (!mediaRecorder) {
      teardownCapture()
      setStatus('idle')
      return
    }
    if (recState === 'recording' && segmentStartMs > 0) {
      elapsedMs += Date.now() - segmentStartMs
      segmentStartMs = 0
    }
    stopTimer()
    stopMeterLoop()
    try {
      if (mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop()
      } else {
        teardownCapture()
        setStatus('idle')
      }
    } catch {
      teardownCapture()
      setStatus('idle')
    }
  }

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => switchMode(btn.dataset.mode))
  }
  startBtn.addEventListener('click', startRecording)
  pauseBtn.addEventListener('click', togglePause)
  stopBtn.addEventListener('click', stopRecording)
  downloadBtn.addEventListener('click', () => {
    if (!resultBlob) return
    downloadBlob(resultBlob, resultFilename || buildFilename(new Date()))
  })
  resetBtn.addEventListener('click', () => {
    hideResult()
    clearError()
    elapsedMs = 0
    timerEl.textContent = '00:00'
    drawMeterBars(0, true)
    setStatus('idle')
  })

  // Initial static render (0% idle CPU)
  drawMeterBars(0, true)
  const initialErr = checkSupportForMode(mode)
  if (initialErr) showError(initialErr)
  updateIcons()

  return () => {
    disposed = true
    stopMeterLoop()
    stopTimer()
    if (mediaRecorder) {
      try {
        mediaRecorder.ondataavailable = null
        mediaRecorder.onstop = null
        mediaRecorder.onerror = null
        if (mediaRecorder.state !== 'inactive') mediaRecorder.stop()
      } catch {}
      mediaRecorder = null
    }
    stopAllStreams()
    closeAudioContext()
    revokeResultUrl()
  }
}
