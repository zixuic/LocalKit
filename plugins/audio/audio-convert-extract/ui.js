export function mount(root, ctx) {
  const { createDropzone, showToast, submitJobFiles, openJobDrawer, prefillFiles } = ctx
  let file = prefillFiles[0] || null

  root.innerHTML = `
    <div class="panel">
      <div id="ace-dz"></div>
      <div class="grid-3" style="margin-top:12px">
        <div class="field">
          <label for="ace-fmt">Format Audio</label>
          <select id="ace-fmt" class="select">
            <option value="mp3">MP3</option>
            <option value="m4a">M4A (AAC)</option>
            <option value="wav">WAV (Lossless)</option>
            <option value="flac">FLAC (Lossless)</option>
            <option value="ogg">OGG</option>
            <option value="opus">OPUS (Hemat)</option>
          </select>
        </div>
        <div class="field">
          <label for="ace-br">Bitrate (kbps)</label>
          <select id="ace-br" class="select">
            <option value="96">96 kbps</option>
            <option value="128">128 kbps</option>
            <option value="192" selected>192 kbps</option>
            <option value="256">256 kbps</option>
            <option value="320">320 kbps</option>
          </select>
        </div>
        <div class="field">
          <label for="ace-sr">Sample Rate</label>
          <select id="ace-sr" class="select">
            <option value="0">Asli</option>
            <option value="48000">48 kHz</option>
            <option value="44100">44.1 kHz</option>
            <option value="22050">22.05 kHz</option>
            <option value="16000">16 kHz (Suara)</option>
          </select>
        </div>
      </div>
      <button type="button" class="btn btn-primary" id="ace-run">Konversi / Ekstrak</button>
    </div>
  `

  const dz = createDropzone({
    accept: ['.mp3', '.wav', '.flac', '.m4a', '.ogg', '.opus', '.aac', '.mp4', '.mkv', '.webm', '.mov'],
    initialFiles: file ? [file] : [],
    label: 'Pilih file audio atau video',
    onChange: (files) => { file = files[0] || null },
  })
  root.querySelector('#ace-dz').appendChild(dz.el)

  root.querySelector('#ace-run').addEventListener('click', async (e) => {
    if (!file) return showToast('Pilih file dulu.', 'error')
    const btn = e.currentTarget
    btn.disabled = true
    try {
      await submitJobFiles({
        toolId: 'audio-convert-extract',
        files: [file],
        options: {
          format: root.querySelector('#ace-fmt').value,
          bitrate: Number(root.querySelector('#ace-br').value),
          sampleRate: Number(root.querySelector('#ace-sr').value),
        },
      })
      showToast('Proses audio masuk antrean.', 'success')
      openJobDrawer()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      btn.disabled = false
    }
  })
}
