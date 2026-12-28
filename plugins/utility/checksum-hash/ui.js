import { copyText, formatBytes } from '/js/api.js'
import { Md5, md5Hex } from '/js/lib/md5.js'

const LARGE_FILE_BYTES = 50 * 1024 * 1024

function bufToHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function mount(root, ctx) {
  const { createDropzone, escapeHtml, showToast, submitJobFiles, waitForJob, prefillFiles } = ctx
  let selectedFile = prefillFiles[0] || null
  let lastHashes = null

  root.innerHTML = `
    <div class="panel">
      <div class="tabs">
        <button type="button" class="tab-btn active" data-tab="file">File</button>
        <button type="button" class="tab-btn" data-tab="text">Teks</button>
      </div>
      <div id="cs-tab-file">
        <div id="cs-dz"></div>
        <label class="checkbox-row" style="margin-top:10px">
          <input type="checkbox" id="cs-stream-server">
          <span>Paksa mode streaming server (hemat RAM untuk file sangat besar)</span>
        </label>
      </div>
      <div id="cs-tab-text" class="hidden">
        <div class="field">
          <label for="cs-text">Teks Input</label>
          <textarea id="cs-text" class="textarea" placeholder="Ketik atau tempel teks..."></textarea>
        </div>
      </div>
      <div class="btn-row" style="margin-top:14px">
        <button type="button" class="btn btn-primary" id="cs-run">Hitung Checksum</button>
      </div>
    </div>

    <div class="panel hidden" id="cs-results">
      <div class="panel-title" id="cs-res-title">Hasil Hash</div>
      <div id="cs-hash-rows" style="display:flex;flex-direction:column;gap:8px"></div>
      <div class="field" style="margin-top:14px">
        <label for="cs-verify">Verifikasi / Bandingkan Hash</label>
        <input id="cs-verify" class="input" style="font-family:var(--font-mono)" placeholder="Tempel hash referensi (MD5 / SHA-1 / SHA-256 / SHA-512)...">
        <div id="cs-verify-msg" class="field-hint"></div>
      </div>
    </div>
  `

  const dz = createDropzone({
    multiple: false,
    initialFiles: selectedFile ? [selectedFile] : [],
    label: 'Pilih atau seret file untuk dicek checksum',
    hint: 'File ≤ 50 MB diproses instan di browser; lebih besar otomatis streaming di server',
    onChange: (files) => { selectedFile = files[0] || null },
  })
  root.querySelector('#cs-dz').appendChild(dz.el)

  let activeTab = 'file'
  root.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab
      root.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === btn))
      root.querySelector('#cs-tab-file').classList.toggle('hidden', activeTab !== 'file')
      root.querySelector('#cs-tab-text').classList.toggle('hidden', activeTab !== 'text')
    })
  })

  const verifyInput = root.querySelector('#cs-verify')
  const verifyMsg = root.querySelector('#cs-verify-msg')
  function checkVerify() {
    if (!lastHashes) return
    const target = verifyInput.value.trim().toLowerCase()
    if (!target) {
      verifyMsg.textContent = ''
      verifyMsg.style.color = ''
      return
    }
    const matched = Object.entries(lastHashes).find(([, val]) => val.toLowerCase() === target)
    if (matched) {
      verifyMsg.textContent = `COCOK dengan ${matched[0].toUpperCase()}!`
      verifyMsg.style.color = 'var(--success)'
    } else {
      verifyMsg.textContent = 'TIDAK COCOK dengan hash mana pun.'
      verifyMsg.style.color = 'var(--danger)'
    }
  }
  verifyInput.addEventListener('input', checkVerify)

  function renderHashes(title, hashes) {
    lastHashes = hashes
    root.querySelector('#cs-res-title').textContent = title
    const rows = root.querySelector('#cs-hash-rows')
    rows.innerHTML = Object.entries(hashes)
      .map(
        ([algo, val]) => `
        <div style="display:grid;grid-template-columns:72px 1fr auto;gap:8px;align-items:center">
          <span class="pill">${algo.toUpperCase()}</span>
          <code class="mono-output" style="padding:6px 10px">${escapeHtml(val)}</code>
          <button type="button" class="btn btn-sm" data-copy-val="${escapeHtml(val)}">Salin</button>
        </div>`
      )
      .join('')
    rows.querySelectorAll('[data-copy-val]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (await copyText(btn.dataset.copyVal)) showToast('Hash disalin.', 'success')
      })
    })
    root.querySelector('#cs-results').classList.remove('hidden')
    checkVerify()
  }

  root.querySelector('#cs-run').addEventListener('click', async (e) => {
    const btn = e.currentTarget
    btn.disabled = true
    try {
      if (activeTab === 'text') {
        const bytes = new TextEncoder().encode(root.querySelector('#cs-text').value)
        const [sha1, sha256, sha512] = await Promise.all([
          crypto.subtle.digest('SHA-1', bytes),
          crypto.subtle.digest('SHA-256', bytes),
          crypto.subtle.digest('SHA-512', bytes),
        ])
        renderHashes(`Hash Teks (${formatBytes(bytes.length)}) — Browser`, {
          md5: md5Hex(bytes),
          sha1: bufToHex(sha1),
          sha256: bufToHex(sha256),
          sha512: bufToHex(sha512),
        })
      } else {
        if (!selectedFile) throw new Error('Pilih file terlebih dahulu.')
        const forceServer = root.querySelector('#cs-stream-server').checked
        if (forceServer || selectedFile.size > LARGE_FILE_BYTES) {
          showToast('Menghitung checksum via streaming server...', 'info')
          const job = await submitJobFiles({ toolId: 'checksum-hash', files: [selectedFile] })
          const done = await waitForJob(job.id)
          renderHashes(`Hash File: ${selectedFile.name} (${formatBytes(selectedFile.size)}) — Server`, done.meta.hashes)
        } else {
          const buf = new Uint8Array(await selectedFile.arrayBuffer())
          const md5 = new Md5().update(buf).digest()
          const [sha1, sha256, sha512] = await Promise.all([
            crypto.subtle.digest('SHA-1', buf),
            crypto.subtle.digest('SHA-256', buf),
            crypto.subtle.digest('SHA-512', buf),
          ])
          renderHashes(`Hash File: ${selectedFile.name} (${formatBytes(selectedFile.size)}) — Browser`, {
            md5,
            sha1: bufToHex(sha1),
            sha256: bufToHex(sha256),
            sha512: bufToHex(sha512),
          })
        }
      }
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
