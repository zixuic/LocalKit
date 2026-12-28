import fs from 'node:fs'
import path from 'node:path'
import { spawnProcess } from '../../../server/process-util.mjs'
import { sanitizeFilename, validatePublicUrl } from '../../../server/security.mjs'

function baseYtArgs(config) {
  const args = [
    '-m', 'yt_dlp',
    '--ignore-config',
    '--no-playlist',
    '--no-cache-dir',
    '--js-runtimes', 'node',
    '--newline',
  ]
  if (config.ytdlpProxy) args.push('--proxy', config.ytdlpProxy)
  if (config.ytdlpCookiesFile && fs.existsSync(config.ytdlpCookiesFile)) {
    args.push('--cookies', config.ytdlpCookiesFile)
  }
  return args
}

export async function probeUrl(rawUrl, { config, engineManager }) {
  const url = await validatePublicUrl(rawUrl)
  const pyBin = engineManager.getPythonBin()
  const args = [...baseYtArgs(config), '--dump-single-json', '--no-download', '--', url]
  const res = await spawnProcess(pyBin, args, { env: { PYTHONUTF8: '1' } })
  const info = JSON.parse(res.stdout)
  return {
    title: info.title || 'Media',
    duration: info.duration || 0,
    uploader: info.uploader || info.channel || '',
    thumbnail: typeof info.thumbnail === 'string' && /^https?:\/\//.test(info.thumbnail) ? info.thumbnail : null,
    webpageUrl: info.webpage_url || url,
  }
}

export async function run({ options, outDir, config, engineManager, signal, onProgress }) {
  const url = await validatePublicUrl(options?.url)
  const mode = options?.mode === 'audio' ? 'audio' : 'video'
  const allowedVideo = ['mp4', 'mkv', 'webm']
  const allowedAudio = ['mp3', 'm4a', 'wav', 'flac']
  const format = mode === 'audio'
    ? (allowedAudio.includes(options?.format) ? options.format : 'mp3')
    : (allowedVideo.includes(options?.format) ? options.format : 'mp4')
  const quality = Math.max(128, Math.min(2160, Number.parseInt(options?.quality || (mode === 'audio' ? '192' : '720'), 10)))

  const titleFile = path.join(outDir, '.title.txt')
  const args = [
    ...baseYtArgs(config),
    '--progress-template', 'download:%(progress._percent_str)s',
    '-o', path.join(outDir, 'download.%(ext)s'),
    '--print-to-file', 'after_move:%(title)s', titleFile,
  ]

  if (mode === 'audio') {
    args.push('-x', '--audio-format', format, '--audio-quality', `${quality}K`)
  } else {
    args.push(
      '-f', `bv*[height<=${quality}]+ba/b[height<=${quality}]/b`,
      '--merge-output-format', format === 'mp4' ? 'mp4' : format === 'webm' ? 'webm' : 'mkv'
    )
    if (options?.subtitles) {
      args.push('--write-subs', '--sub-langs', 'id,en', '--convert-subs', 'srt')
    }
  }
  args.push('--', url)

  const pyBin = engineManager.getPythonBin()
  await spawnProcess(pyBin, args, {
    env: { PYTHONUTF8: '1' },
    signal,
    onStdout: (chunk) => {
      const m = chunk.match(/download:\s*([\d.]+)%/)
      if (m) onProgress?.(Math.min(95, Math.floor(Number(m[1]))), 'Mengunduh media...')
    },
  })

  let title = 'media'
  if (fs.existsSync(titleFile)) {
    title = sanitizeFilename(fs.readFileSync(titleFile, 'utf8').trim(), 'media')
    fs.rmSync(titleFile, { force: true })
  }

  const outFiles = []
  for (const fname of fs.readdirSync(outDir)) {
    if (fname.startsWith('.')) continue
    const ext = path.extname(fname)
    const renamed = sanitizeFilename(`${title}${ext}`, fname)
    if (renamed !== fname && !fs.existsSync(path.join(outDir, renamed))) {
      fs.renameSync(path.join(outDir, fname), path.join(outDir, renamed))
      outFiles.push({ name: renamed })
    } else {
      outFiles.push({ name: fname })
    }
  }
  if (!outFiles.length) throw new Error('Unduhan tidak menghasilkan file.')

  return { files: outFiles, meta: { title, mode, format } }
}
