import { copyText, downloadBlob } from '/js/api.js'

const MAGIC = new TextEncoder().encode('LKENC1') // 6 bytes
const ITERATIONS = 310000

async function deriveKey(password, salt) {
  const mat = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    mat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

async function encryptBytes(plainBytes, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(password, salt)
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes))
  const out = new Uint8Array(MAGIC.length + salt.length + iv.length + cipher.length)
  out.set(MAGIC, 0)
  out.set(salt, MAGIC.length)
  out.set(iv, MAGIC.length + 16)
  out.set(cipher, MAGIC.length + 28)
  return out
}

async function decryptBytes(blobBytes, password) {
  if (blobBytes.length < 35) throw new Error('Data terenkripsi tidak valid.')
  for (let i = 0; i < MAGIC.length; i++) {
    if (blobBytes[i] !== MAGIC[i]) throw new Error('Format header bukan enkripsi LocalKit (LKENC1).')
  }
  const salt = blobBytes.subarray(MAGIC.length, MAGIC.length + 16)
  const iv = blobBytes.subarray(MAGIC.length + 16, MAGIC.length + 28)
  const cipher = blobBytes.subarray(MAGIC.length + 28)
  const key = await deriveKey(password, salt)
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher))
}

function toB64(bytes) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

function fromB64(str) {
  const bin = atob(str.trim())
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function mount(root, ctx) {
  const { createDropzone, showToast } = ctx
  let selectedFile = null

  root.innerHTML = `
    <div class="panel">
      <div class="tabs">
        <button type="button" class="tab-btn active" data-tab="text">Teks</button>
        <button type="button" class="tab-btn" data-tab="file">File</button>
      </div>

      <div class="field">
        <label for="aes-pw">Password / Passphrase</label>
        <input id="aes-pw" type="password" class="input" placeholder="Masukkan password rahasia...">
        <span class="field-hint">Password tidak pernah dikirim ke server. Jika lupa, data tidak dapat dipulihkan.</span>
      </div>

      <div id="aes-tab-text">
        <div class="field">
          <label for="aes-in">Teks Asli / Teks Terenkripsi (Base64)</label>
          <textarea id="aes-in" class="textarea" placeholder="Ketik pesan rahasia atau tempel hasil enkripsi..."></textarea>
        </div>
        <div class="btn-row" style="margin-bottom:12px">
          <button type="button" class="btn btn-primary" id="aes-enc-txt">Enkripsi</button>
          <button type="button" class="btn" id="aes-dec-txt">Dekripsi</button>
          <button type="button" class="btn btn-sm" id="aes-copy">Salin Hasil</button>
        </div>
        <div class="field">
          <label for="aes-out">Hasil</label>
          <textarea id="aes-out" class="textarea" readonly></textarea>
        </div>
      </div>

      <div id="aes-tab-file" class="hidden">
        <div id="aes-dz"></div>
        <div class="btn-row" style="margin-top:12px">
          <button type="button" class="btn btn-primary" id="aes-enc-file">Enkripsi &amp; Unduh (.lkenc)</button>
          <button type="button" class="btn" id="aes-dec-file">Dekripsi &amp; Unduh</button>
        </div>
      </div>
    </div>
  `

  const pwEl = root.querySelector('#aes-pw')
  const inEl = root.querySelector('#aes-in')
  const outEl = root.querySelector('#aes-out')

  root.querySelector('#aes-enc-txt').addEventListener('click', async () => {
    const pw = pwEl.value
    if (!pw) return showToast('Masukkan password dulu.', 'error')
    try {
      const enc = await encryptBytes(new TextEncoder().encode(inEl.value), pw)
      outEl.value = toB64(enc)
      showToast('Teks berhasil dienkripsi.', 'success')
    } catch (err) {
      showToast(err.message, 'error')
    }
  })

  root.querySelector('#aes-dec-txt').addEventListener('click', async () => {
    const pw = pwEl.value
    if (!pw) return showToast('Masukkan password dulu.', 'error')
    try {
      const dec = await decryptBytes(fromB64(inEl.value), pw)
      outEl.value = new TextDecoder().decode(dec)
      showToast('Teks berhasil didekripsi.', 'success')
    } catch {
      showToast('Dekripsi gagal. Password salah atau data rusak.', 'error')
    }
  })

  root.querySelector('#aes-copy').addEventListener('click', async () => {
    if (outEl.value && (await copyText(outEl.value))) showToast('Disalin.', 'success')
  })

  const dz = createDropzone({
    multiple: false,
    label: 'Pilih file untuk dienkripsi / didekripsi di browser',
    onChange: (files) => { selectedFile = files[0] || null },
  })
  root.querySelector('#aes-dz').appendChild(dz.el)

  root.querySelector('#aes-enc-file').addEventListener('click', async () => {
    if (!selectedFile || !pwEl.value) return showToast('Pilih file dan isi password.', 'error')
    try {
      const enc = await encryptBytes(new Uint8Array(await selectedFile.arrayBuffer()), pwEl.value)
      downloadBlob(new Blob([enc], { type: 'application/octet-stream' }), `${selectedFile.name}.lkenc`)
      showToast('File terenkripsi diunduh.', 'success')
    } catch (err) {
      showToast(err.message, 'error')
    }
  })

  root.querySelector('#aes-dec-file').addEventListener('click', async () => {
    if (!selectedFile || !pwEl.value) return showToast('Pilih file dan isi password.', 'error')
    try {
      const dec = await decryptBytes(new Uint8Array(await selectedFile.arrayBuffer()), pwEl.value)
      const outName = selectedFile.name.replace(/\.lkenc$/i, '') || 'decrypted.bin'
      downloadBlob(new Blob([dec], { type: 'application/octet-stream' }), outName)
      showToast('File berhasil didekripsi.', 'success')
    } catch {
      showToast('Dekripsi file gagal. Password salah atau format tidak valid.', 'error')
    }
  })

  root.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.tab
      root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === btn))
      root.querySelector('#aes-tab-text').classList.toggle('hidden', t !== 'text')
      root.querySelector('#aes-tab-file').classList.toggle('hidden', t !== 'file')
    })
  })
}
