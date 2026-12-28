import { copyText, downloadBlob } from '/js/api.js'

export function mount(root, ctx) {
  const { createDropzone, escapeHtml, showToast } = ctx
  let camStream = null

  root.innerHTML = `
    <div class="panel">
      <div class="tabs">
        <button type="button" class="tab-btn active" data-tab="gen">Buat QR Code</button>
        <button type="button" class="tab-btn" data-tab="scan">Scan QR Code</button>
      </div>

      <div id="qr-tab-gen" class="grid-2">
        <div>
          <div class="field">
            <label for="qr-type">Tipe Konten</label>
            <select id="qr-type" class="select">
              <option value="text">URL / Teks</option>
              <option value="wifi">Wi-Fi</option>
              <option value="vcard">Kontak (vCard)</option>
            </select>
          </div>
          <div id="qr-fields"></div>
          <div class="grid-3">
            <div class="field">
              <label for="qr-ec">Koreksi Error</label>
              <select id="qr-ec" class="select">
                <option value="L">L (7%)</option>
                <option value="M" selected>M (15%)</option>
                <option value="Q">Q (25%)</option>
                <option value="H">H (30%)</option>
              </select>
            </div>
            <div class="field">
              <label for="qr-fg">Warna QR</label>
              <input id="qr-fg" type="color" class="input" style="height:38px;padding:3px" value="#0f2f2e">
            </div>
            <div class="field">
              <label for="qr-bg">Latar</label>
              <input id="qr-bg" type="color" class="input" style="height:38px;padding:3px" value="#ffffff">
            </div>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-primary" id="qr-make">Generate QR</button>
            <button type="button" class="btn" id="qr-dl-svg">Unduh SVG</button>
            <button type="button" class="btn" id="qr-dl-png">Unduh PNG</button>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;border:1px solid var(--border);border-radius:var(--radius-sm);padding:16px;background:var(--bg)">
          <div id="qr-preview" style="max-width:260px;width:100%;display:grid;place-items:center"></div>
          <span class="field-hint" id="qr-payload-hint"></span>
        </div>
      </div>

      <div id="qr-tab-scan" class="hidden">
        <div id="qr-scan-dz"></div>
        <div class="btn-row" style="margin-top:12px">
          <button type="button" class="btn" id="qr-cam-start">Gunakan Kamera Lokal</button>
          <button type="button" class="btn btn-danger hidden" id="qr-cam-stop">Hentikan Kamera</button>
        </div>
        <video id="qr-video" class="preview-media hidden" style="margin-top:12px" playsinline muted></video>
        <div id="qr-scan-out" class="hidden" style="margin-top:12px">
          <div class="field-hint" style="margin-bottom:5px">Hasil Pindaian:</div>
          <div class="mono-output" id="qr-scan-text"></div>
          <div class="btn-row" style="margin-top:8px">
            <button type="button" class="btn btn-sm btn-primary" id="qr-scan-copy">Salin</button>
          </div>
        </div>
      </div>
    </div>
  `

  let lastSvg = ''
  let lastCanvas = null
  const fieldsEl = root.querySelector('#qr-fields')
  const typeSel = root.querySelector('#qr-type')

  function renderFields() {
    const t = typeSel.value
    if (t === 'text') {
      fieldsEl.innerHTML = `<div class="field"><label for="qr-txt">URL atau Teks</label><textarea id="qr-txt" class="textarea" placeholder="https://example.com">https://github.com</textarea></div>`
    } else if (t === 'wifi') {
      fieldsEl.innerHTML = `
        <div class="field"><label for="qr-ssid">Nama Wi-Fi (SSID)</label><input id="qr-ssid" class="input" value="MyWiFi"></div>
        <div class="grid-2">
          <div class="field"><label for="qr-pass">Password</label><input id="qr-pass" class="input" placeholder="Password Wi-Fi"></div>
          <div class="field"><label for="qr-enc">Enkripsi</label><select id="qr-enc" class="select"><option>WPA</option><option>WEP</option><option>nopass</option></select></div>
        </div>`
    } else {
      fieldsEl.innerHTML = `
        <div class="grid-2">
          <div class="field"><label for="qr-vn">Nama Lengkap</label><input id="qr-vn" class="input" value="Budi Santoso"></div>
          <div class="field"><label for="qr-vp">Telepon</label><input id="qr-vp" class="input" value="+628123456789"></div>
        </div>
        <div class="field"><label for="qr-ve">Email</label><input id="qr-ve" class="input" value="budi@example.com"></div>`
    }
  }

  function getPayload() {
    const t = typeSel.value
    if (t === 'text') return root.querySelector('#qr-txt')?.value || ''
    if (t === 'wifi') {
      const ssid = root.querySelector('#qr-ssid')?.value || ''
      const pass = root.querySelector('#qr-pass')?.value || ''
      const enc = root.querySelector('#qr-enc')?.value || 'WPA'
      return `WIFI:T:${enc};S:${ssid};P:${pass};;`
    }
    const n = root.querySelector('#qr-vn')?.value || ''
    const p = root.querySelector('#qr-vp')?.value || ''
    const e = root.querySelector('#qr-ve')?.value || ''
    return `BEGIN:VCARD\nVERSION:3.0\nFN:${n}\nTEL:${p}\nEMAIL:${e}\nEND:VCARD`
  }

  function generate() {
    const payload = getPayload().trim()
    if (!payload) return showToast('Isi konten QR terlebih dahulu.', 'error')
    if (typeof window.qrcode !== 'function') return showToast('Library QR belum termuat.', 'error')

    const ec = root.querySelector('#qr-ec').value
    const fg = root.querySelector('#qr-fg').value
    const bg = root.querySelector('#qr-bg').value
    const qr = window.qrcode(0, ec)
    qr.addData(payload)
    qr.make()

    const count = qr.getModuleCount()
    const margin = 4
    const size = count + margin * 2
    let pathD = ''
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) pathD += `M${c + margin},${r + margin}h1v1h-1z`
      }
    }
    lastSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="512" height="512" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="${bg}"/><path d="${pathD}" fill="${fg}"/></svg>`
    root.querySelector('#qr-preview').innerHTML = lastSvg.replace('width="512" height="512"', 'style="width:100%;max-width:240px;height:auto;border-radius:6px"')
    root.querySelector('#qr-payload-hint').textContent = `${payload.length} karakter`

    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const cctx = canvas.getContext('2d')
    const scale = 512 / size
    cctx.fillStyle = bg
    cctx.fillRect(0, 0, 512, 512)
    cctx.fillStyle = fg
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          cctx.fillRect(Math.floor((c + margin) * scale), Math.floor((r + margin) * scale), Math.ceil(scale), Math.ceil(scale))
        }
      }
    }
    lastCanvas = canvas
  }

  typeSel.addEventListener('change', () => { renderFields(); generate() })
  root.querySelector('#qr-make').addEventListener('click', generate)
  root.querySelector('#qr-dl-svg').addEventListener('click', () => {
    if (!lastSvg) generate()
    downloadBlob(new Blob([lastSvg], { type: 'image/svg+xml' }), 'localkit-qr.svg')
  })
  root.querySelector('#qr-dl-png').addEventListener('click', () => {
    if (!lastCanvas) generate()
    lastCanvas?.toBlob((b) => b && downloadBlob(b, 'localkit-qr.png'), 'image/png')
  })

  // Scanner
  const scanOut = root.querySelector('#qr-scan-out')
  const scanText = root.querySelector('#qr-scan-text')
  function showScanResult(data) {
    scanText.textContent = data
    scanOut.classList.remove('hidden')
    showToast('QR Code terdeteksi!', 'success')
  }
  root.querySelector('#qr-scan-copy').addEventListener('click', async () => {
    if (await copyText(scanText.textContent)) showToast('Disalin.', 'success')
  })

  const scanDz = createDropzone({
    accept: ['.png', '.jpg', '.jpeg', '.webp'],
    label: 'Pilih gambar berisi QR Code',
    onChange: async (files) => {
      const f = files[0]
      if (!f || typeof window.jsQR !== 'function') return
      const img = new Image()
      const url = URL.createObjectURL(f)
      img.onload = () => {
        const c = document.createElement('canvas')
        c.width = img.naturalWidth
        c.height = img.naturalHeight
        const cctx = c.getContext('2d')
        cctx.drawImage(img, 0, 0)
        const idata = cctx.getImageData(0, 0, c.width, c.height)
        const code = window.jsQR(idata.data, idata.width, idata.height)
        URL.revokeObjectURL(url)
        if (code) showScanResult(code.data)
        else showToast('QR Code tidak ditemukan pada gambar.', 'error')
      }
      img.src = url
    },
  })
  root.querySelector('#qr-scan-dz').appendChild(scanDz.el)

  const videoEl = root.querySelector('#qr-video')
  const stopBtn = root.querySelector('#qr-cam-stop')
  let scanRaf = 0

  function stopCam() {
    cancelAnimationFrame(scanRaf)
    camStream?.getTracks().forEach((t) => t.stop())
    camStream = null
    videoEl.classList.add('hidden')
    stopBtn.classList.add('hidden')
  }

  root.querySelector('#qr-cam-start').addEventListener('click', async () => {
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      videoEl.srcObject = camStream
      await videoEl.play()
      videoEl.classList.remove('hidden')
      stopBtn.classList.remove('hidden')
      const c = document.createElement('canvas')
      const cctx = c.getContext('2d')
      const tick = () => {
        if (!camStream) return
        if (videoEl.readyState >= 2) {
          c.width = videoEl.videoWidth
          c.height = videoEl.videoHeight
          cctx.drawImage(videoEl, 0, 0)
          const id = cctx.getImageData(0, 0, c.width, c.height)
          const found = window.jsQR?.(id.data, id.width, id.height)
          if (found) {
            showScanResult(found.data)
            stopCam()
            return
          }
        }
        scanRaf = requestAnimationFrame(tick)
      }
      tick()
    } catch (err) {
      showToast('Tidak dapat mengakses kamera: ' + err.message, 'error')
    }
  })
  stopBtn.addEventListener('click', stopCam)

  root.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab
      root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === btn))
      root.querySelector('#qr-tab-gen').classList.toggle('hidden', tab !== 'gen')
      root.querySelector('#qr-tab-scan').classList.toggle('hidden', tab !== 'scan')
      if (tab !== 'scan') stopCam()
    })
  })

  renderFields()
  generate()
  return stopCam
}
