import path from 'node:path'
import { runFfmpeg } from '../../../server/process-util.mjs'
import { sanitizeFilename } from '../../../server/security.mjs'

export async function run({ inputs, options, outDir, signal, onProgress }) {
  if (!inputs?.length) throw new Error('Pilih file audio.')
  const input = inputs[0]
  const target = [-14, -16, -23].includes(Number(options?.lufs)) ? Number(options.lufs) : -16
  const trimSilence = Boolean(options?.trimSilence)

  const af = []
  if (trimSilence) {
    af.push('silenceremove=start_periods=1:start_threshold=-40dB:stop_periods=-1:stop_duration=0.7:stop_threshold=-40dB')
  }
  af.push(`loudnorm=I=${target}:TP=-1.5:LRA=11`)

  const stem = path.basename(input.originalName, path.extname(input.originalName))
  const outName = sanitizeFilename(`${stem}_norm.mp3`, 'normalized.mp3')
  const outPath = path.join(outDir, outName)

  await runFfmpeg(
    ['-protocol_whitelist', 'file', '-i', input.path, '-af', af.join(','), '-c:a', 'libmp3lame', '-b:a', '192k', outPath],
    { signal, onProgress }
  )
  return { files: [{ name: outName }], meta: { targetLufs: target, trimSilence } }
}
