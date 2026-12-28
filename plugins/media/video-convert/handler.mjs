import path from 'node:path'
import { runFfmpeg } from '../../../server/process-util.mjs'
import { sanitizeFilename } from '../../../server/security.mjs'

export async function run({ inputs, options, outDir, signal, onProgress }) {
  if (!inputs?.length) throw new Error('Pilih file video.')
  const input = inputs[0]
  const allowed = ['mp4', 'mkv', 'webm', 'mov', 'avi']
  const format = allowed.includes(options?.format) ? options.format : 'mp4'
  const mute = Boolean(options?.mute)
  const stripMeta = options?.stripMeta !== false

  const stem = path.basename(input.originalName, path.extname(input.originalName))
  const outName = sanitizeFilename(`${stem}.${format}`, `converted.${format}`)
  const outPath = path.join(outDir, outName)

  const args = ['-protocol_whitelist', 'file', '-i', input.path]
  if (stripMeta) args.push('-map_metadata', '-1')
  args.push('-map', '0:v:0')
  if (mute) args.push('-an')
  else args.push('-map', '0:a:0?')

  args.push('-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-pix_fmt', 'yuv420p')
  if (format === 'webm') {
    args.push('-c:v', 'libvpx-vp9', '-crf', '32', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '4')
    if (!mute) args.push('-c:a', 'libopus', '-b:a', '128k')
  } else if (format === 'avi') {
    args.push('-c:v', 'mpeg4', '-q:v', '5')
    if (!mute) args.push('-c:a', 'libmp3lame', '-b:a', '160k')
  } else {
    args.push('-c:v', 'libx264', '-preset', 'fast', '-crf', '23')
    if (!mute) args.push('-c:a', 'aac', '-b:a', '160k')
    if (format === 'mp4' || format === 'mov') args.push('-movflags', '+faststart')
  }
  args.push(outPath)

  await runFfmpeg(args, { signal, onProgress })
  return { files: [{ name: outName }], meta: { format, mute } }
}
