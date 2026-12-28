import { downloadBlob } from '/js/api.js'

export function mount(root, ctx) {
  const { createDropzone, showToast, prefillFiles } = ctx
  let img = null
  let fileName = 'gambar'
  let angle = 0
  let flipX = false
  let flipY = false

  root.innerHTML = `
    <div class="panel">
      <div id="irc-dz"></div>
      <div id="irc-controls" class="hidden" style="margin-top:14px">
        <div class="grid-3">
          <div class="field">
            <label for="irc-ratio">Rasio Crop (Center)</label>
            <select id="irc-ratio" class="select">
              <option value="free">Asli (Tanpa Crop)</option>
              <option value="1">1:1 (Square)</option>
              <option value="1.7778">16:9 (Landscape)</option>
              <option value="1.3333">4:3</option>
              <option value="0.8">4:5 (Portrait IG)</option>
              <option value="0.5625">9:16 (Story/Reels)</option>
            </select>
          </div>
          <div class="field">
            <label for="irc-w">Lebar Output (px)</label>
            <input id="irc-w" type="number" class="input" min="16" max="8000">
          </div>
          <div class="field">
            <label for="irc-h">Tinggi Output (px)</label>
            <input id="irc-h" type="number" class="input" min="16" max="8000">
          </div>
        </div>
        <div class="btn-row" style="margin-bottom:12px">
          <label class="checkbox-row"><input type="checkbox" id="irc-lock" checked><span>Kunci rasio</span></label>
          <button type="button" class="btn btn-sm" id="irc-rot">Putar 90&deg;</button>
          <button type="button" class="btn btn-sm" id="irc-fx">Flip H</button>
          <button type="button" class="btn btn-sm" id="irc-fy">Flip V</button>
          <select id="irc-fmt" class="select" style="width:auto">
            <option value="image/png">PNG</option>
            <option value="image/jpeg">JPG</option>
            <option value="image/webp" selected>WEBP</option>
          </select>
          <button type="button" class="btn btn-primary" id="irc-dl">Unduh Hasil</button>
        </div>
        <div style="border:1px solid var(--border);border-radius:var(--radius-sm);padding:10px;background:var(--bg);text-align:center">
          <canvas id="irc-canvas" style="max-width:100%;max-height:360px"></canvas>
        </div>
      </div>
    </div>
  `

  const wEl = root.querySelector('#irc-w')
  const hEl = root.querySelector('#irc-h')
  const ratioEl = root.querySelector('#irc-ratio')
  const lockEl = root.querySelector('#irc-lock')
  const canvas = root.querySelector('#irc-canvas')

  function computeCrop() {
    if (!img) return { sx: 0, sy: 0, sw: 0, sh: 0 }
    let sw = img.naturalWidth
    let sh = img.naturalHeight
    const rVal = ratioEl.value
    if (rVal !== 'free') {
      const target = Number(rVal)
      const cur = sw / sh
      if (cur > target) sw = Math.round(sh * target)
      else sh = Math.round(sw / target)
    }
    return { sx: Math.floor((img.naturalWidth - sw) / 2), sy: Math.floor((img.naturalHeight - sh) / 2), sw, sh }
  }

  function redraw() {
    if (!img) return
    const { sx, sy, sw, sh } = computeCrop()
    const outW = Math.max(16, Number(wEl.value) || sw)
    const outH = Math.max(16, Number(hEl.value) || sh)
    const swapped = angle % 180 !== 0
    canvas.width = swapped ? outH : outW
    canvas.height = swapped ? outW : outH
    const cctx = canvas.getContext('2d')
    cctx.save()
    cctx.translate(canvas.width / 2, canvas.height / 2)
    cctx.rotate((angle * Math.PI) / 180)
    cctx.scale(flipX ? -1 : 1, flipY ? -1 : 1)
    cctx.drawImage(img, sx, sy, sw, sh, -outW / 2, -outH / 2, outW, outH)
    cctx.restore()
  }

  function loadFile(f) {
    if (!f) return
    fileName = f.name.replace(/\.[^.]+$/, '')
    const url = URL.createObjectURL(f)
    const im = new Image()
    im.onload = () => {
      img = im
      angle = 0; flipX = false; flipY = false
      wEl.value = String(im.naturalWidth)
      hEl.value = String(im.naturalHeight)
      root.querySelector('#irc-controls').classList.remove('hidden')
      redraw()
      URL.revokeObjectURL(url)
    }
    im.src = url
  }

  const dz = createDropzone({
    accept: ['.png', '.jpg', '.jpeg', '.webp'],
    initialFiles: prefillFiles[0] ? [prefillFiles[0]] : [],
    label: 'Pilih gambar untuk di-resize atau crop',
    onChange: (files) => loadFile(files[0]),
  })
  root.querySelector('#irc-dz').appendChild(dz.el)
  if (prefillFiles[0]) loadFile(prefillFiles[0])

  ratioEl.addEventListener('change', () => {
    const { sw, sh } = computeCrop()
    wEl.value = String(sw)
    hEl.value = String(sh)
    redraw()
  })
  wEl.addEventListener('input', () => {
    if (img && lockEl.checked) {
      const { sw, sh } = computeCrop()
      hEl.value = String(Math.max(1, Math.round((Number(wEl.value) / sw) * sh)))
    }
    redraw()
  })
  hEl.addEventListener('input', () => {
    if (img && lockEl.checked) {
      const { sw, sh } = computeCrop()
      wEl.value = String(Math.max(1, Math.round((Number(hEl.value) / sh) * sw)))
    }
    redraw()
  })
  root.querySelector('#irc-rot').addEventListener('click', () => { angle = (angle + 90) % 360; redraw() })
  root.querySelector('#irc-fx').addEventListener('click', () => { flipX = !flipX; redraw() })
  root.querySelector('#irc-fy').addEventListener('click', () => { flipY = !flipY; redraw() })
  root.querySelector('#irc-dl').addEventListener('click', () => {
    if (!img) return showToast('Pilih gambar dulu.', 'error')
    const mime = root.querySelector('#irc-fmt').value
    const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png'
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, `${fileName}_edited.${ext}`)
    }, mime, 0.9)
  })
}
