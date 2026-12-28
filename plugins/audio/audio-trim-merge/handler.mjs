import path from 'node:path'
import { runFfmpeg } from '../../../server/process-util.mjs'
import { sanitizeFilename } from '../../../server/security.mjs'

export async function run({ inputs, options, outDir, signal, onProgress }) {
  if (!inputs?.length) throw new Error('Pilih file audio.')
  const mode = options?.mode === 'merge' ? 'merge' : 'trim'

  if (mode === 'merge') {
    if (inputs.length < 2) throw new Error('Pilih minimal 2 file audio untuk digabung.')
    const outName = 'audio_merged.mp3'
    const outPath = path.join(outDir, outName)
    const args = ['-protocol_whitelist', 'file']
    for (const f of inputs) args.push('-i', f.path)
    const filterIn = inputs.map((_, i) => `[${i}:a]`).join('')
    args.push('-filter_complex', `${filterIn}concat=n=${inputs.length}:v=0:a=1[aout]`, '-map', '[aout]', '-c:a', 'libmp3lame', '-b:a', '192k', outPath)
    await runFfmpeg(args, { signal, onProgress })
    return { files: [{ name: outName }], meta: { mode: 'merge', count: inputs.length } }
  }

  const input = inputs[0]
  const start = Math.max(0, Number(options?.start ?? 0))
  const end = Number(options?.end ?? 0)
  const fade = Math.max(0, Math.min(5, Number(options?.fade ?? 0)))
  if (end > 0 && end <= start) throw new Error('Waktu akhir harus lebih besar dari waktu mulai.')

  const stem = path.basename(input.originalName, path.extname(input.originalName))
  const outName = sanitizeFilename(`${stem}_trim.mp3`, 'trimmed.mp3')
  const outPath = path.join(outDir, outName)

  const args = ['-protocol_whitelist', 'file', '-ss', String(start), '-i', input.path]
  if (end > 0) args.push('-t', String(end - start))
  const af = []
  if (fade > 0) {
    af.push(`afade=t=in:st=0:d=${fade}`)
    if (end > start + fade) af.push(`afade=t=out:st=${(end - start - fade).toFixed(2)}:d=${fade}`)
  }
  if (af.length) args.push('-af', af.join(','))
  args.push('-c:a', 'libmp3lame', '-b:a', '192k', outPath)
  await runFfmpeg(args, { signal, onProgress, durationSec: end > start ? end - start : 0 })
  return { files: [{ name: outName }], meta: { mode: 'trim', start, end } }
}
