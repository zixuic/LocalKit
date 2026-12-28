function computeLineDiff(aLines, bLines) {
  const n = aLines.length
  const m = bLines.length
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (aLines[i] === bLines[j]) dp[i][j] = dp[i + 1][j + 1] + 1
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const out = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (aLines[i] === bLines[j]) {
      out.push({ type: 'same', text: aLines[i] })
      i++; j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'del', text: aLines[i] })
      i++
    } else {
      out.push({ type: 'add', text: bLines[j] })
      j++
    }
  }
  while (i < n) out.push({ type: 'del', text: aLines[i++] })
  while (j < m) out.push({ type: 'add', text: bLines[j++] })
  return out
}

export function mount(root, ctx) {
  const { escapeHtml } = ctx
  root.innerHTML = `
    <div class="panel">
      <div class="grid-2">
        <div class="field">
          <label for="diff-a">Teks Asli (A)</label>
          <textarea id="diff-a" class="textarea" style="min-height:180px">Halo dunia
Baris kedua lama
Baris ketiga tetap</textarea>
        </div>
        <div class="field">
          <label for="diff-b">Teks Baru (B)</label>
          <textarea id="diff-b" class="textarea" style="min-height:180px">Halo dunia
Baris kedua baru
Baris ketiga tetap
Baris tambahan</textarea>
        </div>
      </div>
      <div class="btn-row" style="justify-content:space-between">
        <button type="button" class="btn btn-primary" id="diff-run">Bandingkan</button>
        <div id="diff-stats" class="btn-row"></div>
      </div>
    </div>
    <div class="panel">
      <div class="panel-title">Hasil Perbandingan</div>
      <div id="diff-out" style="border:1px solid var(--border);border-radius:var(--radius-sm);overflow:hidden"></div>
    </div>
  `

  function runDiff() {
    const a = root.querySelector('#diff-a').value.replaceAll('\r\n', '\n').split('\n')
    const b = root.querySelector('#diff-b').value.replaceAll('\r\n', '\n').split('\n')
    const rows = computeLineDiff(a, b)
    const added = rows.filter((r) => r.type === 'add').length
    const removed = rows.filter((r) => r.type === 'del').length
    root.querySelector('#diff-stats').innerHTML = `
      <span class="pill offline">+${added} ditambah</span>
      <span class="pill danger">-${removed} dihapus</span>`
    root.querySelector('#diff-out').innerHTML = rows
      .map((r) => {
        const prefix = r.type === 'add' ? '+ ' : r.type === 'del' ? '- ' : '  '
        const cls = r.type === 'add' ? 'diff-add' : r.type === 'del' ? 'diff-del' : 'diff-same'
        return `<div class="diff-line ${cls}">${prefix}${escapeHtml(r.text)}</div>`
      })
      .join('')
  }

  root.querySelector('#diff-run').addEventListener('click', runDiff)
  runDiff()
}
