import path from 'node:path'
import { runFfmpeg } from '../../../server/process-util.mjs'
import { sanitizeFilename } from '../../../server/security.mjs'

export async function run({ inputs, options, outDir, signal, onProgress }) {
  if (!inputs?.length) throw new Error('Pilih file video terlebih dahulu.')
  const input = inputs[0]
  const start = Math.max(0, Number(options?.start ?? 0))
  const end = Number(options?.end ?? 0)
  const accurate = Boolean(options?.accurate)
  if (end > 0 && end <= start) throw new Error('Waktu akhir harus lebih besar dari waktu mulai.')

  const ext = path.extname(input.originalName).toLowerCase()
  const outExt = accurate ? '.mp4' : ['.mp4', '.mkv', '.webm', '.mov'].includes(ext) ? ext : '.mp4'
  const stem = path.basename(input.originalName, ext)
  const outName = sanitizeFilename(`${stem}_cut${outExt}`, `trimmed${outExt}`)
  const outPath = path.join(outDir, outName)

  const args = ['-protocol_whitelist', 'file', '-ss', String(start), '-i', input.path]
  if (end > 0) args.push('-t', String(end - start))
  args.push('-map_metadata', '-1')
  if (accurate) {
    args.push('-c:v', 'libx264', '-preset', 'fast', '-crf', '22', '-c:a', 'aac', '-movflags', '+faststart')
  } else {
    args.push('-c', 'copy', '-avoid_negative_ts', 'make_zero')
  }
  args.push(outPath)

  await runFfmpeg(args, { signal, onProgress, durationSec: end > start ? end - start : 0 })
  return { files: [{ name: outName }], meta: { start, end, accurate } }
}
