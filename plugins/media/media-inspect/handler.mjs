import fs from 'node:fs'
import path from 'node:path'
import { spawnProcess } from '../../../server/process-util.mjs'

export async function run({ inputs, outDir, signal }) {
  if (!inputs?.length) throw new Error('Pilih file media terlebih dahulu.')
  const input = inputs[0]
  const res = await spawnProcess(
    'ffprobe',
    ['-v', 'error', '-protocol_whitelist', 'file', '-show_format', '-show_streams', '-of', 'json', input.path],
    { signal }
  )
  const parsed = JSON.parse(res.stdout || '{}')
  const outName = 'media-info.json'
  fs.writeFileSync(path.join(outDir, outName), JSON.stringify(parsed, null, 2), 'utf8')
  const summary = {
    format: parsed.format?.format_long_name || parsed.format?.format_name || '-',
    duration: Number(parsed.format?.duration || 0),
    bitrate: Number(parsed.format?.bit_rate || 0),
    size: Number(parsed.format?.size || input.size || 0),
    streams: (parsed.streams || []).map((s) => ({
      type: s.codec_type,
      codec: s.codec_name,
      detail:
        s.codec_type === 'video'
          ? `${s.width}x${s.height} @ ${s.r_frame_rate || ''}`
          : s.codec_type === 'audio'
            ? `${s.sample_rate} Hz, ${s.channels} ch`
            : s.tags?.language || '-',
    })),
  }
  return {
    files: [{ name: outName, mime: 'application/json' }],
    meta: { summary, text: JSON.stringify(parsed, null, 2) },
  }
}
