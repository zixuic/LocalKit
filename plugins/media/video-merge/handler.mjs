import fs from 'node:fs'
import path from 'node:path'
import { runFfmpeg } from '../../../server/process-util.mjs'

export async function run({ inputs, options, inDir, outDir, signal, onProgress }) {
  if (!inputs || inputs.length < 2) throw new Error('Pilih minimal 2 file video untuk digabung.')
  const mode = options?.mode === 'normalize' ? 'normalize' : 'fast'
  const outName = 'merged.mp4'
  const outPath = path.join(outDir, outName)

  if (mode === 'fast') {
    const listFile = path.join(inDir, 'concat.txt')
    const lines = inputs.map((f) => `file '${f.path.replaceAll('\\', '/').replaceAll("'", "'\\''")}'`)
    fs.writeFileSync(listFile, lines.join('\n'), 'utf8')
    await runFfmpeg(
      ['-f', 'concat', '-safe', '0', '-protocol_whitelist', 'file', '-i', listFile, '-c', 'copy', '-movflags', '+faststart', outPath],
      { signal, onProgress }
    )
  } else {
    const w = Math.max(320, Math.min(1920, Number.parseInt(options?.width || '1280', 10)))
    const h = Math.max(240, Math.min(1080, Number.parseInt(options?.height || '720', 10)))
    const args = ['-protocol_whitelist', 'file']
    for (const f of inputs) args.push('-i', f.path)
    const parts = inputs.map(
      (_, i) => `[${i}:v]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p[v${i}];`
    )
    const concatIn = inputs.map((_, i) => `[v${i}]`).join('')
    const filter = `${parts.join('')}${concatIn}concat=n=${inputs.length}:v=1:a=0[vout]`
    args.push('-filter_complex', filter, '-map', '[vout]', '-c:v', 'libx264', '-preset', 'fast', '-crf', '24', '-movflags', '+faststart', outPath)
    await runFfmpeg(args, { signal, onProgress })
  }

  return { files: [{ name: outName }], meta: { count: inputs.length, mode } }
}
