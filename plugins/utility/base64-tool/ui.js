import { copyText, downloadBlob } from '/js/api.js'

function bytesToBase64(bytes) {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

function base64ToBytes(b64) {
  const clean = b64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '')
  const bin = atob(clean)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function mount(root, ctx) {
  const { createDropzone, showToast } = ctx

  root.innerHTML = `
    <div class="panel">
      <div class="tabs">
        <button type="button" class="tab-btn active" data-tab="text">Teks UTF-8</button>
        <button type="button" class="tab-btn" data-tab="file">File &harr; Base64</button>
      </div>

      <div id="b64-tab-text">
        <div class="field">
          <label for="b64-in">Input</label>
          <textarea id="b64-in" class="textarea" placeholder="Masukkan teks atau Base64..."></textarea>
        </div>
        <div class="btn-row" style="margin-bottom:12px">
          <button type="button" class="btn btn-primary" id="b64-enc">Encode ke Base64</button>
          <button type="button" class="btn" id="b64-dec">Decode dari Base64</button>
          <button type="button" class="btn btn-sm" id="b64-copy">Salin Output</button>
        </div>
        <div class="field">
          <label for="b64-out">Output</label>
          <textarea id="b64-out" class="textarea" readonly></textarea>
        </div>
      </div>

      <div id="b64-tab-file" class="hidden">
        <div id="b64-dz"></div>
        <div class="field" style="margin-top:12px">
          <label for="b64-file-out">Base64 / Data URI (atau tempel untuk diunduh sebagai file)</label>
          <textarea id="b64-file-out" class="textarea" style="min-height:150px"></textarea>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-sm" id="b64-file-copy">Salin</button>
          <button type="button" class="btn btn-sm btn-primary" id="b64-file-dl">Unduh sebagai File</button>
        </div>
        <div id="b64-img-preview" style="margin-top:12px"></div>
      </div>
    </div>
  `

  const inEl = root.querySelector('#b64-in')
  const outEl = root.querySelector('#b64-out')
  const fOut = root.querySelector('#b64-file-out')
  const imgPrev = root.querySelector('#b64-img-preview')

  root.querySelector('#b64-enc').addEventListener('click', () => {
    outEl.value = bytesToBase64(new TextEncoder().encode(inEl.value))
  })
  root.querySelector('#b64-dec').addEventListener('click', () => {
    try {
      outEl.value = new TextDecoder().decode(base64ToBytes(inEl.value))
    } catch {
      showToast('Input bukan Base64 yang valid.', 'error')
    }
  })
  root.querySelector('#b64-copy').addEventListener('click', async () => {
    if (outEl.value && (await copyText(outEl.value))) showToast('Disalin.', 'success')
  })

  const dz = createDropzone({
    multiple: false,
    label: 'Pilih file untuk diubah ke Data URI Base64',
    onChange: async (files) => {
      const f = files[0]
      if (!f) return
      const bytes = new Uint8Array(await f.arrayBuffer())
      const uri = `data:${f.type || 'application/octet-stream'};base64,${bytesToBase64(bytes)}`
      fOut.value = uri
      imgPrev.innerHTML = f.type.startsWith('image/')
        ? `<img src="${uri}" alt="preview" style="max-width:260px;max-height:200px;border:1px solid var(--border);border-radius:6px">`
        : ''
    },
  })
  root.querySelector('#b64-dz').appendChild(dz.el)

  root.querySelector('#b64-file-copy').addEventListener('click', async () => {
    if (fOut.value && (await copyText(fOut.value))) showToast('Data URI disalin.', 'success')
  })
  root.querySelector('#b64-file-dl').addEventListener('click', () => {
    const val = fOut.value.trim()
    if (!val) return
    try {
      const mime = val.match(/^data:([^;]+);base64,/)?.[1] || 'application/octet-stream'
      const ext = mime.split('/')[1]?.split('+')[0] || 'bin'
      downloadBlob(new Blob([base64ToBytes(val)], { type: mime }), `decoded.${ext}`)
    } catch {
      showToast('Format Base64 tidak valid.', 'error')
    }
  })

  root.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.tab
      root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === btn))
      root.querySelector('#b64-tab-text').classList.toggle('hidden', t !== 'text')
      root.querySelector('#b64-tab-file').classList.toggle('hidden', t !== 'file')
    })
  })
}
