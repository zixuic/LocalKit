import path from 'node:path'
import { runFfmpeg } from '../../../server/process-util.mjs'
import { sanitizeFilename } from '../../../server/security.mjs'

export async function run({ inputs, options, outDir, signal, onProgress }) {
  if (!inputs?.length) throw new Error('Pilih file video.')
  const input = inputs[0]
  const start = Math.max(0, Number(options?.start ?? 0))
  const duration = Math.max(0.5, Math.min(30, Number(options?.duration ?? 5)))
  const fps = Math.max(5, Math.min(24, Number.parseInt(options?.fps || '12', 10)))
  const width = Math.max(160, Math.min(800, Number.parseInt(options?.width || '480', 10)))
  const format = options?.format === 'webp' ? 'webp' : 'gif'
  const stem = path.basename(input.originalName, path.extname(input.originalName))
  const outName = sanitizeFilename(`${stem}.${format}`, `animation.${format}`)
  const outPath = path.join(outDir, outName)

  if (format === 'webp') {
    await runFfmpeg(
      [
        '-protocol_whitelist', 'file',
        '-ss', String(start), '-t', String(duration),
        '-i', input.path,
        '-vf', `fps=${fps},scale=${width}:-1:flags=lanczos`,
        '-loop', '0', '-q:v', '70', '-an',
        outPath,
      ],
      { signal, onProgress, durationSec: duration }
    )
  } else {
    const filter = `fps=${fps},scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer`
    await runFfmpeg(
      [
        '-protocol_whitelist', 'file',
        '-ss', String(start), '-t', String(duration),
        '-i', input.path,
        '-vf', filter,
        '-loop', '0',
        outPath,
      ],
      { signal, onProgress, durationSec: duration }
    )
  }
  return { files: [{ name: outName }], meta: { format, fps, width, duration } }
}
