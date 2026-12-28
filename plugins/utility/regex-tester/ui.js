export function mount(root, ctx) {
  const { escapeHtml } = ctx
  root.innerHTML = `
    <div class="panel">
      <div class="grid-2">
        <div class="field">
          <label for="rx-pat">Pola Regex</label>
          <input id="rx-pat" class="input" style="font-family:var(--font-mono)" value="\\b[\\w.-]+@[\\w.-]+\\.\\w+\\b">
        </div>
        <div class="field">
          <label for="rx-flags">Flags</label>
          <input id="rx-flags" class="input" style="font-family:var(--font-mono)" value="gi">
        </div>
      </div>
      <div class="field">
        <label for="rx-sample">Teks Uji</label>
        <textarea id="rx-sample" class="textarea">Hubungi admin@localkit.dev atau support@example.org untuk info.</textarea>
      </div>
      <div class="field">
        <label for="rx-repl">Ganti Dengan (Opsional Replace)</label>
        <input id="rx-repl" class="input" style="font-family:var(--font-mono)" placeholder="[DISENSOR]">
      </div>
      <div class="btn-row">
        <span class="pill" id="rx-count">0 match</span>
        <button type="button" class="btn btn-sm" data-preset="\\b[\\w.-]+@[\\w.-]+\\.\\w+\\b">Email</button>
        <button type="button" class="btn btn-sm" data-preset="https?://[^\\s]+">URL</button>
        <button type="button" class="btn btn-sm" data-preset="\\b(?:\\+62|08)\\d{8,12}\\b">No HP ID</button>
      </div>
      <div id="rx-err" class="notice danger hidden" style="margin-top:10px"></div>
    </div>

    <div class="panel">
      <div class="panel-title">Highlight Kecocokan</div>
      <div id="rx-preview" class="mono-output regex-preview"></div>
      <div id="rx-repl-wrap" class="hidden" style="margin-top:12px">
        <div class="field-hint" style="margin-bottom:4px">Hasil Replace:</div>
        <div id="rx-repl-out" class="mono-output"></div>
      </div>
    </div>
  `

  const patEl = root.querySelector('#rx-pat')
  const flagsEl = root.querySelector('#rx-flags')
  const sampleEl = root.querySelector('#rx-sample')
  const replEl = root.querySelector('#rx-repl')
  const errEl = root.querySelector('#rx-err')
  const prevEl = root.querySelector('#rx-preview')
  const countEl = root.querySelector('#rx-count')
  const replWrap = root.querySelector('#rx-repl-wrap')
  const replOut = root.querySelector('#rx-repl-out')

  function update() {
    errEl.classList.add('hidden')
    const pat = patEl.value
    const rawFlags = flagsEl.value.replace(/[^gimsuy]/g, '')
    const text = sampleEl.value
    if (!pat) {
      prevEl.textContent = text
      countEl.textContent = '0 match'
      replWrap.classList.add('hidden')
      return
    }
    try {
      const re = new RegExp(pat, rawFlags)
      const gFlags = rawFlags.includes('g') ? rawFlags : `${rawFlags}g`
      const gRe = new RegExp(pat, gFlags)
      let matches = 0
      let html = ''
      let lastIdx = 0
      for (const m of text.matchAll(gRe)) {
        if (m[0] === '') {
          if (matches++ > 500) break
          continue
        }
        matches++
        html += escapeHtml(text.slice(lastIdx, m.index))
        html += `<mark>${escapeHtml(m[0])}</mark>`
        lastIdx = m.index + m[0].length
        if (!rawFlags.includes('g')) break
      }
      html += escapeHtml(text.slice(lastIdx))
      prevEl.innerHTML = html || escapeHtml(text)
      countEl.textContent = `${matches} match`

      if (replEl.value) {
        replOut.textContent = text.replace(re, replEl.value)
        replWrap.classList.remove('hidden')
      } else {
        replWrap.classList.add('hidden')
      }
    } catch (err) {
      errEl.textContent = err.message
      errEl.classList.remove('hidden')
    }
  }

  ;[patEl, flagsEl, sampleEl, replEl].forEach((el) => el.addEventListener('input', update))
  root.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      patEl.value = btn.dataset.preset
      update()
    })
  })
  update()
}
