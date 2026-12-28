import { copyText } from '/js/api.js'

const WORDS = [
  'langit', 'hutan', 'sungai', 'ombak', 'bintang', 'awan', 'angin', 'batu', 'pohon', 'daun',
  'pagi', 'senja', 'malam', 'cahaya', 'bayang', 'gunung', 'lembah', 'pulau', 'pantai', 'pasir',
  'bunga', 'padi', 'kopi', 'rotan', 'bambu', 'kayu', 'besi', 'emas', 'perak', 'kaca',
  'layar', 'kapal', 'jembatan', 'jalan', 'kota', 'desa', 'rumah', 'pintu', 'jendela', 'buku',
  'pena', 'peta', 'kompas', 'jam', 'suara', 'nada', 'musik', 'irama', 'warna', 'pelangi',
]

function randInt(max) {
  const arr = new Uint32Array(1)
  const limit = Math.floor(0x100000000 / max) * max
  let x
  do {
    crypto.getRandomValues(arr)
    x = arr[0]
  } while (x >= limit)
  return x % max
}

function uuidv7() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  const now = BigInt(Date.now())
  bytes[0] = Number((now >> 40n) & 0xffn)
  bytes[1] = Number((now >> 32n) & 0xffn)
  bytes[2] = Number((now >> 24n) & 0xffn)
  bytes[3] = Number((now >> 16n) & 0xffn)
  bytes[4] = Number((now >> 8n) & 0xffn)
  bytes[5] = Number(now & 0xffn)
  bytes[6] = (bytes[6] & 0x0f) | 0x70
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function mount(root, ctx) {
  const { showToast } = ctx
  root.innerHTML = `
    <div class="grid-2">
      <div class="panel">
        <div class="panel-title">Generator Password &amp; Passphrase</div>
        <div class="field">
          <label for="pw-len">Panjang Password: <span id="pw-len-val">20</span></label>
          <input id="pw-len" type="range" min="8" max="64" value="20">
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:12px;margin-bottom:12px">
          <label class="checkbox-row"><input type="checkbox" id="pw-upper" checked>A-Z</label>
          <label class="checkbox-row"><input type="checkbox" id="pw-lower" checked>a-z</label>
          <label class="checkbox-row"><input type="checkbox" id="pw-num" checked>0-9</label>
          <label class="checkbox-row"><input type="checkbox" id="pw-sym" checked>!@#$%</label>
        </div>
        <div class="btn-row" style="margin-bottom:10px">
          <button type="button" class="btn btn-primary" id="pw-gen">Buat Password</button>
          <button type="button" class="btn" id="pp-gen">Passphrase (5 kata)</button>
          <button type="button" class="btn btn-sm" id="pw-copy">Salin</button>
        </div>
        <div class="mono-output" id="pw-out"></div>
        <div class="field-hint" id="pw-entropy" style="margin-top:6px"></div>
      </div>

      <div class="panel">
        <div class="panel-title">Batch UUID &amp; Hex Token</div>
        <div class="grid-2">
          <div class="field">
            <label for="id-type">Tipe</label>
            <select id="id-type" class="select">
              <option value="v4">UUID v4 (Acak)</option>
              <option value="v7">UUID v7 (Berbasis Waktu)</option>
              <option value="hex32">Token Hex 256-bit</option>
              <option value="b64">Token Base64URL 256-bit</option>
            </select>
          </div>
          <div class="field">
            <label for="id-count">Jumlah</label>
            <input id="id-count" type="number" class="input" min="1" max="50" value="5">
          </div>
        </div>
        <div class="btn-row" style="margin-bottom:10px">
          <button type="button" class="btn btn-primary" id="id-gen">Generate</button>
          <button type="button" class="btn btn-sm" id="id-copy">Salin Semua</button>
        </div>
        <textarea id="id-out" class="textarea" aria-label="Hasil batch UUID dan token" style="min-height:130px" readonly></textarea>
      </div>
    </div>
  `

  const lenEl = root.querySelector('#pw-len')
  const pwOut = root.querySelector('#pw-out')
  const entEl = root.querySelector('#pw-entropy')

  function genPassword() {
    const len = Number(lenEl.value)
    root.querySelector('#pw-len-val').textContent = String(len)
    let pool = ''
    if (root.querySelector('#pw-upper').checked) pool += 'ABCDEFGHJKLMNPQRSTUVWXYZIO'
    if (root.querySelector('#pw-lower').checked) pool += 'abcdefghijkmnopqrstuvwxyzl'
    if (root.querySelector('#pw-num').checked) pool += '0123456789'
    if (root.querySelector('#pw-sym').checked) pool += '!@#$%^&*()-_=+[]{}?'
    if (!pool) pool = 'abcdefghijklmnopqrstuvwxyz'
    let s = ''
    for (let i = 0; i < len; i++) s += pool[randInt(pool.length)]
    pwOut.textContent = s
    const bits = Math.round(len * Math.log2(pool.length))
    entEl.textContent = `Estimasi entropi: ~${bits} bit`
  }

  function genPassphrase() {
    const words = Array.from({ length: 5 }, () => WORDS[randInt(WORDS.length)])
    pwOut.textContent = words.join('-') + '-' + (10 + randInt(89))
    entEl.textContent = `Estimasi entropi: ~${Math.round(5 * Math.log2(WORDS.length) + Math.log2(90))} bit`
  }

  function genIds() {
    const type = root.querySelector('#id-type').value
    const count = Math.max(1, Math.min(50, Number(root.querySelector('#id-count').value) || 1))
    const lines = []
    for (let i = 0; i < count; i++) {
      if (type === 'v4') lines.push(crypto.randomUUID())
      else if (type === 'v7') lines.push(uuidv7())
      else if (type === 'hex32') {
        const b = new Uint8Array(32)
        crypto.getRandomValues(b)
        lines.push([...b].map((x) => x.toString(16).padStart(2, '0')).join(''))
      } else {
        const b = new Uint8Array(32)
        crypto.getRandomValues(b)
        lines.push(btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''))
      }
    }
    root.querySelector('#id-out').value = lines.join('\n')
  }

  lenEl.addEventListener('input', genPassword)
  root.querySelector('#pw-gen').addEventListener('click', genPassword)
  root.querySelector('#pp-gen').addEventListener('click', genPassphrase)
  root.querySelector('#pw-copy').addEventListener('click', async () => {
    if (await copyText(pwOut.textContent)) showToast('Password disalin.', 'success')
  })
  root.querySelector('#id-gen').addEventListener('click', genIds)
  root.querySelector('#id-copy').addEventListener('click', async () => {
    if (await copyText(root.querySelector('#id-out').value)) showToast('Semua ID disalin.', 'success')
  })

  genPassword()
  genIds()
}
