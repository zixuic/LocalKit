import path from 'node:path'
import { runFfmpeg } from '../../../server/process-util.mjs'
import { sanitizeFilename } from '../../../server/security.mjs'

function buildAtempoChain(factor) {
  const filters = []
  let rem = factor
  while (rem > 2.0) { filters.push('atempo=2.0'); rem /= 2.0 }
  while (rem < 0.5) { filters.push('atempo=0.5'); rem /= 0.5 }
  filters.push(`atempo=${rem.toFixed(4)}`)
  return filters
}

export async function run({ inputs, options, outDir, signal, onProgress }) {
  if (!inputs?.length) throw new Error('Pilih file audio.')
  const input = inputs[0]
  const speed = Math.max(0.5, Math.min(2.0, Number(options?.speed ?? 1.0)))
  const pitchSemitones = Math.max(-12, Math.min(12, Number(options?.pitch ?? 0)))
  const volumeDb = Math.max(-20, Math.min(20, Number(options?.volumeDb ?? 0)))

  const af = []
  if (pitchSemitones !== 0) {
    const ratio = Math.pow(2, pitchSemitones / 12)
    af.push(`asetrate=44100*${ratio.toFixed(4)}`)
    af.push('aresample=44100')
    af.push(...buildAtempoChain(speed / ratio))
  } else if (speed !== 1.0) {
    af.push(...buildAtempoChain(speed))
  }
  if (volumeDb !== 0) af.push(`volume=${volumeDb}dB`)

  const stem = path.basename(input.originalName, path.extname(input.originalName))
  const outName = sanitizeFilename(`${stem}_mod.mp3`, 'modified.mp3')
  const outPath = path.join(outDir, outName)

  const args = ['-protocol_whitelist', 'file', '-i', input.path]
  if (af.length) args.push('-af', af.join(','))
  args.push('-c:a', 'libmp3lame', '-b:a', '192k', outPath)
  await runFfmpeg(args, { signal, onProgress })
  return { files: [{ name: outName }], meta: { speed, pitchSemitones, volumeDb } }
}
