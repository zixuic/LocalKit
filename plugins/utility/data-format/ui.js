import { copyText, downloadBlob } from '/js/api.js'

function parseCsv(text) {
  const rows = []
  let row = []
  let cur = ''
  let inQ = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (inQ) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++ }
      else if (ch === '"') inQ = false
      else cur += ch
    } else if (ch === '"') {
      inQ = true
    } else if (ch === ',') {
      row.push(cur); cur = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cur); cur = ''
      if (row.some((v) => v !== '')) rows.push(row)
      row = []
    } else {
      cur += ch
    }
  }
  if (cur || row.length) {
    row.push(cur)
    if (row.some((v) => v !== '')) rows.push(row)
  }
  if (!rows.length) return []
  const headers = rows[0]
  return rows.slice(1).map((r) => Object.fromEntries(headers.map((h, idx) => [h, r[idx] ?? ''])))
}

function toCsv(data) {
  const arr = Array.isArray(data) ? data : [data]
  if (!arr.length) return ''
  const cols = [...new Set(arr.flatMap((o) => (o && typeof o === 'object' ? Object.keys(o) : ['value'])))]
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
    return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
  }
  return [cols.map(esc).join(','), ...arr.map((o) => cols.map((c) => esc(typeof o === 'object' ? o?.[c] : o)).join(','))].join('\n')
}

export function mount(root, ctx) {
  const { showToast } = ctx

  root.innerHTML = `
    <div class="panel">
      <div class="grid-3">
        <div class="field">
          <label for="df-in-fmt">Format Input</label>
          <select id="df-in-fmt" class="select">
            <option value="json">JSON</option>
            <option value="yaml">YAML</option>
            <option value="csv">CSV</option>
          </select>
        </div>
        <div class="field">
          <label for="df-out-fmt">Format Output</label>
          <select id="df-out-fmt" class="select">
            <option value="json">JSON (Pretty)</option>
            <option value="json-min">JSON (Minify)</option>
            <option value="yaml" selected>YAML</option>
            <option value="csv">CSV</option>
          </select>
        </div>
        <div class="field" style="justify-content:flex-end">
          <button type="button" class="btn btn-primary" id="df-run">Konversi / Format</button>
        </div>
      </div>

      <div class="grid-2">
        <div class="field">
          <label for="df-in">Input</label>
          <textarea id="df-in" class="textarea" style="min-height:260px">{"nama":"LocalKit","versi":1,"fitur":["offline","cepat","tanpa-iklan"]}</textarea>
        </div>
        <div class="field">
          <label for="df-out">Output</label>
          <textarea id="df-out" class="textarea" style="min-height:260px" readonly></textarea>
        </div>
      </div>

      <div id="df-err" class="notice danger hidden"></div>
      <div class="btn-row">
        <button type="button" class="btn btn-sm" id="df-copy">Salin Output</button>
        <button type="button" class="btn btn-sm" id="df-dl">Unduh Output</button>
      </div>
    </div>
  `

  const errEl = root.querySelector('#df-err')
  const outEl = root.querySelector('#df-out')

  function convert() {
    errEl.classList.add('hidden')
    const inFmt = root.querySelector('#df-in-fmt').value
    const outFmt = root.querySelector('#df-out-fmt').value
    const raw = root.querySelector('#df-in').value

    try {
      let data
      if (inFmt === 'json') data = JSON.parse(raw)
      else if (inFmt === 'yaml') data = window.jsyaml.load(raw)
      else data = parseCsv(raw)

      let result = ''
      if (outFmt === 'json') result = JSON.stringify(data, null, 2)
      else if (outFmt === 'json-min') result = JSON.stringify(data)
      else if (outFmt === 'yaml') result = window.jsyaml.dump(data, { lineWidth: 100 })
      else result = toCsv(data)

      outEl.value = result
    } catch (err) {
      errEl.textContent = err.message
      errEl.classList.remove('hidden')
    }
  }

  root.querySelector('#df-run').addEventListener('click', convert)
  root.querySelector('#df-copy').addEventListener('click', async () => {
    if (outEl.value && (await copyText(outEl.value))) showToast('Output disalin.', 'success')
  })
  root.querySelector('#df-dl').addEventListener('click', () => {
    if (!outEl.value) return
    const outFmt = root.querySelector('#df-out-fmt').value
    const ext = outFmt.startsWith('json') ? 'json' : outFmt
    downloadBlob(new Blob([outEl.value], { type: 'text/plain;charset=utf-8' }), `converted.${ext}`)
  })

  convert()
}
