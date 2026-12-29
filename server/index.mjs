import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import Busboy from 'busboy'

import { loadConfig } from './config.mjs'
import {
  applyCorsHeaders,
  applySecurityHeaders,
  assertInsideDir,
  checkMutationGuard,
  getClientIp,
  getMimeType,
  getOrCreateSession,
  sanitizeFilename,
  SlidingRateLimiter,
  validatePublicUrl,
} from './security.mjs'
import { loadPlugins } from './plugin-loader.mjs'
import { EngineManager } from './engine-manager.mjs'
import { PythonBridge } from './py-bridge.mjs'
import { JobQueue } from './job-queue.mjs'
import { StorageSweeper } from './sweeper.mjs'

function sendJson(res, status, data) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message })
}

async function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > maxBytes) {
      throw Object.assign(new Error('Payload JSON terlalu besar.'), { statusCode: 413 })
    }
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw.trim()) return {}
  try {
    return JSON.parse(raw)
  } catch {
    throw Object.assign(new Error('Body JSON tidak valid.'), { statusCode: 400 })
  }
}

function parseMultipart(req, inDir, config) {
  const maxFileSize = config.maxUploadMb * 1024 * 1024
  return new Promise((resolve, reject) => {
    let settled = false
    const done = (fn, val) => {
      if (settled) return
      settled = true
      fn(val)
    }

    let bb
    try {
      bb = Busboy({
        headers: req.headers,
        limits: {
          fileSize: maxFileSize,
          files: config.maxFilesPerJob,
          fields: 60,
          fieldSize: 512 * 1024,
        },
      })
    } catch (err) {
      return done(reject, Object.assign(new Error('Header multipart tidak valid.'), { statusCode: 400 }))
    }

    const fields = {}
    const files = []
    const writePromises = []
    let fileIndex = 0
    let limitError = null

    bb.on('field', (name, val) => {
      if (name === 'options') fields.options = val
      else fields[name] = val
    })

    bb.on('file', (fieldname, stream, info) => {
      if (limitError) {
        stream.resume()
        return
      }
      const originalName = sanitizeFilename(info.filename || `file_${fileIndex}`, `file_${fileIndex}`)
      const storedName = `${String(fileIndex++).padStart(3, '0')}_${originalName}`
      const destPath = assertInsideDir(inDir, path.join(inDir, storedName))
      const ws = fs.createWriteStream(destPath)
      let size = 0

      stream.on('data', (d) => { size += d.length })
      stream.on('limit', () => {
        limitError = Object.assign(
          new Error(`Ukuran file melebihi batas ${config.maxUploadMb} MB.`),
          { statusCode: 413 }
        )
        ws.destroy()
      })

      const p = new Promise((resP, rejP) => {
        ws.on('finish', () => {
          if (limitError) return resP()
          files.push({
            field: fieldname,
            originalName,
            storedName,
            path: destPath,
            size,
            mime: info.mimeType || getMimeType(originalName),
          })
          resP()
        })
        ws.on('error', (err) => rejP(err))
      })
      writePromises.push(p)
      stream.pipe(ws)
    })

    bb.on('filesLimit', () => {
      limitError = Object.assign(
        new Error(`Jumlah file melebihi batas ${config.maxFilesPerJob} file per tugas.`),
        { statusCode: 413 }
      )
    })

    bb.on('error', (err) => done(reject, err))
    bb.on('finish', async () => {
      try {
        await Promise.all(writePromises)
        if (limitError) return done(reject, limitError)
        let options = {}
        if (fields.options) {
          try {
            options = JSON.parse(fields.options)
          } catch {
            return done(reject, Object.assign(new Error('Field options bukan JSON valid.'), { statusCode: 400 }))
          }
        }
        done(resolve, { toolId: fields.toolId || '', options, files })
      } catch (err) {
        done(reject, err)
      }
    })

    req.pipe(bb)
  })
}

export async function createServer(overrides = {}) {
  const config = loadConfig(overrides)
  const { plugins, byId: pluginsById } = await loadPlugins(config.pluginsDir)
  const engineManager = new EngineManager(config)
  await engineManager.probe(true)
  const pyBridge = new PythonBridge(config)
  const jobQueue = new JobQueue({ config, pluginsById, pyBridge, engineManager })
  const sweeper = new StorageSweeper(jobQueue, config)
  sweeper.sweepOnce()
  sweeper.start(60_000)

  const apiLimiter = new SlidingRateLimiter(config.rateLimitRpm, 60_000)
  const jobLimiter = new SlidingRateLimiter(config.jobRateLimitRpm, 60_000)
  const pruneTimer = setInterval(() => {
    apiLimiter.prune()
    jobLimiter.prune()
  }, 120_000)
  pruneTimer.unref?.()

  // Strict allowlist of vendor browser files served directly from node_modules
  const vendorFiles = new Map([
    ['/vendor/inter.woff2', [path.join(config.rootDir, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'), 'font/woff2']],
    ['/vendor/space-grotesk.woff2', [path.join(config.rootDir, 'node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2'), 'font/woff2']],
    ['/vendor/jetbrains-mono.woff2', [path.join(config.rootDir, 'node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2'), 'font/woff2']],
    ['/vendor/gsap.min.js', [path.join(config.rootDir, 'node_modules/gsap/dist/gsap.min.js'), 'text/javascript; charset=utf-8']],
    ['/vendor/ScrollTrigger.min.js', [path.join(config.rootDir, 'node_modules/gsap/dist/ScrollTrigger.min.js'), 'text/javascript; charset=utf-8']],
    ['/vendor/Flip.min.js', [path.join(config.rootDir, 'node_modules/gsap/dist/Flip.min.js'), 'text/javascript; charset=utf-8']],
    ['/vendor/SplitText.min.js', [path.join(config.rootDir, 'node_modules/gsap/dist/SplitText.min.js'), 'text/javascript; charset=utf-8']],
    ['/vendor/lenis.min.js', [path.join(config.rootDir, 'node_modules/lenis/dist/lenis.min.js'), 'text/javascript; charset=utf-8']],
    ['/vendor/lucide.min.js', [path.join(config.rootDir, 'node_modules/lucide/dist/umd/lucide.min.js'), 'text/javascript; charset=utf-8']],
    ['/vendor/jsQR.js', [path.join(config.rootDir, 'node_modules/jsqr/dist/jsQR.js'), 'text/javascript; charset=utf-8']],
    ['/vendor/qrcode.js', [path.join(config.rootDir, 'node_modules/qrcode-generator/qrcode.js'), 'text/javascript; charset=utf-8']],
    ['/vendor/js-yaml.min.js', [path.join(config.rootDir, 'node_modules/js-yaml/dist/js-yaml.min.js'), 'text/javascript; charset=utf-8']],
  ])

  const server = http.createServer(async (req, res) => {
    applySecurityHeaders(res)
    applyCorsHeaders(req, res, config)

    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      return res.end()
    }

    let url
    let pathname
    try {
      url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`)
      pathname = decodeURIComponent(url.pathname)
    } catch {
      return sendError(res, 400, 'URL request tidak valid.')
    }

    try {
      // Minimal public health check (no rate limit, no cookie)
      if (req.method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, plugins: plugins.length })
      }

      if (req.method === 'GET' && pathname === '/favicon.ico') {
        res.writeHead(204)
        return res.end()
      }

      // Serve allowlisted vendor files
      if (req.method === 'GET' && vendorFiles.has(pathname)) {
        const [filePath, mime] = vendorFiles.get(pathname)
        if (!fs.existsSync(filePath)) return sendError(res, 404, 'Asset vendor tidak ditemukan.')
        res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'public, max-age=86400' })
        return await pipeline(fs.createReadStream(filePath), res)
      }

      // Serve ONLY frontend ui.js / ui.css / *.svg from plugins/ (NEVER backend handlers!)
      if (req.method === 'GET' && pathname.startsWith('/plugins/')) {
        const ext = path.extname(pathname).toLowerCase()
        const base = path.basename(pathname)
        if (base === 'handler.mjs' || base === 'handler.py' || base === 'manifest.json' || !['.js', '.css', '.svg'].includes(ext)) {
          return sendError(res, 403, 'Akses ditolak.')
        }
        const rel = pathname.slice('/plugins/'.length)
        const target = assertInsideDir(config.pluginsDir, path.join(config.pluginsDir, rel))
        if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
          return sendError(res, 404, 'Modul plugin tidak ditemukan.')
        }
        res.writeHead(200, { 'Content-Type': getMimeType(target), 'Cache-Control': 'no-cache' })
        return await pipeline(fs.createReadStream(target), res)
      }

      // API routes require session cookie + rate limiting
      if (pathname.startsWith('/api/')) {
        const ip = getClientIp(req, config)
        const apiCheck = apiLimiter.check(ip)
        if (!apiCheck.ok) {
          res.setHeader('Retry-After', String(apiCheck.retryAfterSec))
          return sendError(res, 429, 'Terlalu banyak permintaan. Coba lagi sebentar.')
        }

        const sessionId = getOrCreateSession(req, res, config)

        if (req.method === 'GET' && pathname === '/api/system/status') {
          const status = engineManager.getPublicStatus()
          return sendJson(res, 200, {
            ...status,
            pluginCount: plugins.length,
            pyWorkerRunning: pyBridge.isRunning(),
          })
        }

        if (req.method === 'GET' && pathname === '/api/tools') {
          const list = plugins.map((p) => {
            const reqCheck = engineManager.checkRequirements(p.manifest.requires || [])
            return {
              ...p.manifest,
              uiUrl: p.uiUrl,
              available: reqCheck.available,
              missingRequirements: reqCheck.missing,
            }
          })
          return sendJson(res, 200, { tools: list })
        }

        if (req.method === 'GET' && pathname === '/api/jobs') {
          return sendJson(res, 200, { jobs: jobQueue.listForSession(sessionId) })
        }

        if (req.method === 'GET' && pathname === '/api/events') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          })
          res.write(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`)
          const unregister = jobQueue.registerSseClient(sessionId, res)
          const hb = setInterval(() => {
            try { res.write(': ping\n\n') } catch {}
          }, 25_000)
          hb.unref?.()
          req.on('close', () => {
            clearInterval(hb)
            unregister()
          })
          return
        }

        // All mutating API endpoints enforce CSRF/Origin guard
        if (req.method === 'POST' || req.method === 'DELETE') {
          const guard = checkMutationGuard(req, config)
          if (!guard.ok) return sendError(res, guard.status, guard.error)
        }

        // Optional yt-dlp metadata probe
        if (req.method === 'POST' && pathname === '/api/tools/yt-downloader/probe') {
          const jCheck = jobLimiter.check(ip)
          if (!jCheck.ok) {
            res.setHeader('Retry-After', String(jCheck.retryAfterSec))
            return sendError(res, 429, 'Terlalu banyak permintaan probe. Tunggu sebentar.')
          }
          const body = await readJsonBody(req)
          const cleanUrl = await validatePublicUrl(body.url)
          const ytPlugin = pluginsById.get('yt-downloader')
          if (!ytPlugin?.handler?.probeUrl) {
            return sendError(res, 501, 'Fitur probe belum tersedia.')
          }
          const info = await ytPlugin.handler.probeUrl(cleanUrl, { config, engineManager })
          return sendJson(res, 200, info)
        }

        // Create job (multipart upload OR JSON)
        if (req.method === 'POST' && pathname === '/api/jobs') {
          const jCheck = jobLimiter.check(ip)
          if (!jCheck.ok) {
            res.setHeader('Retry-After', String(jCheck.retryAfterSec))
            return sendError(res, 429, 'Terlalu banyak tugas dalam 1 menit. Tunggu sebentar.')
          }

          const contentType = String(req.headers['content-type'] || '')
          const jobId = crypto.randomUUID()
          const { base, inDir } = jobQueue.createJobDirs(jobId)

          try {
            let toolId = ''
            let options = {}
            let files = []

            if (contentType.includes('multipart/form-data')) {
              const parsed = await parseMultipart(req, inDir, config)
              toolId = parsed.toolId
              options = parsed.options
              files = parsed.files
            } else {
              const body = await readJsonBody(req)
              toolId = String(body.toolId || '')
              options = body.options && typeof body.options === 'object' ? body.options : {}
            }

            if (!toolId || !pluginsById.has(toolId)) {
              fs.rmSync(base, { recursive: true, force: true })
              return sendError(res, 404, `Tool "${toolId}" tidak ditemukan.`)
            }

            // SSRF validate any URL option passed to yt-downloader BEFORE enqueueing
            if (toolId === 'yt-downloader') {
              options.url = await validatePublicUrl(options.url)
            }

            const created = jobQueue.enqueue({ jobId, sessionId, toolId, inputs: files, options })
            return sendJson(res, 202, { job: created })
          } catch (err) {
            fs.rmSync(base, { recursive: true, force: true })
            throw err
          }
        }

        // Cancel job
        const cancelMatch = pathname.match(/^\/api\/jobs\/([a-f0-9-]{36})\/cancel$/i)
        if (req.method === 'POST' && cancelMatch) {
          const cancelled = jobQueue.cancelForSession(sessionId, cancelMatch[1])
          if (!cancelled) return sendError(res, 404, 'Tugas tidak ditemukan.')
          return sendJson(res, 200, { job: cancelled })
        }

        // Download output file (strict session isolation + path traversal protection)
        const dlMatch = pathname.match(/^\/api\/jobs\/([a-f0-9-]{36})\/download\/(.+)$/i)
        if (req.method === 'GET' && dlMatch) {
          const jobId = dlMatch[1]
          const filename = dlMatch[2]
          if (filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
            return sendError(res, 400, 'Nama file tidak valid.')
          }
          const found = jobQueue.getOutputFilePath(sessionId, jobId, filename)
          if (!found) return sendError(res, 404, 'File tidak ditemukan atau sudah kedaluwarsa.')
          const outRoot = path.join(config.storageDir, 'jobs', jobId, 'out')
          assertInsideDir(outRoot, found.full)
          const safeDisplay = encodeURIComponent(found.meta.displayName || filename).replaceAll("'", '%27')
          res.writeHead(200, {
            'Content-Type': found.meta.mime || 'application/octet-stream',
            'Content-Length': found.meta.size,
            'Content-Disposition': `attachment; filename*=UTF-8''${safeDisplay}`,
            'Cache-Control': 'no-store',
          })
          return await pipeline(fs.createReadStream(found.full), res)
        }

        // Delete single job
        const delMatch = pathname.match(/^\/api\/jobs\/([a-f0-9-]{36})$/i)
        if (req.method === 'DELETE' && delMatch) {
          const ok = jobQueue.deleteForSession(sessionId, delMatch[1])
          if (!ok) return sendError(res, 404, 'Tugas tidak ditemukan.')
          return sendJson(res, 200, { deleted: true })
        }

        // Clear completed jobs for session
        if (req.method === 'DELETE' && pathname === '/api/jobs') {
          const removed = jobQueue.clearCompletedForSession(sessionId)
          return sendJson(res, 200, { removed })
        }

        return sendError(res, 404, 'Endpoint API tidak ditemukan.')
      }

      // Serve static frontend files from public/
      if (req.method === 'GET') {
        const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')
        const target = assertInsideDir(config.publicDir, path.join(config.publicDir, rel))
        if (fs.existsSync(target) && fs.statSync(target).isFile()) {
          // Ensure initial page visit issues anonymous session cookie right away
          if (rel === 'index.html') getOrCreateSession(req, res, config)
          res.writeHead(200, {
            'Content-Type': getMimeType(target),
            'Cache-Control': rel === 'index.html' ? 'no-store' : 'no-cache',
          })
          return await pipeline(fs.createReadStream(target), res)
        }
        // Fallback to index.html for unknown non-asset paths
        if (!path.extname(rel)) {
          getOrCreateSession(req, res, config)
          const indexFile = path.join(config.publicDir, 'index.html')
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
          return await pipeline(fs.createReadStream(indexFile), res)
        }
        return sendError(res, 404, 'Halaman tidak ditemukan.')
      }

      return sendError(res, 405, 'Metode tidak diizinkan.')
    } catch (err) {
      const status = err?.statusCode && Number.isInteger(err.statusCode) ? err.statusCode : 500
      if (status >= 500) console.error('[server]', err)
      if (!res.headersSent) {
        const publicMsg = status >= 500 ? 'Terjadi kesalahan internal server.' : (err?.message || 'Permintaan tidak valid.')
        sendError(res, status, publicMsg)
      } else res.end()
    }
  })

  async function close() {
    clearInterval(pruneTimer)
    sweeper.stop()
    jobQueue.shutdown()
    await new Promise((resolve) => server.close(() => resolve()))
  }

  return { server, config, plugins, pluginsById, engineManager, pyBridge, jobQueue, sweeper, close }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const ctx = await createServer()
  ctx.server.listen(ctx.config.port, ctx.config.host, () => {
    const addr = ctx.server.address()
    const displayHost = addr.address === '0.0.0.0' ? 'localhost' : addr.address
    console.log(`LocalKit berjalan di http://${displayHost}:${addr.port}`)
    console.log(`Plugin dimuat: ${ctx.plugins.length} | Max concurrency: ${ctx.config.maxConcurrency} | TTL: ${ctx.config.resultTtlMinutes} menit`)
  })
  const shutdown = async () => {
    console.log('\nMenutup LocalKit...')
    await ctx.close()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}
