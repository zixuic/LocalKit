import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runFfmpeg, spawnProcess } from '../../../server/process-util.mjs'
import { sanitizeFilename } from '../../../server/security.mjs'

const ALLOWED_FORMATS = new Set(['srt', 'vtt', 'txt'])
const ASS_EXTS = new Set(['.ass', '.ssa'])
const MIME_BY_FORMAT = {
  srt: 'text/plain; charset=utf-8',
  vtt: 'text/vtt; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
}
const BITMAP_CODECS = new Set(['hdmv_pgs_subtitle', 'dvd_subtitle', 'dvb_subtitle', 'xsub', 'pgssub'])

function parseTimestampToMs(raw) {
  const clean = String(raw || '').trim()
  let m = clean.match(/^(\d+):(\d{2}):(\d{2})[,.](\d{1,3})$/)
  if (m) {
    const h = Number(m[1])
    const min = Number(m[2])
    const sec = Number(m[3])
    const ms = Number(m[4].padEnd(3, '0'))
    return ((h * 60 + min) * 60 + sec) * 1000 + ms
  }
  m = clean.match(/^(\d{1,2}):(\d{2})[,.](\d{1,3})$/)
  if (m) {
    const min = Number(m[1])
    const sec = Number(m[2])
    const ms = Number(m[3].padEnd(3, '0'))
    return (min * 60 + sec) * 1000 + ms
  }
  return null
}

function pad(num, width = 2) {
  return String(num).padStart(width, '0')
}

function formatMs(ms, sep) {
  const safe = Math.max(0, Math.round(ms))
  const hours = Math.floor(safe / 3600000)
  const minutes = Math.floor((safe % 3600000) / 60000)
  const seconds = Math.floor((safe % 60000) / 1000)
  const millis = safe % 1000
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}${sep}${pad(millis, 3)}`
}

function formatSrtTime(ms) {
  return formatMs(ms, ',')
}

function formatVttTime(ms) {
  return formatMs(ms, '.')
}

function cleanText(raw, stripTags) {
  let text = String(raw || '').replace(/\r\n?/g, '\n')
  if (stripTags) {
    text = text
      .replace(/\\N/g, '\n')
      .replace(/\{[^}]+\}/g, '')
      .replace(/<[^>]+>/g, '')
  }
  return text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, i, arr) => line.length > 0 || (i > 0 && i < arr.length - 1 && arr[i - 1].length > 0))
    .join('\n')
    .trim()
}

function parseSubtitles(rawText) {
  const normalized = String(rawText || '')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')

  const blocks = normalized.split(/\n{2,}/)
  const cues = []

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd())
    const nonEmpty = lines.filter((l) => l.trim().length > 0)
    if (!nonEmpty.length) continue

    const first = nonEmpty[0].trim()
    if (/^(WEBVTT|NOTE|STYLE|REGION)\b/i.test(first)) continue

    let timingIdx = -1
    for (let i = 0; i < Math.min(nonEmpty.length, 2); i++) {
      if (nonEmpty[i].includes('-->')) {
        timingIdx = i
        break
      }
    }
    if (timingIdx === -1) continue

    const timingLine = nonEmpty[timingIdx].trim()
    const parts = timingLine.split('-->')
    if (parts.length < 2) continue

    const startRaw = parts[0].trim()
    const endRaw = parts[1].trim().split(/\s+/)[0]
    const startMs = parseTimestampToMs(startRaw)
    const endMs = parseTimestampToMs(endRaw)
    if (startMs === null || endMs === null) continue

    const textLines = nonEmpty.slice(timingIdx + 1)
    cues.push({
      startMs,
      endMs: Math.max(startMs, endMs),
      text: textLines.join('\n'),
    })
  }

  return cues
}

function processCues(cues, { shiftMs, stripTags }) {
  const out = []
  for (const cue of cues) {
    const text = cleanText(cue.text, stripTags)
    if (!text) continue
    const startMs = Math.max(0, cue.startMs + shiftMs)
    const endMs = Math.max(startMs, cue.endMs + shiftMs)
    out.push({ startMs, endMs, text })
  }
  return out
}

function formatCues(cues, targetFormat) {
  if (targetFormat === 'vtt') {
    const body = cues
      .map((cue) => `${formatVttTime(cue.startMs)} --> ${formatVttTime(cue.endMs)}\n${cue.text}`)
      .join('\n\n')
    return `WEBVTT\n\n${body}\n`
  }
  if (targetFormat === 'txt') {
    return `${cues.map((cue) => cue.text).join('\n')}\n`
  }
  const body = cues
    .map((cue, idx) => `${idx + 1}\n${formatSrtTime(cue.startMs)} --> ${formatSrtTime(cue.endMs)}\n${cue.text}`)
    .join('\n\n')
  return `${body}\n`
}

export async function run({ inputs, options, outDir, signal, onProgress }) {
  const mode = options?.mode === 'extract' ? 'extract' : 'convert'
  const rawFormat = String(options?.targetFormat || options?.format || 'srt').toLowerCase()
  const targetFormat = ALLOWED_FORMATS.has(rawFormat) ? rawFormat : 'srt'
  const parsedShift = Number(options?.shiftSeconds ?? 0)
  const shiftSeconds = Number.isFinite(parsedShift) ? parsedShift : 0
  const shiftMs = Math.round(shiftSeconds * 1000)
  const stripTags = options?.stripTags !== false

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'localkit-sub-'))

  try {
    if (mode === 'extract') {
      if (!inputs?.length) {
        throw new Error('Pilih file video terlebih dahulu.')
      }
      const input = inputs[0]
      const inPath = input.path
      onProgress?.(10, 'Memeriksa track subtitle di dalam video...')

      const probe = await spawnProcess(
        'ffprobe',
        ['-v', 'quiet', '-protocol_whitelist', 'file', '-print_format', 'json', '-show_streams', '-select_streams', 's', inPath],
        { signal }
      )

      let parsedProbe = {}
      try {
        parsedProbe = JSON.parse(probe.stdout || '{}')
      } catch {
        throw new Error('Gagal membaca metadata stream subtitle dari video.')
      }

      const streams = Array.isArray(parsedProbe.streams) ? parsedProbe.streams : []
      if (!streams.length) {
        throw new Error('Video ini tidak memiliki track subtitle tertanam.')
      }

      const tracks = streams.map((s, i) => ({
        index: i,
        streamIndex: s.index,
        codec: s.codec_name || 'unknown',
        language: s.tags?.language || s.tags?.LANGUAGE || 'und',
        title: s.tags?.title || s.tags?.TITLE || '',
      }))

      const rawIdx = Number(options?.trackIndex ?? 0)
      const desiredIdx = Number.isFinite(rawIdx) ? Math.trunc(rawIdx) : 0
      const idx = Math.min(Math.max(0, desiredIdx), tracks.length - 1)
      const chosen = tracks[idx]

      if (BITMAP_CODECS.has(String(chosen.codec).toLowerCase())) {
        throw new Error(`Track #${idx} berformat bitmap (${chosen.codec}) dan tidak bisa diekstrak ke teks subtitle.`)
      }

      onProgress?.(35, `Mengekstrak track subtitle #${idx} (${chosen.language})...`)
      const tmpSrt = path.join(tmpDir, 'extracted.srt')
      try {
        await runFfmpeg(
          ['-protocol_whitelist', 'file', '-i', inPath, '-map', `0:s:${idx}`, '-c:s', 'srt', tmpSrt],
          { signal, onProgress }
        )
      } catch (err) {
        if (err?.code === 'ABORTED') throw err
        throw new Error(`Gagal mengekstrak track subtitle #${idx} (${chosen.codec}). Pastikan track berupa teks, bukan gambar/bitmap.`)
      }

      const rawSrt = fs.readFileSync(tmpSrt, 'utf8')
      const cues = processCues(parseSubtitles(rawSrt), { shiftMs, stripTags })
      if (!cues.length) {
        throw new Error('Track subtitle berhasil dibaca, tetapi tidak ada cue teks yang valid.')
      }

      const output = formatCues(cues, targetFormat)
      const stem = path.basename(input.originalName || inPath, path.extname(input.originalName || inPath))
      const outName = sanitizeFilename(`${stem}-sub${idx}.${targetFormat}`, `subtitle-${idx}.${targetFormat}`)
      fs.writeFileSync(path.join(outDir, outName), output, 'utf8')
      onProgress?.(100, 'Ekstraksi subtitle selesai.')

      return {
        files: [{ name: outName, mime: MIME_BY_FORMAT[targetFormat] }],
        meta: {
          mode: 'extract',
          tracks,
          extractedTrack: idx,
          cueCount: cues.length,
          format: targetFormat,
          shiftSeconds,
          preview: output.slice(0, 4000),
        },
      }
    }

    // mode === 'convert'
    let rawSubtitle = ''
    let stem = 'subtitle'

    if (inputs?.length) {
      const input = inputs[0]
      const inPath = input.path
      const originalName = input.originalName || path.basename(inPath)
      const ext = path.extname(originalName).toLowerCase()
      stem = path.basename(originalName, ext) || 'subtitle'

      if (ASS_EXTS.has(ext)) {
        onProgress?.(25, 'Mengonversi subtitle ASS/SSA ke SRT...')
        const tmpSrt = path.join(tmpDir, 'converted.srt')
        await runFfmpeg(
          ['-protocol_whitelist', 'file', '-i', inPath, '-c:s', 'srt', tmpSrt],
          { signal, onProgress }
        )
        rawSubtitle = fs.readFileSync(tmpSrt, 'utf8')
      } else {
        onProgress?.(30, 'Membaca file subtitle...')
        rawSubtitle = fs.readFileSync(inPath, 'utf8')
      }
    } else if (typeof options?.subtitleText === 'string' && options.subtitleText.trim().length > 0) {
      onProgress?.(30, 'Memproses teks subtitle...')
      rawSubtitle = options.subtitleText
    } else {
      throw new Error('Unggah file subtitle atau tempel teks subtitle terlebih dahulu.')
    }

    const cues = processCues(parseSubtitles(rawSubtitle), { shiftMs, stripTags })
    if (!cues.length) {
      throw new Error('Tidak ada cue subtitle yang valid ditemukan. Pastikan format SRT atau WebVTT benar.')
    }

    const output = formatCues(cues, targetFormat)
    const outName = sanitizeFilename(`${stem}.${targetFormat}`, `subtitle.${targetFormat}`)
    fs.writeFileSync(path.join(outDir, outName), output, 'utf8')
    onProgress?.(100, 'Konversi subtitle selesai.')

    return {
      files: [{ name: outName, mime: MIME_BY_FORMAT[targetFormat] }],
      meta: {
        mode: 'convert',
        cueCount: cues.length,
        format: targetFormat,
        shiftSeconds,
        preview: output.slice(0, 4000),
      },
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}
