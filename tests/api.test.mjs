import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { createServer } from '../server/index.mjs'
import { getPythonBin } from '../server/engine-manager.mjs'
import { SlidingRateLimiter } from '../server/security.mjs'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tmpStorage = path.join(rootDir, 'tests', 'tmp-storage')
const fixturesDir = path.join(rootDir, 'tests', 'tmp-fixtures')

let ctx
let baseUrl
let sessionACookie = ''
let sessionBCookie = ''

function parseSetCookie(res) {
  const sc = res.headers.getSetCookie?.() || []
  if (!sc.length) {
    const raw = res.headers.get('set-cookie')
    return raw ? raw.split(';')[0] : ''
  }
  return sc[0].split(';')[0]
}

async function apiFetch(pathname, { method = 'GET', cookie = '', headers = {}, body } = {}) {
  const h = { ...headers }
  if (cookie) h.Cookie = cookie
  return fetch(`${baseUrl}${pathname}`, { method, headers: h, body })
}

async function submitAndWait(toolId, files = [], options = {}, cookie = sessionACookie) {
  let res
  if (files.length) {
    const form = new FormData()
    form.append('toolId', toolId)
    form.append('options', JSON.stringify(options))
    for (const f of files) {
      const buf = fs.readFileSync(f.path)
      form.append('files', new Blob([buf], { type: f.mime || 'application/octet-stream' }), f.name)
    }
    res = await apiFetch('/api/jobs', {
      method: 'POST',
      cookie,
      headers: { 'X-LocalKit': '1' },
      body: form,
    })
  } else {
    res = await apiFetch('/api/jobs', {
      method: 'POST',
      cookie,
      headers: { 'X-LocalKit': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ toolId, options }),
    })
  }
  assert.equal(res.status, 202, `Expected 202 for ${toolId}, got ${res.status}: ${await res.clone().text()}`)
  const { job } = await res.json()
  assert.ok(job?.id)

  const deadline = Date.now() + 90_000
  while (Date.now() < deadline) {
    const poll = await apiFetch('/api/jobs', { cookie })
    const data = await poll.json()
    const found = data.jobs.find((j) => j.id === job.id)
    if (found && ['done', 'failed', 'cancelled'].includes(found.status)) {
      return found
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`Timeout waiting for job ${toolId} (${job.id})`)
}

function generateFixtures() {
  fs.mkdirSync(fixturesDir, { recursive: true })

  // Synthetic MP4 video with audio (2s, 320x240)
  const videoA = path.join(fixturesDir, 'sampleA.mp4')
  const ff = spawnSync('ffmpeg', [
    '-y', '-nostdin', '-v', 'error',
    '-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=15',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-shortest', videoA,
  ])
  if (ff.status !== 0) throw new Error('Failed to create synthetic videoA: ' + ff.stderr?.toString())
  const videoB = path.join(fixturesDir, 'sampleB.mp4')
  fs.copyFileSync(videoA, videoB)

  // Synthetic WAV audio
  const wav = path.join(fixturesDir, 'tone.wav')
  spawnSync('ffmpeg', [
    '-y', '-nostdin', '-v', 'error',
    '-f', 'lavfi', '-i', 'sine=frequency=520:duration=1.5',
    wav,
  ])

  // Synthetic PNG, PDFs, DOCX, XLSX, and malicious Zip Slip archive using Python 3.12
  const pyBin = getPythonBin(rootDir)
  const script = `
import zipfile
from pathlib import Path
from PIL import Image, ImageDraw
import pymupdf
from docx import Document
import openpyxl

out = Path(${JSON.stringify(fixturesDir)})

# PNG image
im = Image.new("RGBA", (180, 120), (13, 148, 136, 255))
d = ImageDraw.Draw(im)
d.rectangle([20, 20, 160, 100], fill=(234, 88, 12, 255))
im.save(out / "test.png")

# High-contrast OCR test image
ocr_im = Image.new("RGB", (460, 120), (255, 255, 255))
od = ImageDraw.Draw(ocr_im)
try:
    font = None
    from PIL import ImageFont
    for fp in ["C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]:
        try:
            font = ImageFont.truetype(fp, 44)
            break
        except Exception:
            pass
    od.text((30, 35), "LOCALKIT 2026", fill=(0, 0, 0), font=font)
except Exception:
    od.text((30, 35), "LOCALKIT 2026", fill=(0, 0, 0))
ocr_im.save(out / "ocr.png")

# Transparent PNG signature
sig_im = Image.new("RGBA", (220, 80), (0, 0, 0, 0))
sd = ImageDraw.Draw(sig_im)
sd.line([(16, 56), (60, 20), (110, 58), (195, 24)], fill=(28, 25, 23, 255), width=6)
sig_im.save(out / "sig.png")

# Two PDFs
for name, text in [("a.pdf", "Halo PDF Satu\\nBaris kedua."), ("b.pdf", "Halo PDF Dua\\nHalaman lain.")]:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text, fontsize=14)
    doc.save(out / name)
    doc.close()

# DOCX
wdoc = Document()
wdoc.add_heading("Judul Test", level=1)
wdoc.add_paragraph("Paragraf percobaan LocalKit.")
wdoc.save(out / "sample.docx")

# XLSX
wb = openpyxl.Workbook()
ws = wb.active
ws.append(["nama", "nilai"])
ws.append(["Andi", 90])
ws.append(["Budi", 85])
wb.save(out / "table.xlsx")
wb.close()

# Malicious Zip Slip archive
with zipfile.ZipFile(out / "zipslip.zip", "w") as zf:
    zf.writestr("../../evil.txt", "pwned")
`
  const py = spawnSync(pyBin, ['-c', script], { encoding: 'utf8' })
  if (py.status !== 0) throw new Error('Failed to create Python fixtures: ' + py.stderr)
}

before(async () => {
  fs.rmSync(tmpStorage, { recursive: true, force: true })
  fs.rmSync(fixturesDir, { recursive: true, force: true })
  generateFixtures()

  ctx = await createServer({
    host: '127.0.0.1',
    port: 0,
    storageDir: tmpStorage,
    rateLimitRpm: 300,
    jobRateLimitRpm: 100,
    maxActiveJobsPerSession: 10,
    pyIdleTimeoutMs: 60_000,
  })
  await new Promise((resolve) => ctx.server.listen(0, '127.0.0.1', resolve))
  baseUrl = `http://127.0.0.1:${ctx.server.address().port}`

  const rA = await apiFetch('/api/tools')
  sessionACookie = parseSetCookie(rA)
  const rB = await apiFetch('/api/tools')
  sessionBCookie = parseSetCookie(rB)
  assert.ok(sessionACookie && sessionBCookie && sessionACookie !== sessionBCookie)
})

after(async () => {
  await ctx?.close()
  fs.rmSync(tmpStorage, { recursive: true, force: true })
  fs.rmSync(fixturesDir, { recursive: true, force: true })
})

describe('Security & Multi-User Isolation', () => {
  it('loads all 41 plugins', async () => {
    const res = await apiFetch('/api/tools', { cookie: sessionACookie })
    assert.equal(res.status, 200)
    const { tools } = await res.json()
    assert.equal(tools.length, 41)
  })

  it('rejects mutations without X-LocalKit header and foreign Origin', async () => {
    const r1 = await apiFetch('/api/jobs', {
      method: 'POST',
      cookie: sessionACookie,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toolId: 'checksum-hash', options: { text: 'hi' } }),
    })
    assert.equal(r1.status, 403)

    const r2 = await apiFetch('/api/jobs', {
      method: 'POST',
      cookie: sessionACookie,
      headers: { 'X-LocalKit': '1', Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ toolId: 'checksum-hash', options: { text: 'hi' } }),
    })
    assert.equal(r2.status, 403)
  })

  it('blocks access to backend handler source files', async () => {
    const r1 = await apiFetch('/plugins/utility/checksum-hash/handler.mjs')
    assert.equal(r1.status, 403)
    const r2 = await apiFetch('/plugins/document/pdf-merge-split/handler.py')
    assert.equal(r2.status, 403)
  })

  it('blocks SSRF targets for yt-downloader', async () => {
    for (const badUrl of [
      'http://127.0.0.1:4800/api/health',
      'http://169.254.169.254/latest/meta-data/',
      'http://localhost/secret',
      'file:///etc/passwd',
    ]) {
      const r = await apiFetch('/api/jobs', {
        method: 'POST',
        cookie: sessionACookie,
        headers: { 'X-LocalKit': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ toolId: 'yt-downloader', options: { url: badUrl } }),
      })
      assert.equal(r.status, 400, `Expected SSRF block for ${badUrl}, got ${r.status}`)
    }
  })

  it('isolates jobs strictly between Session A and Session B', async () => {
    const jobA = await submitAndWait(
      'doc-convert',
      [],
      { fromFormat: 'md', text: '# Private Doc', to: 'txt' },
      sessionACookie
    )
    assert.equal(jobA.status, 'done')

    // Session B cannot see, cancel, delete, or download Session A's job
    const listB = await (await apiFetch('/api/jobs', { cookie: sessionBCookie })).json()
    assert.ok(!listB.jobs.some((j) => j.id === jobA.id))

    const dlB = await apiFetch(`/api/jobs/${jobA.id}/download/${jobA.files[0].name}`, { cookie: sessionBCookie })
    assert.equal(dlB.status, 404)

    const delB = await apiFetch(`/api/jobs/${jobA.id}`, {
      method: 'DELETE',
      cookie: sessionBCookie,
      headers: { 'X-LocalKit': '1' },
    })
    assert.equal(delB.status, 404)

    // Session A CAN download
    const dlA = await apiFetch(`/api/jobs/${jobA.id}/download/${jobA.files[0].name}`, { cookie: sessionACookie })
    assert.equal(dlA.status, 200)
  })

  it('TTL sweeper removes expired job files', async () => {
    const job = await submitAndWait('doc-convert', [], { fromFormat: 'txt', text: 'Expire me', to: 'txt' })
    assert.equal(job.status, 'done')
    const rec = ctx.jobQueue.jobs.find((j) => j.id === job.id)
    rec.expiresAt = Date.now() - 1000
    const res = ctx.sweeper.sweepOnce(Date.now())
    assert.ok(res.removedCount >= 1)
    assert.equal(fs.existsSync(path.join(tmpStorage, 'jobs', job.id)), false)
  })

  it('enforces rate limiting and supports job cancellation', async () => {
    const limiter = new SlidingRateLimiter(2, 60_000)
    assert.equal(limiter.check('ip-1').ok, true)
    assert.equal(limiter.check('ip-1').ok, true)
    const blocked = limiter.check('ip-1')
    assert.equal(blocked.ok, false)
    assert.ok(blocked.retryAfterSec >= 1)

    // Verify HTTP 429 on an isolated tight-limit server
    const tightDir = path.join(rootDir, 'tests', 'tmp-tight-storage')
    fs.rmSync(tightDir, { recursive: true, force: true })
    const tight = await createServer({
      host: '127.0.0.1',
      port: 0,
      storageDir: tightDir,
      rateLimitRpm: 2,
      jobRateLimitRpm: 2,
    })
    await new Promise((resolve) => tight.server.listen(0, '127.0.0.1', resolve))
    try {
      const url = `http://127.0.0.1:${tight.server.address().port}`
      assert.equal((await fetch(`${url}/api/tools`)).status, 200)
      assert.equal((await fetch(`${url}/api/tools`)).status, 200)
      assert.equal((await fetch(`${url}/api/tools`)).status, 429)
    } finally {
      await tight.close()
      fs.rmSync(tightDir, { recursive: true, force: true })
    }

    // Verify cancel endpoint on a fresh job
    const createRes = await apiFetch('/api/jobs', {
      method: 'POST',
      cookie: sessionACookie,
      headers: { 'X-LocalKit': '1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ toolId: 'audio-tts', options: { text: 'Cancel test message for LocalKit.' } }),
    })
    assert.equal(createRes.status, 202)
    const { job } = await createRes.json()
    const cancelRes = await apiFetch(`/api/jobs/${job.id}/cancel`, {
      method: 'POST',
      cookie: sessionACookie,
      headers: { 'X-LocalKit': '1' },
    })
    assert.equal(cancelRes.status, 200)
    const cancelData = await cancelRes.json()
    assert.ok(['cancelled', 'running', 'done'].includes(cancelData.job.status))
  })
})

describe('Utility Plugins', () => {
  it('computes accurate streaming MD5/SHA-256/SHA-512 checksums', async () => {
    const filePath = path.join(fixturesDir, 'test.png')
    const buf = fs.readFileSync(filePath)
    const job = await submitAndWait('checksum-hash', [{ path: filePath, name: 'test.png' }])
    assert.equal(job.status, 'done')
    assert.equal(job.meta.hashes.md5, crypto.createHash('md5').update(buf).digest('hex'))
    assert.equal(job.meta.hashes.sha256, crypto.createHash('sha256').update(buf).digest('hex'))
    assert.equal(job.meta.hashes.sha512, crypto.createHash('sha512').update(buf).digest('hex'))
  })

  it('creates and extracts ZIP safely, and rejects Zip Slip', async () => {
    const created = await submitAndWait('archive-zip', [
      { path: path.join(fixturesDir, 'test.png'), name: 'test.png' },
      { path: path.join(fixturesDir, 'a.pdf'), name: 'a.pdf' },
    ], { mode: 'create', name: 'bundle.zip' })
    assert.equal(created.status, 'done')
    assert.equal(created.files[0].name, 'bundle.zip')

    const zipBytes = Buffer.from(
      await (await apiFetch(`/api/jobs/${created.id}/download/bundle.zip`, { cookie: sessionACookie })).arrayBuffer()
    )
    const zipTmp = path.join(fixturesDir, 'roundtrip.zip')
    fs.writeFileSync(zipTmp, zipBytes)

    const extracted = await submitAndWait('archive-zip', [{ path: zipTmp, name: 'roundtrip.zip' }], { mode: 'extract' })
    assert.equal(extracted.status, 'done')
    assert.equal(extracted.files.length, 2)

    // Zip Slip attack must fail cleanly
    const slip = await submitAndWait(
      'archive-zip',
      [{ path: path.join(fixturesDir, 'zipslip.zip'), name: 'zipslip.zip' }],
      { mode: 'extract' }
    )
    assert.equal(slip.status, 'failed')
    assert.match(slip.error, /Zip Slip|invalid relative path/i)
  })
})

describe('Media & Audio Pipelines', () => {
  it('inspects, trims, compresses, merges, and converts video to GIF', async () => {
    const vA = { path: path.join(fixturesDir, 'sampleA.mp4'), name: 'sampleA.mp4', mime: 'video/mp4' }
    const vB = { path: path.join(fixturesDir, 'sampleB.mp4'), name: 'sampleB.mp4', mime: 'video/mp4' }

    const info = await submitAndWait('media-inspect', [vA])
    assert.equal(info.status, 'done')
    assert.ok(info.meta.summary.streams.length >= 2)

    const trimmed = await submitAndWait('video-trim-cut', [vA], { start: 0, end: 1, accurate: false })
    assert.equal(trimmed.status, 'done')
    assert.ok(trimmed.files[0].size > 0)

    const comp = await submitAndWait('video-compress', [vA], { crf: 28, maxHeight: 0 })
    assert.equal(comp.status, 'done')
    assert.ok(comp.files[0].size > 0)

    const merged = await submitAndWait('video-merge', [vA, vB], { mode: 'fast' })
    assert.equal(merged.status, 'done')
    assert.ok(merged.files[0].size > 0)

    const gif = await submitAndWait('video-to-gif', [vA], { start: 0, duration: 1, fps: 8, width: 200, format: 'gif' })
    assert.equal(gif.status, 'done')
    assert.ok(gif.files[0].name.endsWith('.gif'))
  })

  it('processes audio convert, speed/pitch, normalize, and Windows SAPI5 TTS', async () => {
    const wav = { path: path.join(fixturesDir, 'tone.wav'), name: 'tone.wav', mime: 'audio/wav' }

    const conv = await submitAndWait('audio-convert-extract', [wav], { format: 'mp3', bitrate: 128 })
    assert.equal(conv.status, 'done')
    assert.ok(conv.files[0].name.endsWith('.mp3'))

    const mod = await submitAndWait('audio-speed-pitch', [wav], { speed: 1.25, pitch: 2, volumeDb: 0 })
    assert.equal(mod.status, 'done')

    const norm = await submitAndWait('audio-normalize', [wav], { lufs: -16, trimSilence: false })
    assert.equal(norm.status, 'done')

    if (process.platform === 'win32' && ctx.engineManager.capabilities.sapi) {
      const tts = await submitAndWait('audio-tts', [], { text: 'Hello LocalKit test', engine: 'sapi', format: 'wav' })
      assert.equal(tts.status, 'done')
      assert.ok(tts.files[0].size > 1000)
    }
  })

  it('converts, shifts, and strips tags from SRT subtitles to WebVTT', async () => {
    const srtPath = path.join(fixturesDir, 'sample.srt')
    fs.writeFileSync(srtPath, '1\n00:00:01,000 --> 00:00:03,000\n<i>Halo</i> Dunia\n', 'utf8')
    const sub = await submitAndWait(
      'media-subtitle',
      [{ path: srtPath, name: 'sample.srt', mime: 'text/plain' }],
      { mode: 'convert', targetFormat: 'vtt', shiftSeconds: 1.5, stripTags: true }
    )
    assert.equal(sub.status, 'done', `media-subtitle failed: ${sub.error}`)
    assert.ok(sub.files[0].name.endsWith('.vtt'))
    const dl = await apiFetch(`/api/jobs/${sub.id}/download/${encodeURIComponent(sub.files[0].name)}`, { cookie: sessionACookie })
    assert.equal(dl.status, 200)
    const vttText = await dl.text()
    assert.ok(vttText.startsWith('WEBVTT'), `Expected WEBVTT header, got: ${vttText.slice(0, 60)}`)
    assert.match(vttText, /00:00:02\.500 --> 00:00:04\.500/)
    assert.ok(vttText.includes('Halo Dunia'))
    assert.ok(!vttText.includes('<i>'))
  })
})

describe('Image & Document Pipelines', () => {
  it('converts, watermarks, generates ICO, and strips EXIF', async () => {
    const img = { path: path.join(fixturesDir, 'test.png'), name: 'test.png', mime: 'image/png' }

    const conv = await submitAndWait('image-convert-compress', [img], { format: 'webp', quality: 80 })
    assert.equal(conv.status, 'done')
    assert.ok(conv.files[0].name.endsWith('.webp'))

    const wm = await submitAndWait('image-watermark', [img], { text: 'TEST', position: 'center', opacity: 60 })
    assert.equal(wm.status, 'done')

    const ico = await submitAndWait('image-ico-favicon', [img])
    assert.equal(ico.status, 'done')
    assert.equal(ico.files.length, 2)

    const exif = await submitAndWait('image-metadata', [img], { strip: true })
    assert.equal(exif.status, 'done')
    assert.ok(exif.files.length === 1)
  })

  it('merges/splits/compresses/renders PDFs, converts docs and tables', async () => {
    const pdfA = { path: path.join(fixturesDir, 'a.pdf'), name: 'a.pdf', mime: 'application/pdf' }
    const pdfB = { path: path.join(fixturesDir, 'b.pdf'), name: 'b.pdf', mime: 'application/pdf' }
    const img = { path: path.join(fixturesDir, 'test.png'), name: 'test.png', mime: 'image/png' }
    const docx = { path: path.join(fixturesDir, 'sample.docx'), name: 'sample.docx' }
    const xlsx = { path: path.join(fixturesDir, 'table.xlsx'), name: 'table.xlsx' }

    const merged = await submitAndWait('pdf-merge-split', [pdfA, pdfB], { mode: 'merge' })
    assert.equal(merged.status, 'done')
    assert.equal(merged.meta.pages, 2)

    const comp = await submitAndWait('pdf-compress-organize', [pdfA], { rotate: 90, addPageNumbers: true, compress: true })
    assert.equal(comp.status, 'done')

    const p2i = await submitAndWait('pdf-to-images', [pdfA], { format: 'png', dpi: 72 })
    assert.equal(p2i.status, 'done')

    const i2p = await submitAndWait('images-to-pdf', [img], { pageSize: 'a4' })
    assert.equal(i2p.status, 'done')

    const txt = await submitAndWait('pdf-extract-text', [pdfA], { mode: 'text' })
    assert.equal(txt.status, 'done')
    assert.match(txt.meta.text, /Halo PDF Satu/)

    const mdPdf = await submitAndWait('doc-convert', [], { fromFormat: 'md', text: '# Halo\n\nParagraf **tebal**.', to: 'pdf' })
    assert.equal(mdPdf.status, 'done')
    assert.ok(mdPdf.files[0].name.endsWith('.pdf'))

    const mdDocx = await submitAndWait('doc-convert', [], { fromFormat: 'md', text: '# Judul\n\nIsi.', to: 'docx' })
    assert.equal(mdDocx.status, 'done')

    const d2t = await submitAndWait('doc-convert', [docx], { to: 'txt' })
    assert.equal(d2t.status, 'done')
    assert.match(d2t.meta.text, /Judul Test/)

    const x2c = await submitAndWait('table-convert', [xlsx], { to: 'csv' })
    assert.equal(x2c.status, 'done')
    assert.equal(x2c.meta.rows, 3)

    const x2j = await submitAndWait('table-convert', [xlsx], { to: 'json' })
    assert.equal(x2j.status, 'done')
  })

  it('runs offline AI RemoveBG, OCR, Pas Foto 3x4/4R, and PDF Sign & Stamp', async () => {
    const img = { path: path.join(fixturesDir, 'test.png'), name: 'test.png', mime: 'image/png' }
    const ocrImg = { path: path.join(fixturesDir, 'ocr.png'), name: 'ocr.png', mime: 'image/png' }
    const pdfA = { path: path.join(fixturesDir, 'a.pdf'), name: 'a.pdf', mime: 'application/pdf' }
    const sigPng = { path: path.join(fixturesDir, 'sig.png'), name: 'sig.png', mime: 'image/png' }

    const nobg = await submitAndWait('image-remove-bg', [img], { model: 'u2netp', bgMode: 'transparent' })
    assert.equal(nobg.status, 'done', `image-remove-bg failed: ${nobg.error}`)
    assert.ok(nobg.files[0].name.endsWith('_nobg.png'))

    const pasfoto = await submitAndWait('image-pas-foto', [img], { size: '3x4', bgColor: '#db1514', removeBg: true, printSheet: true })
    assert.equal(pasfoto.status, 'done', `image-pas-foto failed: ${pasfoto.error}`)
    assert.equal(pasfoto.files.length, 2)
    assert.equal(pasfoto.meta.dimensions, '354x472')

    const ocr = await submitAndWait('image-ocr', [ocrImg])
    assert.equal(ocr.status, 'done', `image-ocr failed: ${ocr.error}`)
    assert.match(ocr.meta.text || '', /LOCALKIT/i)

    const signed = await submitAndWait('pdf-sign-stamp', [pdfA, sigPng], { pageMode: 'last', position: 'bottom-right', widthPercent: 25 })
    assert.equal(signed.status, 'done', `pdf-sign-stamp failed: ${signed.error}`)
    assert.equal(signed.meta.pagesSigned, 1)
  })

  it('protects and unlocks PDFs with password verification via PyMuPDF', async () => {
    const pyBin = getPythonBin(rootDir)
    const pdfA = { path: path.join(fixturesDir, 'a.pdf'), name: 'a.pdf', mime: 'application/pdf' }

    const protectedJob = await submitAndWait('pdf-protect-unlock', [pdfA], {
      mode: 'protect',
      userPassword: 'secret123',
    })
    assert.equal(protectedJob.status, 'done', `pdf-protect failed: ${protectedJob.error}`)
    const encBuf = Buffer.from(
      await (await apiFetch(`/api/jobs/${protectedJob.id}/download/${encodeURIComponent(protectedJob.files[0].name)}`, { cookie: sessionACookie })).arrayBuffer()
    )
    const encPath = path.join(fixturesDir, 'protected.pdf')
    fs.writeFileSync(encPath, encBuf)

    const encCheck = spawnSync(
      pyBin,
      ['-c', 'import sys, pymupdf; doc = pymupdf.open(sys.argv[1]); print(doc.is_encrypted); doc.close()', encPath],
      { encoding: 'utf8' }
    )
    assert.equal(encCheck.status, 0, encCheck.stderr)
    assert.equal(encCheck.stdout.trim(), 'True')

    const wrongUnlock = await submitAndWait(
      'pdf-protect-unlock',
      [{ path: encPath, name: 'protected.pdf', mime: 'application/pdf' }],
      { mode: 'unlock', password: 'wrong' }
    )
    assert.equal(wrongUnlock.status, 'failed')

    const unlockedJob = await submitAndWait(
      'pdf-protect-unlock',
      [{ path: encPath, name: 'protected.pdf', mime: 'application/pdf' }],
      { mode: 'unlock', password: 'secret123' }
    )
    assert.equal(unlockedJob.status, 'done', `pdf-unlock failed: ${unlockedJob.error}`)
    const decBuf = Buffer.from(
      await (await apiFetch(`/api/jobs/${unlockedJob.id}/download/${encodeURIComponent(unlockedJob.files[0].name)}`, { cookie: sessionACookie })).arrayBuffer()
    )
    const decPath = path.join(fixturesDir, 'unlocked.pdf')
    fs.writeFileSync(decPath, decBuf)

    const decCheck = spawnSync(
      pyBin,
      ['-c', 'import sys, pymupdf; doc = pymupdf.open(sys.argv[1]); print(doc.is_encrypted); doc.close()', decPath],
      { encoding: 'utf8' }
    )
    assert.equal(decCheck.status, 0, decCheck.stderr)
    assert.equal(decCheck.stdout.trim(), 'False')
  })

  it('stamps diagonal text watermark onto PDF and keeps output valid', async () => {
    const pyBin = getPythonBin(rootDir)
    const pdfA = { path: path.join(fixturesDir, 'a.pdf'), name: 'a.pdf', mime: 'application/pdf' }

    const wmJob = await submitAndWait('pdf-watermark', [pdfA], {
      text: 'CONFIDENTIAL',
      layout: 'center',
      opacity: 0.25,
      angle: -35,
    })
    assert.equal(wmJob.status, 'done', `pdf-watermark failed: ${wmJob.error}`)
    const wmBuf = Buffer.from(
      await (await apiFetch(`/api/jobs/${wmJob.id}/download/${encodeURIComponent(wmJob.files[0].name)}`, { cookie: sessionACookie })).arrayBuffer()
    )
    const wmPath = path.join(fixturesDir, 'watermarked.pdf')
    fs.writeFileSync(wmPath, wmBuf)

    const wmCheck = spawnSync(
      pyBin,
      ['-c', 'import sys, pymupdf; doc = pymupdf.open(sys.argv[1]); print(doc.page_count); doc.close()', wmPath],
      { encoding: 'utf8' }
    )
    assert.equal(wmCheck.status, 0, wmCheck.stderr)
    assert.ok(Number(wmCheck.stdout.trim()) >= 1)
  })
})
