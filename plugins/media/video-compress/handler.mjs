import path from 'node:path'
import fs from 'node:fs'
import { runFfmpeg } from '../../../server/process-util.mjs'
import { sanitizeFilename } from '../../../server/security.mjs'

export async function run({ inputs, options, outDir, signal, onProgress }) {
  if (!inputs?.length) throw new Error('Pilih file video.')
  const input = inputs[0]
  const crf = Math.max(18, Math.min(35, Number.parseInt(options?.crf || '26', 10)))
  const maxHeight = Number.parseInt(options?.maxHeight || '0', 10)
  const stem = path.basename(input.originalName, path.extname(input.originalName))
  const outName = sanitizeFilename(`${stem}_compressed.mp4`, 'compressed.mp4')
  const outPath = path.join(outDir, outName)

  const vfParts = []
  if ([480, 720, 1080].includes(maxHeight)) {
    vfParts.push(`scale=-2:'min(${maxHeight},ih)'`)
  }
  vfParts.push('pad=ceil(iw/2)*2:ceil(ih/2)*2')

  const args = [
    '-protocol_whitelist', 'file',
    '-i', input.path,
    '-map_metadata', '-1',
    '-map', '0:v:0',
    '-map', '0:a:0?',
    '-vf', vfParts.join(','),
    '-pix_fmt', 'yuv420p',
    '-c:v', 'libx264',
    '-preset', 'fast',
    '-crf', String(crf),
    '-c:a', 'aac',
    '-b:a', '128k',
    '-movflags', '+faststart',
    outPath,
  ]
  await runFfmpeg(args, { signal, onProgress })
  const outSize = fs.statSync(outPath).size
  return { files: [{ name: outName }], meta: { inputSize: input.size, outputSize: outSize, crf } }
}
