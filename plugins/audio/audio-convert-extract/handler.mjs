import path from 'node:path'
import { runFfmpeg } from '../../../server/process-util.mjs'
import { sanitizeFilename } from '../../../server/security.mjs'

export async function run({ inputs, options, outDir, signal, onProgress }) {
  if (!inputs?.length) throw new Error('Pilih file audio atau video.')
  const input = inputs[0]
  const allowed = ['mp3', 'wav', 'flac', 'm4a', 'ogg', 'opus']
  const format = allowed.includes(options?.format) ? options.format : 'mp3'
  const bitrate = Math.max(64, Math.min(320, Number.parseInt(options?.bitrate || '192', 10)))
  const stem = path.basename(input.originalName, path.extname(input.originalName))
  const outName = sanitizeFilename(`${stem}.${format}`, `audio.${format}`)
  const outPath = path.join(outDir, outName)

  const args = ['-protocol_whitelist', 'file', '-i', input.path, '-map_metadata', '-1', '-vn']
  if (format === 'mp3') args.push('-c:a', 'libmp3lame', '-b:a', `${bitrate}k`)
  else if (format === 'm4a') args.push('-c:a', 'aac', '-b:a', `${bitrate}k`)
  else if (format === 'ogg') args.push('-c:a', 'libvorbis', '-b:a', `${bitrate}k`)
  else if (format === 'opus') args.push('-c:a', 'libopus', '-b:a', `${bitrate}k`)
  else if (format === 'flac') args.push('-c:a', 'flac')
  else args.push('-c:a', 'pcm_s16le')

  const sr = Number.parseInt(options?.sampleRate || '0', 10)
  if ([16000, 22050, 44100, 48000].includes(sr)) args.push('-ar', String(sr))
  args.push(outPath)

  await runFfmpeg(args, { signal, onProgress })
  return { files: [{ name: outName }], meta: { format, bitrate } }
}
